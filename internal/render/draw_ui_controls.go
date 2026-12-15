package render

import (
	"fmt"
	"image/color"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

func resolveAccentColor(c *openui.ComponentValue, plan *VideoPlan) color.RGBA {
	if c != nil {
		if col, ok := resolveColorProp(c.Props, "accent", plan.Palette.Accent); ok {
			return col
		}
		if col, ok := resolveColorProp(c.Props, "color", plan.Palette.Accent); ok {
			return col
		}
	}
	return plan.Palette.Accent
}

func resolveUIControlRect(lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, defW, defH float64) Rect {
	c := item.Comp
	dt := resolveDesignTransform(plan, sc, lc)
	dtActive := sc != nil && sc.DesignW > 0
	_, hasX := c.Props["x"]
	_, hasY := c.Props["y"]
	_, hasW := c.Props["w"]
	_, hasH := c.Props["h"]

	if !hasX && !hasY && !hasW && !hasH {
		r := item.Box
		if r.W <= 0 {
			r.W = defW * lc.Scale
		}
		if r.H <= 0 {
			r.H = defH * lc.Scale
		}
		return r
	}

	scale := lc.Scale
	if dtActive {
		scale = dt.Scale
	}
	w := numProp(c.Props, "w", defW) * scale
	h := numProp(c.Props, "h", defH) * scale
	if w <= 0 {
		w = item.Box.W
	}
	if h <= 0 {
		h = item.Box.H
	}
	x := item.Box.X
	if !hasX && item.Box.W > w {
		x = item.Box.X + (item.Box.W-w)/2
	}
	y := item.Box.Y
	if !hasY && item.Box.H > h {
		y = item.Box.Y + (item.Box.H-h)/2
	}
	if hasX {
		px := numProp(c.Props, "x", 0)
		if dtActive {
			x = dt.OffX + px*dt.Scale
		} else {
			x = px * lc.Scale
		}
	}
	if hasY {
		py := numProp(c.Props, "y", 0)
		if dtActive {
			y = dt.OffY + py*dt.Scale
		} else {
			y = py * lc.Scale
		}
	}
	return Rect{X: x, Y: y, W: w, H: h}
}

func drawSlider(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	box := resolveUIControlRect(lc, plan, sc, item, 400, 92)
	if box.H > 106*lc.Scale {
		cy := box.Y + box.H/2
		box.H = 98 * lc.Scale
		box.Y = cy - box.H/2
	}
	if boxes != nil && c.ID != "" {
		boxes[c.ID] = box
	}

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	p := motion.Progress(localT, delay, 0.45)
	if delay <= 0.01 && p < 0.25 {
		p = 0.25
	}
	e := motion.Ease("snappy", p)
	if p <= 0.001 {
		return
	}

	accent := resolveAccentColor(c, plan)
	label := strProp(c.Props, "label", "Value")
	val := numProp(c.Props, "value", 50)
	minV := numProp(c.Props, "min", 0)
	maxV := numProp(c.Props, "max", 100)
	if maxV <= minV {
		maxV = minV + 100
	}
	unit := strProp(c.Props, "unit", "")
	frac := motion.Clamp01((val - minV) / (maxV - minV))

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, box, "snappy", p, e)

	rad := 14 * lc.Scale
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.96*alpha))
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, rad)
	dc.Fill()

	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.95*alpha))
	dc.SetLineWidth(1.4 * lc.Scale)
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, rad)
	dc.Stroke()

	padX := 18 * lc.Scale
	labelFace := lc.Fonts.FaceByStyle("sans", "600", 16*lc.Scale)
	valFace := lc.Fonts.FaceByStyle("mono", "700", 16*lc.Scale)

	// Top row: label left, live value pill right
	topY := box.Y + 28*lc.Scale
	dc.SetFontFace(labelFace)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.DrawString(label, box.X+padX, topY)

	valStr := formatSliderVal(val, unit)
	pillW := math.Max(68*lc.Scale, measureStringTracked(valFace, valStr, 0)+22*lc.Scale)
	pillH := 26 * lc.Scale
	pillX := box.X + box.W - padX - pillW
	pillY := box.Y + 12*lc.Scale
	dc.SetColor(ColorWithAlpha(accent, 0.14*alpha))
	dc.DrawRoundedRectangle(pillX, pillY, pillW, pillH, 7*lc.Scale)
	dc.Fill()
	dc.SetColor(ColorWithAlpha(accent, 0.45*alpha))
	dc.SetLineWidth(1.0 * lc.Scale)
	dc.DrawRoundedRectangle(pillX, pillY, pillW, pillH, 7*lc.Scale)
	dc.Stroke()

	dc.SetFontFace(valFace)
	dc.SetColor(ColorWithAlpha(accent, alpha))
	dc.DrawStringAnchored(valStr, pillX+pillW/2, pillY+pillH/2, 0.5, 0.36)

	// Slider track + active fill + crisp thumb
	trackX := box.X + padX
	trackW := box.W - padX*2
	trackH := 8 * lc.Scale
	trackY := box.Y + box.H - 30*lc.Scale
	trackR := trackH / 2

	trackBg := plan.Palette.Muted
	dc.SetColor(ColorWithAlpha(trackBg, 0.24*alpha))
	dc.DrawRoundedRectangle(trackX, trackY, trackW, trackH, trackR)
	dc.Fill()

	fillW := math.Max(trackH, trackW*frac)
	dc.SetColor(ColorWithAlpha(accent, alpha))
	dc.DrawRoundedRectangle(trackX, trackY, fillW, trackH, trackR)
	dc.Fill()

	// Subtle ticks at 25/50/75%
	tickY := trackY + trackH + 5*lc.Scale
	for _, tf := range []float64{0.25, 0.5, 0.75} {
		tx := trackX + trackW*tf
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, 0.35*alpha))
		dc.SetLineWidth(1 * lc.Scale)
		dc.DrawLine(tx, tickY, tx, tickY+4*lc.Scale)
		dc.Stroke()
	}

	knobX := trackX + trackW*frac
	knobY := trackY + trackH/2
	knobR := 10.5 * lc.Scale
	haloPulse := 1.0 + 0.15*math.Sin(localT*3.2)

	// Outer accent halo
	dc.SetColor(ColorWithAlpha(accent, 0.22*alpha))
	dc.DrawCircle(knobX, knobY, knobR+4*lc.Scale*haloPulse)
	dc.Fill()

	// Crisp thumb body
	knobFill := color.RGBA{255, 255, 255, 255}
	dc.SetColor(ColorWithAlpha(knobFill, alpha))
	dc.DrawCircle(knobX, knobY, knobR)
	dc.Fill()
	dc.SetColor(ColorWithAlpha(accent, alpha))
	dc.SetLineWidth(2.6 * lc.Scale)
	dc.DrawCircle(knobX, knobY, knobR)
	dc.Stroke()

	dc.Pop()
}

