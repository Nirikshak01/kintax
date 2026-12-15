package render

import (
	"fmt"
	"image/color"
	"math"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/fogleman/gg"
)

func drawPathDraw(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64) {
	c := item.Comp
	dStr := strProp(c.Props, "d", "")
	delay := numProp(c.Props, "delay", 0.0)
	dur := numProp(c.Props, "duration", 0.9)
	sw := numProp(c.Props, "strokeWidth", 4.0) * lc.Scale
	col := resolveCompColor(c, plan.Palette.Accent)
	fillHex := strProp(c.Props, "fill", "")

	subpaths := parseSVGPathToPolylines(dStr)
	if len(subpaths) == 0 {
		return
	}

	// Compute SVG bounding box and scale cleanly into item.Box
	minX, minY, maxX, maxY := math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)
	for _, sp := range subpaths {
		for _, pt := range sp {
			minX = math.Min(minX, pt[0])
			minY = math.Min(minY, pt[1])
			maxX = math.Max(maxX, pt[0])
			maxY = math.Max(maxY, pt[1])
		}
	}
	srcW := math.Max(1, maxX-minX)
	srcH := math.Max(1, maxY-minY)
	targetW := math.Min(item.Box.W*0.8, 340*lc.Scale)
	targetH := math.Min(item.Box.H*0.8, 280*lc.Scale)
	scale := math.Min(targetW/srcW, targetH/srcH)
	cx, cy := item.Box.Center()
	offX := cx - (minX+srcW/2)*scale
	offY := cy - (minY+srcH/2)*scale

	p := motion.Ease("ease-out-expo", motion.Progress(localT, delay, dur))
	if p <= 0.005 {
		return
	}

	// Compute cumulative polyline length across subpaths
	type seg struct {
		x0, y0, x1, y1, l float64
		moveTo            bool
	}
	var segs []seg
	totalLen := 0.0
	for _, sp := range subpaths {
		for i := 1; i < len(sp); i++ {
			x0, y0 := sp[i-1][0]*scale+offX, sp[i-1][1]*scale+offY
			x1, y1 := sp[i][0]*scale+offX, sp[i][1]*scale+offY
			l := math.Hypot(x1-x0, y1-y0)
			segs = append(segs, seg{x0, y0, x1, y1, l, i == 1})
			totalLen += l
		}
	}
	if totalLen <= 0 {
		return
	}
	limitLen := totalLen * p

	dc.Push()
	if fillHex != "" && fillHex != "none" {
		if fc, ok := ParseHexColor(fillHex); ok && p > 0.45 {
			fa := motion.Clamp01((p - 0.45) / 0.55)
			for _, sp := range subpaths {
				if len(sp) < 3 {
					continue
				}
				dc.MoveTo(sp[0][0]*scale+offX, sp[0][1]*scale+offY)
				for _, pt := range sp[1:] {
					dc.LineTo(pt[0]*scale+offX, pt[1]*scale+offY)
				}
				dc.ClosePath()
			}
			dc.SetColor(ColorWithAlpha(fc, 0.25*fa))
			dc.Fill()
		}
	}

	drawn := 0.0
	dc.SetColor(col)
	dc.SetLineWidth(sw)
	dc.SetLineCapRound()
	dc.SetLineJoinRound()
	for _, s := range segs {
		if drawn >= limitLen {
			break
		}
		if s.moveTo {
			dc.MoveTo(s.x0, s.y0)
		}
		rem := limitLen - drawn
		if s.l <= rem {
			dc.LineTo(s.x1, s.y1)
			drawn += s.l
		} else {
			frac := rem / math.Max(1e-6, s.l)
			dc.LineTo(motion.Lerp(s.x0, s.x1, frac), motion.Lerp(s.y0, s.y1, frac))
			break
		}
	}
	dc.Stroke()
	dc.Pop()
}

