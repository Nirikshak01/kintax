package render

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
)

func Test5DesignSystemThemesAndCurves(t *testing.T) {
	cleanupRenderMemory(t)
	curves := []string{"snappy", "bouncy", "smooth", "cinematic", "gentle", "easeOutExpo", "easeInOutQuart", "overshoot"}
	for _, c := range curves {
		if v0 := motion.Ease(c, 0); v0 < -0.01 || v0 > 0.01 {
			t.Fatalf("curve %s at 0 = %f", c, v0)
		}
		if v1 := motion.Ease(c, 1); v1 < 0.99 || v1 > 1.01 {
			t.Fatalf("curve %s at 1 = %f", c, v1)
		}
	}

	themes := []string{"linear-dark", "nothing-light", "anthropic-editorial", "swiss-bold", "terminal-mono"}
	seenBg := make(map[color.RGBA]string)
	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	lib := library.Compile()
	for _, th := range themes {
		prog := `root = Video([s1], null, "16:9", 30, null, null, "` + th + `", true)
s1 = Scene([bg, kt], 2.0)
bg = GridPulse(null, 0.08)
kt = KineticText("Theme: ` + th + `", "center", "xl", "snappy")`
		res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
		if len(res.Errors) != 0 {
			t.Fatalf("theme %s eval errors: %+v", th, res.Errors)
		}
		plan, err := BuildPlan(res, PlanOptions{Offline: true})
		if err != nil {
			t.Fatalf("theme %s plan: %v", th, err)
		}
		if prev, dup := seenBg[plan.Palette.Bg]; dup {
			t.Fatalf("theme %s shares bg with %s", th, prev)
		}
		seenBg[plan.Palette.Bg] = th

		img := RenderFrame(plan, 0.9, fonts)
		if !hasNonUniformPixels(img.Pix) {
			t.Fatalf("theme %s rendered uniform/blank frame", th)
		}
	}
}

func TestAll17ProComponentsAndMorphMatchCut(t *testing.T) {
	cleanupRenderMemory(t)
	tmpDir := t.TempDir()
	imgPath := filepath.Join(tmpDir, "preview.png")
	sampleImg := image.NewRGBA(image.Rect(0, 0, 160, 100))
	for y := 0; y < 100; y++ {
		for x := 0; x < 160; x++ {
			sampleImg.SetRGBA(x, y, color.RGBA{uint8(x), uint8(y * 2), 180, 255})
		}
	}
	f, err := os.Create(imgPath)
	if err != nil {
		t.Fatal(err)
	}
	_ = png.Encode(f, sampleImg)
	_ = f.Close()

	prog := `root = Video([s1, s2, s3, s4, s5], null, "16:9", 30, null, null, "linear-dark", true)

s1 = Scene([mt, ct, mh, wm], 3.0, "fade")
mt = MaskText("Studio Motion Graphics", "top", "xl", null, 0.0, "up")
ct = CipherText("ENGINE V0.0.2", "center", "md")
mh = MarkerHighlight("Deterministic frames in pure Go", "pure Go", "bottom-left", "md")
wm = WordMorph("Render farms", "One CLI binary", "bottom-right", "md", 0.9)

s2 = Scene([pd, ng, cf, ann], 3.0, "fade")
pd = PathDraw("M 10 80 Q 95 10 180 80 C 210 120 260 20 300 80", null, 5, "top-left")
ng = NodeGraph(["tok:Tokens", "attn:Attention", "mlp:FFN", "out:Next"], ["tok->attn:qkv", "attn->mlp", "mlp->out"], "Transformer Flow", "center")
cf = CameraFocus("ng", 1.25, 0.5, 2.2)
ann = Annotate("circle", "ng", null, "center", 0.4, "Core block")

s3 = Scene([odo, ac, dc, sb], 3.0, "slide-up")
odo = Odometer(1420, "", " tok/s", "Throughput", "top-left", 0, 0.1)
ac = AreaChart(["T1", "T2", "T3", "T4"], [12, 30, 28, 64], "Tokens/sec", "top-right")
dc = DonutChart(["Code", "Docs", "Audio"], [55, 25, 20], "Pipeline Mix", "100%", "bottom-left")
sb = SplitBar("KINTAX (.oui)", 210, "Remotion (JSX)", 1280, "Prompt Tokens", " tok", "bottom-right")

s4 = Scene([bg, cd], 3.0, "fade")
bg = BentoGrid([c1, c2, c3, c4], 2, 16, 0.0, true)
c1 = KineticText("Fast", "center", "lg", "snappy", null, 0, "none", "hero-morph")
c2 = Badge("48kHz", "accent", "center")
c3 = Keycap("Cmd+Enter", "Render", "center")
c4 = Counter(0, 60, "FPS", "", "fps", "center", 1.0)
cd = CodeDiff("fps = 24\ntheme = \"dark\"", "fps = 60\ntheme = \"linear-dark\"", "config.oui", "openui", "bottom")

s5 = Scene([morphed, cs, df, zl], 3.0, "fade")
morphed = KineticText("Fast", "top", "xl", "none", null, 0, "none", "hero-morph")
cs = CompareSlider("` + imgPath + `", "` + imgPath + `", "RAW", "GRADED", "left")
df = DeviceFrame("macbook-pro-14", [dfImg], "Studio Output", "right")
dfImg = Image("` + imgPath + `", "contain")
zl = ZoomLens("df", 1.6, 0.3, 0.4, 0.7, 0.55, 58, "right", 0.2)`

	lib := library.Compile()
	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("unexpected validation errors: %+v", res.Errors)
	}
	plan, err := BuildPlan(res, PlanOptions{Offline: true})
	if err != nil {
		t.Fatalf("BuildPlan: %v", err)
	}
	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	// Sample mid-scene + morph transition at t=12.15s
	for _, ts := range []float64{1.2, 4.5, 7.2, 10.5, 12.15, 13.8} {
		f1 := RenderFrame(plan, ts, fonts)
		f2 := RenderFrame(plan, ts, fonts)
		if !bytes.Equal(f1.Pix, f2.Pix) {
			t.Fatalf("non-deterministic frame at t=%.2fs", ts)
		}
		if !hasNonUniformPixels(f1.Pix) {
			t.Fatalf("blank frame at t=%.2fs", ts)
		}
	}
}
