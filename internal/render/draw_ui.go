package render

import (
	"fmt"
	"image/color"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

func drawCodeBlock(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	code := strProp(c.Props, "code", "")
	lang := strProp(c.Props, "lang", "")
	title := strProp(c.Props, "title", "")
	if title == "" && lang != "" {
		title = lang
	}
	hiLines := parseHighlightLines(c.Props["highlightLines"])

	lines := strings.Split(strings.TrimRight(code, "\n"), "\n")
	if len(lines) == 0 {
		lines = []string{""}
	}

	boxW := math.Min(item.Box.W, lc.Safe.W*0.86)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.82)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2
	headerH := 38 * lc.Scale

	// Auto-fit code font size so longest line fits inside boxW.
	fontSize := 19 * lc.Scale
	minFont := 11 * lc.Scale
	for fontSize > minFont {
		face := lc.Fonts.Face(assets.FontJetBrainsRegular, fontSize)
		maxLineW := 0.0
		for _, ln := range lines {
			w := measureString(face, ln)
			if w > maxLineW {
				maxLineW = w
			}
		}
		totalH := float64(len(lines))*(fontSize*1.45) + headerH + 28*lc.Scale
		if maxLineW <= boxW-84*lc.Scale && totalH <= boxH {
			break
		}
		fontSize *= 0.9
	}
	codeFace := lc.Fonts.Face(assets.FontJetBrainsRegular, fontSize)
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

	// Window header bar
	drawWindowDots(dc, x+18*lc.Scale, y+headerH/2, 5.5*lc.Scale, alpha, plan.Palette.Border)
	if title != "" {
		tf := lc.Fonts.Face(assets.FontJetBrainsRegular, 14*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored(title, cx, y+headerH/2, 0.5, 0.35)
	}
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*alpha))
	dc.DrawLine(x, y+headerH, x+boxW, y+headerH)
	dc.Stroke()

	dc.SetFontFace(codeFace)
	bodyY := y + headerH + 22*lc.Scale
	gutterW := 44 * lc.Scale

	// Support sliding active-line highlight across lines in highlightLines list over time!
	delay := numProp(c.Props, "delay", 0.0)
	orderedHi := parseOrderedHighlightLines(c.Props["highlightLines"])
	activeSingle := -1
	if len(orderedHi) > 1 {
		stepDur := 1.15
		elapsed := math.Max(0, localT-delay-0.3)
		idxF := elapsed / stepDur
		idx0 := int(math.Floor(idxF))
		if idx0 >= len(orderedHi) {
			idx0 = len(orderedHi) - 1
		}
		idx1 := idx0 + 1
		if idx1 >= len(orderedHi) {
			idx1 = idx0
		}
		frac := motion.Ease("ease-in-out", idxF-math.Floor(idxF))
		if idx0 == idx1 {
			frac = 0
		}
		targetLine := float64(orderedHi[idx0])*(1-frac) + float64(orderedHi[idx1])*frac
		barY := bodyY + (targetLine-1)*lh - fontSize*0.9
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.16*alpha))
		dc.DrawRectangle(x+2*lc.Scale, barY, boxW-4*lc.Scale, lh)
		dc.Fill()
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.DrawRectangle(x+2*lc.Scale, barY, 4*lc.Scale, lh)
		dc.Fill()
		activeSingle = orderedHi[idx0]
	}

	hasAnyHighlight := len(hiLines) > 0
	for i, ln := range lines {
		lineNo := i + 1
		ly := bodyY + float64(i)*lh
		if ly+lh > y+boxH-10*lc.Scale {
			break
		}
		isHi := hiLines[lineNo]
		if len(orderedHi) <= 1 && isHi {
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.16*alpha))
			dc.DrawRectangle(x+2*lc.Scale, ly-fontSize*0.9, boxW-4*lc.Scale, lh)
			dc.Fill()
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
			dc.DrawRectangle(x+2*lc.Scale, ly-fontSize*0.9, 4*lc.Scale, lh)
			dc.Fill()
		}
		lineAlpha := alpha
		if hasAnyHighlight {
			if len(orderedHi) > 1 && lineNo != activeSingle {
				lineAlpha = alpha * 0.45
			} else if len(orderedHi) <= 1 && !isHi {
				lineAlpha = alpha * 0.45
			}
		}
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, 0.7*lineAlpha))
		dc.DrawStringAnchored(fmt.Sprintf("%2d", lineNo), x+gutterW-10*lc.Scale, ly, 1.0, 0)

		trimmed := strings.TrimSpace(ln)
		if strings.HasPrefix(trimmed, "//") || strings.HasPrefix(trimmed, "#") {
			dc.SetColor(ColorWithAlpha(plan.Palette.Muted, lineAlpha))
		} else {
			dc.SetColor(ColorWithAlpha(plan.Palette.Text, lineAlpha))
		}
		dc.DrawString(ln, x+gutterW+10*lc.Scale, ly)
	}
	dc.Pop()
}

