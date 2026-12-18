package assets

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type stubRegistrar struct{}

func (s *stubRegistrar) RegisterMedia(localPath string) (string, error) {
	return "http://127.0.0.1:9999/__kintax_media__/" + filepath.Base(localPath), nil
}

func makeTestPNG(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.RGBA{R: 255, G: 0, B: 0, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	return buf.Bytes()
}

func TestRegistryAddReplaceListResolve(t *testing.T) {
	dir := t.TempDir()
	reg := NewRegistry(dir)

	srcFile := filepath.Join(dir, "hero_src.png")
	if err := os.WriteFile(srcFile, makeTestPNG(t, 32, 16), 0o644); err != nil {
		t.Fatalf("write src png: %v", err)
	}

	entry, err := reg.Add("hero-img", srcFile, AddOptions{})
	if err != nil {
		t.Fatalf("Add failed: %v", err)
	}
	if entry.ID != "hero-img" {
		t.Fatalf("expected ID hero-img, got %q", entry.ID)
	}
	if entry.Width != 32 || entry.Height != 16 {
		t.Fatalf("expected 32x16, got %dx%d", entry.Width, entry.Height)
	}
	if len(entry.SHA256) != 64 {
		t.Fatalf("expected 64-char sha256, got %q", entry.SHA256)
	}
	if entry.LocalPath != ".kintax/assets/hero-img.png" {
		t.Fatalf("unexpected LocalPath: %q", entry.LocalPath)
	}

	// Duplicate add without replace should fail clearly
	if _, err := reg.Add("hero-img", srcFile, AddOptions{}); err == nil {
		t.Fatal("expected duplicate Add to fail")
	}

	// Replace with a different size image
	srcFile2 := filepath.Join(dir, "hero_src2.png")
	if err := os.WriteFile(srcFile2, makeTestPNG(t, 64, 48), 0o644); err != nil {
		t.Fatalf("write src2 png: %v", err)
	}
	replaced, err := reg.Replace("hero-img", srcFile2, AddOptions{})
	if err != nil {
		t.Fatalf("Replace failed: %v", err)
	}
	if replaced.SHA256 == entry.SHA256 {
		t.Fatal("expected SHA256 to change on replace")
	}
	if replaced.Width != 64 || replaced.Height != 48 {
		t.Fatalf("expected 64x48 after replace, got %dx%d", replaced.Width, replaced.Height)
	}

	// List
	entries, err := reg.List()
	if err != nil {
		t.Fatalf("List failed: %v", err)
	}
	if len(entries) != 1 || entries[0].ID != "hero-img" {
		t.Fatalf("unexpected List output: %+v", entries)
	}

	// Resolve via Manager
	mgr, err := NewManager(t.TempDir(), &stubRegistrar{})
	if err != nil {
		t.Fatalf("NewManager failed: %v", err)
	}
	mgr.SetAssetDir(dir)

	resolvedURL, err := mgr.ResolveImage("asset://hero-img")
	if err != nil {
		t.Fatalf("ResolveImage(asset://hero-img) failed: %v", err)
	}
	if !strings.HasPrefix(resolvedURL, "http://127.0.0.1:9999/__kintax_media__/hero-img.png") {
		t.Fatalf("unexpected resolved URL: %q", resolvedURL)
	}

	// Missing asset:// must return clear error
	if _, err := mgr.ResolveImage("asset://does-not-exist"); err == nil {
		t.Fatal("expected error for missing asset://does-not-exist")
	}
	if _, err := mgr.ResolveAudio("asset://missing-audio"); err == nil {
		t.Fatal("expected error for missing asset://missing-audio")
	}

	// Backwards compatibility: data: URI and relative local path
	dataURI := "data:image/png;base64,iVBORw0KGgo="
	if got, err := mgr.ResolveImage(dataURI); err != nil || got != dataURI {
		t.Fatalf("expected data URI passthrough, got %q err=%v", got, err)
	}
	if got, err := mgr.ResolveImage("hero_src.png"); err != nil || !strings.Contains(got, "hero_src.png") {
		t.Fatalf("expected relative path resolution, got %q err=%v", got, err)
	}
}

func TestMonidMissingKeyInstructions(t *testing.T) {
	t.Setenv("MONID_API_KEY", "")
	t.Setenv("HOME", t.TempDir())
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	t.Setenv("APPDATA", t.TempDir())

	_, err := NewMonidClient("")
	if err == nil {
		t.Fatal("expected error when MONID_API_KEY is missing")
	}
	msg := err.Error()
	if !strings.Contains(msg, "https://app.monid.ai/?aid=RJPNVMUC") {
		t.Fatalf("expected referral URL in setup instructions, got: %s", msg)
	}
	if !strings.Contains(msg, "MONID-SIGNUP") {
		t.Fatalf("expected fallback promo code in setup instructions, got: %s", msg)
	}
}

func TestMonidFetchAssetMockServer(t *testing.T) {
	pngBytes := makeTestPNG(t, 24, 24)
	var srvURL string
	pollCount := 0

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/discover":
			if r.Header.Get("Authorization") != "Bearer monid_test_key" {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"results": []map[string]any{
					{"provider": "serper", "endpoint": "/images", "metrics": map[string]any{"status": "healthy"}},
				},
			})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/run":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"runId":  "run_123",
				"status": "RUNNING",
			})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/runs/run_123":
			pollCount++
			_ = json.NewEncoder(w).Encode(map[string]any{
				"runId":  "run_123",
				"status": "COMPLETED",
				"output": map[string]any{
					"images": []map[string]any{
						{"imageUrl": srvURL + "/media/desk.png"},
					},
				},
			})
		case r.Method == http.MethodGet && r.URL.Path == "/media/desk.png":
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(pngBytes)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	srvURL = srv.URL

	client := &MonidClient{
		BaseURL:    srv.URL,
		APIKey:     "monid_test_key",
		HTTPClient: srv.Client(),
	}
	dir := t.TempDir()
	reg := NewRegistry(dir)

	entry, err := client.FetchAsset(context.Background(), reg, MonidFetchRequest{
		ID:    "studio-desk",
		Query: "minimalist studio desk",
		Type:  "image",
	})
	if err != nil {
		t.Fatalf("FetchAsset failed: %v", err)
	}
	if pollCount != 1 {
		t.Fatalf("expected 1 poll, got %d", pollCount)
	}
	if entry.ID != "studio-desk" || entry.Width != 24 || entry.Height != 24 {
		t.Fatalf("unexpected entry: %+v", entry)
	}
	if entry.Attribution != "monid:serper/images" {
		t.Fatalf("unexpected attribution: %q", entry.Attribution)
	}
}