func formatSliderVal(v float64, unit string) string {
	var numStr string
	if math.Abs(v-math.Round(v)) < 0.05 {
		numStr = fmt.Sprintf("%.0f", math.Round(v))
	} else {
		numStr = fmt.Sprintf("%.1f", v)
	}
	if unit != "" {
		return numStr + unit
	}
	return numStr
}

func drawToggle(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	box := resolveUIControlRect(lc, plan, sc, item, 360, 74)
	if box.H > 88*lc.Scale {
		cy := box.Y + box.H/2
		box.H = 78 * lc.Scale
		box.Y = cy - box.H/2
	}
	if boxes != nil && c.ID != "" {
		boxes[c.ID] = box
	}

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	p := motion.Progress(localT, delay, 0.42)
	e := motion.Ease("snappy", p)
	if p <= 0.001 {
		return
	}

	accent := resolveAccentColor(c, plan)
	label := strProp(c.Props, "label", "Enabled")
	subtitle := strProp(c.Props, "subtitle", "")
	checked := boolProp(c.Props, "checked", false)

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, box, "snappy", p, e)

	rad := 14 * lc.Scale
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.96*alpha))
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, rad)
	dc.Fill()

	borderCol := plan.Palette.Border
	if checked {
		borderCol = accent
	}
	dc.SetColor(ColorWithAlpha(borderCol, 0.85*alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, rad)
	dc.Stroke()

	padX := 18 * lc.Scale
	labelFace := lc.Fonts.FaceByStyle("sans", "700", 16.5*lc.Scale)
	subFace := lc.Fonts.FaceByStyle("sans", "400", 13*lc.Scale)

	cy := box.Y + box.H/2
	dc.SetFontFace(labelFace)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	if subtitle != "" {
		dc.DrawString(label, box.X+padX, cy-3*lc.Scale)
		dc.SetFontFace(subFace)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawString(subtitle, box.X+padX, cy+16*lc.Scale)
	} else {
		dc.DrawStringAnchored(label, box.X+padX, cy, 0.0, 0.36)
	}

	// Switch track
	swW := 54 * lc.Scale
	swH := 30 * lc.Scale
	swX := box.X + box.W - padX - swW
	swY := cy - swH/2
	if checked {
		dc.SetColor(ColorWithAlpha(accent, alpha))
	} else {
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, 0.28*alpha))
	}
	dc.DrawRoundedRectangle(swX, swY, swW, swH, swH/2)
	dc.Fill()

	if !checked {
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.9*alpha))
		dc.SetLineWidth(1.2 * lc.Scale)
		dc.DrawRoundedRectangle(swX, swY, swW, swH, swH/2)
		dc.Stroke()
	}

	knobR := 11 * lc.Scale
	knobX := swX + 4*lc.Scale + knobR
	if checked {
		knobX = swX + swW - 4*lc.Scale - knobR
	}
	dc.SetColor(ColorWithAlpha(color.RGBA{255, 255, 255, 255}, alpha))
	dc.DrawCircle(knobX, cy, knobR)
	dc.Fill()

	dc.Pop()
}

