package render

import (
	"image"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

func extractChildrenSlice(raw any) []*openui.ComponentValue {
	var out []*openui.ComponentValue
	switch x := raw.(type) {
	case *openui.ComponentValue:
		if x != nil {
			out = append(out, x)
		}
	case []any:
		for _, it := range x {
			if c, ok := it.(*openui.ComponentValue); ok && c != nil {
				out = append(out, c)
			}
		}
	}
	return out
}

func renderTargetSubImage(w, h int, child *openui.ComponentValue, plan *VideoPlan, sc *ScenePlan, lc LayoutContext, localT float64) *image.RGBA {
	if w < 2 {
		w = 2
	}
	if h < 2 {
		h = 2
	}
	sub := gg.NewContext(w, h)
	subLC := NewLayoutContext(w, h, lc.Fonts)
	subLC.Scale = lc.Scale
	subLC.Safe = Rect{X: 12 * lc.Scale, Y: 12 * lc.Scale, W: float64(w) - 24*lc.Scale, H: float64(h) - 24*lc.Scale}
	sub.SetColor(plan.Palette.Bg)
	sub.Clear()
	if child != nil {
		pl := PlacedComponent{
			Comp:   child,
			Box:    Rect{X: 0, Y: 0, W: float64(w), H: float64(h)},
			Anchor: "center",
		}
		drawComponent(sub, subLC, plan, sc, pl, localT)
	}
	return sub.Image().(*image.RGBA)
}

func drawBentoGrid(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	cards := extractChildrenSlice(c.Props["cards"])
	if len(cards) == 0 {
		return
	}
	cols := int(numProp(c.Props, "columns", 2))
	if cols < 1 {
		cols = 2
	}
	if lc.H > lc.W*1.05 {
		if len(cards) <= 3 {
			cols = 1
		} else if cols > 2 {
			cols = 2
		}
	}
	if cols > len(cards) {
		cols = len(cards)
	}
	rows := (len(cards) + cols - 1) / cols
	gap := numProp(c.Props, "gap", 18) * lc.Scale
	delay := numProp(c.Props, "delay", 0.0)
	spotlight := boolProp(c.Props, "spotlight", true)

	// Fill available frame slot cleanly edge-to-edge within safe margins
	gridW := math.Max(120*lc.Scale, item.Box.W)
	gridH := math.Max(120*lc.Scale, item.Box.H)
	cx, cy := item.Box.Center()
	gx := cx - gridW/2
	gy := cy - gridH/2

	cellW := (gridW - gap*float64(cols-1)) / float64(cols)
	cellH := (gridH - gap*float64(rows-1)) / float64(rows)

	activeSpot := -1
	if spotlight {
		activeSpot = int(math.Floor(math.Max(0, localT-delay)/1.1)) % len(cards)
	}

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	for i, card := range cards {
		r := i / cols
		col := i % cols
		x := gx + float64(col)*(cellW+gap)
		y := gy + float64(r)*(cellH+gap)

		cp := motion.Ease("snappy", motion.Progress(localT, delay+float64(i)*0.09, 0.50))
		if cp <= 0.01 {
			continue
		}

		dc.Push()
		ccx, ccy := x+cellW/2, y+cellH/2
		scale := motion.Lerp(0.88, 1.0, cp)
		if i == activeSpot {
			scale *= 1.02
		}
		dc.Translate(ccx, ccy)
		dc.Scale(scale, scale)
		dc.Translate(-ccx, -ccy)

		DrawCardShadow(dc, x, y, cellW, cellH, 16*lc.Scale, alpha*cp, lc.Scale, plan.Palette.IsDark)
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha*cp))
		dc.DrawRoundedRectangle(x, y, cellW, cellH, 16*lc.Scale)
		dc.FillPreserve()
		if i == activeSpot {
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha*cp))
			dc.SetLineWidth(2.4 * lc.Scale)
		} else {
			dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha*cp))
			dc.SetLineWidth(1.4 * lc.Scale)
		}
		dc.Stroke()

		// Hard-clip inner component to stay strictly inside its Bento card
		padX := math.Min(16*lc.Scale, cellW*0.07)
		padY := math.Min(14*lc.Scale, cellH*0.07)
		dc.Push()
		dc.DrawRoundedRectangle(x+2*lc.Scale, y+2*lc.Scale, cellW-4*lc.Scale, cellH-4*lc.Scale, 14*lc.Scale)
		dc.Clip()
		inner := PlacedComponent{
			Comp:   card,
			Box:    Rect{X: x + padX, Y: y + padY, W: math.Max(20, cellW-2*padX), H: math.Max(20, cellH-2*padY)},
			Anchor: "center",
		}
		drawComponent(dc, lc, plan, sc, inner, math.Max(0, localT-float64(i)*0.08))
		dc.ResetClip()
		dc.Pop()
		dc.Pop()
	}
	dc.Pop()
}

