package render

import (
	"image/color"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

func resolveCompColor(c *openui.ComponentValue, def color.RGBA) color.RGBA {
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			return parsed
		}
	}
	return def
}

func drawMaskText(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	tier := strProp(c.Props, "size", "xl")
	delay := numProp(c.Props, "delay", 0.0)
	dir := strings.ToLower(strProp(c.Props, "direction", "up"))
	col := resolveCompColor(c, plan.Palette.Text)

	ft := lc.FitTextByID(text, plan.Palette.DisplayFont, "700", lc.FontSizePixels(tier), 18*lc.Scale, item.Box.W*0.94, item.Box.H)
	cx, cy := item.Box.Center()
	startY := cy - ft.TotalH/2 + ft.FontSize*0.85

	dc.Push()
	dc.SetFontFace(ft.Face)
	dc.SetColor(col)

	for i, line := range ft.Lines {
		ly := startY + float64(i)*ft.LineHeight
		clipTop := ly - ft.FontSize*0.95
		clipH := ft.LineHeight * 1.1
		p := motion.Ease("ease-out-expo", motion.Progress(localT, delay+float64(i)*0.08, 0.52))
		offsetY := (1.0 - p) * clipH
		if dir == "down" {
			offsetY = -offsetY
		}

		dc.Push()
		dc.DrawRectangle(item.Box.X, clipTop, item.Box.W, clipH)
		dc.Clip()
		dc.SetColor(ColorWithAlpha(col, motion.Clamp01(p*2.0)))
		dc.DrawStringAnchored(line, cx, ly+offsetY, 0.5, 0)
		dc.ResetClip()
		dc.Pop()
	}
	dc.Pop()
}

func drawCipherText(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	tier := strProp(c.Props, "size", "lg")
	delay := numProp(c.Props, "delay", 0.0)
	dur := numProp(c.Props, "duration", 0.9)
	if dur <= 0.1 {
		dur = 0.9
	}
	col := resolveCompColor(c, plan.Palette.Text)

	p := motion.Ease("ease-out", motion.Progress(localT, delay, dur))
	runes := []rune(text)
	n := len(runes)
	resolvedCount := int(math.Floor(p * float64(n)))
	const charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=-"
	tick := int(math.Floor(localT * 24))
	rng := motion.SeededRNG("cipher", text, string(rune(tick)))

	var sb strings.Builder
	for i, r := range runes {
		if r == ' ' || r == '\n' || i < resolvedCount {
			sb.WriteRune(r)
		} else if i <= resolvedCount+5 {
			sb.WriteByte(charset[rng.Intn(len(charset))])
		} else {
			sb.WriteRune(' ')
		}
	}

	ft := lc.FitTextByID(text, plan.Palette.MonoFont, "700", lc.FontSizePixels(tier), 16*lc.Scale, item.Box.W*0.94, item.Box.H)
	visLines := sliceWrappedLines(strings.Split(sb.String(), "\n"), len(runes))
	if len(ft.Lines) > 1 {
		visLines = sliceWrappedLines(ft.Lines, resolvedCount+5)
	}

	dc.Push()
	dc.SetFontFace(ft.Face)
	cx, cy := item.Box.Center()
	startY := cy - ft.TotalH/2 + ft.FontSize*0.85
	alpha := motion.Clamp01(p * 3.0)
	for i, ln := range visLines {
		if i == len(visLines)-1 && resolvedCount < n {
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		}
		dc.SetColor(ColorWithAlpha(col, alpha))
		dc.DrawStringAnchored(ln, cx, startY+float64(i)*ft.LineHeight, 0.5, 0)
	}
	dc.Pop()
}