func drawCheckbox(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	box := resolveUIControlRect(lc, plan, sc, item, 350, 64)
	if box.H > 78*lc.Scale {
		cy := box.Y + box.H/2
		box.H = 68 * lc.Scale
		box.Y = cy - box.H/2
	}
	if boxes != nil && c.ID != "" {
		boxes[c.ID] = box
	}

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	p := motion.Progress(localT, delay, 0.40)
	e := motion.Ease("snappy", p)
	if p <= 0.001 {
		return
	}

	accent := resolveAccentColor(c, plan)
	label := strProp(c.Props, "label", "Option")
	subtitle := strProp(c.Props, "subtitle", "")
	checked := boolProp(c.Props, "checked", false)

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, box, "snappy", p, e)

	rad := 12 * lc.Scale
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.96*alpha))
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, rad)
	dc.Fill()

	borderCol := plan.Palette.Border
	if checked {
		borderCol = accent
	}
	dc.SetColor(ColorWithAlpha(borderCol, 0.85*alpha))
	dc.SetLineWidth(1.4 * lc.Scale)
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, rad)
	dc.Stroke()

	padX := 16 * lc.Scale
	cy := box.Y + box.H/2
	cbSize := 24 * lc.Scale
	cbX := box.X + padX
	cbY := cy - cbSize/2
	cbRad := 6.5 * lc.Scale

	if checked {
		dc.SetColor(ColorWithAlpha(accent, alpha))
		dc.DrawRoundedRectangle(cbX, cbY, cbSize, cbSize, cbRad)
		dc.Fill()

		// Crisp white checkmark
		dc.SetColor(ColorWithAlpha(color.RGBA{255, 255, 255, 255}, alpha))
		dc.SetLineWidth(2.6 * lc.Scale)
		dc.SetLineCapRound()
		dc.SetLineJoinRound()
		dc.MoveTo(cbX+cbSize*0.24, cbY+cbSize*0.52)
		dc.LineTo(cbX+cbSize*0.44, cbY+cbSize*0.72)
		dc.LineTo(cbX+cbSize*0.78, cbY+cbSize*0.30)
		dc.Stroke()
	} else {
		dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
		dc.DrawRoundedRectangle(cbX, cbY, cbSize, cbSize, cbRad)
		dc.Fill()
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, 0.75*alpha))
		dc.SetLineWidth(1.8 * lc.Scale)
		dc.DrawRoundedRectangle(cbX, cbY, cbSize, cbSize, cbRad)
		dc.Stroke()
	}

	textX := cbX + cbSize + 14*lc.Scale
	labelFace := lc.Fonts.FaceByStyle("sans", "600", 16*lc.Scale)
	dc.SetFontFace(labelFace)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	if subtitle != "" {
		dc.DrawString(label, textX, cy-2*lc.Scale)
		subFace := lc.Fonts.FaceByStyle("sans", "400", 12.5*lc.Scale)
		dc.SetFontFace(subFace)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawString(subtitle, textX, cy+15*lc.Scale)
	} else {
		dc.DrawStringAnchored(label, textX, cy, 0.0, 0.36)
	}

	dc.Pop()
}