func parseOrderedHighlightLines(v any) []int {
	var out []int
	if arr, ok := v.([]any); ok {
		for _, el := range arr {
			n := int(openui.ToNumber(el))
			if n > 0 {
				out = append(out, n)
			}
		}
	}
	return out
}

func parseHighlightLines(v any) map[int]bool {
	out := make(map[int]bool)
	switch x := v.(type) {
	case []any:
		for _, el := range x {
			n := int(openui.ToNumber(el))
			if n > 0 {
				out[n] = true
			}
		}
	case string:
		for _, part := range strings.Split(x, ",") {
			part = strings.TrimSpace(part)
			var a, b int
			if _, err := fmt.Sscanf(part, "%d-%d", &a, &b); err == nil && a > 0 && b >= a {
				for k := a; k <= b; k++ {
					out[k] = true
				}
			} else if _, err := fmt.Sscanf(part, "%d", &a); err == nil && a > 0 {
				out[a] = true
			}
		}
	}
	return out
}

func drawTerminalWindow(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	rawCmds, _ := c.Props["commands"].([]any)
	title := strProp(c.Props, "title", "terminal")
	prompt := strProp(c.Props, "prompt", "$ ")
	delay := numProp(c.Props, "delay", 0.0)

	boxW := math.Min(item.Box.W, lc.Safe.W*0.86)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.82)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2
	headerH := 38 * lc.Scale

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	dc.SetColor(ColorWithAlpha(color.RGBA{12, 12, 15, 255}, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 14*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	drawWindowDots(dc, x+18*lc.Scale, y+headerH/2, 5.5*lc.Scale, alpha, plan.Palette.Border)
	tf := lc.Fonts.Face(assets.FontJetBrainsRegular, 14*lc.Scale)
	dc.SetFontFace(tf)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
	dc.DrawStringAnchored(title, cx, y+headerH/2, 0.5, 0.35)
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*alpha))
	dc.DrawLine(x, y+headerH, x+boxW, y+headerH)
	dc.Stroke()

	fontSize := 19 * lc.Scale
	if len(rawCmds) > 7 {
		fontSize = 15 * lc.Scale
	}
	codeFace := lc.Fonts.Face(assets.FontJetBrainsRegular, fontSize)
	dc.SetFontFace(codeFace)
	lh := fontSize * 1.55
	bodyY := y + headerH + 26*lc.Scale
	padX := 24 * lc.Scale

	tCursor := delay + 0.25
	for i, raw := range rawCmds {
		line := openui.ToString(raw)
		ly := bodyY + float64(i)*lh
		if ly+lh > y+boxH-12*lc.Scale {
			break
		}
		isOutput := strings.HasPrefix(line, "> ") || strings.HasPrefix(line, "  ")
		if isOutput {
			outText := strings.TrimPrefix(line, "> ")
			if localT >= tCursor {
				op := motion.Clamp01((localT - tCursor) * 4)
				dc.SetColor(ColorWithAlpha(plan.Palette.Muted, op*alpha))
				dc.DrawString(outText, x+padX, ly)
			}
			tCursor += 0.22
		} else {
			if localT < tCursor {
				continue
			}
			typeDur := math.Max(0.35, float64(len([]rune(line)))/28.0)
			tp := motion.Clamp01((localT - tCursor) / typeDur)
			runes := []rune(line)
			cnt := int(math.Round(float64(len(runes)) * tp))
			shown := string(runes[:cnt])

			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
			dc.DrawString(prompt, x+padX, ly)
			pw := measureString(codeFace, prompt)
			dc.SetColor(ColorWithAlpha(color.RGBA{245, 245, 247, 255}, alpha))
			dc.DrawString(shown, x+padX+pw, ly)
			if tp < 1.0 {
				sw := measureString(codeFace, shown)
				dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
				dc.DrawRectangle(x+padX+pw+sw+3*lc.Scale, ly-fontSize*0.8, 8*lc.Scale, fontSize*0.95)
				dc.Fill()
			}
			tCursor += typeDur + 0.18
		}
	}
	dc.Pop()
}

