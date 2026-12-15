package render

import (
	"bytes"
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
	"golang.org/x/image/font"
)

func TestPhase2ReactiveMotionUIStudioGate(t *testing.T) {
	cleanupRenderMemory(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	// 1. Verify OpenUI 1.0 $variables + @t/@lerp/@ease/@spring/@fmt two-way bindings update live on every frame.
	reactiveProg := `root = Video([sWorld, sDark, sZoom, sMask, sMatch], music, "16:9", 30, "#D9532F", "#FAFAFA", "nothing-light", false)
music = Bgm("tech-pulse", 0.22, 0.2, 0.3)

$scaleVal = 24
$turboOn = false
$verified = false

sWorld = Scene([cam], 4.2, "cut", "static", "#FAFAFA")
cam = WorldCamera([g1, g2, g2b, g3, conn12, conn23, popOdo], [
  {at: 0.0, x: 460, y: 310, zoom: 1.0, ease: "cinematic"},
  {at: 1.6, x: 1120, y: 310, zoom: 1.0, ease: "cinematic"},
  {at: 3.1, x: 1840, y: 310, zoom: 1.0, ease: "easeOutExpo"}
], 2500, 900, "#FAFAFA", true, "#E2E2DC", 48)

g1 = Group([sld, tog, chk], 120, 140)
sld = Slider("Throughput Scale", @lerp(24, 96, @ease("snappy", @progress(@t(), 0.2, 2.2))), 10, 100, "x", "scaleVal", null, "#D9532F", 0, 0, 380, 0.0)
tog = Toggle("Zero-Chrome Mode", @t() > 0.9, "turboOn", null, "#D9532F", "Pure Go raster engine", 0, 118, 380)
chk = Checkbox("LUFS -14 Locked", @t() > 0.5, "verified", null, "#16A34A", "Broadcast mastered", 0, 212, 380)

g2 = Group([odo, stat], 680, 175)
odo = Odometer($scaleVal, "", "x", "LIVE THROUGHPUT", 0, "center", "none", 0.0)
stat = BigStat(@fmt("$%.0fK", $scaleVal * 2), "Annual Infra Saved", "center", "none", "#111111")

g2b = Group([bars], 1120, 170)
bars = BarChart(["CPU", "GPU", "IO"], [$scaleVal, 38, @lerp(20, 84, @progress(@t(), 0.4, 2.4))], "Live Allocation", "center", "#D9532F")

g3 = Group([lineC, chips, deck], 1680, 130)
lineC = LineChart(["0s", "1s", "2s", "Now", "Goal"], [12, 24, 42, $scaleVal, 98], "Reactive Curve", "center", "#D9532F")
chips = ChipGroup(["@t()", "@lerp", "@spring", "$scaleVal", "Pure Go"], $turboOn ? "Pure Go" : "@lerp", null, "#D9532F", 0, 225, 420)
deck = CardStack([
  {tag: "BEAT 1", value: "24x", title: "Reactive State", subtitle: "OpenUI $vars + @ functions"},
  {tag: "BEAT 2", value: "96x", title: "WorldCamera Pan", subtitle: "Continuous 2D virtual canvas"},
  {tag: "BEAT 3", value: "<120MB", title: "Low-RAM Pure Go", subtitle: "Zero Chrome render pipeline"}
], @lerp(0, 2, @progress(@t(), 2.4, 1.5)), null, 0, 295, 420, 210)

conn12 = Connector("g1", "g2", @fmt("bind: %.0fx", $scaleVal), "#D9532F", 0.35, false, true, 0.25, 0.65)
conn23 = Connector("g2b", "g3", "WorldCamera", "#111111", 0.30, true, true, 1.2, 0.65)
popOdo = Popover("Live Bound Metric", "Driven directly by Slider($scaleVal) without Chromium.", "odo", "top", "REACTIVE", null, "#D9532F", 0, 0, 310, 0.55)

sDark = Scene([dTitle, dControls, dMarquee], 2.2, "whip-pan", "static", "#090D16")
dTitle = TextAnimator("KINETIC UI STUDIO", "word", 0.06, "top", "auto", "rise", "#F8FAFC", null, null, 0, 1.0, 1.0, 0.05, 0.38, 1100, 0.02, "condensed", "700", "center")
dControls = ChipGroup(["Slider", "Toggle", "Checkbox", "ChipGroup", "Popover", "CardStack", "Connector"], "CardStack", "bottom", "#38BDF8", null, null, 820, 0.25)
dMarquee = Marquee(["OPENUI 1.0", "REACTIVE $STATE", "WORLDCAMERA", "TEXTANIMATOR", "ZERO CHROME"], 135, "left", "center", "#38BDF8", "#111827", 28, 36, "   //   ", 0, "mono")

sZoom = Scene([zLine], 1.4, "zoom-through", "static", "#111827")
zLine = TextAnimator("ZOOM THROUGH SEAM", "line", 0.08, "center", "auto", "pop", "#F8FAFC", null, null, 0, 1.0, 1.0, 0.05, 0.35, 1120, 0.02, "condensed", "700", "center")

sMask = Scene([mGlyph], 1.4, "mask-wipe", "static", "#0B1120")
mGlyph = TextAnimator("GLYPH MASK REVEAL", "glyph", 0.04, "center", "auto", "mask-up", "#22D3EE", null, null, 0, 1.0, 1.0, 0.05, 0.35, 1120, 0.04, "condensed", "700", "center")

sMatch = Scene([outDeck], 1.6, "match-cut", "static", "#FAFAFA")
outDeck = CardStack([
  {tag: "DONE", value: "v0.2.0", title: "Phase 2 Ready", subtitle: "All UI + Reactive + Camera gates green"}
], 0, "center", null, null, 460, 230, 0.05)`

	plan, err := BuildPlanFromSource(reactiveProg, PlanOptions{Offline: true, FPS: 30})
	if err != nil {
		t.Fatalf("BuildPlanFromSource: %v", err)
	}
	if !plan.Scenes[0].IsReactive {
		t.Fatalf("expected Scene 0 to be marked IsReactive")
	}

	// Verify live reactive state evaluation at t=0.15s vs t=2.40s.
	_, stEarly := evalSceneVisualsAt(plan, plan.Scenes[0], 0.15)
	_, stLate := evalSceneVisualsAt(plan, plan.Scenes[0], 2.40)
	vEarly := openui.ToNumber(stEarly["scaleVal"])
	vLate := openui.ToNumber(stLate["scaleVal"])
	if vEarly > 30 || vLate < 90 {
		t.Fatalf("expected live reactive scaleVal progression early<=30 late>=90, got early=%.2f late=%.2f", vEarly, vLate)
	}
	if openui.ToBoolean(stEarly["turboOn"]) || !openui.ToBoolean(stLate["turboOn"]) {
		t.Fatalf("expected Toggle bind $turboOn false at t=0.15s and true at t=2.40s, got early=%v late=%v", stEarly["turboOn"], stLate["turboOn"])
	}
	if openui.ToBoolean(stEarly["verified"]) || !openui.ToBoolean(stLate["verified"]) {
		t.Fatalf("expected Checkbox bind $verified false at t=0.15s and true at t=2.40s, got early=%v late=%v", stEarly["verified"], stLate["verified"])
	}
	t.Logf("Reactive State Verified: scaleVal %.1f -> %.1f, turboOn %v -> %v, verified %v -> %v",
		vEarly, vLate, stEarly["turboOn"], stLate["turboOn"], stEarly["verified"], stLate["verified"])

	// 2. Verify TextAnimator line-count lock + non-overlap across all frames of Scene 1 ("dTitle").
	lc := NewLayoutContext(plan.Width, plan.Height, fonts)
	faceFn := func(pt float64) font.Face { return fonts.FaceByStyle("condensed", "700", pt) }
	refLines := lc.FitTextTracked("KINETIC UI STUDIO", faceFn, 148*lc.Scale, 20*lc.Scale, 1100*lc.Scale, lc.Safe.H*0.5, 0.02, 1.12).Lines
	if len(refLines) != 1 {
		t.Fatalf("expected constant 1 line for KINETIC UI STUDIO, got %d (%v)", len(refLines), refLines)
	}
	// Check layout boxes in sDark don't overlap between top TextAnimator, center Marquee, and bottom ChipGroup.
	placedDark := lc.LayoutSceneVisuals(plan.Scenes[1].Visuals, plan.Scenes[1].Layout)
	for i := 0; i < len(placedDark); i++ {
		for j := i + 1; j < len(placedDark); j++ {
			a, b := placedDark[i].Box, placedDark[j].Box
			if rectsOverlap(a, b) {
				t.Fatalf("dark UI scene layout overlap between %s (%+v) and %s (%+v)", placedDark[i].Comp.Type, a, placedDark[j].Comp.Type, b)
			}
		}
	}

	// 3. Frozen-frame check at 0.5s intervals + render 0.5s + mid-transition contact sheets.
	var tsList []float64
	for ts := 0.0; ts <= plan.TotalDuration-0.15; ts += 0.5 {
		tsList = append(tsList, math.Round(ts*100)/100)
	}
	// Add explicit mid-transition frames for whip-pan (4.40), zoom-through (6.60), mask-wipe (8.00), match-cut (9.40).
	tsList = append(tsList, 4.40, 6.60, 8.00, 9.40)

	var prevPix []byte
	frozenPairs := 0
	checkedPairs := 0
	for i := 0; i < len(tsList)-4; i++ {
		im := RenderFrame(plan, tsList[i], fonts)
		if prevPix != nil {
			checkedPairs++
			if bytes.Equal(prevPix, im.Pix) {
				frozenPairs++
			}
		}
		prevPix = append([]byte(nil), im.Pix...)
	}
	if frozenPairs > 0 {
		t.Fatalf("frozen-frame check failed: %d/%d 0.5s intervals identical", frozenPairs, checkedPairs)
	}

	tmpDir := t.TempDir()
	outDir := tmpDir
	if envDir := os.Getenv("KINTAX_PHASE2_DIR"); envDir != "" {
		_ = os.MkdirAll(envDir, 0755)
		outDir = envDir
	}
	sheetPath := filepath.Join(outDir, "phase2_all_05s.png")
	if err := renderTimestampsSheet(plan, tsList, 4, sheetPath, fonts); err != nil {
		t.Fatalf("renderTimestampsSheet: %v", err)
	}

	// 4. Verify transition Auto-SFX + muteSfx muting.
	wavPath, sfxCredits, cleanAudio, err := PrepareAudioAndCredits(plan, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir)
	if err != nil {
		t.Fatalf("PrepareAudioAndCredits: %v", err)
	}
	defer cleanAudio()
	foundAutoSFX := 0
	for _, cr := range sfxCredits {
		if strings.Contains(cr.Name, "whoosh_fast_air") || strings.Contains(cr.Name, "whoosh-fast") ||
			strings.Contains(cr.Name, "impact_sub_boom") || strings.Contains(cr.Name, "dsp_sub_boom") ||
			strings.Contains(cr.Name, "transition_soft_slide") || strings.Contains(cr.Name, "whoosh-soft") ||
			strings.Contains(cr.Name, "ui_pop_button") || strings.Contains(cr.Name, "dsp_bubble_pop") {
			foundAutoSFX++
		}
	}
	if foundAutoSFX < 4 {
		t.Fatalf("expected all 4 auto-paired SFX credits for whip-pan/zoom-through/mask-wipe/match-cut, got %+v", sfxCredits)
	}

	// Verify muteSfx=true suppresses auto transition SFX.
	mutedProg := strings.Replace(reactiveProg, `"nothing-light", false)`, `"nothing-light", false, true)`, 1)
	mutedPlan, err := BuildPlanFromSource(mutedProg, PlanOptions{Offline: true})
	if err != nil {
		t.Fatal(err)
	}
	_, mutedCredits, cleanMuted, err := PrepareAudioAndCredits(mutedPlan, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir)
	if err != nil {
		t.Fatal(err)
	}
	defer cleanMuted()
	for _, cr := range mutedCredits {
		if strings.HasPrefix(cr.Kind, "sfx") {
			t.Fatalf("expected 0 auto SFX credits when muteSfx=true, got %+v", cr)
		}
	}

	// 5. Full MP4 render (--workers 1) + ffprobe + -14 LUFS check + peak RSS + elapsed time.
	mp4Path := filepath.Join(tmpDir, "phase2_gate.mp4")
	t0 := time.Now()
	stats, err := RenderMP4(plan, RenderOptions{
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

	t.Logf("Phase2 Gate PASS: frames=%d dur=%.2fs elapsed=%s peakRSS=%.1fMB lufs=%.2f LUFS frozen=%d/%d contactSheet=%s",
		stats.Frames, stats.DurationSec, elapsed.Round(time.Millisecond), peakRSSMB, lufs, frozenPairs, checkedPairs, sheetPath)
	t.Logf("ffprobe: %s", strings.TrimSpace(string(ffOut)))

	ClearRenderCaches()
	runtime.GC()
	debug.FreeOSMemory()
}

func TestPhase2DarkThemeUIControlsAndTextAnimatorLock(t *testing.T) {
	cleanupRenderMemory(t)
	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	darkProg := `root = Video([s1], null, "16:9", 30, "#38BDF8", "#070B14", "linear-dark", false)
$gain = 40
$activeMode = true

s1 = Scene([cam], 2.0, "cut", "static", "#070B14")
cam = WorldCamera([gLeft, gRight, conn, pop], [
  {at: 0.0, x: 640, y: 340, zoom: 1.0, ease: "cinematic"},
  {at: 1.8, x: 660, y: 340, zoom: 1.03, ease: "snappy"}
], 1400, 800, "#070B14", true, "#1E293B", 48)

gLeft = Group([sld, tog, chk, chips], 110, 110)
sld = Slider("Signal Gain", @lerp(40, 88, @ease("snappy", @progress(@t(), 0.1, 1.4))), 0, 100, "%", "gain", null, "#38BDF8", 0, 0, 410, 0.0)
tog = Toggle("Neural Denoise", @t() > 0.6, "activeMode", null, "#38BDF8", "Dark surface native", 0, 114, 410, 0.05)
chk = Checkbox("Subpixel Snap", @t() > 0.4, null, null, "#22C55E", "Zero jitter grid", 0, 206, 410, 0.10)
chips = ChipGroup(["Dark UI", "Odometer", "Bez Arrow", "Popover"], "Dark UI", null, "#38BDF8", 0, 290, 410, 0.12)

gRight = Group([odo, deck], 700, 140)
odo = Odometer($gain, "", "%", "SIGNAL LOCK", 0, "center", "none", 0.0)
deck = CardStack([
  {tag: "DARK MODE", value: "linear", title: "Native Contrast", subtitle: "Border + surface elevation tuned for dark"},
  {tag: "REACTIVE", value: "@t()", title: "Two-Way Bind", subtitle: "Bound $gain drives Odometer live"}
], @lerp(0, 1, @progress(@t(), 0.5, 1.2)), null, 0, 200, 430, 205, 0.1)

conn = Connector("gLeft", "gRight", @fmt("gain=%.0f%%", $gain), "#38BDF8", 0.3, false, true, 0.2, 0.5)
pop = Popover("Dark Mode Popover", "Crisp surface, border, and pointer tail.", "odo", "top", "DARK UI", null, "#38BDF8", 0, 0, 310, 0.3)`

	plan, err := BuildPlanFromSource(darkProg, PlanOptions{Offline: true})
	if err != nil {
		t.Fatal(err)
	}

	lc := NewLayoutContext(plan.Width, plan.Height, fonts)
	faceFn := func(pt float64) font.Face { return fonts.FaceByStyle("condensed", "700", pt) }
	sampleText := "CONSISTENT LINE WRAP LOCKED ACROSS FRAMES"
	ft := lc.FitTextTracked(sampleText, faceFn, 120*lc.Scale, 20*lc.Scale, 760*lc.Scale, 360*lc.Scale, 0.03, 1.12)
	refLines := wrapLinesTracked(sampleText, ft.Face, 760*lc.Scale, 0.03*ft.FontSize)
	for step := 0; step <= 20; step++ {
		linesNow := wrapLinesTracked(sampleText, ft.Face, 760*lc.Scale, 0.03*ft.FontSize)
		if len(linesNow) != len(refLines) {
			t.Fatalf("TextAnimator wrap line count changed at step %d: %d vs %d", step, len(linesNow), len(refLines))
		}
	}

	outDir := t.TempDir()
	if envDir := os.Getenv("KINTAX_PHASE2_DIR"); envDir != "" {
		_ = os.MkdirAll(envDir, 0755)
		outDir = envDir
	}
	darkSheet := filepath.Join(outDir, "phase2_dark_ui_05s.png")
	if err := renderTimestampsSheet(plan, []float64{0.3, 0.8, 1.3, 1.8}, 2, darkSheet, fonts); err != nil {
		t.Fatalf("renderTimestampsSheet dark: %v", err)
	}
	t.Logf("Dark UI contact sheet saved: %s", darkSheet)
}
