package render

import (
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

func createPortraitSubjectImage(path string) error {
	// 600x1000 portrait photo with bright warm subject centered at y=20% (top!)
	w, h := 600, 1000
	dc := gg.NewContext(w, h)
	// Dark muted studio gradient background
	grad := gg.NewLinearGradient(0, 0, 0, float64(h))
	grad.AddColorStop(0, color.RGBA{26, 30, 44, 255})
	grad.AddColorStop(1, color.RGBA{12, 14, 20, 255})
	dc.SetFillStyle(grad)
	dc.DrawRectangle(0, 0, float64(w), float64(h))
	dc.Fill()

	// Bright warm subject head + shoulders near the top (y = 140..320 => 14%..32%)
	dc.SetColor(color.RGBA{255, 195, 110, 255})
	dc.DrawCircle(300, 200, 75)
	dc.Fill()
	dc.SetColor(color.RGBA{240, 82, 82, 255})
	dc.DrawRoundedRectangle(215, 285, 170, 110, 40)
	dc.Fill()
	// Crisp facial detail so edge saliency locks onto the top subject
	dc.SetColor(color.RGBA{30, 24, 20, 255})
	dc.DrawCircle(275, 185, 9)
	dc.DrawCircle(325, 185, 9)
	dc.Fill()
	dc.SetLineWidth(4)
	dc.DrawArc(300, 210, 26, 0.2, math.Pi-0.2)
	dc.Stroke()

	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, dc.Image())
}