func parseSVGPathToPolylines(d string) [][][2]float64 {
	var out [][][2]float64
	tokens := tokenizeSVGPath(d)
	if len(tokens) == 0 {
		return nil
	}
	var cur [][2]float64
	var x, y, sx, sy float64
	i := 0
	cmd := byte(0)

	isCmd := func(s string) bool {
		if len(s) != 1 {
			return false
		}
		c := s[0]
		return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
	}
	nextNum := func() (float64, bool) {
		if i >= len(tokens) || isCmd(tokens[i]) {
			return 0, false
		}
		v, err := strconv.ParseFloat(tokens[i], 64)
		i++
		return v, err == nil
	}

	for i < len(tokens) {
		if isCmd(tokens[i]) {
			cmd = tokens[i][0]
			i++
		}
		switch cmd {
		case 'M', 'm':
			nx, ok1 := nextNum()
			ny, ok2 := nextNum()
			if !ok1 || !ok2 {
				continue
			}
			if cmd == 'm' {
				nx += x
				ny += y
				cmd = 'l'
			} else {
				cmd = 'L'
			}
			if len(cur) > 0 {
				out = append(out, cur)
			}
			x, y, sx, sy = nx, ny, nx, ny
			cur = [][2]float64{{x, y}}
		case 'L', 'l':
			nx, ok1 := nextNum()
			ny, ok2 := nextNum()
			if !ok1 || !ok2 {
				continue
			}
			if cmd == 'l' {
				nx += x
				ny += y
			}
			x, y = nx, ny
			cur = append(cur, [2]float64{x, y})
		case 'H', 'h':
			nx, ok := nextNum()
			if !ok {
				continue
			}
			if cmd == 'h' {
				nx += x
			}
			x = nx
			cur = append(cur, [2]float64{x, y})
		case 'V', 'v':
			ny, ok := nextNum()
			if !ok {
				continue
			}
			if cmd == 'v' {
				ny += y
			}
			y = ny
			cur = append(cur, [2]float64{x, y})
		case 'Q', 'q':
			cx, ok1 := nextNum()
			cy, ok2 := nextNum()
			nx, ok3 := nextNum()
			ny, ok4 := nextNum()
			if !ok1 || !ok2 || !ok3 || !ok4 {
				continue
			}
			if cmd == 'q' {
				cx += x
				cy += y
				nx += x
				ny += y
			}
			for step := 1; step <= 12; step++ {
				t := float64(step) / 12.0
				u := 1 - t
				px := u*u*x + 2*u*t*cx + t*t*nx
				py := u*u*y + 2*u*t*cy + t*t*ny
				cur = append(cur, [2]float64{px, py})
			}
			x, y = nx, ny
		case 'C', 'c':
			c1x, ok1 := nextNum()
			c1y, ok2 := nextNum()
			c2x, ok3 := nextNum()
			c2y, ok4 := nextNum()
			nx, ok5 := nextNum()
			ny, ok6 := nextNum()
			if !ok1 || !ok2 || !ok3 || !ok4 || !ok5 || !ok6 {
				continue
			}
			if cmd == 'c' {
				c1x += x
				c1y += y
				c2x += x
				c2y += y
				nx += x
				ny += y
			}
			for step := 1; step <= 16; step++ {
				t := float64(step) / 16.0
				u := 1 - t
				px := u*u*u*x + 3*u*u*t*c1x + 3*u*t*t*c2x + t*t*t*nx
				py := u*u*u*y + 3*u*u*t*c1y + 3*u*t*t*c2y + t*t*t*ny
				cur = append(cur, [2]float64{px, py})
			}
			x, y = nx, ny
		case 'Z', 'z':
			cur = append(cur, [2]float64{sx, sy})
			x, y = sx, sy
		default:
			i++
		}
	}
	if len(cur) > 0 {
		out = append(out, cur)
	}
	return out
}

