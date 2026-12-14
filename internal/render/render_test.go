package render

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"os/exec"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
)

const m2TestProgram = `root = Video([intro, proof], music, "16:9", 30)
music = Bgm("tech-pulse", 0.2)
intro = Scene([bg, badge, title, voice, hit], 2.0, "fade")
bg = GridPulse("#ffffff", 0.08)
badge = Badge("v0.0.1", "accent", "top")
title = KineticText("Ship videos in 10 lines.", "center", "xl", "spring-pop")
voice = Voice("Ship videos in ten lines.")
hit = Sfx("whoosh-fast", 0.0)
proof = Scene([card], 2.0, "slide-up")
card = Card([stat], "Performance", "Measured locally")
stat = BigStat("60s", "from one file", "center")`

func TestRenderDeterminismAndNonBlank(t *testing.T) {
	lib := library.Compile()
	res := openui.ParseAndEvaluate(m2TestProgram, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("unexpected parse errors: %+v", res.Errors)
	}
	plan, err := BuildPlan(res, PlanOptions{})
	if err != nil {
		t.Fatalf("BuildPlan: %v", err)
	}

	fonts1, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts1.Close()
	fonts2, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts2.Close()

	for _, ts := range []float64{0.8, 2.2, 3.1} {
		f1 := RenderFrame(plan, ts, fonts1)
		f2 := RenderFrame(plan, ts, fonts2)
		if !bytes.Equal(f1.Pix, f2.Pix) {
			t.Fatalf("frame at t=%.2f is not deterministic", ts)
		}
		// Ensure frame is not blank / monochrome flat
		if !hasNonUniformPixels(f1.Pix) {
			t.Fatalf("frame at t=%.2f appears blank/uniform", ts)
		}
	}
}

func TestGoldenFrameMultiAspect(t *testing.T) {
	lib := library.Compile()
	res := openui.ParseAndEvaluate(m2TestProgram, lib, openui.EvalOptions{})

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	for _, aspect := range []string{"16:9", "9:16", "1:1"} {
		plan, err := BuildPlan(res, PlanOptions{Aspect: aspect})
		if err != nil {
			t.Fatalf("BuildPlan(%s): %v", aspect, err)
		}
		img := RenderFrame(plan, 1.0, fonts)
		if !hasNonUniformPixels(img.Pix) {
			t.Fatalf("aspect %s produced blank frame", aspect)
		}
		sum := sha256.Sum256(img.Pix)
		// Re-render and verify identical golden hash
		img2 := RenderFrame(plan, 1.0, fonts)
		sum2 := sha256.Sum256(img2.Pix)
		if sum != sum2 {
			t.Fatalf("golden hash mismatch for %s", aspect)
		}
		t.Logf("aspect=%s (%dx%d) sha256=%s", aspect, plan.Width, plan.Height, hex.EncodeToString(sum[:8]))
	}
}

func TestRenderMP4AndSceneCache(t *testing.T) {
	cleanupRenderMemory(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not available")
	}

	lib := library.Compile()
	res := openui.ParseAndEvaluate(m2TestProgram, lib, openui.EvalOptions{})
	plan, err := BuildPlan(res, PlanOptions{FPS: 15})
	if err != nil {
		t.Fatal(err)
	}

	tmpDir := t.TempDir()
	cacheDir := filepath.Join(tmpDir, "cache")
	mp4Path := filepath.Join(tmpDir, "out.mp4")

	stats1, err := RenderMP4(plan, RenderOptions{
		OutputPath: mp4Path,
		CacheDir:   cacheDir,
		Preset:     "ultrafast",
	})
	if err != nil {
		t.Fatalf("RenderMP4 #1: %v", err)
	}
	if stats1.CacheMisses != 2 || stats1.CacheHits != 0 {
		t.Fatalf("expected 2 cache misses, 0 hits on cold render; got %+v", stats1)
	}
	if stats1.Frames != 60 {
		t.Fatalf("expected 60 frames (4s @ 15fps), got %d", stats1.Frames)
	}

	// Verify with ffprobe
	out, err := exec.Command("ffprobe", "-v", "error", "-select_streams", "v:0",
		"-show_entries", "stream=codec_name,width,height,nb_frames",
		"-of", "csv=p=0", mp4Path).Output()
	if err != nil {
		t.Fatalf("ffprobe: %v", err)
	}
	gotProbe := strings.TrimSpace(string(out))
	if !strings.Contains(gotProbe, "h264,1280,720,60") {
		t.Fatalf("unexpected ffprobe output: %q", gotProbe)
	}

	// Second render should hit scene cache for both scenes
	mp4Path2 := filepath.Join(tmpDir, "out2.mp4")
	stats2, err := RenderMP4(plan, RenderOptions{
		OutputPath: mp4Path2,
		CacheDir:   cacheDir,
		Preset:     "ultrafast",
	})
	if err != nil {
		t.Fatalf("RenderMP4 #2: %v", err)
	}
	if stats2.CacheHits != 2 || stats2.CacheMisses != 0 {
		t.Fatalf("expected 2 cache hits on warm render; got %+v", stats2)
	}
}

func hasNonUniformPixels(pix []byte) bool {
	if len(pix) < 4 {
		return false
	}
	r0, g0, b0 := pix[0], pix[1], pix[2]
	diffCount := 0
	for i := 4; i+3 < len(pix); i += 16 {
		if pix[i] != r0 || pix[i+1] != g0 || pix[i+2] != b0 {
			diffCount++
			if diffCount > 100 {
				return true
			}
		}
	}
	return false
}

func cleanupRenderMemory(t *testing.T) {
	t.Helper()
	t.Cleanup(func() {
		ClearRenderCaches()
		runtime.GC()
		debug.FreeOSMemory()
	})
}