func drawBrowserFrame(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	urlText := strProp(c.Props, "url", "https://example.com")
	rawChildren, _ := c.Props["children"].([]any)

	boxW := math.Min(item.Box.W, lc.Safe.W*0.88)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.84)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2
	barH := 46 * lc.Scale

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, boxW, boxH, 14*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	drawWindowDots(dc, x+20*lc.Scale, y+barH/2, 5.5*lc.Scale, alpha, plan.Palette.Border)

	// URL pill
	pillW := math.Min(boxW*0.56, 440*lc.Scale)
	pillH := 26 * lc.Scale
	px := cx - pillW/2
	py := y + (barH-pillH)/2
	dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
	dc.DrawRoundedRectangle(px, py, pillW, pillH, 8*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*alpha))
	dc.SetLineWidth(1 * lc.Scale)
	dc.Stroke()

	uf := lc.Fonts.Face(assets.FontJetBrainsRegular, 13*lc.Scale)
	dc.SetFontFace(uf)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
	dc.DrawStringAnchored(urlText, cx, y+barH/2, 0.5, 0.35)

	dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*alpha))
	dc.DrawLine(x, y+barH, x+boxW, y+barH)
	dc.Stroke()

	drawStackedChildren(dc, lc, plan, sc, rawChildren, Rect{
		X: x + 24*lc.Scale,
		Y: y + barH + 20*lc.Scale,
		W: boxW - 48*lc.Scale,
		H: boxH - barH - 40*lc.Scale,
	}, localT)
	dc.Pop()
}

