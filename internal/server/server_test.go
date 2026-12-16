package server

import (
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func TestServerSPAFallbackAndRangeMediaProxy(t *testing.T) {
	mockFS := fstest.MapFS{
		"index.html":    {Data: []byte("<html><body>Kintax Stage</body></html>")},
		"assets/app.js": {Data: []byte("console.log('ok');")},
	}

	srv, err := StartWithFS(mockFS)
	if err != nil {
		t.Fatalf("StartWithFS: %v", err)
	}
	defer srv.Close()

	// 1. Direct static asset
	resp, err := http.Get(srv.BaseURL() + "/assets/app.js")
	if err != nil {
		t.Fatalf("GET /assets/app.js: %v", err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(body), "console.log") {
		t.Fatalf("unexpected static response: status=%d body=%q", resp.StatusCode, string(body))
	}

	// 2. SPA fallback on /studio and /?headless=1
	for _, route := range []string{"/studio", "/docs", "/?headless=1"} {
		r, err := http.Get(srv.BaseURL() + route)
		if err != nil {
			t.Fatalf("GET %s: %v", route, err)
		}
		b, _ := io.ReadAll(r.Body)
		r.Body.Close()
		if r.StatusCode != http.StatusOK || !strings.Contains(string(b), "Kintax Stage") {
			t.Fatalf("SPA fallback failed on %s: status=%d body=%q", route, r.StatusCode, string(b))
		}
	}

	// 3. Register local file and verify HTTP 206 Partial Content Range request
	tmpDir := t.TempDir()
	mediaFile := filepath.Join(tmpDir, "clip.mp4")
	payload := []byte("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")
	if err := os.WriteFile(mediaFile, payload, 0o644); err != nil {
		t.Fatalf("write temp media file: %v", err)
	}

	mediaURL, err := srv.RegisterMedia(mediaFile)
	if err != nil {
		t.Fatalf("RegisterMedia: %v", err)
	}
	if !strings.HasPrefix(mediaURL, srv.BaseURL()+mediaPrefix) || !strings.HasSuffix(mediaURL, ".mp4") {
		t.Fatalf("unexpected mediaURL: %q", mediaURL)
	}

	req, err := http.NewRequest(http.MethodGet, mediaURL, nil)
	if err != nil {
		t.Fatalf("NewRequest: %v", err)
	}
	req.Header.Set("Range", "bytes=0-9")

	rangeResp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("range GET: %v", err)
	}
	rangeBody, _ := io.ReadAll(rangeResp.Body)
	rangeResp.Body.Close()

	if rangeResp.StatusCode != http.StatusPartialContent {
		t.Fatalf("expected 206 Partial Content, got %d", rangeResp.StatusCode)
	}
	if string(rangeBody) != "0123456789" {
		t.Fatalf("expected range body '0123456789', got %q", string(rangeBody))
	}
	if cr := rangeResp.Header.Get("Content-Range"); !strings.HasPrefix(cr, "bytes 0-9/") {
		t.Fatalf("unexpected Content-Range header: %q", cr)
	}

	// 4. Unknown token returns 404
	notFoundResp, err := http.Get(srv.BaseURL() + mediaPrefix + "nonexistent_token")
	if err != nil {
		t.Fatalf("GET unknown token: %v", err)
	}
	notFoundResp.Body.Close()
	if notFoundResp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown token, got %d", notFoundResp.StatusCode)
	}
}
