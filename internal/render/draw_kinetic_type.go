package render

import (
	"math"
	"strings"
	"unicode"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
	"golang.org/x/image/font"
)

func drawTextAnimator(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	if text == "" {
		return
	}

	mode := strings.ToLower(strProp(c.Props, "mode", "word"))
	if mode != "glyph" && mode != "line" {
		mode = "word"
	}
	stagger := numProp(c.Props, "stagger", 0.06)
	if stagger < 0 {
		stagger = 0
	}
	if stagger > 0.25 {
		stagger = 0.25
	}
	animPreset := strings.ToLower(strProp(c.Props, "anim", "rise"))
	fontStyle := strProp(c.Props, "font", "sans")
	weight := strProp(c.Props, "weight", "700")
	anchor := strings.ToLower(strProp(c.Props, "anchor", "center"))
	align := strings.ToLower(strProp(c.Props, "align", ""))
	if align == "" {
		switch {
		case strings.Contains(anchor, "right"):
			align = "right"
		case strings.Contains(anchor, "left"):
			align = "left"
		default:
			align = "center"
		}
	}

	col, hasCol := resolveColorProp(c.Props, "color", plan.Palette.Text)
	if !hasCol {
		col = plan.Palette.Text
	}
	trackingEm := numProp(c.Props, "tracking", 0.0)
	// Clamp negative tracking slightly below 0 per AGENTS.md punctuation rule when needed.
	if trackingEm < 0 && strings.ContainsAny(text, ".?!") {
		trackingEm = 0
	}
	delay := numProp(c.Props, "delay", item.DefaultDelay)
	unitDur := numProp(c.Props, "dur", 0.42)
	if unitDur <= 0.05 {
		unitDur = 0.42
	}
	baseScale := numProp(c.Props, "scale", 1.0)
	if baseScale <= 0 {
		baseScale = 1.0
	}
	baseOp := motion.Clamp01(numProp(c.Props, "op", 1.0))
	rotDeg := numProp(c.Props, "rot", 0.0)

	// Determine box and design-space overrides if explicit x/y passed.
	box := item.Box
	dt := resolveDesignTransform(plan, sc, lc)
	dtActive := sc != nil && sc.DesignW > 0
	dtScale := lc.Scale
	if dtActive {
		dtScale = dt.Scale
	}
	_, hasX := c.Props["x"]
	_, hasY := c.Props["y"]
	maxW := numProp(c.Props, "maxW", 0)
	var wrapW, boxH float64
	var posCX, posCY float64

	if hasX || hasY {
		px := numProp(c.Props, "x", 640)
		py := numProp(c.Props, "y", 360)
		if dtActive {
			posCX = dt.OffX + px*dt.Scale
			posCY = dt.OffY + py*dt.Scale
			if maxW > 0 {
				wrapW = maxW * dt.Scale
			} else {
				wrapW = lc.Safe.W
			}
		} else {
			posCX = px * lc.Scale
			posCY = py * lc.Scale
			if maxW > 0 {
				wrapW = maxW * lc.Scale
			} else {
				wrapW = lc.Safe.W
			}
		}
		boxH = lc.Safe.H * 0.72
	} else {
		posCX, posCY = box.Center()
		if maxW > 0 {
			wrapW = maxW * dtScale
		} else {
			wrapW = box.W
		}
		boxH = box.H
	}
	if wrapW < 80*lc.Scale {
		wrapW = lc.Safe.W
	}

	// Resolve font size: "auto" (edge-to-edge display fit), tier string, or numeric pt.
	sizeRaw := c.Props["size"]
	sizeStr := strings.ToLower(strings.TrimSpace(strProp(c.Props, "size", "")))
	faceFn := func(pt float64) font.Face {
		return lc.Fonts.FaceByStyle(fontStyle, weight, pt)
	}

	var fontSize float64
	var lines []string
	var lineH float64

	if sizeStr == "auto" {
		// Edge-to-edge display typography: maximize size cleanly within wrapW x boxH.
		fitted := lc.FitTextTracked(text, faceFn, 148*lc.Scale, 20*lc.Scale, wrapW, math.Max(boxH, 160*lc.Scale), trackingEm, 1.12)
		fontSize = fitted.FontSize
		lines = fitted.Lines
		lineH = fitted.LineHeight
	} else {
		switch sv := sizeRaw.(type) {
		case float64:
			if sv > 0 {
				fontSize = sv * dtScale
			}
		case int:
			if sv > 0 {
				fontSize = float64(sv) * dtScale
			}
		}
		if fontSize <= 0 {
			if sizeStr != "" {
				fontSize = lc.FontSizePixels(sizeStr)
			} else {
				fontSize = lc.FontSizePixels("xl")
			}
		}
		// Keep wrapping line count locked using invariant fontSize + tracking.
		face0 := faceFn(fontSize)
		trackPx0 := trackingEm * fontSize
		lines0 := wrapLinesTracked(text, face0, wrapW, trackPx0)
		// Only downscale if multiline overflowed boxH, but keep invariant across every t.
		if len(lines0) > 1 && float64(len(lines0))*fontSize*1.18 > boxH*1.15 && !hasY {
			fitted := lc.FitTextTracked(text, faceFn, fontSize, 16*lc.Scale, wrapW, boxH*1.15, trackingEm, 1.18)
			fontSize = fitted.FontSize
			lines = fitted.Lines
			lineH = fitted.LineHeight
		} else {
			lines = lines0
			lineH = fontSize * 1.18
		}
	}

	if len(lines) == 0 {
		return
	}

	face := faceFn(fontSize)
	trackingPx := trackingEm * fontSize
	totalH := float64(len(lines)) * lineH
	startBaselineY := posCY - totalH/2 + fontSize*0.85

	dc.Push()
	if rotDeg != 0 || baseScale != 1.0 {
		dc.Translate(posCX, posCY)
		if rotDeg != 0 {
			dc.Rotate(rotDeg * math.Pi / 180.0)
		}
		if baseScale != 1.0 {
			dc.Scale(baseScale, baseScale)
		}
		dc.Translate(-posCX, -posCY)
	}

	type animUnit struct {
		str    string
		x      float64
		y      float64
		w      float64
		lineW  float64
		lineLX float64
		idx    int
	}

	var units []animUnit
	unitIdx := 0

	for li, line := range lines {
		lineW := measureStringTracked(face, line, trackingPx)
		var lineLeft float64
		switch align {
		case "left":
			if hasX {
				lineLeft = posCX
			} else {
				lineLeft = box.X
			}
		case "right":
			if hasX {
				lineLeft = posCX - lineW
			} else {
				lineLeft = box.X + box.W - lineW
			}
		default:
			lineLeft = posCX - lineW/2
		}
		by := startBaselineY + float64(li)*lineH

		switch mode {
		case "line":
			units = append(units, animUnit{
				str:    line,
				x:      lineLeft,
				y:      by,
				w:      lineW,
				lineW:  lineW,
				lineLX: lineLeft,
				idx:    unitIdx,
			})
			unitIdx++

		case "glyph":
			runes := []rune(line)
			curX := lineLeft
			for ri, r := range runes {
				gs := string(r)
				gw := measureStringTracked(face, gs, trackingPx)
				if !unicode.IsSpace(r) {
					units = append(units, animUnit{
						str:    gs,
						x:      curX,
						y:      by,
						w:      gw,
						lineW:  lineW,
						lineLX: lineLeft,
						idx:    unitIdx,
					})
					unitIdx++
				}
				curX += gw
				if ri < len(runes)-1 {
					curX += trackingPx
				}
			}

		default: // "word"
			runes := []rune(line)
			i := 0
			for i < len(runes) {
				if unicode.IsSpace(runes[i]) {
					i++
					continue
				}
				j := i
				for j < len(runes) && !unicode.IsSpace(runes[j]) {
					j++
				}
				wordStr := string(runes[i:j])
				prefixStr := string(runes[:i])
				wordX := lineLeft
				if i > 0 {
					wordX += measureStringTracked(face, prefixStr, trackingPx) + trackingPx
				}
				wordW := measureStringTracked(face, wordStr, trackingPx)
				units = append(units, animUnit{
					str:    wordStr,
					x:      wordX,
					y:      by,
					w:      wordW,
					lineW:  lineW,
					lineLX: lineLeft,
					idx:    unitIdx,
				})
				unitIdx++
				i = j
			}
		}
	}

	for _, u := range units {
		tStart := delay + float64(u.idx)*stagger
		p := motion.Progress(localT, tStart, unitDur)
		if p <= 0.001 {
			continue
		}
		e := motion.Ease("easeOutExpo", p)
		alpha := motion.Clamp01(p * 2.4)
		dx, dy := 0.0, 0.0
		sx, sy := 1.0, 1.0
		uRot := 0.0

		switch animPreset {
		case "pop":
			oe := motion.Ease("overshoot", p)
			s := motion.Lerp(0.45, 1.0, oe)
			sx, sy = s, s
		case "drop":
			dy = motion.Lerp(-32*lc.Scale, 0, e)
		case "slide-left":
			dx = motion.Lerp(34*lc.Scale, 0, e)
		case "slide-right":
			dx = motion.Lerp(-34*lc.Scale, 0, e)
		case "mask-up":
			dy = motion.Lerp(fontSize*1.05, 0, e)
			alpha = 1.0
		case "fade":
			dy = motion.Lerp(10*lc.Scale, 0, e)
		case "flip":
			sy = math.Max(0.06, e)
			dy = motion.Lerp(14*lc.Scale, 0, e)
			uRot = motion.Lerp(-8.0, 0.0, e)
		default: // "rise"
			dy = motion.Lerp(26*lc.Scale, 0, e)
		}
		if p >= 0.99 {
			idlePhase := (localT - tStart) * 2.2 + float64(u.idx)*0.55
			dy += math.Sin(idlePhase) * 1.4 * lc.Scale
		}

		dc.Push()
		if animPreset == "mask-up" {
			padY := fontSize * 0.22
			dc.DrawRectangle(u.lineLX-12*lc.Scale, u.y-fontSize*0.95, u.lineW+24*lc.Scale, fontSize*1.18+padY)
			dc.Clip()
		}
		uxMid := u.x + u.w/2
		uyMid := u.y - fontSize*0.35
		if sx != 1.0 || sy != 1.0 || uRot != 0 {
			dc.Translate(uxMid, uyMid)
			if uRot != 0 {
				dc.Rotate(uRot * math.Pi / 180.0)
			}
			dc.Scale(sx, sy)
			dc.Translate(-uxMid, -uyMid)
		}
		dc.SetColor(ColorWithAlpha(col, baseOp*alpha))
		drawTrackedString(dc, face, u.str, u.x+dx, u.y+dy, trackingPx, lc.Scale)
		if animPreset == "mask-up" {
			dc.ResetClip()
		}
		dc.Pop()
	}

	dc.Pop()
}