func TestP1P2UserMediaReflowBentoLoudnessAndNarrationGuard(t *testing.T) {
	cleanupRenderMemory(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	tmpDir := t.TempDir()
	portraitPath := filepath.Join(tmpDir, "portrait_top.png")
	if err := createPortraitSubjectImage(portraitPath); err != nil {
		t.Fatalf("createPortraitSubjectImage: %v", err)
	}

	// Verify auto saliency detects top subject (fy < 0.36)
	pf, err := os.Open(portraitPath)
	if err != nil {
		t.Fatal(err)
	}
	pImg, err := png.Decode(pf)
	_ = pf.Close()
	if err != nil {
		t.Fatal(err)
	}
	fx, fy := DetectFocalPoint(pImg)
	if fy >= 0.36 {
		t.Fatalf("expected auto saliency fy < 0.36 for top-subject portrait, got fx=%.3f fy=%.3f", fx, fy)
	}
	t.Logf("Auto focal point for portrait_top.png: fx=%.3f fy=%.3f", fx, fy)

	// Landscape video 640x360 with 440Hz tone
	clipPath := filepath.Join(tmpDir, "landscape.mp4")
	cmd := exec.Command("ffmpeg", "-y", "-v", "error",
		"-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=2.5",
		"-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=2.5",
		"-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
		clipPath,
	)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("create landscape.mp4: %v (%s)", err, string(out))
	}

	// SRT subtitle file for user video captions
	srtPath := filepath.Join(tmpDir, "subs.srt")
	srtData := "1\n00:00:00,100 --> 00:00:01,200\nFull-bleed footage with smart focal crop.\n\n2\n00:00:01,250 --> 00:00:02,400\nReadable captions and contrast scrims.\n"
	if err := os.WriteFile(srtPath, []byte(srtData), 0644); err != nil {
		t.Fatal(err)
	}

	// 1. Test narration guard: Voice(...) with failed/none TTS MUST fail unless AllowSilent=true
	narrationProg := `root = Video([s1], null, "16:9", 30)
s1 = Scene([t1, v1], "auto", "cut")
t1 = KineticText("Narration Required", "center", "xl")
v1 = Voice("Hello world narration check.")`
	lib := library.Compile()
	nRes := openui.ParseAndEvaluate(narrationProg, lib, openui.EvalOptions{})
	nPlan, err := BuildPlan(nRes, PlanOptions{Offline: true})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, _, err := PrepareAudioAndCredits(nPlan, &config.Config{TTSProvider: "none"}, tmpDir); err == nil {
		t.Fatal("expected error when narration cannot be generated without AllowSilent")
	} else if !strings.Contains(err.Error(), "--allow-silent") {
		t.Fatalf("expected clear fix mentioning --allow-silent, got: %v", err)
	}
	if _, _, cleanSilent, err := PrepareAudioAndCredits(nPlan, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir); err != nil {
		t.Fatalf("expected AllowSilent=true to succeed, got: %v", err)
	} else {
		cleanSilent()
	}

	// 2. Full P1+P2 proof program:
	//    - Scene 1: Portrait photo (subject near top) full-bleed bg + long title + LowerThird
	//    - Scene 2: Landscape video full-bleed (blur-fill in 9:16, cover in 16:9) + long title + SRT Captions
	//    - Scene 3: Side-by-side in 16:9 -> stacked in 9:16
	//    - Scene 4: BentoGrid with long title, BigStat, BarChart, BulletList
	prog := `root = Video([s_photo, s_video, s_reflow, s_bento], music, "16:9", 30, "#22d3ee", "#090b12", "linear-dark", true)
music = Bgm("tech-pulse", 0.22, 0.2, 0.4)

s_photo = Scene([photoBg, longTitle, lt1], 2.0, "cut")
photoBg = Image("` + portraitPath + `", "cover", "", "center", "none", 0.0, 1.0, 1.08, 0, 0, 0)
longTitle = KineticText("Designing Ultra-Readable Motion Systems Across Every Screen Aspect Ratio", "top", "lg", "easeOutExpo")
lt1 = LowerThird("Maya Lin — Principal Creative Director", "Portrait subject auto-framed with directional contrast scrim", "bottom-left")

s_video = Scene([vidBg, vidTitle, vidCaps], 2.2, "fade")
vidBg = VideoClip("` + clipPath + `", 0.0, 2.2, 1.0, 0.4, "blur-fill", 0, "center")
vidTitle = KineticText("Broadcast Loudness & Real User Footage", "top", "lg", "snappy")
vidCaps = Captions("karaoke", "bottom", "sm", 6, null, "` + srtPath + `")

s_reflow = Scene([leftCard, rightStat], 2.0, "slide-left")
leftCard = Card([leftBullets], "Cross-Aspect Reflow", "Side-by-side 16:9, stacked 9:16", "left")
leftBullets = BulletList(["Zero overlap across aspects", "Smart focal saliency crop", "Readable minimum font floor"])
rightStat = BigStat("-14 LUFS", "Broadcast loudness target ±1 dB", "right")

s_bento = Scene([bento], 2.2, "slide-up")
bento = BentoGrid([b1, b2, b3, b4], 2, 18, 0.0, true)
b1 = BigStat("99.4%", "Subject-safe smart crop accuracy across portraits", "center")
b2 = BarChart(["16:9", "9:16", "1:1"], [96, 94, 98], "Aspect Coverage")
b3 = KineticText("Content Stays Clipped Inside Every Bento Card", "center", "md", "snappy")
b4 = BulletList(["Auto scrim contrast", "SRT + Whisper captions", "Strict narration errors"])`

	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("eval errors: %+v", res.Errors)
	}

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	for _, aspect := range []string{"16:9", "9:16"} {
		plan, err := BuildPlan(res, PlanOptions{Aspect: aspect, Offline: true})
		if err != nil {
			t.Fatalf("BuildPlan(%s): %v", aspect, err)
		}

		// Check SRT cues loaded on s_video
		if len(plan.Scenes[1].CaptionCues) < 6 {
			t.Fatalf("expected SRT cues loaded on s_video, got %d", len(plan.Scenes[1].CaptionCues))
		}

		// Render contact sheet including mid-transition frames!
		tag := strings.ReplaceAll(aspect, ":", "x")
		sheetPath := filepath.Join(tmpDir, "proof_"+tag+".png")
		if envDir := os.Getenv("KINTAX_PROOF_DIR"); envDir != "" {
			_ = os.MkdirAll(envDir, 0755)
			sheetPath = filepath.Join(envDir, "proof_p1p2_"+tag+".png")
		}
		timestamps := []float64{
			0.60, // s_photo
			1.50, // s_photo settled
			2.16, // mid-transition s_photo -> s_video (fade)
			3.20, // s_video with SRT caption
			4.36, // mid-transition s_video -> s_reflow (slide-left)
			5.20, // s_reflow
			6.38, // mid-transition s_reflow -> s_bento (slide-up)
			7.40, // s_bento
		}
		if err := renderTimestampsSheet(plan, timestamps, 4, sheetPath, fonts); err != nil {
			t.Fatalf("renderTimestampsSheet(%s): %v", aspect, err)
		}
	}

	// 3. Verify Loudness -14 LUFS +/- 1 on rendered MP4
	plan169, err := BuildPlan(res, PlanOptions{Aspect: "16:9", FPS: 15, Offline: true})
	if err != nil {
		t.Fatal(err)
	}
	wavPath, _, cleanupAudio, err := PrepareAudioAndCredits(plan169, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir)
	if err != nil {
		t.Fatal(err)
	}
	defer cleanupAudio()

	outMP4 := filepath.Join(tmpDir, "proof_loudnorm.mp4")
	if _, err := RenderMP4(plan169, RenderOptions{
		OutputPath: outMP4,
		AudioPath:  wavPath,
		NoCache:    true,
		Preview:    false, // runs two-pass linear loudnorm!
		Workers:    1,
		Preset:     "ultrafast",
	}); err != nil {
		t.Fatalf("RenderMP4 loudnorm: %v", err)
	}

	lufs, err := measureFileLUFS(outMP4)
	if err != nil {
		t.Fatalf("measureFileLUFS: %v", err)
	}
	t.Logf("Measured rendered MP4 loudness: %.2f LUFS", lufs)
	if lufs < -15.0 || lufs > -13.0 {
		t.Fatalf("expected integrated loudness in [-15.0, -13.0] LUFS, got %.2f LUFS", lufs)
	}
}