func drawPhoneMockup(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	title := strProp(c.Props, "title", "")
	notch := boolProp(c.Props, "notch", true)
	rawChildren, _ := c.Props["children"].([]any)

	phoneH := math.Min(item.Box.H, lc.Safe.H*0.86)
	phoneW := math.Min(item.Box.W*0.85, phoneH*0.50)
	cx, cy := item.Box.Center()
	x := cx - phoneW/2
	y := cy - phoneH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, phoneW, phoneH, 32*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, phoneW, phoneH, 32*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(3 * lc.Scale)
	dc.Stroke()

	topPad := 24 * lc.Scale
	if notch {
		nw := phoneW * 0.34
		nh := 16 * lc.Scale
		dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
		dc.DrawRoundedRectangle(cx-nw/2, y+12*lc.Scale, nw, nh, nh/2)
		dc.Fill()
		topPad = 42 * lc.Scale
	}
	if title != "" {
		tf := lc.Fonts.Face(assets.FontInterSemiBold, 15*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored(title, cx, y+topPad+12*lc.Scale, 0.5, 0.35)
		topPad += 28 * lc.Scale
	}

	drawStackedChildren(dc, lc, plan, sc, rawChildren, Rect{
		X: x + 18*lc.Scale,
		Y: y + topPad + 8*lc.Scale,
		W: phoneW - 36*lc.Scale,
		H: phoneH - topPad - 28*lc.Scale,
	}, localT)
	dc.Pop()
}

func drawStackedChildren(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, rawChildren []any, inner Rect, localT float64) {
	var children []*openui.ComponentValue
	for _, rc := range rawChildren {
		if ch, ok := rc.(*openui.ComponentValue); ok && ch != nil {
			children = append(children, ch)
		}
	}
	if len(children) == 0 || inner.H <= 10 {
		return
	}
	gap := 12 * lc.Scale
	rowH := (inner.H - gap*float64(len(children)-1)) / float64(len(children))
	for i, ch := range children {
		box := Rect{X: inner.X, Y: inner.Y + float64(i)*(rowH+gap), W: inner.W, H: rowH}
		drawComponent(dc, lc, plan, sc, PlacedComponent{Comp: ch, Box: box, Anchor: "center"}, localT)
	}
}

func drawChatBubble(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, anim string, rawP, eased float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	sender := strProp(c.Props, "sender", "")
	align := strings.ToLower(strProp(c.Props, "align", "left"))
	avatar := strProp(c.Props, "avatar", "")

	maxBubbleW := math.Min(item.Box.W*0.76, 560*lc.Scale)
	ft := lc.FitText(text, assets.FontInterRegular, 22*lc.Scale, 14*lc.Scale, maxBubbleW-40*lc.Scale, item.Box.H*0.8)
	bubbleW := math.Min(maxBubbleW, ft.TotalW+44*lc.Scale)
	bubbleH := ft.TotalH + 28*lc.Scale

	cx, cy := item.Box.Center()
	bx := cx - bubbleW/2
	if align == "left" {
		bx = item.Box.X + 48*lc.Scale
	} else if align == "right" {
		bx = item.Box.X + item.Box.W - bubbleW - 48*lc.Scale
	}
	by := cy - bubbleH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)

	isRight := align == "right"
	bgCol := plan.Palette.Surface
	fgCol := plan.Palette.Text
	if isRight {
		bgCol = plan.Palette.Accent
		fgCol = plan.Palette.AccentFg
	}

	if sender != "" {
		sf := lc.Fonts.Face(assets.FontInterSemiBold, 14*lc.Scale)
		dc.SetFontFace(sf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		if isRight {
			dc.DrawStringAnchored(sender, bx+bubbleW-6*lc.Scale, by-10*lc.Scale, 1.0, 0)
		} else {
			dc.DrawString(sender, bx+6*lc.Scale, by-10*lc.Scale)
		}
	}

	// Avatar badge
	if avatar != "" || sender != "" {
		initial := "?"
		srcStr := avatar
		if srcStr == "" {
			srcStr = sender
		}
		for _, r := range srcStr {
			initial = strings.ToUpper(string(r))
			break
		}
		ar := 17 * lc.Scale
		ax := bx - ar - 10*lc.Scale
		if isRight {
			ax = bx + bubbleW + ar + 10*lc.Scale
		}
		ay := by + bubbleH - ar
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
		dc.DrawCircle(ax, ay, ar)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.SetLineWidth(1.5 * lc.Scale)
		dc.Stroke()
		af := lc.Fonts.Face(assets.FontInterBold, 15*lc.Scale)
		dc.SetFontFace(af)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawStringAnchored(initial, ax, ay, 0.5, 0.35)
	}

	dc.SetColor(ColorWithAlpha(bgCol, alpha))
	dc.DrawRoundedRectangle(bx, by, bubbleW, bubbleH, 18*lc.Scale)
	dc.FillPreserve()
	if !isRight {
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.SetLineWidth(1.5 * lc.Scale)
		dc.Stroke()
	} else {
		dc.ClearPath()
	}

	dc.SetColor(ColorWithAlpha(fgCol, alpha))
	dc.SetFontFace(ft.Face)
	ty := by + 14*lc.Scale + ft.FontSize*0.85
	for i, ln := range ft.Lines {
		dc.DrawString(ln, bx+22*lc.Scale, ty+float64(i)*ft.LineHeight)
	}
	dc.Pop()
}

func drawKeycap(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	var keys []string
	switch kv := c.Props["keys"].(type) {
	case string:
		for _, k := range strings.Split(kv, "+") {
			if t := strings.TrimSpace(k); t != "" {
				keys = append(keys, t)
			}
		}
	case []any:
		for _, el := range kv {
			if t := strings.TrimSpace(openui.ToString(el)); t != "" {
				keys = append(keys, t)
			}
		}
	}
	if len(keys) == 0 {
		keys = []string{"Enter"}
	}
	label := strProp(c.Props, "label", "")

	face := lc.Fonts.Face(assets.FontJetBrainsBold, 22*lc.Scale)
	capH := 52 * lc.Scale
	gap := 14 * lc.Scale
	plusW := 18 * lc.Scale
	widths := make([]float64, len(keys))
	totalW := 0.0
	for i, k := range keys {
		w := math.Max(52*lc.Scale, measureString(face, k)+30*lc.Scale)
		widths[i] = w
		totalW += w
		if i < len(keys)-1 {
			totalW += gap*2 + plusW
		}
	}

	// Subtle press dip after entrance
	delay := numProp(c.Props, "delay", 0.0)
	pressDip := 0.0
	if localT > delay+0.45 && localT < delay+0.75 {
		p := (localT - (delay + 0.45)) / 0.3
		pressDip = math.Sin(p*math.Pi) * 4 * lc.Scale
	}

	cx, cy := item.Box.Center()
	xCur := cx - totalW/2
	yBase := cy - capH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	for i, k := range keys {
		w := widths[i]
		// Bottom 3D lip
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.DrawRoundedRectangle(xCur, yBase+5*lc.Scale, w, capH, 10*lc.Scale)
		dc.Fill()

		// Top key face
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
		dc.DrawRoundedRectangle(xCur, yBase+pressDip, w, capH, 10*lc.Scale)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.SetLineWidth(1.5 * lc.Scale)
		dc.Stroke()

		dc.SetFontFace(face)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawStringAnchored(k, xCur+w/2, yBase+pressDip+capH/2, 0.5, 0.35)

		xCur += w
		if i < len(keys)-1 {
			dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
			dc.DrawStringAnchored("+", xCur+gap+plusW/2, yBase+capH/2, 0.5, 0.35)
			xCur += gap*2 + plusW
		}
	}
	if label != "" {
		lf := lc.Fonts.Face(assets.FontInterRegular, 18*lc.Scale)
		dc.SetFontFace(lf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored(label, cx, yBase+capH+24*lc.Scale, 0.5, 0.35)
	}
	dc.Pop()
}

func drawCursor(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	delay := numProp(c.Props, "delay", 0.0)
	if localT < delay {
		return
	}
	style := strings.ToLower(strProp(c.Props, "style", "arrow"))
	label := strProp(c.Props, "label", "")

	waypoints := resolveCursorWaypoints(c.Props["path"], lc)
	if len(waypoints) == 0 {
		return
	}
	clicks := parseClickTimes(c.Props["clickAt"])

	// Interpolate cursor position smoothly across waypoints over scene duration.
	moveDur := math.Max(0.8, sc.DurationSec-delay-0.3)
	p := motion.Clamp01((localT - delay) / moveDur)
	px, py := evalWaypointPath(waypoints, p)

	// Click scale dip and ripple
	clickScale := 1.0
	for _, ct := range clicks {
		dt := localT - ct
		if dt >= 0 && dt <= 0.45 {
			rp := dt / 0.45
			if rp < 0.35 {
				clickScale = 0.82
			}
			// Expanding click ripple ring
			rad := (8 + rp*34) * lc.Scale
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, (1-rp)*0.85))
			dc.SetLineWidth(2.5 * lc.Scale)
			dc.DrawCircle(px, py, rad)
			dc.Stroke()
		}
	}

	dc.Push()
	dc.Translate(px, py)
	dc.Scale(clickScale*lc.Scale, clickScale*lc.Scale)

	switch style {
	case "dot":
		dc.SetColor(plan.Palette.Accent)
		dc.DrawCircle(0, 0, 12)
		dc.FillPreserve()
		dc.SetColor(color.RGBA{255, 255, 255, 255})
		dc.SetLineWidth(2.5)
		dc.Stroke()
	default:
		// Crisp oversized macOS-style vector pointer
		dc.MoveTo(0, 0)
		dc.LineTo(0, 32)
		dc.LineTo(8.5, 24.5)
		dc.LineTo(14.5, 36)
		dc.LineTo(19.5, 33.5)
		dc.LineTo(13.5, 22)
		dc.LineTo(24, 21)
		dc.ClosePath()
		dc.SetColor(color.RGBA{12, 12, 15, 255})
		dc.FillPreserve()
		dc.SetColor(color.RGBA{255, 255, 255, 255})
		dc.SetLineWidth(2.4)
		dc.Stroke()
	}
	dc.Pop()

	if label != "" {
		lf := lc.Fonts.Face(assets.FontInterSemiBold, 14*lc.Scale)
		lw := measureString(lf, label)
		lx := px + 26*lc.Scale
		ly := py + 22*lc.Scale
		dc.SetColor(plan.Palette.Accent)
		dc.DrawRoundedRectangle(lx, ly, lw+16*lc.Scale, 26*lc.Scale, 8*lc.Scale)
		dc.Fill()
		dc.SetFontFace(lf)
		dc.SetColor(plan.Palette.AccentFg)
		dc.DrawString(label, lx+8*lc.Scale, ly+18*lc.Scale)
	}
}