func drawMarquee(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	var items []string
	if rawArr, ok := c.Props["items"].([]any); ok {
		for _, el := range rawArr {
			s := strings.TrimSpace(openui.ToString(el))
			if s != "" {
				items = append(items, s)
			}
		}
	} else if s := strProp(c.Props, "items", ""); s != "" {
		sepSplit := ","
		if strings.Contains(s, "|") {
			sepSplit = "|"
		}
		for _, part := range strings.Split(s, sepSplit) {
			part = strings.TrimSpace(part)
			if part != "" {
				items = append(items, part)
			}
		}
	}
	if len(items) == 0 {
		return
	}

	speed := numProp(c.Props, "speed", 110)
	if speed <= 0 {
		speed = 110
	}
	dir := strings.ToLower(strProp(c.Props, "direction", "left"))
	sep := strProp(c.Props, "separator", "   •   ")
	gapPx := numProp(c.Props, "gap", 24) * lc.Scale
	fontStyle := strProp(c.Props, "font", "condensed")
	fontPt := numProp(c.Props, "size", 22) * lc.Scale
	if fontPt < 14*lc.Scale {
		fontPt = 14 * lc.Scale
	}
	op := motion.Clamp01(numProp(c.Props, "op", 1.0))
	rotDeg := numProp(c.Props, "rot", 0.0)

	textCol, okCol := resolveColorProp(c.Props, "color", plan.Palette.Text)
	if !okCol {
		textCol = plan.Palette.Text
	}
	bgCol, hasBg := resolveColorProp(c.Props, "bg", plan.Palette.Surface)
	if !hasBg {
		bgCol = plan.Palette.Surface
	}

	bandH := math.Max(fontPt*2.05, 44*lc.Scale)
	bandY := item.Box.Y + item.Box.H/2 - bandH/2
	dt := resolveDesignTransform(plan, sc, lc)
	if _, hasY := c.Props["y"]; hasY {
		py := numProp(c.Props, "y", 640)
		if sc != nil && sc.DesignW > 0 {
			cy := dt.OffY + py*dt.Scale
			bandY = cy - bandH/2
		} else {
			bandY = py*lc.Scale - bandH/2
		}
	} else {
		anchor := strings.ToLower(strProp(c.Props, "anchor", "bottom"))
		if strings.Contains(anchor, "top") {
			bandY = lc.Safe.Y + 6*lc.Scale
		} else if anchor == "center" {
			bandY = lc.H/2 - bandH/2
		} else {
			bandY = lc.Safe.Y + lc.Safe.H - bandH - 8*lc.Scale
		}
	}

	face := lc.Fonts.FaceByStyle(fontStyle, "700", fontPt)
	trackingPx := 0.04 * fontPt
	unitText := strings.Join(items, sep) + sep
	stripW := measureStringTracked(face, unitText, trackingPx) + gapPx
	if stripW < 40 {
		return
	}

	shift := math.Mod(localT*speed*lc.Scale, stripW)
	startX := -shift
	if dir == "right" {
		startX = shift - stripW
	}

	dc.Push()
	if rotDeg != 0 {
		dc.Translate(lc.W/2, bandY+bandH/2)
		dc.Rotate(rotDeg * math.Pi / 180.0)
		dc.Translate(-lc.W/2, -(bandY + bandH/2))
	}

	bandX := -40.0 * lc.Scale
	bandW := lc.W + 80.0*lc.Scale

	dc.SetColor(ColorWithAlpha(bgCol, 0.88*op))
	dc.DrawRectangle(bandX, bandY, bandW, bandH)
	dc.Fill()

	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.75*op))
	dc.SetLineWidth(1.2 * lc.Scale)
	dc.DrawLine(bandX, bandY, bandX+bandW, bandY)
	dc.DrawLine(bandX, bandY+bandH, bandX+bandW, bandY+bandH)
	dc.Stroke()

	dc.DrawRectangle(bandX, bandY, bandW, bandH)
	dc.Clip()

	baselineY := bandY + bandH/2 + fontPt*0.34
	dc.SetColor(ColorWithAlpha(textCol, op))
	for x := startX; x < lc.W+stripW; x += stripW {
		drawTrackedString(dc, face, unitText, x, baselineY, trackingPx, lc.Scale)
	}
	dc.ResetClip()
	dc.Pop()
}