func drawCodeDiff(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	before := strings.Split(strings.TrimRight(strProp(c.Props, "before", ""), "\n"), "\n")
	after := strings.Split(strings.TrimRight(strProp(c.Props, "after", ""), "\n"), "\n")
	title := strProp(c.Props, "title", "diff")
	delay := numProp(c.Props, "delay", 0.0)

	type diffLine struct {
		prefix string
		text   string
		kind   int // -1 removed, +1 added, 0 context
	}
	var lines []diffLine
	bSet := make(map[string]bool)
	aSet := make(map[string]bool)
	for _, s := range before {
		bSet[s] = true
	}
	for _, s := range after {
		aSet[s] = true
	}
	for _, s := range before {
		if !aSet[s] {
			lines = append(lines, diffLine{"-", s, -1})
		}
	}
	for _, s := range after {
		if bSet[s] {
			lines = append(lines, diffLine{" ", s, 0})
		} else {
			lines = append(lines, diffLine{"+", s, 1})
		}
	}
	if len(lines) == 0 {
		return
	}

	boxW := math.Min(item.Box.W, lc.Safe.W*0.88)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.82)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2
	headerH := 38 * lc.Scale

	fontSize := 18 * lc.Scale
	for fontSize > 11*lc.Scale {
		face := lc.Fonts.FaceByID(plan.Palette.MonoFont, "400", fontSize)
		maxW := 0.0
		for _, dl := range lines {
			if w := measureString(face, dl.prefix+" "+dl.text); w > maxW {
				maxW = w
			}
		}
		if maxW <= boxW-60*lc.Scale && float64(len(lines))*(fontSize*1.45)+headerH+24*lc.Scale <= boxH {
			break
		}
		fontSize *= 0.9
	}
	face := lc.Fonts.FaceByID(plan.Palette.MonoFont, "400", fontSize)
	lh := fontSize * 1.45

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, boxW, boxH, 14*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 14*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	drawWindowDots(dc, x+18*lc.Scale, y+headerH/2, 5*lc.Scale, alpha, plan.Palette.Border)
	tf := lc.Fonts.FaceByID(plan.Palette.MonoFont, "400", 14*lc.Scale)
	dc.SetFontFace(tf)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
	dc.DrawStringAnchored(title, cx, y+headerH/2, 0.5, 0.35)
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*alpha))
	dc.DrawLine(x, y+headerH, x+boxW, y+headerH)
	dc.Stroke()

	dc.SetFontFace(face)
	bodyY := y + headerH + 22*lc.Scale
	for i, dl := range lines {
		ly := bodyY + float64(i)*lh
		if ly+lh > y+boxH-8*lc.Scale {
			break
		}
		lp := motion.Ease("ease-out", motion.Progress(localT, delay+float64(i)*0.12, 0.35))
		if lp <= 0.01 {
			continue
		}
		if dl.kind == -1 {
			dc.SetColor(ColorWithAlpha(plan.Palette.Danger, 0.16*alpha*lp))
			dc.DrawRectangle(x+4*lc.Scale, ly-fontSize*0.88, boxW-8*lc.Scale, lh)
			dc.Fill()
			dc.SetColor(ColorWithAlpha(plan.Palette.Danger, alpha*lp))
		} else if dl.kind == 1 {
			dc.SetColor(ColorWithAlpha(plan.Palette.Success, 0.16*alpha*lp))
			dc.DrawRectangle(x+4*lc.Scale, ly-fontSize*0.88, boxW-8*lc.Scale, lh)
			dc.Fill()
			dc.SetColor(ColorWithAlpha(plan.Palette.Success, alpha*lp))
		} else {
			dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha*lp))
		}
		dc.DrawString(dl.prefix+"  "+dl.text, x+22*lc.Scale, ly)
	}
	dc.Pop()
}

