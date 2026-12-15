package render

import (
	"fmt"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

func drawTypewriterText(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	tier := strProp(c.Props, "size", "lg")
	cps := numProp(c.Props, "cps", 24)
	if cps <= 0 {
		cps = 24
	}
	showCursor := boolProp(c.Props, "cursor", true)
	delay := numProp(c.Props, "delay", 0.0)
	col := plan.Palette.Text
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}

	ft := lc.FitText(text, assets.FontJetBrainsBold, lc.FontSizePixels(tier), 16*lc.Scale, item.Box.W*0.92, item.Box.H)
	runes := []rune(text)
	elapsed := math.Max(0, localT-delay)
	visibleCount := int(math.Floor(elapsed * cps))
	if visibleCount > len(runes) {
		visibleCount = len(runes)
	}

	// Re-wrap visible prefix using the same line break points as full text so lines don't jump.
	visLines := sliceWrappedLines(ft.Lines, visibleCount)

	dc.Push()
	dc.SetFontFace(ft.Face)
	dc.SetColor(col)
	cx, cy := item.Box.Center()
	startY := cy - ft.TotalH/2 + ft.FontSize*0.85

	for i, line := range visLines {
		ly := startY + float64(i)*ft.LineHeight
		dc.DrawStringAnchored(line, cx, ly, 0.5, 0)
		// Caret at end of last visible line
		if showCursor && i == len(visLines)-1 {
			blink := visibleCount < len(runes) || math.Mod(localT*2.2, 1.0) < 0.55
			if blink {
				lw := measureString(ft.Face, line)
				cw := math.Max(3*lc.Scale, ft.FontSize*0.12)
				ch := ft.FontSize * 0.92
				dc.SetColor(plan.Palette.Accent)
				dc.DrawRectangle(cx+lw/2+4*lc.Scale, ly-ch*0.78, cw, ch)
				dc.Fill()
				dc.SetColor(col)
			}
		}
	}
	dc.Pop()
}

func sliceWrappedLines(fullLines []string, count int) []string {
	if count <= 0 {
		return []string{""}
	}
	var out []string
	rem := count
	for _, ln := range fullLines {
		lr := []rune(ln)
		if rem >= len(lr) {
			out = append(out, ln)
			rem -= len(lr)
			// Account for space between wrapped words
			if rem > 0 {
				rem--
			}
			continue
		}
		out = append(out, string(lr[:rem]))
		rem = 0
		break
	}
	if len(out) == 0 {
		return []string{""}
	}
	return out
}

func drawWordHighlight(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	tier := strProp(c.Props, "size", "xl")
	delay := numProp(c.Props, "delay", 0.0)
	col := plan.Palette.Text
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}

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

	ft := lc.FitText(text, assets.FontInterBold, lc.FontSizePixels(tier), 18*lc.Scale, item.Box.W*0.92, item.Box.H)
	enterP := motion.Ease("ease-out", motion.Progress(localT, delay, 0.45))
	hiP := motion.Ease("ease-out", motion.Progress(localT, delay+0.2, 0.45))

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
			if targets[clean] && hiP > 0.01 {
				padX := 8 * lc.Scale
				padY := 4 * lc.Scale
				pillW := (ww + padX*2) * hiP
				dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.92*enterP))
				dc.DrawRoundedRectangle(xCursor-padX, ly-ft.FontSize*0.85-padY, pillW, ft.FontSize*1.08+padY*2, 8*lc.Scale)
				dc.Fill()
				dc.SetColor(ColorWithAlpha(plan.Palette.AccentFg, enterP))
			} else {
				dc.SetColor(ColorWithAlpha(col, enterP))
			}
			dc.DrawString(w, xCursor, ly)
			xCursor += ww
			if wi < len(words)-1 {
				xCursor += spaceW
			}
		}
	}
	dc.Pop()
}

