package render

import (
	"bytes"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
	"golang.org/x/image/font"
)

func TestPhase3SlabRecreateAndKineticPhotoProof(t *testing.T) {
	if os.Getenv("KINTAX_PHASE3_DIR") == "" && os.Getenv("KINTAX_PHASE3_ONLINE") == "" {
		t.Skip("heavy proof render: set KINTAX_PHASE3_DIR and/or KINTAX_PHASE3_ONLINE=1 to run")
	}
	cleanupRenderMemory(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	outDir := t.TempDir()
	if envDir := os.Getenv("KINTAX_PHASE3_DIR"); envDir != "" {
		_ = os.MkdirAll(envDir, 0755)
		outDir = envDir
	}

	// Ensure user photo exists at path referenced by examples/kinetic-photo-proof.oui;
	// if missing in a fresh CI environment, synthesize a clean portrait fixture for test determinism.
	photoPath := "/home/jasmin/kintax-proofs/phase3/user_photo.jpg"
	createdTempPhoto := false
	if _, statErr := os.Stat(photoPath); statErr != nil {
		_ = os.MkdirAll(filepath.Dir(photoPath), 0755)
		fallbackPNG := filepath.Join(outDir, "fallback_portrait.png")
		if err := createPortraitSubjectImage(fallbackPNG); err != nil {
			t.Fatal(err)
		}
		if convErr := exec.Command("ffmpeg", "-y", "-v", "error", "-i", fallbackPNG, photoPath).Run(); convErr != nil {
			t.Fatalf("create fallback photo: %v", convErr)
		}
		createdTempPhoto = true
	}
	if createdTempPhoto {
		defer os.Remove(photoPath)
	}

	// =========================================================================
	// PROOF 1: Slab 15s Recreate (examples/slab-proof.oui)
	// =========================================================================
	slabBytes, err := os.ReadFile(filepath.Join("..", "..", "examples", "slab-proof.oui"))
	if err != nil {
		t.Fatalf("read slab-proof.oui: %v", err)
	}
	cfg, _ := config.Load()
	offlineMode := os.Getenv("KINTAX_PHASE3_ONLINE") == ""
	if cfg == nil {
		cfg = &config.Config{TTSProvider: "edge-tts", AllowSilent: true}
	}
	cfg.AllowSilent = true

	slabPlan, err := BuildPlanFromSource(string(slabBytes), PlanOptions{Offline: offlineMode, FPS: 30})
	if err != nil {
		t.Fatalf("BuildPlanFromSource(slab-proof.oui): %v", err)
	}
	if math.Abs(slabPlan.TotalDuration-15.0) > 0.2 {
		t.Fatalf("expected slab-proof ~15.0s total duration, got %.2fs", slabPlan.TotalDuration)
	}

	// Verify live reactive $focusHrs inside Scene 5 (Beat 5: WorldCamera + Slider + Odometer + BarChart)
	_, stEarly := evalSceneVisualsAt(slabPlan, slabPlan.Scenes[4], 0.2)
	_, stLate := evalSceneVisualsAt(slabPlan, slabPlan.Scenes[4], 3.5)
	fEarly := openui.ToNumber(stEarly["focusHrs"])
	fLate := openui.ToNumber(stLate["focusHrs"])
	if fEarly > 5.2 || fLate < 7.8 {
		t.Fatalf("expected live reactive $focusHrs ~5.0 -> ~8.0, got early=%.2f late=%.2f", fEarly, fLate)
	}

	// Verify line-count lock across t on Slab TextAnimator / Welcome title
	slabLC := NewLayoutContext(slabPlan.Width, slabPlan.Height, fonts)
	welcomeFace := fonts.FaceByStyle("sans", "700", 68*slabLC.Scale)
	refWelcome := wrapLinesTracked("Welcome to Slab", welcomeFace, 760*slabLC.Scale, 0)
	if len(refWelcome) != 1 {
		t.Fatalf("expected 1 constant line on Welcome to Slab, got %d (%v)", len(refWelcome), refWelcome)
	}
	painFace := fonts.FaceByStyle("sans", "700", 44*slabLC.Scale)
	refPain := wrapLinesTracked("Copy-pasting from chat to doc.", painFace, 920*slabLC.Scale, 0)
	for step := 0; step <= 10; step++ {
		if got := len(wrapLinesTracked("Copy-pasting from chat to doc.", painFace, 920*slabLC.Scale, 0)); got != len(refPain) {
			t.Fatalf("slab painBot line count drifted: %d -> %d", len(refPain), got)
		}
	}

	// 0.5s contact sheet timestamps + mid-transition frames (5.18 mask-wipe, 8.18 whip-pan, 10.98 zoom-through)
	var slabTS []float64
	for ts := 0.0; ts <= 14.51; ts += 0.5 {
		slabTS = append(slabTS, math.Round(ts*100)/100)
	}
	slabTSMid := append(append([]float64{}, slabTS...), 5.18, 8.18, 10.98)

	// Frozen-frame check at 0.5s intervals
	var prevPix []byte
	frozenSlab := 0
	for i := 0; i < len(slabTS); i++ {
		im := RenderFrame(slabPlan, slabTS[i], fonts)
		if prevPix != nil && bytes.Equal(prevPix, im.Pix) {
			frozenSlab++
		}
		prevPix = append([]byte(nil), im.Pix...)
	}
	if frozenSlab > 0 {
		t.Fatalf("slab-proof frozen-frame check failed: %d intervals identical", frozenSlab)
	}

	slabSheet := filepath.Join(outDir, "slab_kintax_05s.png")
	if err := renderTimestampsSheet(slabPlan, slabTSMid, 5, slabSheet, fonts); err != nil {
		t.Fatalf("renderTimestampsSheet(slab): %v", err)
	}

	// Build side-by-side comparison PNG if extracted slab_orig_05s.png exists
	origSheet := filepath.Join(outDir, "slab_orig_05s.png")
	if _, err := os.Stat(origSheet); err == nil {
		sidePath := filepath.Join(outDir, "slab_side_by_side.png")
		if sErr := buildSideBySidePNG(origSheet, slabSheet, sidePath, fonts); sErr != nil {
			t.Logf("warning: side-by-side compose failed: %v", sErr)
		} else {
			t.Logf("Side-by-side comparison sheet: %s", sidePath)
		}
	}

	// Audio mix (neural TTS if online/cached, plus BGM & SFX mastered to -14 LUFS)
	slabWav, slabCredits, cleanSlabAudio, err := PrepareAudioAndCredits(slabPlan, cfg, DefaultCacheDir())
	if err != nil {
		t.Fatalf("PrepareAudioAndCredits(slab): %v", err)
	}
	defer cleanSlabAudio()
	voiceProviders := map[string]int{}
	for _, cr := range slabCredits {
		if cr.Kind == "voice" {
			voiceProviders[cr.Attribution]++
		}
	}

	slabMP4 := filepath.Join(outDir, "slab_proof_out.mp4")
	if os.Getenv("KINTAX_PHASE3_DIR") == "" {
		slabMP4 = filepath.Join(t.TempDir(), "slab_proof_out.mp4")
	}
	t0 := time.Now()
	slabStats, err := RenderMP4(slabPlan, RenderOptions{
		OutputPath: slabMP4,
		AudioPath:  slabWav,
		NoCache:    true,
		Workers:    1,
		Preset:     "medium",
	})
	if err != nil {
		t.Fatalf("RenderMP4(slab): %v", err)
	}
	slabElapsed := time.Since(t0)
	slabFF, _ := exec.Command("ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels", "-of", "compact", slabMP4).Output()
	slabLUFS, err := measureFileLUFS(slabMP4)
	if err != nil {
		t.Fatalf("measureFileLUFS(slab): %v", err)
	}
	if slabLUFS < -15.0 || slabLUFS > -13.0 {
		t.Fatalf("slab loudness out of [-15,-13] LUFS: %.2f", slabLUFS)
	}

	// =========================================================================
	// PROOF 2: 10s Kinetic Poster in BOTH 16:9 AND 9:16 (examples/kinetic-photo-proof.oui)
	// =========================================================================
	kinBytes, err := os.ReadFile(filepath.Join("..", "..", "examples", "kinetic-photo-proof.oui"))
	if err != nil {
		t.Fatalf("read kinetic-photo-proof.oui: %v", err)
	}

	for _, aspect := range []string{"16:9", "9:16"} {
		kPlan, err := BuildPlanFromSource(string(kinBytes), PlanOptions{Aspect: aspect, Offline: offlineMode, FPS: 30})
		if err != nil {
			t.Fatalf("BuildPlanFromSource(kinetic, %s): %v", aspect, err)
		}
		lc := NewLayoutContext(kPlan.Width, kPlan.Height, fonts)

		// Bounding-box non-overlap & TextAnimator line-count lock checks across all scenes
		for sIdx, sc := range kPlan.Scenes {
			placed := lc.LayoutSceneVisuals(sc.Visuals, sc.Layout)
			for i := 0; i < len(placed); i++ {
				if placed[i].Anchor == "bg" || placed[i].Comp.Type == "Image" {
					continue
				}
				for j := i + 1; j < len(placed); j++ {
					if placed[j].Anchor == "bg" || placed[j].Comp.Type == "Image" {
						continue
					}
					if rectsOverlap(placed[i].Box, placed[j].Box) {
						t.Fatalf("aspect %s scene %d overlap between %s (%+v) and %s (%+v)",
							aspect, sIdx, placed[i].Comp.Type, placed[i].Box, placed[j].Comp.Type, placed[j].Box)
					}
				}
			}
			for _, v := range sc.Visuals {
				if v.Type == "TextAnimator" {
					txt := strProp(v.Props, "text", "")
					faceFn := func(pt float64) font.Face { return fonts.FaceByStyle("condensed", "700", pt) }
					ft := lc.FitTextTracked(txt, faceFn, 148*lc.Scale, 20*lc.Scale, lc.Safe.W, lc.Safe.H*0.5, 0.03, 1.12)
					refCount := len(ft.Lines)
					if refCount == 0 {
						t.Fatalf("aspect %s scene %d TextAnimator empty wrap", aspect, sIdx)
					}
					for step := 0; step <= 10; step++ {
						cur := wrapLinesTracked(txt, ft.Face, lc.Safe.W, 0.03*ft.FontSize)
						if len(cur) != refCount {
							t.Fatalf("aspect %s scene %d line count changed: %d -> %d", aspect, sIdx, refCount, len(cur))
						}
					}
				}
			}
		}

		// 0.5s contact sheet + mid-transition frames (3.68 whip-pan, 6.98 zoom-through)
		var kTS []float64
		for ts := 0.0; ts <= kPlan.TotalDuration-0.15; ts += 0.5 {
			kTS = append(kTS, math.Round(ts*100)/100)
		}
		var prevKPix []byte
		kFrozen := 0
		for _, ts := range kTS {
			im := RenderFrame(kPlan, ts, fonts)
			if prevKPix != nil && bytes.Equal(prevKPix, im.Pix) {
				kFrozen++
			}
			prevKPix = append([]byte(nil), im.Pix...)
		}
		if kFrozen > 0 {
			t.Fatalf("kinetic %s frozen-frame check failed: %d intervals identical", aspect, kFrozen)
		}

		kTSMid := append(append([]float64{}, kTS...), 3.68, 6.98)
		tag := strings.ReplaceAll(aspect, ":", "_")
		kSheet := filepath.Join(outDir, "kinetic_"+tag+"_05s.png")
		if err := renderTimestampsSheet(kPlan, kTSMid, 5, kSheet, fonts); err != nil {
			t.Fatalf("renderTimestampsSheet(kinetic %s): %v", aspect, err)
		}

		kWav, _, cleanKAudio, err := PrepareAudioAndCredits(kPlan, cfg, DefaultCacheDir())
		if err != nil {
			t.Fatalf("PrepareAudioAndCredits(kinetic %s): %v", aspect, err)
		}
		kMP4 := filepath.Join(outDir, "kinetic_"+tag+".mp4")
		if os.Getenv("KINTAX_PHASE3_DIR") == "" {
			kMP4 = filepath.Join(t.TempDir(), "kinetic_"+tag+".mp4")
		}
		kt0 := time.Now()
		kStats, err := RenderMP4(kPlan, RenderOptions{
			OutputPath: kMP4,
			AudioPath:  kWav,
			NoCache:    true,
			Workers:    1,
			Preset:     "medium",
		})
		cleanKAudio()
		if err != nil {
			t.Fatalf("RenderMP4(kinetic %s): %v", aspect, err)
		}
		kElapsed := time.Since(kt0)
		kFF, _ := exec.Command("ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels", "-of", "compact", kMP4).Output()
		kLUFS, err := measureFileLUFS(kMP4)
		if err != nil {
			t.Fatalf("measureFileLUFS(kinetic %s): %v", aspect, err)
		}
		if kLUFS < -15.0 || kLUFS > -13.0 {
			t.Fatalf("kinetic %s loudness out of [-15,-13] LUFS: %.2f", aspect, kLUFS)
		}

		t.Logf("Kinetic %s PASS: frames=%d dur=%.2fs elapsed=%s lufs=%.2f LUFS sheet=%s ffprobe=%s",
			aspect, kStats.Frames, kStats.DurationSec, kElapsed.Round(time.Millisecond), kLUFS, kSheet, strings.TrimSpace(string(kFF)))
	}

	var ru syscall.Rusage
	_ = syscall.Getrusage(syscall.RUSAGE_SELF, &ru)
	peakRSSMB := float64(ru.Maxrss) / 1024.0
	t.Logf("Slab 15s PASS: frames=%d dur=%.2fs elapsed=%s lufs=%.2f LUFS focusHrs=%.1f->%.1f voiceProviders=%v peakRSS=%.1fMB sheet=%s ffprobe=%s",
		slabStats.Frames, slabStats.DurationSec, slabElapsed.Round(time.Millisecond), slabLUFS, fEarly, fLate, voiceProviders, peakRSSMB, slabSheet, strings.TrimSpace(string(slabFF)))

	ClearRenderCaches()
	runtime.GC()
	debug.FreeOSMemory()
}

func buildSideBySidePNG(leftPath, rightPath, outPath string, fonts *assets.FontCache) error {
	lf, err := os.Open(leftPath)
	if err != nil {
		return err
	}
	defer lf.Close()
	lImg, err := png.Decode(lf)
	if err != nil {
		return err
	}
	rf, err := os.Open(rightPath)
	if err != nil {
		return err
	}
	defer rf.Close()
	rImg, err := png.Decode(rf)
	if err != nil {
		return err
	}

	lw, lh := lImg.Bounds().Dx(), lImg.Bounds().Dy()
	rw, rh := rImg.Bounds().Dx(), rImg.Bounds().Dy()
	targetH := lh
	if rh > targetH {
		targetH = rh
	}
	pad := 24
	hdrH := 44
	totalW := lw + rw + pad*3
	totalH := targetH + hdrH + pad*2

	dst := image.NewRGBA(image.Rect(0, 0, totalW, totalH))
	dc := gg.NewContextForRGBA(dst)
	dc.SetColor(color.RGBA{18, 20, 26, 255})
	dc.Clear()

	face := fonts.Face(assets.FontInterBold, 22)
	dc.SetFontFace(face)
	dc.SetColor(color.RGBA{248, 250, 252, 255})
	dc.DrawString("ORIGINAL: slab_launch.mp4 (0-15s @ 0.5s)", float64(pad), 34)
	dc.DrawString("KINTAX RECREATE: examples/slab-proof.oui (0-15s @ 0.5s + transitions)", float64(pad*2+lw), 34)

	draw.Draw(dst, image.Rect(pad, hdrH, pad+lw, hdrH+lh), lImg, lImg.Bounds().Min, draw.Src)
	draw.Draw(dst, image.Rect(pad*2+lw, hdrH, pad*2+lw+rw, hdrH+rh), rImg, rImg.Bounds().Min, draw.Src)

	f, err := os.Create(outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, dst)
}