func drawChipGroup(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	box := resolveUIControlRect(lc, plan, sc, item, 560, 56)
	if boxes != nil && c.ID != "" {
		boxes[c.ID] = box
	}

	var chips []string
	if rawArr, ok := c.Props["chips"].([]any); ok {
		for _, el := range rawArr {
			s := strings.TrimSpace(openui.ToString(el))
			if s != "" {
				chips = append(chips, s)
			}
		}
	}
	if len(chips) == 0 {
		return
	}

	activeMap := make(map[string]bool)
	activeIdx := -1
	if av, ok := c.Props["active"]; ok && av != nil {
		switch x := av.(type) {
		case string:
			activeMap[strings.ToLower(strings.TrimSpace(x))] = true
		case float64:
			activeIdx = int(math.Round(x))
		case int:
			activeIdx = x
		case []any:
			for _, el := range x {
				activeMap[strings.ToLower(strings.TrimSpace(openui.ToString(el)))] = true
			}
		}
	}

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	accent := resolveAccentColor(c, plan)
	face := lc.Fonts.FaceByStyle("sans", "600", 14.5*lc.Scale)
	padX := 16 * lc.Scale
	gapX := 10 * lc.Scale
	gapY := 10 * lc.Scale
	chipH := 34 * lc.Scale

	type chipPlacement struct {
		label  string
		x, y   float64
		w      float64
		active bool
		idx    int
	}
	var rows [][]chipPlacement
	var curRow []chipPlacement
	curW := 0.0

	for i, ch := range chips {
		tw := measureStringTracked(face, ch, 0.01*14.5*lc.Scale)
		cw := tw + padX*2
		if len(curRow) > 0 && curW+gapX+cw > box.W {
			rows = append(rows, curRow)
			curRow = nil
			curW = 0
		}
		isAct := (i == activeIdx) || activeMap[strings.ToLower(ch)]
		curRow = append(curRow, chipPlacement{
			label:  ch,
			w:      cw,
			active: isAct,
			idx:    i,
		})
		if curW > 0 {
			curW += gapX
		}
		curW += cw
	}
	if len(curRow) > 0 {
		rows = append(rows, curRow)
	}

	totalH := float64(len(rows))*chipH + float64(len(rows)-1)*gapY
	startY := box.Y + (box.H-totalH)/2

	dc.Push()
	for ri, row := range rows {
		rowW := 0.0
		for j, cp := range row {
			rowW += cp.w
			if j > 0 {
				rowW += gapX
			}
		}
		cx := box.X + (box.W-rowW)/2
		cy := startY + float64(ri)*(chipH+gapY)
		for _, cp := range row {
			p := motion.Progress(localT, delay+float64(cp.idx)*0.045, 0.36)
			if p > 0.001 {
				e := motion.Ease("overshoot", p)
				alpha := motion.Clamp01(p * 2.4)
				midX := cx + cp.w/2
				midY := cy + chipH/2
				scFactor := motion.Lerp(0.84, 1.0, e)

				dc.Push()
				dc.Translate(midX, midY)
				dc.Scale(scFactor, scFactor)
				dc.Translate(-midX, -midY)

				if cp.active {
					dc.SetColor(ColorWithAlpha(accent, alpha))
					dc.DrawRoundedRectangle(cx, cy, cp.w, chipH, chipH/2)
					dc.Fill()
					dc.SetFontFace(face)
					txtCol := plan.Palette.AccentFg
					if txtCol.A == 0 {
						txtCol = color.RGBA{255, 255, 255, 255}
					}
					dc.SetColor(ColorWithAlpha(txtCol, alpha))
					dc.DrawStringAnchored(cp.label, midX, midY, 0.5, 0.36)
				} else {
					dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.94*alpha))
					dc.DrawRoundedRectangle(cx, cy, cp.w, chipH, chipH/2)
					dc.Fill()
					dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.95*alpha))
					dc.SetLineWidth(1.3 * lc.Scale)
					dc.DrawRoundedRectangle(cx, cy, cp.w, chipH, chipH/2)
					dc.Stroke()
					dc.SetFontFace(face)
					dc.SetColor(ColorWithAlpha(plan.Palette.Text, 0.85*alpha))
					dc.DrawStringAnchored(cp.label, midX, midY, 0.5, 0.36)
				}
				dc.Pop()
			}
			cx += cp.w + gapX
		}
	}
	dc.Pop()
}

