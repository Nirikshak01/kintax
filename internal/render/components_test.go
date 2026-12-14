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
	"github.com/Nirikshak01/kintax/internal/openui"
)

func TestAll24ComponentsAndTransitions(t *testing.T) {
	cleanupRenderMemory(t)
	// Create a local test PNG image for Image component
	tmpDir := t.TempDir()
	imgPath := filepath.Join(tmpDir, "sample.png")
	sampleImg := image.NewRGBA(image.Rect(0, 0, 120, 80))
	for y := 0; y < 80; y++ {
		for x := 0; x < 120; x++ {
			sampleImg.SetRGBA(x, y, color.RGBA{uint8(x * 2), uint8(y * 3), 200, 255})
		}
	}
	f, err := os.Create(imgPath)
	if err != nil {
		t.Fatal(err)
	}
	_ = png.Encode(f, sampleImg)
	_ = f.Close()

	prog := `root = Video([s1, s2, s3, s4, s5, s6], null, "16:9", 30)
s1 = Scene([g, kt, tw, wh, cap, v1], 3.0, "fade", "zoom-in")
g = GridPulse("#ffffff", 0.08)
kt = KineticText("KINTAX Engine", "top", "xl", "spring-pop")
tw = TypewriterText("Deterministic 2D motion", "center", "md", 28, true)
wh = WordHighlight("Ship videos from one file", "videos", "bottom", "md")
cap = Captions("karaoke", "bottom", "sm", 5)
v1 = Voice("Ship videos from one file with deterministic captions.")

s2 = Scene([lt, bl, bs, ct, bg], 3.0, "wipe-left", "pan-left")
lt = LowerThird("Nirikshak01", "KINTAX v0.0.1", "bottom-left")
bl = BulletList(["Fast Go binary", "OpenUI 1.0", "Offline audio"], "left", "Features", 0.2)
bs = BigStat("60s", "from one .oui file", "top-right")
ct = Counter(0, 1280, "Frames rendered", "", "f", "bottom-right", 1.2)
bg = Badge("MIT", "accent", "top")

s3 = Scene([cb, term], 3.0, "slide-up", "shake")
cb = CodeBlock("root = Video([intro])\nintro = Scene([title])", "openui", "main.oui", [1], "left")
term = TerminalWindow(["kintax validate main.oui", "> OK main.oui", "kintax render main.oui"], "zsh", "$ ", "right")

s4 = Scene([bf, pm, card, chat, kc, cur], 3.0, "slide-left", "zoom-out")
bf = BrowserFrame("https://kintax.dev", "Preview", [bfTxt], "left")
bfTxt = KineticText("Browser", "center", "md")
pm = PhoneMockup([pmTxt], "Mobile", true, "right")
pmTxt = Badge("9:16", "accent", "center")
card = Card([chat], "Messages", "Live", "top")
chat = ChatBubble("Rendered in pure Go!", "Agent", "right", "A")
kc = Keycap("Cmd+K", "Quick render", "bottom")
cur = Cursor(["top-left", "center", "bottom-right"], [1.0, 2.0], "arrow", "Click")

s5 = Scene([bc, lc], 3.0, "wipe-right", "pan-right")
bc = BarChart(["Jan", "Feb", "Mar"], [12, 24, 42], "Throughput", "left")
lc = LineChart(["W1", "W2", "W3", "W4"], [10, 18, 15, 34], "Speedup", "right")

s6 = Scene([ic, em, im, ud], 2.5, "fade")
ic = Icon("lucide:zap", 64, "#3b82f6", "top-left")
em = Emoji("🚀", 64, "top-right")
im = Image("` + imgPath + `", "contain", "Generated frame", "center")
ud = UnderlineDraw("center", "#3b82f6", 5, "hand", "bottom")`

	lib := library.Compile()
	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("unexpected validation errors: %+v", res.Errors)
	}
	plan, err := BuildPlan(res, PlanOptions{})
	if err != nil {
		t.Fatalf("BuildPlan: %v", err)
	}

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	// Render multiple points across all 6 scenes + transitions and assert determinism & non-blank
	sampleTimes := []float64{1.5, 3.15, 4.5, 6.15, 7.5, 9.15, 10.5, 12.15, 13.5, 15.15, 16.5}
	for _, ts := range sampleTimes {
		f1 := RenderFrame(plan, ts, fonts)
		f2 := RenderFrame(plan, ts, fonts)
		if !bytes.Equal(f1.Pix, f2.Pix) {
			t.Fatalf("non-deterministic frame at t=%.2fs", ts)
		}
		if !hasNonUniformPixels(f1.Pix) {
			t.Fatalf("blank/uniform frame at t=%.2fs", ts)
		}
	}
}
