package render

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/editor"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
)

func TestP3P4MotionCardsTextPresetsTransitionsAnd8Templates(t *testing.T) {
	cleanupRenderMemory(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	tmpDir := t.TempDir()
	portraitPath := filepath.Join(tmpDir, "portrait_top.png")
	if err := createPortraitSubjectImage(portraitPath); err != nil {
		t.Fatal(err)
	}
	clipPath := filepath.Join(tmpDir, "landscape.mp4")
	cmd := exec.Command("ffmpeg", "-y", "-v", "error",
		"-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=3.5",
		"-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=3.5",
		"-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
		clipPath,
	)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("create landscape.mp4: %v (%s)", err, string(out))
	}
	srtPath := filepath.Join(tmpDir, "subs.srt")
	if err := os.WriteFile(srtPath, []byte("1\n00:00:00,100 --> 00:00:01,800\nReal footage with motion cards and presets.\n\n2\n00:00:01,850 --> 00:00:03,400\nEvery transition triggers matching sound.\n"), 0644); err != nil {
		t.Fatal(err)
	}

	lib := library.Compile()
	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	// 1. Validate and render every single one of the 8 SceneTemplates in BOTH 16:9 and 9:16
	if len(editor.SceneTemplateNames) != 8 {
		t.Fatalf("expected 8 scene templates, got %d", len(editor.SceneTemplateNames))
	}
	for _, name := range editor.SceneTemplateNames {
		raw, ok := editor.SceneTemplate(name)
		if !ok {
			t.Fatalf("missing SceneTemplate(%q)", name)
		}
		filled := strings.ReplaceAll(raw, "user-video.mp4", clipPath)
		filled = strings.ReplaceAll(filled, "user-photo.jpg", portraitPath)
		filled = strings.ReplaceAll(filled, "subs.srt", srtPath)

		res := openui.ParseAndEvaluate(filled, lib, openui.EvalOptions{})
		if len(res.Errors) != 0 {
			t.Fatalf("template %q eval errors: %+v", name, res.Errors)
		}
		for _, aspect := range []string{"16:9", "9:16"} {
			plan, err := BuildPlan(res, PlanOptions{Aspect: aspect, Offline: true})
			if err != nil {
				t.Fatalf("template %q BuildPlan(%s): %v", name, aspect, err)
			}
			img := RenderFrame(plan, plan.TotalDuration*0.5, fonts)
			if !hasNonUniformPixels(img.Pix) {
				t.Fatalf("template %q (%s) rendered blank frame", name, aspect)
			}
		}
	}

	// 2. Render combined P3+P4 Proof (MotionCards + Text presets + P3 Transitions with SFX + Portrait Photo + Landscape Video + BentoGrid)
	prog := `root = Video([s_hook, s_photo, s_video, s_cards1, s_cards2, s_bento], music, "16:9", 30, "#22d3ee", "#070912", "linear-dark", true)
music = Bgm("tech-pulse", 0.20, 0.2, 0.4)

s_hook = Scene([mesh, t_rise, t_stack], 2.2, "cut")
mesh = MeshBg(["#ff2d6e", "#6366f1", "#06b6d4"], 1.1, "#070912", 0.9)
t_rise = KineticText("Designing Ultra-Readable Motion Systems Across Every Screen Aspect Ratio", "top", "lg", "word-rise")
t_stack = KineticText("ENTER\nIDLE\nEXIT", "center", "xl", "kinetic-stack")

s_photo = Scene([photoBg, p_card, p_lt], 2.2, "whip-pan")
photoBg = Image("` + portraitPath + `", "cover", "", "center", "none", 0.0, 1.0, 1.10, 0, 0, 0)
p_card = MotionCard("quote", "Subject-safe smart framing with automatic contrast scrims.", "Maya Lin", "Subject-safe smart framing with automatic contrast scrims.", "Field Study 01", null, null, "top", "easeOutExpo")
p_lt = LowerThird("Maya Lin — Creative Director", "Portrait subject auto-framed near top", "bottom-left")

s_video = Scene([vidBg, v_title, v_caps], 2.2, "zoom-through")
vidBg = VideoClip("` + clipPath + `", 0.0, 2.2, 1.0, 0.35, "blur-fill", 0, "center")
v_title = KineticText("Full-Bleed User Video + SRT Captions", "top", "lg", "highlight-sweep")
v_caps = Captions("karaoke", "bottom", "sm", 6, null, "` + srtPath + `")

s_cards1 = Scene([mc_profile, mc_product], 2.2, "mask-wipe")
mc_profile = MotionCard("profile", "Arjun Mehta", "@arjun_builds", "Shipping deterministic Go motion pipelines with zero headless Chrome.", "142 Videos  •  60fps", "AM", null, "left", "snappy")
mc_product = MotionCard("product", "KINTAX Studio Engine", "Pure Go Binary", "OpenUI Lang 1.0 + StackBlur + -14 LUFS audio mastering.", "v0.0.3", null, "` + portraitPath + `", "right", "snappy")

s_cards2 = Scene([mc_social, mc_stat], 2.2, "blur-cut")
mc_social = MotionCard("social", "KINTAX Team", "@kintax_dev", "Just shipped smart focal crop, 16:9->9:16 auto-reflow, and 6 motion card archetypes in pure Go.", "4.8K likes  •  612 reposts", "KX", null, "left", "snappy")
mc_stat = MotionCard("stat", "-14.0 LUFS", "Broadcast Audio", "Two-pass linear loudness normalization with sidechain BGM ducking.", "±0.3 dB accuracy", null, null, "right", "overshoot")

s_bento = Scene([bento], 2.2, "match-cut")
bento = BentoGrid([b1, b2, b3, b4], 2, 18, 0.0, true)
b1 = MotionCard("title", "8 Scene Templates", "v0.0.3", "Hook, title, photo, stat, compare, quote, code, outro.", "16:9 + 9:16")
b2 = Odometer(99.4, "", "%", "Smart Crop Score", "center", 1)
b3 = BarChart(["Hook", "Stat", "Quote", "Code"], [88, 94, 92, 97], "Template Readiness")
b4 = BulletList(["Enter / Idle / Exit", "60-120ms Stagger", "5 Transitions + SFX"])`

	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("proof eval errors: %+v", res.Errors)
	}

	// Verify automatic transition SFX were generated for whip-pan, zoom-through, mask-wipe, blur-cut, match-cut
	plan169, err := BuildPlan(res, PlanOptions{Aspect: "16:9", Offline: true})
	if err != nil {
		t.Fatal(err)
	}
	wavPath, credits, cleanAudio, err := PrepareAudioAndCredits(plan169, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir)
	if err != nil {
		t.Fatalf("PrepareAudioAndCredits: %v", err)
	}
	defer cleanAudio()
	if wavPath == "" {
		t.Fatal("expected mixed WAV with BGM + automatic transition SFX")
	}
	sfxCount := 0
	for _, cr := range credits {
		if cr.Kind == "sfx" {
			sfxCount++
		}
	}
	if sfxCount < 5 {
		t.Fatalf("expected >= 5 automatic transition SFX credits, got %d", sfxCount)
	}

	for _, aspect := range []string{"16:9", "9:16"} {
		plan, err := BuildPlan(res, PlanOptions{Aspect: aspect, Offline: true})
		if err != nil {
			t.Fatal(err)
		}
		tag := strings.ReplaceAll(aspect, ":", "x")
		outDir := tmpDir
		if envDir := os.Getenv("KINTAX_PROOF_DIR"); envDir != "" {
			_ = os.MkdirAll(envDir, 0755)
			outDir = envDir
		}
		// 12 frames covering all 6 scenes AND every mid-transition frame!
		timestamps := []float64{
			0.80, // s_hook (word-rise + kinetic-stack)
			2.38, // mid-transition whip-pan
			3.20, // s_photo (portrait + quote + lower third)
			4.58, // mid-transition zoom-through
			5.40, // s_video (blur-fill + highlight-sweep + SRT)
			6.78, // mid-transition mask-wipe
			7.60, // s_cards1 (profile + product)
			8.98, // mid-transition blur-cut
			9.80, // s_cards2 (social + stat)
			11.18, // mid-transition match-cut
			12.00, // s_bento (BentoGrid)
			12.95, // exit settle
		}
		if err := renderTimestampsSheet(plan, timestamps, 4, filepath.Join(outDir, "proof_p3p4_"+tag+".png"), fonts); err != nil {
			t.Fatalf("renderTimestampsSheet(%s): %v", aspect, err)
		}
	}
}
