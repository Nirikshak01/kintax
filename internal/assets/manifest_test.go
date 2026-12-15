package assets

import (
	"archive/zip"
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestManifestLoadAndEmbeddedFonts(t *testing.T) {
	m, err := LoadManifest()
	if err != nil {
		t.Fatalf("LoadManifest: %v", err)
	}
	if m.Engine != "kintax" {
		t.Fatalf("expected engine kintax, got %q", m.Engine)
	}
	if len(m.SFX.DirectFiles) != 35 {
		t.Fatalf("expected 35 direct SFX, got %d", len(m.SFX.DirectFiles))
	}
	if len(m.SFX.DSPRecipes) != 8 {
		t.Fatalf("expected 8 DSP recipes, got %d", len(m.SFX.DSPRecipes))
	}
	if len(m.BGM) != 20 {
		t.Fatalf("expected 20 BGM tracks, got %d", len(m.BGM))
	}
	if len(m.Fonts) != 20 {
		t.Fatalf("expected 20 fonts, got %d", len(m.Fonts))
	}
	if len(m.Themes) != 5 {
		t.Fatalf("expected 5 themes, got %d", len(m.Themes))
	}

	// Verify all 5 starter embedded font families resolve offline
	fc, err := NewFontCache()
	if err != nil {
		t.Fatalf("NewFontCache: %v", err)
	}
	defer fc.Close()
	fc.SetOffline(true, t.TempDir())

	for _, id := range []string{"inter", "geist-sans", "jetbrains-mono", "instrument-serif", "doto", "oswald"} {
		if f := fc.FaceByID(id, "400", 24); f == nil {
			t.Fatalf("embedded starter font %s (400) returned nil", id)
		}
		if f := fc.FaceByID(id, "700", 24); f == nil {
			t.Fatalf("embedded starter font %s (700) returned nil", id)
		}
	}
}

func TestSearchAssetsAndCachedPackFiles(t *testing.T) {
	cacheDir := t.TempDir()

	// Seed a fake extracted sound inside barty-motion-sfx
	fakeOgg := filepath.Join(cacheDir, "sfx", "packs", "barty-motion-sfx", "sfx", "pop", "bubble_test.ogg")
	if err := os.MkdirAll(filepath.Dir(fakeOgg), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fakeOgg, []byte("OGG"), 0644); err != nil {
		t.Fatal(err)
	}

	hits, err := SearchAssets("bubble_test", SearchOptions{Type: "sfx", CacheDir: cacheDir, Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(hits) == 0 || !hits[0].Cached || hits[0].ID != "barty-motion-sfx/sfx/pop/bubble_test" {
		t.Fatalf("expected cached pack sound hit, got %+v", hits)
	}

	bgmHits, err := SearchAssets("", SearchOptions{Type: "bgm", Mood: "tech_saas", CacheDir: cacheDir, Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(bgmHits) != 4 {
		t.Fatalf("expected 4 tech_saas BGM tracks, got %d", len(bgmHits))
	}

	themeHits, err := SearchAssets("nothing", SearchOptions{Type: "theme", CacheDir: cacheDir})
	if err != nil {
		t.Fatal(err)
	}
	if len(themeHits) != 1 || themeHits[0].ID != "nothing-light" {
		t.Fatalf("expected nothing-light theme hit, got %+v", themeHits)
	}
}

func TestPullAndExtractZipMockServer(t *testing.T) {
	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	w, _ := zw.Create("repo-main/sfx/pop.ogg")
	_, _ = w.Write([]byte("OggS-fake"))
	_ = zw.Close()

	srv := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		_, _ = rw.Write(zipBuf.Bytes())
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "pack")
	n, err := pullAndExtractZip(srv.URL+"/pack.zip", dest)
	if err != nil {
		t.Fatalf("pullAndExtractZip: %v", err)
	}
	if n == 0 {
		t.Fatal("expected non-zero extracted bytes")
	}
	if _, err := os.Stat(filepath.Join(dest, "sfx", "pop.ogg")); err != nil {
		t.Fatalf("expected extracted sfx/pop.ogg: %v", err)
	}
}

func TestDownloadFileResumeAndRetry(t *testing.T) {
	payload := []byte("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")
	attempts := 0
	srv := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		attempts++
		rng := r.Header.Get("Range")
		if rng == "bytes=10-" {
			rw.Header().Set("Content-Range", "bytes 10-35/36")
			rw.WriteHeader(http.StatusPartialContent)
			_, _ = rw.Write(payload[10:])
			return
		}
		_, _ = rw.Write(payload)
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "resumed.bin")
	// Seed partial .part file with first 10 bytes
	if err := os.WriteFile(dest+".part", payload[:10], 0644); err != nil {
		t.Fatal(err)
	}
	n, err := downloadFileCached(srv.URL+"/resumed.bin", dest)
	if err != nil {
		t.Fatalf("downloadFileCached resume: %v", err)
	}
	if n != int64(len(payload)) {
		t.Fatalf("expected %d bytes, got %d", len(payload), n)
	}
	got, err := os.ReadFile(dest)
	if err != nil || !bytes.Equal(got, payload) {
		t.Fatalf("resumed content mismatch: got=%q err=%v", string(got), err)
	}
}

func TestDownloadFileCachedContextTimeout(t *testing.T) {
	blocked := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		rw.WriteHeader(http.StatusOK)
		if f, ok := rw.(http.Flusher); ok {
			f.Flush()
		}
		<-blocked
	}))
	defer func() {
		close(blocked)
		srv.Close()
	}()

	ctx, cancel := context.WithTimeout(context.Background(), 150*time.Millisecond)
	defer cancel()
	start := time.Now()
	_, err := downloadFileCachedCtx(ctx, srv.URL+"/slow.mp3", filepath.Join(t.TempDir(), "slow.mp3"))
	if err == nil {
		t.Fatal("expected timeout error from slow server")
	}
	if elapsed := time.Since(start); elapsed > 2*time.Second {
		t.Fatalf("timeout took too long: %v", elapsed)
	}
}