func tokenizeSVGPath(d string) []string {
	var tokens []string
	var cur strings.Builder
	flush := func() {
		if cur.Len() > 0 {
			tokens = append(tokens, cur.String())
			cur.Reset()
		}
	}
	for i := 0; i < len(d); i++ {
		c := d[i]
		switch {
		case (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z'):
			flush()
			tokens = append(tokens, string(c))
		case c == ' ' || c == '\t' || c == '\n' || c == ',':
			flush()
		case c == '-' && cur.Len() > 0:
			flush()
			cur.WriteByte(c)
		default:
			cur.WriteByte(c)
		}
	}
	flush()
	return tokens
}

func drawAnnotate(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	kind := strings.ToLower(strProp(c.Props, "kind", "circle"))
	targetID := strProp(c.Props, "targetId", "")
	delay := numProp(c.Props, "delay", 0.2)
	label := strProp(c.Props, "label", "")
	col := resolveCompColor(c, plan.Palette.Accent)

	box := item.Box
	if targetID != "" {
		placed := lc.LayoutSceneVisuals(sc.Visuals, sc.Layout)
		for _, pl := range placed {
			if pl.Comp != nil && pl.Comp.ID == targetID {
				box = pl.Box
				break
			}
		}
	}

	p := motion.Ease("ease-out-expo", motion.Progress(localT, delay, 0.55))
	if p <= 0.01 {
		return
	}
	cx, cy := box.Center()
	bw := math.Min(box.W*0.75, 280*lc.Scale)
	bh := math.Min(box.H*0.65, 130*lc.Scale)

	dc.Push()
	dc.SetColor(col)
	dc.SetLineWidth(3.5 * lc.Scale)
	dc.SetLineCapRound()
	dc.SetLineJoinRound()

	switch kind {
	case "circle":
		steps := 36
		end := int(math.Ceil(float64(steps) * p))
		for pass := 0; pass < 2; pass++ {
			off := float64(pass) * 2.2 * lc.Scale
			for s := 0; s <= end; s++ {
				a := -0.3 + float64(s)/float64(steps)*2*math.Pi*1.04
				px := cx + (bw*0.52+off)*math.Cos(a)
				py := cy + (bh*0.54+off*0.6)*math.Sin(a)
				if s == 0 {
					dc.MoveTo(px, py)
				} else {
					dc.LineTo(px, py)
				}
			}
			dc.Stroke()
		}
	case "arrow":
		x0 := cx - bw*0.65
		y0 := cy - bh*0.55
		x1 := cx - bw*0.1
		y1 := cy - bh*0.1
		px := motion.Lerp(x0, x1, p)
		py := motion.Lerp(y0, y1, p)
		dc.MoveTo(x0, y0)
		dc.QuadraticTo((x0+x1)/2, y0-14*lc.Scale, px, py)
		dc.Stroke()
		if p > 0.7 {
			ang := math.Atan2(y1-y0, x1-x0)
			hl := 14 * lc.Scale
			dc.DrawLine(x1, y1, x1-hl*math.Cos(ang-0.55), y1-hl*math.Sin(ang-0.55))
			dc.DrawLine(x1, y1, x1-hl*math.Cos(ang+0.55), y1-hl*math.Sin(ang+0.55))
			dc.Stroke()
		}
	case "bracket":
		bx := box.X + box.W*0.12
		by0 := cy - bh*0.42
		by1 := by0 + bh*0.84*p
		dc.MoveTo(bx+14*lc.Scale, by0)
		dc.LineTo(bx, by0)
		dc.LineTo(bx, by1)
		if p > 0.85 {
			dc.LineTo(bx+14*lc.Scale, by1)
		}
		dc.Stroke()
	default: // underline
		x0 := cx - bw*0.45
		y0 := cy + bh*0.45
		lineW := bw * 0.9 * p
		dc.MoveTo(x0, y0)
		for i := 1; i <= 20; i++ {
			f := float64(i) / 20.0
			dc.LineTo(x0+lineW*f, y0+math.Sin(f*math.Pi*2.5)*2.5*lc.Scale)
		}
		dc.Stroke()
	}

	if label != "" && p > 0.45 {
		la := motion.Clamp01((p - 0.45) / 0.4)
		face := lc.Fonts.FaceByID(plan.Palette.BodyFont, "700", 18*lc.Scale)
		dc.SetFontFace(face)
		dc.SetColor(ColorWithAlpha(col, la))
		dc.DrawStringAnchored(label, cx, cy-bh*0.64, 0.5, 0.5)
	}
	dc.Pop()
}

func drawNodeGraph(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	rawNodes := toStringSlice(c.Props["nodes"])
	rawEdges := toStringSlice(c.Props["edges"])
	title := strProp(c.Props, "title", "")
	delay := numProp(c.Props, "delay", 0.0)
	pktSpeed := numProp(c.Props, "packetSpeed", 0.9)
	if pktSpeed <= 0 {
		pktSpeed = 0.9
	}

	type node struct {
		id, label string
		x, y      float64
	}
	if len(rawNodes) == 0 {
		return
	}

	boxW := math.Min(item.Box.W, lc.Safe.W*0.92)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.80)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, boxW, boxH, 16*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	topPad := 24 * lc.Scale
	if title != "" {
		topPad = 64 * lc.Scale
		tf := lc.Fonts.FaceByID(plan.Palette.DisplayFont, "700", 22*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawString(title, x+28*lc.Scale, y+38*lc.Scale)
	}

	// Arrange nodes cleanly horizontally (<=5 nodes) or 2-row architecture grid
	plotX := x + 42*lc.Scale
	plotY := y + topPad
	plotW := boxW - 84*lc.Scale
	plotH := boxH - topPad - 32*lc.Scale

	nodes := make([]node, len(rawNodes))
	nodeIdx := make(map[string]int)
	cols := len(rawNodes)
	rows := 1
	if cols > 4 {
		rows = 2
		cols = (len(rawNodes) + 1) / 2
	}
	for i, rn := range rawNodes {
		id, lbl := rn, rn
		if parts := strings.SplitN(rn, ":", 2); len(parts) == 2 {
			id, lbl = strings.TrimSpace(parts[0]), strings.TrimSpace(parts[1])
		}
		col := i % cols
		row := i / cols
		nx := plotX + plotW*0.5
		if cols > 1 {
			nx = plotX + plotW*(0.12+0.76*float64(col)/float64(cols-1))
		}
		ny := plotY + plotH*0.5
		if rows > 1 {
			ny = plotY + plotH*(0.28+0.44*float64(row))
		}
		nodes[i] = node{id: id, label: lbl, x: nx, y: ny}
		nodeIdx[id] = i
		nodeIdx[lbl] = i
	}

	nodeW := math.Min(195*lc.Scale, plotW/(float64(cols)*1.24))
	nodeH := math.Min(78*lc.Scale, plotH/(float64(rows)*1.45))

	// Draw edges + glowing traveling data packets
	edgeP := motion.Ease("ease-out", motion.Progress(localT, delay+0.25, 0.55))
	for ei, re := range rawEdges {
		edgeSpec := re
		edgeLbl := ""
		if p := strings.SplitN(re, ":", 2); len(p) == 2 {
			edgeSpec = p[0]
			edgeLbl = strings.TrimSpace(p[1])
		}
		seps := strings.SplitN(edgeSpec, "->", 2)
		if len(seps) != 2 {
			continue
		}
		i0, ok0 := nodeIdx[strings.TrimSpace(seps[0])]
		i1, ok1 := nodeIdx[strings.TrimSpace(seps[1])]
		if !ok0 || !ok1 {
			continue
		}
		a, b := nodes[i0], nodes[i1]
		ctrlX := (a.x + b.x) * 0.5
		ctrlY := (a.y+b.y)*0.5 - 26*lc.Scale*math.Sin(float64(ei+1))

		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha*edgeP*1.4))
		dc.SetLineWidth(2.4 * lc.Scale)
		dc.MoveTo(a.x, a.y)
		dc.QuadraticTo(ctrlX, ctrlY, b.x, b.y)
		dc.Stroke()

		// Animated glowing data packet traveling smoothly from a -> b
		if edgeP > 0.4 {
			pktT := math.Mod(localT*pktSpeed+float64(ei)*0.31, 1.0)
			u := 1.0 - pktT
			px := u*u*a.x + 2*u*pktT*ctrlX + pktT*pktT*b.x
			py := u*u*a.y + 2*u*pktT*ctrlY + pktT*pktT*b.y
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.28*alpha))
			dc.DrawCircle(px, py, 10*lc.Scale)
			dc.Fill()
			dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
			dc.DrawCircle(px, py, 4.8*lc.Scale)
			dc.Fill()
		}

		if edgeLbl != "" {
			ef := lc.Fonts.FaceByID(plan.Palette.MonoFont, "400", 12*lc.Scale)
			dc.SetFontFace(ef)
			dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha*edgeP))
			dc.DrawStringAnchored(edgeLbl, ctrlX, (a.y+b.y)*0.5-16*lc.Scale, 0.5, 0.5)
		}
	}

	// Draw nodes
	nFace := lc.Fonts.FaceByID(plan.Palette.BodyFont, "700", math.Max(14*lc.Scale, math.Min(17*lc.Scale, nodeH*0.30)))
	dc.SetFontFace(nFace)
	for i, nd := range nodes {
		np := motion.Ease("snappy", motion.Progress(localT, delay+float64(i)*0.09, 0.45))
		if np <= 0.01 {
			continue
		}
		dc.Push()
		dc.Translate(nd.x, nd.y)
		dc.Scale(motion.Lerp(0.82, 1.0, np), motion.Lerp(0.82, 1.0, np))
		dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
		dc.DrawRoundedRectangle(-nodeW/2, -nodeH/2, nodeW, nodeH, 12*lc.Scale)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.SetLineWidth(2.0 * lc.Scale)
		dc.Stroke()

		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawStringAnchored(nd.label, 0, 0, 0.5, 0.35)
		dc.Pop()
	}
	dc.Pop()
}