func drawCaptions(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	if len(sc.CaptionCues) == 0 {
		return
	}
	style := strProp(c.Props, "style", "pill")
	tier := strProp(c.Props, "size", "sm")
	maxWords := int(numProp(c.Props, "maxWords", 6))
	if maxWords <= 0 {
		maxWords = 6
	}
	anchor := strProp(c.Props, "anchor", "bottom")
	if anchor == "auto" || anchor == "center" || anchor == "" {
		anchor = "bottom"
	}

	// Chunk cues into display windows of up to maxWords, avoiding 1-word trailing orphans.
	activeChunkStart := -1
	activeIdx := -1
	for i, cue := range sc.CaptionCues {
		if localT >= cue.StartSec && localT <= cue.EndSec+0.25 {
			activeIdx = i
			break
		}
	}
	if activeIdx < 0 {
		return
	}
	var chunkEnd int
	activeChunkStart, chunkEnd = computeCaptionChunkRange(len(sc.CaptionCues), activeIdx, maxWords)
	chunk := sc.CaptionCues[activeChunkStart:chunkEnd]
	words := make([]string, len(chunk))
	for i, w := range chunk {
		words[i] = w.Word
	}
	lineText := strings.Join(words, " ")

	fontSize := lc.FontSizePixels(tier)
	if strings.EqualFold(tier, "sm") || tier == "" {
		fontSize = 30 * lc.Scale
	} else if fontSize < 28*lc.Scale {
		fontSize = 28 * lc.Scale
	}
	ft := lc.FitText(lineText, assets.FontInterSemiBold, fontSize, 22*lc.Scale, lc.Safe.W*0.84, lc.H*0.24)
	cx, _, _, _ := lc.AnchorBox(anchor)
	cy := lc.H - lc.MarginY - math.Max(32*lc.Scale, ft.TotalH*0.5+14*lc.Scale)
	if strings.HasPrefix(anchor, "top") {
		cy = lc.MarginY + math.Max(38*lc.Scale, ft.TotalH*0.5+14*lc.Scale)
	}

	dc.Push()
	dc.SetFontFace(ft.Face)
	boxW := ft.TotalW + 44*lc.Scale
	boxH := ft.TotalH + 20*lc.Scale
	bx := cx - boxW/2
	by := cy - boxH/2

	if style != "minimal" {
		bgAlpha := 0.84
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, bgAlpha))
		dc.DrawRoundedRectangle(bx, by, boxW, boxH, 12*lc.Scale)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7))
		dc.SetLineWidth(1.2 * lc.Scale)
		dc.Stroke()
	}

	if style == "karaoke" || style == "pill" {
		spaceW := measureString(ft.Face, " ")
		startY := cy - ft.TotalH/2 + ft.FontSize*0.85
		wordCursor := 0
		for li, ln := range ft.Lines {
			lineWords := strings.Fields(ln)
			lw := measureString(ft.Face, ln)
			xCur := cx - lw/2
			ly := startY + float64(li)*ft.LineHeight
			for wi, wText := range lineWords {
				ww := measureString(ft.Face, wText)
				cueIdx := activeChunkStart + wordCursor
				wordCursor++
				isActive := cueIdx == activeIdx
				if isActive && cueIdx < len(sc.CaptionCues) {
					cue := sc.CaptionCues[cueIdx]
					dur := math.Max(0.08, cue.EndSec-cue.StartSec)
					pWord := motion.Clamp01((localT - cue.StartSec) / math.Min(0.12, dur))
					pop := motion.Lerp(0.94, 1.08, motion.Ease("overshoot", pWord))
					padX := 6 * lc.Scale * pop
					padY := 3 * lc.Scale * pop
					dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.92))
					dc.DrawRoundedRectangle(xCur-padX, ly-ft.FontSize*0.86-padY, ww+padX*2, ft.FontSize*1.16+padY*2, 7*lc.Scale)
					dc.Fill()
					dc.SetColor(plan.Palette.AccentFg)
				} else if cueIdx < activeIdx {
					dc.SetColor(plan.Palette.Text)
				} else {
					dc.SetColor(plan.Palette.Muted)
				}
				dc.DrawString(wText, xCur, ly)
				xCur += ww
				if wi < len(lineWords)-1 {
					xCur += spaceW
				}
			}
		}
	} else {
		dc.SetColor(plan.Palette.Text)
		startY := cy - ft.TotalH/2 + ft.FontSize*0.85
		for i, ln := range ft.Lines {
			dc.DrawStringAnchored(ln, cx, startY+float64(i)*ft.LineHeight, 0.5, 0)
		}
	}
	dc.Pop()
}

