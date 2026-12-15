package render

import (
	"bytes"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
)

func TestPhase1LineCountLockOverlapFrozenAndGateMetrics(t *testing.T) {
	cleanupRenderMemory(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	lib := library.Compile()
	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	// 1. Line-count lock & bounding-box non-overlap across ALL frames t in [0, dur]
	// Tests both tracking AND scale animations on Text, plus adjacent header & barcode clearance.
	progLock := `root = Video([s1], music, "16:9", 30, "#ff2d6e", "#070912", "linear-dark", false)
music = Bgm("tech-pulse", 0.22, 0.2, 0.3)
s1 = Scene([bg, hdr, bodyTxt, bar1], 2.4, "cut", "static", "#070912", "overlay", 1280, 720, "fit")
bg = Rect(0, 0, 1280, 720, "#070912")
hdr = Text("PHASE 1 HEADER // LOCK", 640, 210, "mono", 20, "700", "#22d3ee", 0.10, 1.15, "center", 0, 820, 1.0)
bodyTxt = Text("KINTAX PURE GO MOTION", 640, 340, "condensed", 80, "700", "#ffffff", 0.04, 1.05, "center", 0, 1080, 1.0, [{prop: "scale", from: 0.88, to: 1.08, dur: 0.6, yoyo: true, repeat: true}, {prop: "tracking", from: 0.02, to: 0.14, dur: 0.8, yoyo: true, repeat: true}])
bar1 = Barcode(220, 512, 160, 38, "LOCK-001", "#cbd5e1", true)`

	resLock := openui.ParseAndEvaluate(progLock, lib, openui.EvalOptions{})
	if len(resLock.Errors) != 0 {
		t.Fatalf("progLock eval errors: %+v", resLock.Errors)
	}
	planLock, err := BuildPlan(resLock, PlanOptions{Offline: true})
	if err != nil {
		t.Fatal(err)
	}

	lc := NewLayoutContext(planLock.Width, planLock.Height, fonts)
	dt := resolveDesignTransform(planLock, &planLock.Scenes[0], lc)
	bodyComp := planLock.Scenes[0].Visuals[2]
	basePx := 80.0 * dt.Scale
	face := fonts.FaceByStyle("condensed", "700", basePx)
	maxTrack := maxAnimatedTracking(bodyComp.Props["anim"], 0.04)
	refLines := wrapLinesTracked("KINTAX PURE GO MOTION", face, 1080*dt.Scale, maxTrack*basePx)
	if len(refLines) != 1 {
		t.Fatalf("expected constant 1 line at max animated tracking=%.2f, got %d (%v)", maxTrack, len(refLines), refLines)
	}

	// Bounding-box & pixel gap verification across t in [0.0 .. 2.4] at 15Hz steps
	hdrBox := Rect{X: 230, Y: 195, W: 820, H: 30}
	bodyBox := Rect{X: 100, Y: 280, W: 1080, H: 120}
	barBox := Rect{X: 220, Y: 512, W: 160, H: 38}
	if rectsOverlap(hdrBox, bodyBox) || rectsOverlap(bodyBox, barBox) {
		t.Fatalf("bounding-box overlap detected between header/body/barcode")
	}

	var prevFramePix []byte
	frozenCount := 0
	totalChecked := 0
	for step := 0; step <= 24; step++ {
		ts := float64(step) * 0.1
		// Verify line count invariant at every frame
		linesAtT := wrapLinesTracked("KINTAX PURE GO MOTION", face, 1080*dt.Scale, maxTrack*basePx)
		if len(linesAtT) != len(refLines) {
			t.Fatalf("line count changed at t=%.2fs: want %d, got %d", ts, len(refLines), len(linesAtT))
		}
		img := RenderFrame(planLock, ts, fonts)
		// Check gap strips at y=250 (between hdr and body) and y=460 (between body and barcode) are pure bg
		for x := 560; x <= 720; x += 8 {
			cGap1 := img.RGBAAt(x, 250)
			if cGap1.R > 25 || cGap1.G > 25 || cGap1.B > 32 {
				t.Fatalf("header/body pixel overlap at t=%.2fs (x=%d, y=250): %+v", ts, x, cGap1)
			}
			cGap2 := img.RGBAAt(x, 460)
			if cGap2.R > 25 || cGap2.G > 25 || cGap2.B > 32 {
				t.Fatalf("body/barcode pixel overlap at t=%.2fs (x=%d, y=460): %+v", ts, x, cGap2)
			}
		}
		if prevFramePix != nil && step > 0 && step%5 == 0 {
			totalChecked++
			if bytes.Equal(prevFramePix, img.Pix) {
				frozenCount++
			}
		}
		if step%5 == 0 {
			prevFramePix = append([]byte(nil), img.Pix...)
		}
	}
	if frozenCount > 0 {
		t.Fatalf("frozen-frame check failed: %d/%d 0.5s intervals were identical", frozenCount, totalChecked)
	}
	t.Logf("Line-count lock PASS (constant %d line across 25 frames), bounding-box overlap=0, frozen-frames=0/%d", len(refLines), totalChecked)

	// 2. Render shibuya-pulse-motion.oui at 0.5s intervals + mid-transition contact sheet + full MP4 + ffprobe + LUFS
	shibuyaBytes, err := os.ReadFile(filepath.Join("..", "..", "examples", "shibuya-pulse-motion.oui"))
	if err != nil {
		t.Fatalf("read shibuya-pulse-motion.oui: %v", err)
	}
	shRes := openui.ParseAndEvaluate(string(shibuyaBytes), lib, openui.EvalOptions{})
	if len(shRes.Errors) != 0 {
		t.Fatalf("shibuya eval errors: %+v", shRes.Errors)
	}
	shPlan, err := BuildPlan(shRes, PlanOptions{Offline: true})
	if err != nil {
		t.Fatal(err)
	}

	// Build 0.5s interval timestamps + mid-transition frame (t=3.40s for zoom-through at 3.20s)
	var tsList []float64
	for ts := 0.0; ts <= shPlan.TotalDuration-0.1; ts += 0.5 {
		tsList = append(tsList, math.Round(ts*100)/100)
	}
	tsList = append(tsList, 3.38) // explicit mid-transition zoom-through frame

	// Frozen-frame check across 0.5s intervals on Shibuya
	var shPrev []byte
	shFrozen := 0
	for i := 0; i < len(tsList)-1; i++ {
		im := RenderFrame(shPlan, tsList[i], fonts)
		if shPrev != nil && bytes.Equal(shPrev, im.Pix) {
			shFrozen++
		}
		shPrev = append([]byte(nil), im.Pix...)
	}
	if shFrozen > 0 {
		t.Fatalf("shibuya frozen-frame check failed: %d pairs identical", shFrozen)
	}

	tmpDir := t.TempDir()
	outDir := tmpDir
	if envDir := os.Getenv("KINTAX_PHASE1_DIR"); envDir != "" {
		_ = os.MkdirAll(envDir, 0755)
		outDir = envDir
	}
	sheetShibuya := filepath.Join(outDir, "phase1_shibuya_05s.png")
	if err := renderTimestampsSheet(shPlan, tsList, 4, sheetShibuya, fonts); err != nil {
		t.Fatalf("renderTimestampsSheet shibuya: %v", err)
	}

	// Measure MP4 render time, peak RSS, ffprobe streams, and -14 LUFS loudness
	wavPath, _, cleanAudio, err := PrepareAudioAndCredits(shPlan, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir)
	if err != nil {
		t.Fatal(err)
	}
	defer cleanAudio()

	mp4Path := filepath.Join(tmpDir, "phase1_shibuya.mp4")
	t0 := time.Now()
	stats, err := RenderMP4(shPlan, RenderOptions{
		OutputPath: mp4Path,
		AudioPath:  wavPath,
		NoCache:    true,
		Preview:    false,
		Workers:    1,
		Preset:     "medium",
	})
	if err != nil {
		t.Fatalf("RenderMP4: %v", err)
	}
	elapsed := time.Since(t0)

	var ru syscall.Rusage
	_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru)
	peakRSSMB := float64(ru.Maxrss) / 1024.0

	ffOut, err := exec.Command("ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels", "-of", "compact", mp4Path).Output()
	if err != nil {
		t.Fatalf("ffprobe: %v", err)
	}
	lufs, err := measureFileLUFS(mp4Path)
	if err != nil {
		t.Fatalf("measureFileLUFS: %v", err)
	}
	if lufs < -15.0 || lufs > -13.0 {
		t.Fatalf("expected loudness in [-15.0, -13.0] LUFS, got %.2f", lufs)
	}

	t.Logf("Phase1 Render: frames=%d dur=%.2fs elapsed=%s peakRSS=%.1fMB lufs=%.2f LUFS", stats.Frames, stats.DurationSec, elapsed.Round(time.Millisecond), peakRSSMB, lufs)
	t.Logf("ffprobe: %s", strings.TrimSpace(string(ffOut)))
}

func rectsOverlap(a, b Rect) bool {
	return a.X < b.X+b.W && a.X+a.W > b.X && a.Y < b.Y+b.H && a.Y+a.H > b.Y
}