func resolveCursorWaypoints(raw any, lc LayoutContext) [][2]float64 {
	arr, ok := raw.([]any)
	if !ok {
		return nil
	}
	var pts [][2]float64
	for _, el := range arr {
		switch v := el.(type) {
		case string:
			cx, cy, _, _ := lc.AnchorBox(v)
			pts = append(pts, [2]float64{cx, cy})
		case []any:
			if len(v) >= 2 {
				nx := openui.ToNumber(v[0])
				ny := openui.ToNumber(v[1])
				if nx <= 1.0 && ny <= 1.0 {
					pts = append(pts, [2]float64{nx * lc.W, ny * lc.H})
				} else {
					pts = append(pts, [2]float64{nx * lc.Scale, ny * lc.Scale})
				}
			}
		}
	}
	return pts
}

func evalWaypointPath(pts [][2]float64, p float64) (float64, float64) {
	if len(pts) == 1 {
		return pts[0][0], pts[0][1]
	}
	segs := len(pts) - 1
	scaled := p * float64(segs)
	idx := int(math.Floor(scaled))
	if idx >= segs {
		return pts[segs][0], pts[segs][1]
	}
	localP := motion.Ease("ease-in-out", scaled-float64(idx))
	return motion.Lerp(pts[idx][0], pts[idx+1][0], localP), motion.Lerp(pts[idx][1], pts[idx+1][1], localP)
}

func parseClickTimes(raw any) []float64 {
	switch v := raw.(type) {
	case float64:
		return []float64{v}
	case int:
		return []float64{float64(v)}
	case []any:
		out := make([]float64, 0, len(v))
		for _, el := range v {
			out = append(out, openui.ToNumber(el))
		}
		return out
	}
	return nil
}

func drawWindowDots(dc *gg.Context, x, y, r, alpha float64, strokeCol color.RGBA) {
	for i := 0; i < 3; i++ {
		dc.SetColor(ColorWithAlpha(strokeCol, 0.85*alpha))
		dc.DrawCircle(x+float64(i)*r*3.2, y, r)
		dc.Fill()
	}
}