func drawOdometer(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	target := numProp(c.Props, "target", 100)
	prefix := strProp(c.Props, "prefix", "")
	suffix := strProp(c.Props, "suffix", "")
	label := strProp(c.Props, "label", "")
	decimals := int(numProp(c.Props, "decimals", 0))
	delay := numProp(c.Props, "delay", 0.0)

	p := motion.Ease("ease-out-expo", motion.Progress(localT, delay, 1.25))
	if strings.EqualFold(anim, "none") {
		p = 1.0
	}
	val := target * p
	var formatted string
	if decimals > 0 {
		formatted = fmt.Sprintf("%.*f", decimals, val)
	} else {
		formatted = formatIntCommas(int64(math.Round(val)))
	}
	full := prefix + formatted + suffix

	fontSize := math.Min(86*lc.Scale, item.Box.H*0.52)
	face := lc.Fonts.FaceByID(plan.Palette.MonoFont, "700", fontSize)
	lblFace := lc.Fonts.FaceByID(plan.Palette.BodyFont, "400", 24*lc.Scale)

	cx, cy := item.Box.Center()
	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	dc.SetFontFace(face)
	w := measureString(face, full)
	padX := 22 * lc.Scale
	slotH := fontSize * 1.28
	slotW := math.Min(item.Box.W*0.92, w+padX*2)

	sy := cy - slotH/2
	if label != "" {
		sy -= 18 * lc.Scale
	}
	DrawCardShadow(dc, cx-slotW/2, sy, slotW, slotH, 14*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(cx-slotW/2, sy, slotW, slotH, 14*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	// Clip and draw scrolling digit reel
	dc.Push()
	dc.DrawRoundedRectangle(cx-slotW/2, sy, slotW, slotH, 14*lc.Scale)
	dc.Clip()
	subFrac := val*10 - math.Floor(val*10)
	rollY := (subFrac - 0.5) * 4 * lc.Scale * (1.0 - p)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.DrawStringAnchored(full, cx, sy+slotH*0.56+rollY, 0.5, 0.35)
	dc.ResetClip()
	dc.Pop()

	if label != "" {
		dc.SetFontFace(lblFace)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored(label, cx, sy+slotH+28*lc.Scale, 0.5, 0.35)
	}
	dc.Pop()
}

func drawAreaChart(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	// Delegate cleanly to LineChart core styling with rich multi-stop vertical fill emphasis
	drawLineChart(dc, lc, plan, item, localT, anim, rawP, eased)
}

func drawDonutChart(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	labels := toStringSlice(c.Props["labels"])
	values := toFloatSlice(c.Props["values"])
	title := strProp(c.Props, "title", "")
	centerLabel := strProp(c.Props, "centerLabel", "")
	delay := numProp(c.Props, "delay", 0.0)

	n := len(labels)
	if len(values) < n {
		n = len(values)
	}
	if n == 0 {
		return
	}
	total := 0.0
	for i := 0; i < n; i++ {
		total += math.Max(0, values[i])
	}
	if total <= 0 {
		total = 1
	}

	boxW := math.Min(item.Box.W, lc.Safe.W*0.86)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.76)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, boxW, boxH, 16*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	if title != "" {
		tf := lc.Fonts.FaceByID(plan.Palette.DisplayFont, "700", 22*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawString(title, x+28*lc.Scale, y+38*lc.Scale)
	}

	ringR := math.Min(boxW*0.24, boxH*0.30)
	ringX := x + boxW*0.34
	ringY := cy + 10*lc.Scale
	sweepP := motion.Ease("ease-out-expo", motion.Progress(localT, delay+0.15, 0.9))

	palette := []color.RGBA{
		plan.Palette.Accent,
		plan.Palette.Success,
		plan.Palette.Text,
		plan.Palette.Muted,
		plan.Palette.Danger,
	}

	dc.SetLineWidth(math.Max(14*lc.Scale, ringR*0.32))
	dc.SetLineCapButt()
	ang := -math.Pi / 2
	for i := 0; i < n; i++ {
		span := (math.Max(0, values[i]) / total) * 2 * math.Pi * sweepP
		if span <= 0.01 {
			continue
		}
		col := palette[i%len(palette)]
		dc.SetColor(ColorWithAlpha(col, alpha))
		dc.DrawArc(ringX, ringY, ringR, ang, ang+span-0.04)
		dc.Stroke()
		ang += span
	}

	if centerLabel != "" {
		cf := lc.Fonts.FaceByID(plan.Palette.MonoFont, "700", math.Max(16*lc.Scale, ringR*0.30))
		dc.SetFontFace(cf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawStringAnchored(centerLabel, ringX, ringY, 0.5, 0.35)
	}

	// Legend on right side
	lf := lc.Fonts.FaceByID(plan.Palette.BodyFont, "400", 16*lc.Scale)
	dc.SetFontFace(lf)
	legX := x + boxW*0.60
	legY := ringY - float64(n-1)*15*lc.Scale
	for i := 0; i < n; i++ {
		col := palette[i%len(palette)]
		ly := legY + float64(i)*30*lc.Scale
		dc.SetColor(ColorWithAlpha(col, alpha))
		dc.DrawRoundedRectangle(legX, ly-6*lc.Scale, 12*lc.Scale, 12*lc.Scale, 3*lc.Scale)
		dc.Fill()
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		pct := int(math.Round(values[i] / total * 100))
		dc.DrawString(fmt.Sprintf("%s (%d%%)", labels[i], pct), legX+20*lc.Scale, ly+5*lc.Scale)
	}
	dc.Pop()
}

func drawSplitBar(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	lLabel := strProp(c.Props, "leftLabel", "A")
	lVal := numProp(c.Props, "leftValue", 10)
	rLabel := strProp(c.Props, "rightLabel", "B")
	rVal := numProp(c.Props, "rightValue", 100)
	title := strProp(c.Props, "title", "")
	unit := strProp(c.Props, "unit", "")
	delay := numProp(c.Props, "delay", 0.0)

	maxV := math.Max(1, math.Max(lVal, rVal))
	boxW := math.Min(item.Box.W, lc.Safe.W*0.86)
	boxH := math.Min(item.Box.H, 250*lc.Scale)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, boxW, boxH, 16*lc.Scale, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	topPad := 20 * lc.Scale
	if title != "" {
		topPad = 56 * lc.Scale
		tf := lc.Fonts.FaceByID(plan.Palette.DisplayFont, "700", 20*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawString(title, x+28*lc.Scale, y+34*lc.Scale)
	}

	barP := motion.Ease("ease-out-expo", motion.Progress(localT, delay+0.2, 0.85))
	trackX := x + 28*lc.Scale
	trackW := boxW - 56*lc.Scale
	availH := boxH - topPad - 18*lc.Scale
	barH := math.Min(30*lc.Scale, math.Max(16*lc.Scale, availH*0.24))
	row1Y := y + topPad + availH*0.28
	row2Y := y + topPad + availH*0.72

	lblF := lc.Fonts.FaceByID(plan.Palette.BodyFont, "700", 15*lc.Scale)
	valF := lc.Fonts.FaceByID(plan.Palette.MonoFont, "700", 15*lc.Scale)

	rows := []struct {
		lbl string
		val float64
		col color.RGBA
		ry  float64
	}{
		{lLabel, lVal, plan.Palette.Accent, row1Y},
		{rLabel, rVal, plan.Palette.Muted, row2Y},
	}

	for _, r := range rows {
		dc.SetFontFace(lblF)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawString(r.lbl, trackX, r.ry-10*lc.Scale)

		curV := r.val * barP
		dc.SetFontFace(valF)
		dc.SetColor(ColorWithAlpha(r.col, alpha))
		dc.DrawStringAnchored(fmt.Sprintf("%.0f%s", curV, unit), trackX+trackW, r.ry-10*lc.Scale, 1.0, 0)

		dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.5*alpha))
		dc.DrawRoundedRectangle(trackX, r.ry, trackW, barH, 8*lc.Scale)
		dc.Fill()

		fw := math.Max(barH, trackW*(r.val/maxV)*barP)
		dc.SetColor(ColorWithAlpha(r.col, alpha))
		dc.DrawRoundedRectangle(trackX, r.ry, fw, barH, 8*lc.Scale)
		dc.Fill()
	}
	dc.Pop()
}