func drawMarkerHighlight(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	tier := strProp(c.Props, "size", "xl")
	delay := numProp(c.Props, "delay", 0.0)
	col := resolveCompColor(c, plan.Palette.Text)

	targets := make(map[string]bool)
	switch hv := c.Props["highlight"].(type) {
	case string:
		for _, p := range strings.Fields(strings.ToLower(hv)) {
			targets[strings.Trim(p, ".,!?;:\"'")] = true
		}
	case []any:
		for _, el := range hv {
			for _, p := range strings.Fields(strings.ToLower(openui.ToString(el))) {
				targets[strings.Trim(p, ".,!?;:\"'")] = true
			}
		}
	}

	ft := lc.FitTextByID(text, plan.Palette.DisplayFont, "700", lc.FontSizePixels(tier), 18*lc.Scale, item.Box.W*0.92, item.Box.H)
	enterP := motion.Ease("ease-out", motion.Progress(localT, delay, 0.40))
	sweepP := motion.Ease("ease-out-expo", motion.Progress(localT, delay+0.25, 0.55))

	dc.Push()
	dc.SetFontFace(ft.Face)
	cx, cy := item.Box.Center()
	startY := cy - ft.TotalH/2 + ft.FontSize*0.85
	spaceW := measureString(ft.Face, " ")

	for i, line := range ft.Lines {
		ly := startY + float64(i)*ft.LineHeight
		lineW := measureString(ft.Face, line)
		xCursor := cx - lineW/2
		words := strings.Fields(line)
		for wi, w := range words {
			ww := measureString(ft.Face, w)
			clean := strings.Trim(strings.ToLower(w), ".,!?;:\"'")
			if targets[clean] && sweepP > 0.01 {
				padX := 5 * lc.Scale
				barH := ft.FontSize * 0.44
				barW := (ww + padX*2) * sweepP
				dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.36*enterP))
				dc.DrawRoundedRectangle(xCursor-padX, ly-barH*0.65, barW, barH, 4*lc.Scale)
				dc.Fill()
			}
			dc.SetColor(ColorWithAlpha(col, enterP))
			dc.DrawString(w, xCursor, ly)
			xCursor += ww
			if wi < len(words)-1 {
				xCursor += spaceW
			}
		}
	}
	dc.Pop()
}

func drawWordMorph(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	before := strProp(c.Props, "before", "")
	after := strProp(c.Props, "after", "")
	tier := strProp(c.Props, "size", "xl")
	delay := numProp(c.Props, "delay", 0.0)
	swapAt := numProp(c.Props, "swapAt", 1.1)
	col := resolveCompColor(c, plan.Palette.Text)

	ftB := lc.FitTextByID(before, plan.Palette.DisplayFont, "700", lc.FontSizePixels(tier), 18*lc.Scale, item.Box.W*0.92, item.Box.H*0.5)
	ftA := lc.FitTextByID(after, plan.Palette.DisplayFont, "700", lc.FontSizePixels(tier), 18*lc.Scale, item.Box.W*0.92, item.Box.H*0.5)

	enterP := motion.Ease("ease-out", motion.Progress(localT, delay, 0.35))
	strikeP := motion.Ease("ease-out-expo", motion.Progress(localT, delay+math.Max(0.2, swapAt-0.45), 0.35))
	afterP := motion.Ease("overshoot", motion.Progress(localT, delay+swapAt, 0.5))

	cx, cy := item.Box.Center()
	dc.Push()
	// Before word + strikethrough (shifts upward smoothly when after enters)
	shiftY := -afterP * (ftB.FontSize*0.68 + 8*lc.Scale)
	beforeAlpha := enterP * (1.0 - 0.55*afterP)

	dc.SetFontFace(ftB.Face)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, beforeAlpha))
	if afterP < 0.05 {
		dc.SetColor(ColorWithAlpha(col, beforeAlpha))
	}
	dc.DrawStringAnchored(before, cx, cy+shiftY, 0.5, 0.35)
	if strikeP > 0.01 {
		bw := measureString(ftB.Face, before)
		sy := cy + shiftY - ftB.FontSize*0.04
		dc.SetColor(ColorWithAlpha(plan.Palette.Danger, enterP))
		dc.SetLineWidth(math.Max(3*lc.Scale, ftB.FontSize*0.07))
		dc.DrawLine(cx-bw/2, sy, cx-bw/2+bw*strikeP, sy)
		dc.Stroke()
	}

	if afterP > 0.01 {
		dc.SetFontFace(ftA.Face)
		scale := motion.Lerp(0.86, 1.0, afterP)
		ay := cy + ftA.FontSize*0.52
		dc.Push()
		dc.Translate(cx, ay)
		dc.Scale(scale, scale)
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, motion.Clamp01(afterP*1.6)))
		dc.DrawStringAnchored(after, 0, 0, 0.5, 0.35)
		dc.Pop()
	}
	dc.Pop()
}