func drawCompareSlider(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	delay := numProp(c.Props, "delay", 0.0)
	startSplit := numProp(c.Props, "startSplit", 0.18)
	endSplit := numProp(c.Props, "endSplit", 0.82)
	lblL := strProp(c.Props, "labelLeft", "Before")
	lblR := strProp(c.Props, "labelRight", "After")

	boxW := math.Min(item.Box.W, lc.Safe.W*0.88)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.78)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2

	var leftComp, rightComp *openui.ComponentValue
	if lcVal, ok := c.Props["left"].(*openui.ComponentValue); ok {
		leftComp = lcVal
	} else if s := strProp(c.Props, "left", ""); s != "" {
		leftComp = &openui.ComponentValue{Type: "Image", Props: map[string]any{"src": s, "fit": "cover"}}
	}
	if rcVal, ok := c.Props["right"].(*openui.ComponentValue); ok {
		rightComp = rcVal
	} else if s := strProp(c.Props, "right", ""); s != "" {
		rightComp = &openui.ComponentValue{Type: "Image", Props: map[string]any{"src": s, "fit": "cover"}}
	}

	leftImg := renderTargetSubImage(int(boxW), int(boxH), leftComp, plan, sc, lc, localT)
	rightImg := renderTargetSubImage(int(boxW), int(boxH), rightComp, plan, sc, lc, localT)

	// Smooth ping-pong scrub over scene
	p := motion.Progress(localT, delay+0.25, math.Max(1.4, sc.DurationSec-0.6))
	split := motion.Lerp(startSplit, endSplit, 0.5-0.5*math.Cos(math.Pi*motion.Clamp01(p)))
	splitX := x + boxW*split

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, boxW, boxH, 16*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)

	// Clip rounded container & draw Right full, then Left up to splitX
	dc.Push()
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.Clip()
	dc.DrawImage(rightImg, int(math.Round(x)), int(math.Round(y)))
	dc.ResetClip()
	dc.Pop()

	dc.Push()
	dc.DrawRectangle(x, y, splitX-x, boxH)
	dc.Clip()
	dc.DrawImage(leftImg, int(math.Round(x)), int(math.Round(y)))
	dc.ResetClip()
	dc.Pop()

	// Rounded border
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(2 * lc.Scale)
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.Stroke()

	// Vertical divider line + handle circle
	dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
	dc.SetLineWidth(3 * lc.Scale)
	dc.DrawLine(splitX, y, splitX, y+boxH)
	dc.Stroke()

	dc.SetColor(plan.Palette.Accent)
	dc.DrawCircle(splitX, cy, 16*lc.Scale)
	dc.Fill()
	dc.SetColor(plan.Palette.AccentFg)
	dc.DrawStringAnchored("< >", splitX, cy, 0.5, 0.35)

	bf := lc.Fonts.FaceByID(plan.Palette.BodyFont, "700", 14*lc.Scale)
	dc.SetFontFace(bf)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, 0.9*alpha))
	dc.DrawString(lblL, x+16*lc.Scale, y+26*lc.Scale)
	dc.DrawStringAnchored(lblR, x+boxW-16*lc.Scale, y+26*lc.Scale, 1.0, 0)
	dc.Pop()
}

func drawZoomLens(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	delay := numProp(c.Props, "delay", 0.15)
	zoom := numProp(c.Props, "zoom", 1.85)
	if zoom < 1.1 {
		zoom = 1.85
	}
	x0Frac := numProp(c.Props, "x", 0.35)
	y0Frac := numProp(c.Props, "y", 0.45)
	x1Frac := numProp(c.Props, "endX", 0.65)
	y1Frac := numProp(c.Props, "endY", 0.50)
	rad := numProp(c.Props, "radius", 88) * lc.Scale

	var targetComp *openui.ComponentValue
	targetBox := Rect{X: lc.Safe.X, Y: lc.Safe.Y, W: lc.Safe.W, H: lc.Safe.H}

	switch tv := c.Props["target"].(type) {
	case *openui.ComponentValue:
		targetComp = tv
	case string:
		placed := lc.LayoutSceneVisuals(sc.Visuals, sc.Layout)
		for _, pl := range placed {
			if pl.Comp != nil && pl.Comp.ID == tv {
				targetBox = pl.Box
				break
			}
		}
		if targetComp == nil && (strings.Contains(tv, ".") || strings.Contains(tv, "/")) {
			targetComp = &openui.ComponentValue{Type: "Image", Props: map[string]any{"src": tv, "fit": "contain"}}
		}
	}

	if targetComp != nil {
		pl := PlacedComponent{Comp: targetComp, Box: item.Box, Anchor: item.Anchor}
		drawComponent(dc, lc, plan, sc, pl, localT)
		targetBox = item.Box
	}

	p := motion.Ease("ease-in-out-quart", motion.Progress(localT, delay, math.Max(1.0, sc.DurationSec-0.4)))
	lx := targetBox.X + targetBox.W*motion.Lerp(x0Frac, x1Frac, p)
	ly := targetBox.Y + targetBox.H*motion.Lerp(y0Frac, y1Frac, p)

	var zoomSrc image.Image
	if targetComp != nil {
		zoomSrc = renderTargetSubImage(int(math.Max(100, targetBox.W)), int(math.Max(100, targetBox.H)), targetComp, plan, sc, lc, localT)
	} else if curImg, ok := dc.Image().(*image.RGBA); ok {
		zoomSrc = curImg
	}

	dc.Push()
	dc.SetColor(ColorWithAlpha(plan.Palette.Bg, 0.25))
	dc.DrawCircle(lx+3*lc.Scale, ly+5*lc.Scale, rad+4*lc.Scale)
	dc.Fill()

	if zoomSrc != nil {
		dc.Push()
		dc.DrawCircle(lx, ly, rad)
		dc.Clip()
		srcOffX, srcOffY := 0.0, 0.0
		if targetComp != nil {
			srcOffX, srcOffY = targetBox.X, targetBox.Y
		}
		relX := lx - srcOffX
		relY := ly - srcOffY
		dc.Translate(lx-relX*zoom, ly-relY*zoom)
		dc.Scale(zoom, zoom)
		dc.DrawImage(zoomSrc, 0, 0)
		dc.ResetClip()
		dc.Pop()
	}

	dc.SetColor(plan.Palette.Accent)
	dc.SetLineWidth(4.5 * lc.Scale)
	dc.DrawCircle(lx, ly, rad)
	dc.Stroke()
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, 0.7))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.DrawCircle(lx, ly, rad-3*lc.Scale)
	dc.Stroke()
	dc.Pop()
}

