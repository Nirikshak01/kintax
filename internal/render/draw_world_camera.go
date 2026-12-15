package render

import (
	"image/color"
	"math"
	"sort"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

type worldCamKeyframe struct {
	At   float64
	X    float64
	Y    float64
	Zoom float64
	Ease string
}

func parseWorldCamKeyframes(raw any, worldW, worldH float64) []worldCamKeyframe {
	arr, ok := raw.([]any)
	if !ok || len(arr) == 0 {
		return []worldCamKeyframe{{At: 0, X: worldW / 2, Y: worldH / 2, Zoom: 1.0, Ease: "cinematic"}}
	}
	var out []worldCamKeyframe
	for _, el := range arr {
		m, ok := el.(map[string]any)
		if !ok {
			continue
		}
		kf := worldCamKeyframe{
			At:   numProp(m, "at", 0),
			X:    numProp(m, "x", worldW/2),
			Y:    numProp(m, "y", worldH/2),
			Zoom: numProp(m, "zoom", 1.0),
			Ease: strProp(m, "ease", "cinematic"),
		}
		if kf.Zoom <= 0.05 {
			kf.Zoom = 1.0
		}
		out = append(out, kf)
	}
	if len(out) == 0 {
		return []worldCamKeyframe{{At: 0, X: worldW / 2, Y: worldH / 2, Zoom: 1.0, Ease: "cinematic"}}
	}
	sort.SliceStable(out, func(i, j int) bool {
		return out[i].At < out[j].At
	})
	return out
}

func evalWorldCamState(kfs []worldCamKeyframe, t float64) (x, y, zoom float64) {
	if len(kfs) == 0 {
		return 640, 360, 1.0
	}
	if len(kfs) == 1 || t <= kfs[0].At {
		return kfs[0].X, kfs[0].Y, kfs[0].Zoom
	}
	last := kfs[len(kfs)-1]
	if t >= last.At {
		return last.X, last.Y, last.Zoom
	}
	for i := 0; i < len(kfs)-1; i++ {
		k0, k1 := kfs[i], kfs[i+1]
		if t >= k0.At && t <= k1.At {
			span := k1.At - k0.At
			if span <= 1e-6 {
				return k1.X, k1.Y, k1.Zoom
			}
			p := motion.Clamp01((t - k0.At) / span)
			preset := k1.Ease
			if preset == "" {
				preset = "cinematic"
			}
			var e float64
			if preset == "linear" {
				e = p
			} else {
				e = motion.Ease(preset, p)
			}
			x = motion.Lerp(k0.X, k1.X, e)
			y = motion.Lerp(k0.Y, k1.Y, e)
			if k0.Zoom > 0 && k1.Zoom > 0 {
				zoom = k0.Zoom * math.Pow(k1.Zoom/k0.Zoom, e)
			} else {
				zoom = motion.Lerp(k0.Zoom, k1.Zoom, e)
			}
			return x, y, zoom
		}
	}
	return last.X, last.Y, last.Zoom
}

func defaultWorldChildSize(compType string) (float64, float64) {
	switch compType {
	case "Slider":
		return 400, 96
	case "Toggle":
		return 360, 76
	case "Checkbox":
		return 360, 68
	case "ChipGroup":
		return 460, 64
	case "Popover":
		return 320, 120
	case "CardStack":
		return 420, 230
	case "BigStat", "Odometer", "Counter":
		return 360, 175
	case "BarChart", "LineChart", "AreaChart", "DonutChart":
		return 480, 260
	case "SplitBar":
		return 480, 130
	case "CodeBlock", "CodeDiff", "TerminalWindow", "BrowserFrame":
		return 520, 270
	case "MotionCard", "Card":
		return 420, 210
	case "KineticText", "TextAnimator":
		return 560, 140
	default:
		return 420, 160
	}
}

func drawWorldCamera(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	worldW := numProp(c.Props, "worldW", 2400)
	worldH := numProp(c.Props, "worldH", 1350)
	kfs := parseWorldCamKeyframes(c.Props["keyframes"], worldW, worldH)
	camX, camY, zoom := evalWorldCamState(kfs, localT)

	dc.Push()

	// Optional world background tint
	if bgCol, ok := resolveColorProp(c.Props, "bg", plan.Palette.Bg); ok {
		dc.SetColor(bgCol)
		dc.DrawRectangle(0, 0, lc.W, lc.H)
		dc.Fill()
	}

	// Map world point (camX*lc.Scale, camY*lc.Scale) to viewport center (lc.W/2, lc.H/2)
	dc.Translate(lc.W/2, lc.H/2)
	dc.Scale(zoom, zoom)
	dc.Translate(-camX*lc.Scale, -camY*lc.Scale)

	// Optional crisp drafting grid across virtual canvas
	if boolProp(c.Props, "grid", true) {
		spacing := numProp(c.Props, "gridSpacing", 48)
		if spacing < 16 {
			spacing = 16
		}
		gridCol := plan.Palette.Border
		alpha := 0.35
		if parsed, ok := resolveColorProp(c.Props, "gridColor", gridCol); ok {
			gridCol = parsed
			alpha = 0.55
		}
		spPx := spacing * lc.Scale
		pad := 400.0 * lc.Scale
		wPx := worldW*lc.Scale + pad
		hPx := worldH*lc.Scale + pad
		dc.SetColor(ColorWithAlpha(gridCol, alpha))
		dc.SetLineWidth(1.0 * lc.Scale / math.Max(0.5, zoom))
		for gx := -pad; gx <= wPx; gx += spPx {
			dc.DrawLine(gx, -pad, gx, hPx)
		}
		for gy := -pad; gy <= hPx; gy += spPx {
			dc.DrawLine(-pad, gy, wPx, gy)
		}
		dc.Stroke()
	}

	childrenRaw, _ := c.Props["children"].([]any)
	worldSC := *sc
	worldSC.DesignW = 0
	worldSC.DesignH = 0

	worldBoxes := make(map[string]Rect, len(childrenRaw)*2)
	var overlayChildren []*openui.ComponentValue
	autoX := 120.0

	for idx, ch := range childrenRaw {
		cv, ok := ch.(*openui.ComponentValue)
		if !ok || cv == nil {
			continue
		}
		if cv.Type == "Connector" || cv.Type == "Popover" {
			overlayChildren = append(overlayChildren, cv)
			continue
		}
		delay := float64(idx) * 0.08
		if cv.Type == "Group" {
			drawWorldGroup(dc, lc, plan, &worldSC, cv, localT, delay, &autoX, worldBoxes)
			continue
		}
		drawWorldChild(dc, lc, plan, &worldSC, cv, localT, delay, 0, 0, &autoX, worldBoxes)
	}

	for _, ov := range overlayChildren {
		ovItem := PlacedComponent{
			Comp:         ov,
			Order:        99,
			DefaultDelay: 0.15,
			Box:          Rect{X: 0, Y: 0, W: 360 * lc.Scale, H: 140 * lc.Scale},
		}
		drawComponentWithBoxes(dc, lc, plan, &worldSC, ovItem, localT, worldBoxes)
	}

	dc.Pop()
}

func drawWorldGroup(dc *gg.Context, lc LayoutContext, plan *VideoPlan, worldSC *ScenePlan, grp *openui.ComponentValue, localT, baseDelay float64, autoX *float64, worldBoxes map[string]Rect) {
	gx := numProp(grp.Props, "x", *autoX) * lc.Scale
	gy := numProp(grp.Props, "y", 180) * lc.Scale
	if _, hasX := grp.Props["x"]; !hasX {
		*autoX += 520
	}
	rot := numProp(grp.Props, "rot", 0)
	scale := numProp(grp.Props, "scale", 1.0)
	if scale <= 0 {
		scale = 1.0
	}
	op := motion.Clamp01(numProp(grp.Props, "op", 1.0))
	stagger := numProp(grp.Props, "stagger", 0.06)

	st := evalPrimitiveAnim(grp.Props["anim"], localT, baseDelay)
	curX := gx + st.DX*lc.Scale
	curY := gy + st.DY*lc.Scale
	curRot := rot + st.Rot
	curScale := scale * st.Scale
	curOp := op * st.Op
	if curOp <= 0.005 {
		return
	}

	childrenRaw, _ := grp.Props["children"].([]any)
	localBoxes := make(map[string]Rect, len(childrenRaw))

	dc.Push()
	dc.Translate(curX, curY)
	if curRot != 0 {
		dc.Rotate(curRot * math.Pi / 180.0)
	}
	if curScale != 1.0 {
		dc.Scale(curScale, curScale)
	}

	subAutoX := 0.0
	subAutoY := 0.0
	for ci, ch := range childrenRaw {
		cv, ok := ch.(*openui.ComponentValue)
		if !ok || cv == nil {
			continue
		}
		cDelay := baseDelay + float64(ci)*stagger
		if isGraphicPrimitiveType(cv.Type) {
			wdt := resolveDesignTransform(plan, worldSC, lc)
			drawGraphicPrimitive(dc, lc, plan, worldSC, wdt, cv, localT, cDelay)
			bx := numProp(cv.Props, "x", numProp(cv.Props, "cx", 0)) * lc.Scale
			by := numProp(cv.Props, "y", numProp(cv.Props, "cy", 0)) * lc.Scale
			bw := numProp(cv.Props, "w", numProp(cv.Props, "r", 80)*2) * lc.Scale
			bh := numProp(cv.Props, "h", numProp(cv.Props, "r", 80)*2) * lc.Scale
			if cv.ID != "" {
				localBoxes[cv.ID] = Rect{X: bx, Y: by, W: bw, H: bh}
			}
			continue
		}
		_, hasX := cv.Props["x"]
		_, hasY := cv.Props["y"]
		defW, defH := defaultWorldChildSize(cv.Type)
		cw := numProp(cv.Props, "w", defW) * lc.Scale
		chPx := numProp(cv.Props, "h", defH) * lc.Scale
		cx := numProp(cv.Props, "x", subAutoX) * lc.Scale
		cy := numProp(cv.Props, "y", subAutoY) * lc.Scale
		if !hasX && !hasY {
			subAutoY += chPx + 18*lc.Scale
		}
		box := Rect{X: cx, Y: cy, W: cw, H: chPx}
		if cv.ID != "" {
			localBoxes[cv.ID] = box
		}
		item := PlacedComponent{
			Comp:         cv,
			Order:        ci,
			DefaultDelay: cDelay,
			Box:          box,
		}
		drawComponentWithBoxes(dc, lc, plan, worldSC, item, localT, localBoxes)
	}
	dc.Pop()

	// Transform child localBoxes into virtual world space for Connectors / Popovers.
	var union Rect
	hasUnion := false
	for id, lb := range localBoxes {
		wb := Rect{
			X: curX + lb.X*curScale,
			Y: curY + lb.Y*curScale,
			W: lb.W * curScale,
			H: lb.H * curScale,
		}
		worldBoxes[id] = wb
		if !hasUnion {
			union = wb
			hasUnion = true
		} else {
			minX := math.Min(union.X, wb.X)
			minY := math.Min(union.Y, wb.Y)
			maxX := math.Max(union.X+union.W, wb.X+wb.W)
			maxY := math.Max(union.Y+union.H, wb.Y+wb.H)
			union = Rect{X: minX, Y: minY, W: maxX - minX, H: maxY - minY}
		}
	}
	if grp.ID != "" {
		if !hasUnion {
			union = Rect{X: curX, Y: curY, W: 380 * lc.Scale, H: 120 * lc.Scale}
		}
		worldBoxes[grp.ID] = union
	}
}

func drawWorldChild(dc *gg.Context, lc LayoutContext, plan *VideoPlan, worldSC *ScenePlan, cv *openui.ComponentValue, localT, delay, ox, oy float64, autoX *float64, worldBoxes map[string]Rect) {
	if isGraphicPrimitiveType(cv.Type) {
		wdt := resolveDesignTransform(plan, worldSC, lc)
		drawGraphicPrimitive(dc, lc, plan, worldSC, wdt, cv, localT, delay)
		return
	}
	defW, defH := defaultWorldChildSize(cv.Type)
	cw := numProp(cv.Props, "w", defW) * lc.Scale
	chPx := numProp(cv.Props, "h", defH) * lc.Scale
	_, hasX := cv.Props["x"]
	xVal := numProp(cv.Props, "x", *autoX)
	if !hasX {
		*autoX += defW + 100
	}
	yVal := numProp(cv.Props, "y", 220)
	box := Rect{X: ox + xVal*lc.Scale, Y: oy + yVal*lc.Scale, W: cw, H: chPx}
	if cv.ID != "" {
		worldBoxes[cv.ID] = box
	}
	item := PlacedComponent{
		Comp:         cv,
		Order:        0,
		DefaultDelay: delay,
		Box:          box,
	}
	drawComponentWithBoxes(dc, lc, plan, worldSC, item, localT, worldBoxes)
}

func ColorWhite() color.RGBA {
	return color.RGBA{255, 255, 255, 255}
}
