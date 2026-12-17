package assets

import (
	"encoding/binary"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type mockRegistrar struct {
	calledWith string
}

func (m *mockRegistrar) RegisterMedia(localPath string) (string, error) {
	m.calledWith = localPath
	return "http://127.0.0.1:9999/__kintax_media__/mocktoken" + filepath.Ext(localPath), nil
}

func TestManifestNormalizedAndSearchCap(t *testing.T) {
	mgr, err := NewManager(t.TempDir(), nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	if mgr.Manifest.Engine != "kintax" {
		t.Fatalf("expected manifest engine 'kintax', got %q", mgr.Manifest.Engine)
	}
	if mgr.Manifest.CacheDir != "~/.kintax/cache" {
		t.Fatalf("expected manifest cache_dir '~/.kintax/cache', got %q", mgr.Manifest.CacheDir)
	}

	// Search across all kinds returns at most 10 items
	all := mgr.Search("", "")
	if len(all) == 0 || len(all) > MaxSearchResults {
		t.Fatalf("expected 1..%d results, got %d", MaxSearchResults, len(all))
	}

	// Specific kind searches
	for _, tc := range []struct {
		query string
		kind  string
	}{
		{"whoosh", "sfx"},
		{"tech", "bgm"},
		{"lucide", "icons"},
		{"arrow", "vectors"},
		{"noise", "textures"},
		{"Andrew", "voices"},
	} {
		res := mgr.Search(tc.query, tc.kind)
		if len(res) == 0 {
			t.Fatalf("expected results for query=%q kind=%q", tc.query, tc.kind)
		}
		for _, item := range res {
			if item.Kind != tc.kind {
				t.Fatalf("expected kind %q, got %q", tc.kind, item.Kind)
			}
		}
	}
}

func TestProceduralDSPWAVSynthesisAndFallback(t *testing.T) {
	cacheDir := t.TempDir()
	mgr, err := NewManager(cacheDir, nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	recipes := []string{
		"dsp_bubble_pop",
		"dsp_hover_tick",
		"dsp_sub_boom",
		"dsp_air_whoosh",
		"dsp_countdown_beep",
		"dsp_radar_ping",
		"dsp_success_chord",
		"dsp_tape_stop",
	}

	for _, r := range recipes {
		wavPath, err := mgr.ResolveAudio(r)
		if err != nil {
			t.Fatalf("ResolveAudio(%s): %v", r, err)
		}
		data, err := os.ReadFile(wavPath)
		if err != nil {
			t.Fatalf("ReadFile(%s): %v", wavPath, err)
		}
		if len(data) <= 44 {
			t.Fatalf("WAV too small for %s: %d bytes", r, len(data))
		}
		if string(data[0:4]) != "RIFF" || string(data[8:12]) != "WAVE" {
			t.Fatalf("invalid RIFF/WAVE header for %s", r)
		}
		sampleRate := binary.LittleEndian.Uint32(data[24:28])
		if sampleRate != 44100 {
			t.Fatalf("expected 44100Hz sample rate, got %d", sampleRate)
		}
	}

	// Unknown SFX ID falls back cleanly to a synthesized WAV
	fallbackPath, err := mgr.ResolveAudio("custom-mystery-whoosh")
	if err != nil {
		t.Fatalf("ResolveAudio fallback: %v", err)
	}
	if !strings.HasSuffix(fallbackPath, "dsp_air_whoosh.wav") {
		t.Fatalf("expected dsp_air_whoosh.wav fallback, got %q", fallbackPath)
	}
}

func TestLazyDownloadCreditsAndCacheClean(t *testing.T) {
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("FAKE_AUDIO_BYTES"))
	}))
	defer ts.Close()

	cacheDir := t.TempDir()
	reg := &mockRegistrar{}
	mgr, err := NewManager(cacheDir, reg)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	// Point first BGM track to local test server to test lazy download + CREDITS.txt
	mgr.Manifest.BGM[0].URL = ts.URL + "/digital_lemonade.mp3"
	bgmPath, err := mgr.ResolveAudio(mgr.Manifest.BGM[0].ID)
	if err != nil {
		t.Fatalf("ResolveAudio(bgm): %v", err)
	}
	if !isNonEmptyFile(bgmPath) {
		t.Fatalf("expected cached BGM file at %q", bgmPath)
	}

	creditsBytes, err := os.ReadFile(filepath.Join(cacheDir, "CREDITS.txt"))
	if err != nil {
		t.Fatalf("expected CREDITS.txt: %v", err)
	}
	if !strings.Contains(string(creditsBytes), mgr.Manifest.BGM[0].ID) {
		t.Fatalf("CREDITS.txt missing BGM attribution: %q", string(creditsBytes))
	}

	// Local image resolution registers with MediaRegistrar
	localImg := filepath.Join(t.TempDir(), "photo.jpg")
	if err := os.WriteFile(localImg, []byte("jpg"), 0o644); err != nil {
		t.Fatalf("write localImg: %v", err)
	}
	imgURL, err := mgr.ResolveImage(localImg)
	if err != nil {
		t.Fatalf("ResolveImage(local): %v", err)
	}
	if !strings.Contains(imgURL, "/__kintax_media__/") || reg.calledWith == "" {
		t.Fatalf("expected MediaRegistrar to be called, got imgURL=%q", imgURL)
	}

	// Cache status and clean
	stats, err := mgr.CacheStatus()
	if err != nil {
		t.Fatalf("CacheStatus: %v", err)
	}
	if stats.FileCount < 2 || stats.TotalBytes == 0 {
		t.Fatalf("expected non-empty cache stats, got %+v", stats)
	}

	freed, err := mgr.CacheClean()
	if err != nil {
		t.Fatalf("CacheClean: %v", err)
	}
	if freed != stats.TotalBytes {
		t.Fatalf("expected freed=%d, got %d", stats.TotalBytes, freed)
	}
	if _, err := os.Stat(cacheDir); !os.IsNotExist(err) {
		t.Fatalf("expected cacheDir to be removed")
	}
}

func TestV25AudioAliasesResolution(t *testing.T) {
	mgr, err := NewManager(t.TempDir(), nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	tags := []string{
		"sub-drop",
		"riser-hit",
		"whoosh-tech",
		"click-confirm",
		"pop-crisp",
		"servo-whir",
		"bass-drop",
		"chime-warm",
		"whoosh-soft",
		"hyper-katana-drive",
		"titanium-keynote-pad",
	}

	for _, tag := range tags {
		mapped, ok := v25AudioAliases[tag]
		if !ok {
			t.Fatalf("missing v2.5 alias for %q", tag)
		}
		if !IsDSPRecipe(mapped) && mgr.findBestSFX(mapped) == nil && mgr.findBestBGM(mapped) == nil {
			t.Fatalf("alias %q -> %q did not match DSP recipe, SFX, or BGM in manifest", tag, mapped)
		}
	}

	// Verify DSP-mapped tags resolve offline to valid WAV files
	for _, dspTag := range []string{"bass-drop", "servo-whir", "chime-warm"} {
		wavPath, err := mgr.ResolveAudio(dspTag)
		if err != nil {
			t.Fatalf("ResolveAudio(%q): %v", dspTag, err)
		}
		if !isNonEmptyFile(wavPath) {
			t.Fatalf("expected synthesized WAV for %q at %s", dspTag, wavPath)
		}
	}
}