func drawPopover(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	title := strProp(c.Props, "title", "")
	body := strProp(c.Props, "body", "")
	badge := strProp(c.Props, "badge", "")
	targetID := strings.TrimSpace(strProp(c.Props, "target", ""))
	placement := strings.ToLower(strProp(c.Props, "placement", "auto"))

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	anim := strProp(c.Props, "anim", "spring-pop")
	p := motion.Progress(localT, delay, 0.45)
	if p <= 0.001 {
		return
	}
	e := motion.Ease(anim, p)

	accent := resolveAccentColor(c, plan)
	popW := numProp(c.Props, "w", 320) * lc.Scale
	if dt := resolveDesignTransform(plan, sc, lc); sc != nil && sc.DesignW > 0 {
		popW = numProp(c.Props, "w", 320) * dt.Scale
	}
	if _, hasW := c.Props["w"]; !hasW && item.Box.W > 0 && targetID == "" {
		popW = math.Min(item.Box.W, 380*lc.Scale)
	}

	titleFace := lc.Fonts.FaceByStyle("sans", "700", 16*lc.Scale)
	bodyFace := lc.Fonts.FaceByStyle("sans", "400", 14*lc.Scale)
	badgeFace := lc.Fonts.FaceByStyle("mono", "700", 11.5*lc.Scale)

	pad := 16 * lc.Scale
	bodyLines := wrapLines(body, bodyFace, popW-pad*2)
	extraBadge := 0.0
	if badge != "" {
		extraBadge = 24 * lc.Scale
	}
	popH := pad*2 + extraBadge + 24*lc.Scale + float64(len(bodyLines))*19*lc.Scale

	var box Rect
	var tipX, tipY float64
	hasTarget := false
	tailDir := "bottom"

	if targetID != "" {
		if tBox, ok := boxes[targetID]; ok {
			hasTarget = true
			gap := 14 * lc.Scale
			if placement == "auto" {
				if tBox.Y-popH-gap >= 24*lc.Scale {
					placement = "top"
				} else if tBox.Y+tBox.H+popH+gap <= lc.H-24*lc.Scale {
					placement = "bottom"
				} else if tBox.X+tBox.W+popW+gap <= lc.W-24*lc.Scale {
					placement = "right"
				} else {
					placement = "left"
				}
			}
			tcx, tcy := tBox.Center()
			switch placement {
			case "bottom":
				box = Rect{X: tcx - popW/2, Y: tBox.Y + tBox.H + gap, W: popW, H: popH}
				tipX, tipY = tcx, tBox.Y+tBox.H+3*lc.Scale
				tailDir = "top"
			case "left":
				box = Rect{X: tBox.X - popW - gap, Y: tcy - popH/2, W: popW, H: popH}
				tipX, tipY = tBox.X-3*lc.Scale, tcy
				tailDir = "right"
			case "right":
				box = Rect{X: tBox.X + tBox.W + gap, Y: tcy - popH/2, W: popW, H: popH}
				tipX, tipY = tBox.X+tBox.W+3*lc.Scale, tcy
				tailDir = "left"
			default: // "top"
				box = Rect{X: tcx - popW/2, Y: tBox.Y - popH - gap, W: popW, H: popH}
				tipX, tipY = tcx, tBox.Y-3*lc.Scale
				tailDir = "bottom"
			}
		}
	}
	if !hasTarget {
		box = resolveUIControlRect(lc, plan, sc, item, 320, popH/lc.Scale)
		box.W = popW
		box.H = popH
	}
	if boxes != nil && c.ID != "" {
		boxes[c.ID] = box
	}

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, box, anim, p, e)

	// Soft elevation shadow
	dc.SetColor(ColorWithAlpha(color.RGBA{0, 0, 0, 255}, 0.20*alpha))
	dc.DrawRoundedRectangle(box.X, box.Y+6*lc.Scale, box.W, box.H, 14*lc.Scale)
	dc.Fill()

	// Card background & crisp accent border
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.98*alpha))
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, 14*lc.Scale)
	dc.Fill()
	dc.SetColor(ColorWithAlpha(accent, 0.78*alpha))
	dc.SetLineWidth(1.6 * lc.Scale)
	dc.DrawRoundedRectangle(box.X, box.Y, box.W, box.H, 14*lc.Scale)
	dc.Stroke()

	// Directional pointer tail toward target box
	if hasTarget {
		ts := 8 * lc.Scale
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.98*alpha))
		switch tailDir {
		case "bottom":
			dc.MoveTo(tipX-ts, box.Y+box.H-1)
			dc.LineTo(tipX, tipY)
			dc.LineTo(tipX+ts, box.Y+box.H-1)
		case "top":
			dc.MoveTo(tipX-ts, box.Y+1)
			dc.LineTo(tipX, tipY)
			dc.LineTo(tipX+ts, box.Y+1)
		case "right":
			dc.MoveTo(box.X+box.W-1, tipY-ts)
			dc.LineTo(tipX, tipY)
			dc.LineTo(box.X+box.W-1, tipY+ts)
		case "left":
			dc.MoveTo(box.X+1, tipY-ts)
			dc.LineTo(tipX, tipY)
			dc.LineTo(box.X+1, tipY+ts)
		}
		dc.ClosePath()
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(accent, 0.78*alpha))
		dc.SetLineWidth(1.4 * lc.Scale)
		dc.Stroke()
	}

	curY := box.Y + pad
	if badge != "" {
		bw := measureStringTracked(badgeFace, badge, 0.04*11.5*lc.Scale) + 14*lc.Scale
		bh := 19 * lc.Scale
		dc.SetColor(ColorWithAlpha(accent, 0.16*alpha))
		dc.DrawRoundedRectangle(box.X+pad, curY, bw, bh, bh/2)
		dc.Fill()
		dc.SetFontFace(badgeFace)
		dc.SetColor(ColorWithAlpha(accent, alpha))
		dc.DrawStringAnchored(badge, box.X+pad+bw/2, curY+bh/2, 0.5, 0.36)
		curY += bh + 8*lc.Scale
	}

	dc.SetFontFace(titleFace)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.DrawString(title, box.X+pad, curY+14*lc.Scale)
	curY += 24 * lc.Scale

	dc.SetFontFace(bodyFace)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
	for _, bl := range bodyLines {
		dc.DrawString(bl, box.X+pad, curY+12*lc.Scale)
		curY += 19 * lc.Scale
	}

	dc.Pop()
}

