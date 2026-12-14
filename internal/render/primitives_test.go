package render

import (
	"bytes"
	"image/png"
	"os"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
)

func TestM2PrimitivesGroupAndDesignCanvas(t *testing.T) {
	prog := `root = Video([s1], null, "16:9", 30, "#ff2d6e", "#0a0c14", "linear-dark", false)
s1 = Scene([mesh, grid, orb, glass, frame, grp, path, star, poly, line1, div1, pill, bar, title], 3.0, "cut", "static", null, "overlay", 1280, 720, "fit")
mesh = MeshBg(["#ff2d6e", "#6366f1", "#06b6d4"], 1.2, "#090b12", 1.0)
grid = PatternRect("hairline_grid", 0, 0, 1280, 720, "#ffffff", 0.08, 48, 1)
grad = DefGrad("linear", ["#ff2d6e", "#f59e0b"], 45)
orb = Circle(640, 360, 170, null, null, 0, grad, 0.9)
glass = GlassRect(180, 140, 920, 440, 24, 18, "#101422", 0.38, 0.30, {prop: "scale", from: 0.9, to: 1.0, dur: 0.45, ease: "snappy"})
frame = Frame(160, 120, 960, 480, "corners", "#ff2d6e", 3, 28)
grp = Group([r1, e1], 240, 200, 0, 1.0, 0.9, "screen", 0.12)
r1 = Rect(0, 0, 80, 80, "#38bdf8", null, 0, 12, null, 0.8, 15, "normal", "snappy")
e1 = Ellipse(120, 40, 46, 26, "#a855f7", "#ffffff", 2, null, 0.85, -10)
path = Path("M 0 40 L 60 0 L 120 40 L 180 10", 240, 480, 1.2, null, "#22d3ee", 4, 1.0, 1.0, "normal", {prop: "trim", from: 0, to: 1, dur: 0.8, ease: "easeOutExpo"})
star = Star(1020, 210, 42, 18, 8, "#facc15", null, 0, 0, 90)
poly = Polygon(1020, 500, 34, 6, null, "#38bdf8", 3, 0, -45)
line1 = Line(240, 430, 1040, 430, "#ffffff", 1.5, "round", 0.35)
div1 = Divider(240, 445, 1040, 445, "dashed", "#ff2d6e", 2, 8)
pill = Pill("V0.1.0 COMPOSITOR", 640, 210, "#ff2d6e", "#ffffff", "mono", 14, 18, 7)
bar = Barcode(880, 480, 160, 44, "KINTAX-010", "#e2e8f0", true)
title = Text("EGAKU PRIMITIVES", 640, 320, "condensed", 86, "700", "#ffffff", 0.06, 1.05, "center", 0, 860, 1.0, [{prop: "dy", from: 36, to: 0, dur: 0.5, ease: "easeOutExpo"}, {prop: "op", from: 0, to: 1, dur: 0.35}])`

	lib := library.Compile()
	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("eval errors: %+v", res.Errors)
	}

	plan169, err := BuildPlan(res, PlanOptions{Offline: true})
	if err != nil {
		t.Fatalf("BuildPlan 16:9: %v", err)
	}
	plan916, err := BuildPlan(res, PlanOptions{Offline: true, Aspect: "9:16"})
	if err != nil {
		t.Fatalf("BuildPlan 9:16: %v", err)
	}

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	f0 := RenderFrame(plan169, 0.1, fonts)
	f1 := RenderFrame(plan169, 1.0, fonts)
	f916 := RenderFrame(plan916, 1.0, fonts)

	if !hasNonUniformPixels(f1.Pix) || !hasNonUniformPixels(f916.Pix) {
		t.Fatal("expected non-uniform pixels")
	}
	if bytes.Equal(f0.Pix, f1.Pix) {
		t.Fatal("expected keyframe animations and continuous spin/mesh drift to change pixels between 0.1s and 1.0s")
	}

	if out := os.Getenv("KINTAX_M2_QA_169"); out != "" {
		f, _ := os.Create(out)
		_ = png.Encode(f, f1)
		_ = f.Close()
	}
	if out := os.Getenv("KINTAX_M2_QA_916"); out != "" {
		f, _ := os.Create(out)
		_ = png.Encode(f, f916)
		_ = f.Close()
	}
}