func drawLowerThird(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	title := strProp(c.Props, "title", "")
	subtitle := strProp(c.Props, "subtitle", "")
	delay := numProp(c.Props, "delay", 0.0)
	anim := strProp(c.Props, "animation", "slide-right")
	accent := plan.Palette.Accent
	if hex := strProp(c.Props, "accent", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			accent = parsed
		}
	}

	p := motion.Progress(localT, delay, 0.5)
	eased := motion.Ease(anim, p)
	alpha := motion.Clamp01(p * 2.5)

	maxTextW := lc.Safe.W*0.86 - 52*lc.Scale
	tFit := lc.FitText(title, assets.FontInterBold, 30*lc.Scale, 22*lc.Scale, maxTextW, lc.H*0.18)
	var sFit FittedText
	if subtitle != "" {
		sFit = lc.FitText(subtitle, assets.FontInterRegular, 22*lc.Scale, 18*lc.Scale, maxTextW, lc.H*0.12)
	}
	contentW := math.Max(tFit.TotalW, sFit.TotalW)
	plateW := math.Min(lc.Safe.W*0.92, contentW+56*lc.Scale)
	padY := 14 * lc.Scale
	plateH := tFit.TotalH + padY*2
	if subtitle != "" {
		plateH += 6*lc.Scale + sFit.TotalH
	}
	if plateH < 64*lc.Scale {
		plateH = 64 * lc.Scale
	}

	px := lc.MarginX
	py := lc.H - lc.MarginY - plateH
	lowAnc := strings.ToLower(item.Anchor)
	if strings.Contains(lowAnc, "top") {
		py = lc.MarginY
	}
	if strings.Contains(lowAnc, "right") {
		px = lc.W - lc.MarginX - plateW
	}
	slideX := motion.Lerp(-40*lc.Scale, 0, eased)

	dc.Push()
	dc.Translate(slideX, 0)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.94*alpha))
	dc.DrawRoundedRectangle(px, py, plateW, plateH, 10*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.2 * lc.Scale)
	dc.Stroke()

	// Accent bar on left edge
	barW := 5 * lc.Scale
	dc.SetColor(ColorWithAlpha(accent, alpha))
	dc.DrawRoundedRectangle(px+10*lc.Scale, py+10*lc.Scale, barW, plateH-20*lc.Scale, barW/2)
	dc.Fill()

	tx := px + 28*lc.Scale
	curY := py + padY + tFit.FontSize*0.84
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(tFit.Face)
	for i, ln := range tFit.Lines {
		dc.DrawString(ln, tx, curY+float64(i)*tFit.LineHeight)
	}
	if subtitle != "" {
		subY := py + padY + tFit.TotalH + 6*lc.Scale + sFit.FontSize*0.84
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(sFit.Face)
		for i, ln := range sFit.Lines {
			dc.DrawString(ln, tx, subY+float64(i)*sFit.LineHeight)
		}
	}
	dc.Pop()
}