type stackCardData struct {
	Title    string
	Subtitle string
	Tag      string
	Value    string
	Accent   color.RGBA
}

func parseCardStackItems(raw any, defAccent color.RGBA) []stackCardData {
	arr, ok := raw.([]any)
	if !ok {
		return nil
	}
	var out []stackCardData
	for _, el := range arr {
		switch x := el.(type) {
		case string:
			out = append(out, stackCardData{Title: x, Accent: defAccent})
		case map[string]any:
			ac := defAccent
			if hex := strProp(x, "accent", ""); hex != "" {
				if parsed, ok := ParseHexColor(hex); ok {
					ac = parsed
				}
			}
			out = append(out, stackCardData{
				Title:    strProp(x, "title", ""),
				Subtitle: strProp(x, "subtitle", ""),
				Tag:      strProp(x, "tag", ""),
				Value:    strProp(x, "value", ""),
				Accent:   ac,
			})
		}
	}
	return out
}

func drawCardStack(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	box := resolveUIControlRect(lc, plan, sc, item, 420, 230)
	if boxes != nil && c.ID != "" {
		boxes[c.ID] = box
	}

	cards := parseCardStackItems(c.Props["cards"], plan.Palette.Accent)
	if len(cards) == 0 {
		return
	}

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	p := motion.Progress(localT, delay, 0.5)
	if p <= 0.001 {
		return
	}
	e := motion.Ease("snappy", p)
	alpha := motion.Clamp01(p * 2.2)

	activeF := numProp(c.Props, "activeIndex", 0)
	n := len(cards)
	baseIdx := int(math.Floor(activeF))
	frac := activeF - float64(baseIdx)

	cardW := math.Min(box.W*0.94, 460*lc.Scale)
	cardH := math.Min(box.H*0.86, 220*lc.Scale)
	cx, cy := box.Center()

	// Draw up to 3 layers back-to-front cleanly.
	maxLayers := 3
	if n < maxLayers {
		maxLayers = n
	}

	dc.Push()
	for depth := maxLayers - 1; depth >= 0; depth-- {
		cardIdx := ((baseIdx + depth) % n + n) % n
		cd := cards[cardIdx]

		// Smooth interpolation toward forward depth (depth - frac).
		effDepth := math.Max(0, float64(depth)-frac)
		idleSway := math.Sin(localT*2.0 + float64(depth)*0.7)
		offsetY := effDepth*16*lc.Scale*e + idleSway*2.2*lc.Scale
		offsetX := effDepth * 10 * lc.Scale * e
		rotDeg := idleSway * 0.25
		if depth == 1 {
			rotDeg += motion.Lerp(3.2, 0, frac)
		} else if depth == 2 {
			rotDeg += motion.Lerp(-3.8, 3.2, frac)
		}
		scFactor := motion.Lerp(1.0, 0.90, effDepth/2.0)
		cardAlpha := alpha * motion.Lerp(1.0, 0.55, effDepth/2.0)

		dc.Push()
		dc.Translate(cx+offsetX, cy+offsetY)
		dc.Rotate(rotDeg * math.Pi / 180.0)
		dc.Scale(scFactor, scFactor)

		x := -cardW / 2
		y := -cardH / 2
		rad := 16 * lc.Scale

		// Drop shadow
		dc.SetColor(ColorWithAlpha(color.RGBA{0, 0, 0, 255}, 0.18*cardAlpha))
		dc.DrawRoundedRectangle(x, y+6*lc.Scale, cardW, cardH, rad)
		dc.Fill()

		surfCol := plan.Palette.Surface
		if depth > 0 {
			surfCol = plan.Palette.Bg
		}
		dc.SetColor(ColorWithAlpha(surfCol, 0.98*cardAlpha))
		dc.DrawRoundedRectangle(x, y, cardW, cardH, rad)
		dc.Fill()

		borderCol := plan.Palette.Border
		if depth == 0 {
			borderCol = cd.Accent
		}
		dc.SetColor(ColorWithAlpha(borderCol, 0.85*cardAlpha))
		dc.SetLineWidth(1.6 * lc.Scale)
		dc.DrawRoundedRectangle(x, y, cardW, cardH, rad)
		dc.Stroke()

		// Left accent stripe on front/active card
		dc.SetColor(ColorWithAlpha(cd.Accent, cardAlpha))
		dc.DrawRoundedRectangle(x+14*lc.Scale, y+18*lc.Scale, 4*lc.Scale, cardH-36*lc.Scale, 2*lc.Scale)
		dc.Fill()

		padL := 32 * lc.Scale
		curY := y + 26*lc.Scale
		if cd.Tag != "" {
			tagFace := lc.Fonts.FaceByStyle("mono", "700", 12*lc.Scale)
			tw := measureStringTracked(tagFace, cd.Tag, 0.04*12*lc.Scale) + 16*lc.Scale
			dc.SetColor(ColorWithAlpha(cd.Accent, 0.16*cardAlpha))
			dc.DrawRoundedRectangle(x+padL, curY, tw, 22*lc.Scale, 11*lc.Scale)
			dc.Fill()
			dc.SetFontFace(tagFace)
			dc.SetColor(ColorWithAlpha(cd.Accent, cardAlpha))
			dc.DrawStringAnchored(cd.Tag, x+padL+tw/2, curY+11*lc.Scale, 0.5, 0.36)
			curY += 32 * lc.Scale
		}

		if cd.Value != "" {
			valFace := lc.Fonts.FaceByStyle("condensed", "700", 38*lc.Scale)
			dc.SetFontFace(valFace)
			dc.SetColor(ColorWithAlpha(plan.Palette.Text, cardAlpha))
			dc.DrawString(cd.Value, x+padL, curY+30*lc.Scale)
			curY += 42 * lc.Scale
		}

		if cd.Title != "" {
			titleFace := lc.Fonts.FaceByStyle("sans", "700", 19*lc.Scale)
			dc.SetFontFace(titleFace)
			dc.SetColor(ColorWithAlpha(plan.Palette.Text, cardAlpha))
			dc.DrawString(cd.Title, x+padL, curY+16*lc.Scale)
			curY += 26 * lc.Scale
		}

		if cd.Subtitle != "" {
			subFace := lc.Fonts.FaceByStyle("sans", "400", 14*lc.Scale)
			dc.SetFontFace(subFace)
			dc.SetColor(ColorWithAlpha(plan.Palette.Muted, cardAlpha))
			lines := wrapLines(cd.Subtitle, subFace, cardW-padL-20*lc.Scale)
			for i, ln := range lines {
				if i >= 2 {
					break
				}
				dc.DrawString(ln, x+padL, curY+12*lc.Scale)
				curY += 18 * lc.Scale
			}
		}

		dc.Pop()
	}
	dc.Pop()
}