func drawDeviceFrame(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	device := strings.ToLower(strProp(c.Props, "device", "macbook-pro-14"))
	title := strProp(c.Props, "title", "")
	children := extractChildrenSlice(c.Props["children"])

	isPhone := strings.Contains(device, "iphone") || strings.Contains(device, "pixel") || strings.Contains(device, "nothing")
	var frameW, frameH, cornerR, bezel float64
	if isPhone {
		frameH = math.Min(item.Box.H*0.92, lc.Safe.H*0.86)
		frameW = math.Min(item.Box.W*0.92, frameH*0.49)
		cornerR = 34 * lc.Scale
		bezel = 12 * lc.Scale
	} else {
		frameW = math.Min(item.Box.W*0.94, lc.Safe.W*0.88)
		frameH = math.Min(item.Box.H*0.90, frameW*0.64)
		cornerR = 16 * lc.Scale
		bezel = 14 * lc.Scale
	}

	cx, cy := item.Box.Center()
	x := cx - frameW/2
	y := cy - frameH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, frameW, frameH, cornerR, alpha, lc.Scale, plan.Palette.IsDark)

	// Device outer chassis
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, frameW, frameH, cornerR)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(2.5 * lc.Scale)
	dc.Stroke()

	topChrome := bezel
	if device == "browser" || device == "terminal" {
		topChrome = 36 * lc.Scale
	}
	screen := Rect{
		X: x + bezel,
		Y: y + topChrome,
		W: frameW - bezel*2,
		H: frameH - topChrome - bezel,
	}
	if device == "macbook-pro-14" {
		screen.H -= 16 * lc.Scale
		// Bottom metallic base lip
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.DrawRoundedRectangle(x-18*lc.Scale, y+frameH-12*lc.Scale, frameW+36*lc.Scale, 12*lc.Scale, 6*lc.Scale)
		dc.Fill()
	}

	// Screen backdrop
	dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
	dc.DrawRoundedRectangle(screen.X, screen.Y, screen.W, screen.H, math.Max(8*lc.Scale, cornerR-8*lc.Scale))
	dc.Fill()

	if !isPhone && (device == "browser" || device == "terminal") {
		drawWindowDots(dc, x+22*lc.Scale, y+topChrome/2, 5*lc.Scale, alpha, plan.Palette.Border)
		if title != "" {
			tf := lc.Fonts.FaceByID(plan.Palette.MonoFont, "400", 13*lc.Scale)
			dc.SetFontFace(tf)
			dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
			dc.DrawStringAnchored(title, cx, y+topChrome/2, 0.5, 0.35)
		}
	} else if isPhone {
		// Dynamic island / camera dot
		pillW := 52 * lc.Scale
		pillH := 13 * lc.Scale
		if strings.Contains(device, "pixel") || strings.Contains(device, "nothing") {
			pillW = 12 * lc.Scale
		}
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.DrawRoundedRectangle(cx-pillW/2, y+18*lc.Scale, pillW, pillH, pillH/2)
		dc.Fill()
	}

	// Render nested UI/Image/VideoClip inside screen
	if len(children) > 0 {
		dc.Push()
		dc.DrawRoundedRectangle(screen.X, screen.Y, screen.W, screen.H, math.Max(6*lc.Scale, cornerR-10*lc.Scale))
		dc.Clip()
		slotH := screen.H / float64(len(children))
		for i, ch := range children {
			subBox := Rect{X: screen.X + 8*lc.Scale, Y: screen.Y + float64(i)*slotH + 8*lc.Scale, W: screen.W - 16*lc.Scale, H: slotH - 16*lc.Scale}
			drawComponent(dc, lc, plan, sc, PlacedComponent{Comp: ch, Box: subBox, Anchor: "center"}, localT)
		}
		dc.ResetClip()
		dc.Pop()
	}
	_ = assets.FontInterRegular
	dc.Pop()
}