func drawBulletList(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	rawItems, _ := c.Props["items"].([]any)
	title := strProp(c.Props, "title", "")
	stagger := numProp(c.Props, "stagger", 0.09)
	delay := numProp(c.Props, "delay", 0.0)
	anim := strProp(c.Props, "animation", "slide-up")

	boxW := math.Min(item.Box.W, lc.Safe.W*0.92)
	cx, cy := item.Box.Center()
	startX := cx - boxW/2

	titleFace := lc.Fonts.Face(assets.FontInterBold, 30*lc.Scale)
	itemSize := 25 * lc.Scale
	if len(rawItems) > 5 || item.Box.W < 420*lc.Scale {
		itemSize = 20 * lc.Scale
	}
	dotR := math.Max(7*lc.Scale, itemSize*0.38)
	textXOff := dotR*2 + 14*lc.Scale
	availTextW := math.Max(60*lc.Scale, boxW-textXOff)

	// Fit font size so all bullet items fit within item.Box.W and item.Box.H without clipping
	type bulletLines struct {
		lines []string
	}
	var itemFace = lc.Fonts.Face(assets.FontInterRegular, itemSize)
	var wrapped []bulletLines
	var rowH, totalH float64
	for step := 0; step < 8; step++ {
		itemFace = lc.Fonts.Face(assets.FontInterRegular, itemSize)
		lh := itemSize * 1.32
		wrapped = make([]bulletLines, len(rawItems))
		totalH = 0
		if title != "" {
			totalH += 44 * lc.Scale
		}
		for i, raw := range rawItems {
			txt := openui.ToString(raw)
			lns := wrapLines(txt, itemFace, availTextW)
			wrapped[i] = bulletLines{lines: lns}
			totalH += math.Max(itemSize*1.6, float64(len(lns))*lh+8*lc.Scale)
		}
		if totalH <= item.Box.H || itemSize <= 16*lc.Scale {
			rowH = lh
			break
		}
		itemSize = math.Max(16*lc.Scale, itemSize*0.88)
	}
	y := cy - totalH/2

	dc.Push()
	if title != "" {
		tp := motion.Ease("ease-out", motion.Progress(localT, delay, 0.35))
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, tp))
		dc.SetFontFace(titleFace)
		dc.DrawString(title, startX, y+28*lc.Scale)
		y += 44 * lc.Scale
	}

	ry := y
	for i := range rawItems {
		itemDelay := delay + float64(i)*stagger
		lns := wrapped[i].lines
		itemH := math.Max(itemSize*1.6, float64(len(lns))*rowH+8*lc.Scale)
		if localT < itemDelay {
			ry += itemH
			continue
		}
		p := motion.Progress(localT, itemDelay, 0.45)
		eased := motion.Ease(anim, p)
		alpha := motion.Clamp01(p * 2.2)
		dy := motion.Lerp(16*lc.Scale, 0, eased)
		cyItem := ry + dy

		// Accent check circle
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.DrawCircle(startX+dotR, cyItem+itemSize*0.5, dotR)
		dc.Fill()

		dc.SetColor(ColorWithAlpha(plan.Palette.AccentFg, alpha))
		dc.SetLineWidth(2.2 * lc.Scale)
		dc.MoveTo(startX+dotR*0.55, cyItem+itemSize*0.5)
		dc.LineTo(startX+dotR*0.9, cyItem+itemSize*0.5+dotR*0.35)
		dc.LineTo(startX+dotR*1.5, cyItem+itemSize*0.5-dotR*0.35)
		dc.Stroke()

		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.SetFontFace(itemFace)
		for li, ln := range lns {
			dc.DrawString(ln, startX+textXOff, cyItem+itemSize*0.82+float64(li)*rowH)
		}
		ry += itemH
	}
	dc.Pop()
}

func drawCounter(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	fromVal := numProp(c.Props, "from", 0)
	toVal := numProp(c.Props, "to", 100)
	label := strProp(c.Props, "label", "")
	prefix := strProp(c.Props, "prefix", "")
	suffix := strProp(c.Props, "suffix", "")
	dur := numProp(c.Props, "duration", 1.5)
	if dur <= 0 {
		dur = 1.5
	}
	delay := numProp(c.Props, "delay", 0.0)

	p := motion.Progress(localT, delay, dur)
	eased := motion.Ease("ease-out", p)
	curVal := motion.Lerp(fromVal, toVal, eased)

	var formatted string
	if math.Abs(toVal-math.Round(toVal)) < 0.001 && math.Abs(fromVal-math.Round(fromVal)) < 0.001 {
		formatted = formatIntCommas(int64(math.Round(curVal)))
	} else {
		formatted = fmt.Sprintf("%.1f", curVal)
	}
	display := prefix + formatted + suffix

	valFit := lc.FitText(display, assets.FontInterBold, 108*lc.Scale, 32*lc.Scale, item.Box.W*0.9, item.Box.H*0.65)
	lblFit := lc.FitText(label, assets.FontInterRegular, 28*lc.Scale, 14*lc.Scale, item.Box.W*0.85, item.Box.H*0.25)

	alpha := motion.Clamp01(motion.Progress(localT, delay, 0.25))
	cx, cy := item.Box.Center()
	totalH := valFit.TotalH
	if label != "" {
		totalH += 14*lc.Scale + lblFit.TotalH
	}
	y := cy - totalH/2 + valFit.FontSize*0.82

	dc.Push()
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(valFit.Face)
	dc.DrawStringAnchored(display, cx, y, 0.5, 0)
	if label != "" {
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(lblFit.Face)
		dc.DrawStringAnchored(label, cx, y+valFit.TotalH+8*lc.Scale, 0.5, 0)
	}
	dc.Pop()
}