func drawConnector(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, boxes map[string]Rect) {
	c := item.Comp
	if boxes == nil {
		return
	}
	fromID := strings.TrimSpace(strProp(c.Props, "from", ""))
	toID := strings.TrimSpace(strProp(c.Props, "to", ""))
	fromBox, ok1 := boxes[fromID]
	toBox, ok2 := boxes[toID]
	if !ok1 || !ok2 {
		return
	}

	delay := numProp(c.Props, "delay", item.DefaultDelay)
	dur := numProp(c.Props, "dur", 0.65)
	if dur <= 0.05 {
		dur = 0.65
	}
	p := motion.Progress(localT, delay, dur)
	if p <= 0.001 {
		return
	}
	trim := motion.Ease("easeOutExpo", p)

	col := plan.Palette.Accent
	if parsed, ok := resolveColorProp(c.Props, "color", plan.Palette.Accent); ok {
		col = parsed
	}
	strokeW := numProp(c.Props, "strokeW", 2.6) * lc.Scale
	curveAmt := numProp(c.Props, "curve", 0.35)
	dashed := boolProp(c.Props, "dashed", false)
	showArrow := boolProp(c.Props, "arrow", true)
	label := strProp(c.Props, "label", "")

	fcx, fcy := fromBox.Center()
	tcx, tcy := toBox.Center()
	dxTotal := tcx - fcx
	dyTotal := tcy - fcy

	var p0x, p0y, p3x, p3y, c1x, c1y, c2x, c2y float64
	if math.Abs(dxTotal) >= math.Abs(dyTotal) {
		if dxTotal >= 0 {
			p0x, p0y = fromBox.X+fromBox.W+4*lc.Scale, fcy
			p3x, p3y = toBox.X-6*lc.Scale, tcy
		} else {
			p0x, p0y = fromBox.X-4*lc.Scale, fcy
			p3x, p3y = toBox.X+toBox.W+6*lc.Scale, tcy
		}
		dist := math.Max(40*lc.Scale, math.Abs(p3x-p0x))
		bend := dist * math.Max(0.25, math.Abs(curveAmt))
		dir := 1.0
		if p3x < p0x {
			dir = -1.0
		}
		c1x, c1y = p0x+dir*bend, p0y
		c2x, c2y = p3x-dir*bend, p3y
	} else {
		if dyTotal >= 0 {
			p0x, p0y = fcx, fromBox.Y+fromBox.H+4*lc.Scale
			p3x, p3y = tcx, toBox.Y-6*lc.Scale
		} else {
			p0x, p0y = fcx, fromBox.Y-4*lc.Scale
			p3x, p3y = tcx, toBox.Y+toBox.H+6*lc.Scale
		}
		dist := math.Max(40*lc.Scale, math.Abs(p3y-p0y))
		bend := dist * math.Max(0.25, math.Abs(curveAmt))
		dir := 1.0
		if p3y < p0y {
			dir = -1.0
		}
		c1x, c1y = p0x, p0y+dir*bend
		c2x, c2y = p3x, p3y-dir*bend
	}

	evalBezier := func(t float64) (float64, float64) {
		u := 1.0 - t
		x := u*u*u*p0x + 3*u*u*t*c1x + 3*u*t*t*c2x + t*t*t*p3x
		y := u*u*u*p0y + 3*u*u*t*c1y + 3*u*t*t*c2y + t*t*t*p3y
		return x, y
	}

	const steps = 48
	maxStep := int(math.Ceil(float64(steps) * trim))
	if maxStep < 1 {
		maxStep = 1
	}

	dc.Push()
	dc.SetColor(ColorWithAlpha(col, motion.Clamp01(p*2.5)))
	dc.SetLineWidth(strokeW)
	dc.SetLineCapRound()
	if dashed {
		dc.SetDash(8*lc.Scale, 6*lc.Scale)
	}

	var prevX, prevY float64
	var tipX, tipY float64
	for i := 0; i <= maxStep; i++ {
		t := float64(i) / float64(steps)
		if t > trim {
			t = trim
		}
		x, y := evalBezier(t)
		if i == 0 {
			dc.MoveTo(x, y)
		} else {
			dc.LineTo(x, y)
		}
		if i < maxStep {
			prevX, prevY = x, y
		}
		tipX, tipY = x, y
	}
	dc.Stroke()
	if dashed {
		dc.SetDash()
	}

	// Start anchor dot
	dc.SetColor(ColorWithAlpha(col, motion.Clamp01(p*3)))
	dc.DrawCircle(p0x, p0y, strokeW*1.6)
	dc.Fill()

	// Oriented arrowhead at animated tip
	if showArrow && trim > 0.08 {
		angle := math.Atan2(tipY-prevY, tipX-prevX)
		arrLen := math.Max(10*lc.Scale, strokeW*4.0)
		arrW := arrLen * 0.62
		dc.Push()
		dc.Translate(tipX, tipY)
		dc.Rotate(angle)
		dc.MoveTo(3*lc.Scale, 0)
		dc.LineTo(-arrLen, -arrW)
		dc.LineTo(-arrLen*0.72, 0)
		dc.LineTo(-arrLen, arrW)
		dc.ClosePath()
		dc.SetColor(ColorWithAlpha(col, motion.Clamp01(p*2.8)))
		dc.Fill()
		dc.Pop()
	}

	// Optional midpoint pill label
	if label != "" && trim > 0.45 {
		lAlpha := motion.Clamp01((trim - 0.45) / 0.35)
		mx, my := evalBezier(0.5)
		lFace := lc.Fonts.FaceByStyle("mono", "700", 12.5*lc.Scale)
		lw := measureStringTracked(lFace, label, 0.03*12.5*lc.Scale) + 18*lc.Scale
		lh := 24 * lc.Scale
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.96*lAlpha))
		dc.DrawRoundedRectangle(mx-lw/2, my-lh/2, lw, lh, lh/2)
		dc.Fill()
		dc.SetColor(ColorWithAlpha(col, 0.78*lAlpha))
		dc.SetLineWidth(1.2 * lc.Scale)
		dc.DrawRoundedRectangle(mx-lw/2, my-lh/2, lw, lh, lh/2)
		dc.Stroke()
		dc.SetFontFace(lFace)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, lAlpha))
		dc.DrawStringAnchored(label, mx, my, 0.5, 0.36)
	}

	dc.Pop()
}
