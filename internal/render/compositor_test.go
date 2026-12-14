package render

import (
	"image"
	"image/color"
	"image/png"
	"os"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/fogleman/gg"
)

func TestM1CompositorAndTypography(t *testing.T) {
	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatalf("NewFontCache: %v", err)
	}
	defer fonts.Close()

	// 1. Oswald Condensed font resolution
	oswaldBold := fonts.FaceByStyle("condensed", "700", 72)
	oswaldReg := fonts.FaceByStyle("condensed", "400", 36)
	if oswaldBold == nil || oswaldReg == nil {
		t.Fatal("expected Oswald Bold and Regular faces")
	}

	// 2. Tracked measurement
	w0 := measureStringTracked(oswaldBold, "KINTAX", 0)
	wWide := measureStringTracked(oswaldBold, "KINTAX", 12)
	if wWide <= w0+50 {
		t.Fatalf("expected tracked width > untracked + 50, got w0=%.1f wWide=%.1f", w0, wWide)
	}

	// 3. Render a 1280x720 M1 QA composite: MeshBg + PatternRect + Gradient shape + GlassRect + Oswald tracked text
	w, h := 1280, 720
	dc := gg.NewContext(w, h)
	blobs := []color.RGBA{
		{255, 45, 110, 255},
		{56, 189, 248, 255},
		{139, 92, 246, 255},
	}
	DrawMeshBg(dc, w, h, color.RGBA{10, 12, 20, 255}, blobs, 1.0, 1.2)
	DrawPatternRect(dc, 0, 0, float64(w), float64(h), "hairline_grid", color.RGBA{255, 255, 255, 255}, 0.08, 48, 1, 0)

	// Gradient accent circle
	grad := DefGrad{
		Type:  "linear",
		Angle: 45,
		Stops: []GradientStop{
			{0.0, color.RGBA{255, 80, 120, 255}},
			{1.0, color.RGBA{99, 102, 241, 255}},
		},
	}
	dc.SetFillStyle(grad.BuildGGPattern(440, 140, 400, 400))
	dc.DrawCircle(640, 340, 200)
	dc.Fill()

	// Frosted GlassRect over the gradient circle + mesh
	DrawGlassRect(dc, 240, 210, 800, 300, 24, 18, color.RGBA{20, 24, 38, 255}, 0.35, 0.28, 1.0)

	// Tracked Oswald headline + Inter subtitle inside the glass card
	dc.SetColor(color.RGBA{255, 255, 255, 255})
	drawTrackedStringAnchored(dc, oswaldBold, "SHIBUYA PULSE", 640, 330, 0.5, 0.5, 6.0, 1.0)
	interReg := fonts.FaceByStyle("sans", "400", 24)
	dc.SetColor(color.RGBA{220, 226, 240, 255})
	drawTrackedStringAnchored(dc, interReg, "STACKBLUR GLASS + OSWALD CONDENSED + TRACKING", 640, 410, 0.5, 0.5, 3.0, 1.0)

	// Blend mode sanity check (screen)
	overlay := image.NewRGBA(image.Rect(0, 0, 200, 200))
	for i := 0; i < len(overlay.Pix); i += 4 {
		overlay.Pix[i] = 40
		overlay.Pix[i+1] = 120
		overlay.Pix[i+2] = 255
		overlay.Pix[i+3] = 180
	}
	dst := dc.Image().(*image.RGBA)
	CompositeRGBA(dst, overlay, image.Point{40, 40}, "screen", 0.5)

	if !hasNonUniformPixels(dst.Pix) {
		t.Fatal("expected non-uniform composite image")
	}

	if outPath := os.Getenv("KINTAX_M1_QA"); outPath != "" {
		f, err := os.Create(outPath)
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, dst)
		_ = f.Close()
	}
}