func formatIntCommas(n int64) string {
	neg := n < 0
	if neg {
		n = -n
	}
	s := fmt.Sprintf("%d", n)
	if len(s) <= 3 {
		if neg {
			return "-" + s
		}
		return s
	}
	var out []byte
	rem := len(s) % 3
	if rem > 0 {
		out = append(out, s[:rem]...)
		if len(s) > rem {
			out = append(out, ',')
		}
	}
	for i := rem; i < len(s); i += 3 {
		out = append(out, s[i:i+3]...)
		if i+3 < len(s) {
			out = append(out, ',')
		}
	}
	if neg {
		return "-" + string(out)
	}
	return string(out)
}

func drawUnderlineDraw(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	target := strProp(c.Props, "target", "center")
	style := strProp(c.Props, "style", "solid")
	thickness := numProp(c.Props, "thickness", 5) * lc.Scale
	delay := numProp(c.Props, "delay", 0.15)
	col := plan.Palette.Accent
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}

	p := motion.Ease("ease-out", motion.Progress(localT, delay, 0.55))
	if p <= 0.01 {
		return
	}

	cx, cy, maxW, _ := lc.AnchorBox(target)
	if item.Anchor != "" && item.Anchor != "center" && item.Anchor != "auto" {
		cx, cy, maxW, _ = lc.AnchorBox(item.Anchor)
	}
	lineW := math.Min(maxW*0.46, 380*lc.Scale) * p
	x0 := cx - lineW/2
	y0 := cy + 44*lc.Scale

	dc.Push()
	dc.SetColor(col)
	dc.SetLineWidth(thickness)
	dc.SetLineCapRound()

	switch style {
	case "hand":
		steps := 24
		dc.MoveTo(x0, y0)
		for i := 1; i <= steps; i++ {
			frac := float64(i) / float64(steps)
			px := x0 + lineW*frac
			py := y0 + math.Sin(frac*math.Pi*2.5)*3.0*lc.Scale
			dc.LineTo(px, py)
		}
		dc.Stroke()
	case "double":
		dc.DrawLine(x0, y0, x0+lineW, y0)
		dc.DrawLine(x0+8*lc.Scale, y0+thickness*2.1, x0+lineW-8*lc.Scale, y0+thickness*2.1)
		dc.Stroke()
	default:
		dc.DrawLine(x0, y0, x0+lineW, y0)
		dc.Stroke()
	}
	dc.Pop()
}

// computeCaptionChunkRange returns [start, end) for activeIdx in a cue slice of length total,
// rebalancing the final two chunks whenever the last chunk would have only 1 orphan word.
func computeCaptionChunkRange(total, activeIdx, maxWords int) (int, int) {
	if total <= 0 {
		return 0, 0
	}
	if maxWords <= 1 || total <= maxWords {
		return 0, total
	}
	start := (activeIdx / maxWords) * maxWords
	end := start + maxWords
	if end > total {
		end = total
	}
	// If the trailing chunk has only 1 word, rebalance the last two chunks evenly.
	if total%maxWords == 1 {
		lastChunkStart := total - 1
		penultStart := lastChunkStart - maxWords
		if penultStart >= 0 && activeIdx >= penultStart {
			remTotal := total - penultStart
			split := penultStart + (remTotal+1)/2
			if activeIdx < split {
				return penultStart, split
			}
			return split, total
		}
	}
	return start, end
}