func renderTimestampsSheet(plan *VideoPlan, timestamps []float64, cols int, outPath string, fonts *assets.FontCache) error {
	rows := (len(timestamps) + cols - 1) / cols
	thumbW := 360
	thumbH := int(math.Round(float64(thumbW) * float64(plan.Height) / float64(plan.Width)))
	pad := 16
	headerH := 26
	sheetW := cols*thumbW + (cols+1)*pad
	sheetH := rows*(thumbH+headerH) + (rows+1)*pad

	dc := gg.NewContext(sheetW, sheetH)
	dc.SetColor(color.RGBA{18, 18, 22, 255})
	dc.Clear()
	dc.SetFontFace(fonts.Face(assets.FontJetBrainsRegular, 13))

	for i, ts := range timestamps {
		frame := RenderFrame(plan, ts, fonts)
		thumb := downscaleNearestOrBilinear(frame, thumbW, thumbH)
		c := i % cols
		r := i / cols
		x := pad + c*(thumbW+pad)
		y := pad + r*(thumbH+headerH+pad)

		dc.SetColor(color.RGBA{200, 200, 210, 255})
		dc.DrawString(fmt.Sprintf("#%d  t=%.2fs", i+1, ts), float64(x), float64(y+16))
		dc.DrawImage(thumb, x, y+headerH)
		dc.SetColor(color.RGBA{63, 63, 70, 255})
		dc.SetLineWidth(1)
		dc.DrawRectangle(float64(x), float64(y+headerH), float64(thumbW), float64(thumbH))
		dc.Stroke()
	}

	f, err := os.Create(outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, dc.Image())
}

func measureFileLUFS(path string) (float64, error) {
	cmd := exec.Command("ffmpeg", "-v", "info", "-i", path, "-af", "loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json", "-f", "null", "-")
	out, err := cmd.CombinedOutput()
	if err != nil {
		return 0, fmt.Errorf("ffmpeg loudnorm measure: %w (%s)", err, string(out))
	}
	txt := string(out)
	start := strings.LastIndex(txt, "{")
	end := strings.LastIndex(txt, "}")
	if start < 0 || end <= start {
		return 0, fmt.Errorf("no loudnorm JSON in output: %s", txt)
	}
	var res struct {
		InputI string `json:"input_i"`
	}
	if err := json.Unmarshal([]byte(txt[start:end+1]), &res); err != nil {
		return 0, err
	}
	return strconv.ParseFloat(strings.TrimSpace(res.InputI), 64)
}

var _ = image.Rect
