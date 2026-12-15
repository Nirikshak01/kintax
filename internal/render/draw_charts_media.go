package render

import (
	"fmt"
	"image"
	"image/color"
	"math"
	"strings"
	"sync"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

var rasterAssetCache sync.Map // key: string -> image.Image

func drawBarChart(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	labels := toStringSlice(c.Props["labels"])
	values := toFloatSlice(c.Props["values"])
	title := strProp(c.Props, "title", "")
	delay := numProp(c.Props, "delay", 0.0)
	barCol := plan.Palette.Accent
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			barCol = parsed
		}
	}

	n := len(labels)
	if len(values) < n {
		n = len(values)
	}
	if n == 0 {
		return
	}
	maxVal := 1.0
	for i := 0; i < n; i++ {
		if values[i] > maxVal {
			maxVal = values[i]
		}
	}

	boxW := math.Min(item.Box.W, lc.Safe.W*0.86)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.76)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2

	padX := math.Min(44*lc.Scale, boxW*0.12)
	topPad := math.Min(36*lc.Scale, boxH*0.16)
	if title != "" {
		topPad = math.Min(84*lc.Scale, boxH*0.26)
	}
	botPad := math.Min(46*lc.Scale, boxH*0.18)
	plotW := boxW - padX*2
	plotH := boxH - topPad - botPad
	if plotW < 40 || plotH < 40 {
		return
	}

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	if title != "" {
		tf := lc.Fonts.Face(assets.FontInterSemiBold, 24*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawString(title, x+padX, y+38*lc.Scale)
	}

	// Gridlines
	plotY := y + topPad
	dc.SetLineWidth(1 * lc.Scale)
	for g := 0; g <= 3; g++ {
		gy := plotY + plotH*float64(g)/3.0
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.55*alpha))
		dc.DrawLine(x+padX, gy, x+padX+plotW, gy)
		dc.Stroke()
	}

	slotW := plotW / float64(n)
	barW := math.Min(slotW*0.62, 72*lc.Scale)
	lblFace := lc.Fonts.Face(assets.FontInterRegular, math.Min(16*lc.Scale, slotW*0.24))
	valFace := lc.Fonts.Face(assets.FontJetBrainsBold, math.Min(15*lc.Scale, barW*0.36))

	for i := 0; i < n; i++ {
		bp := motion.Ease("overshoot", motion.Progress(localT, delay+float64(i)*0.08, 0.62))
		bh := math.Min(plotH, math.Max(0, (values[i]/maxVal)*plotH*bp))
		bx := x + padX + float64(i)*slotW + (slotW-barW)/2
		by := plotY + plotH - bh

		col := barCol
		if i == n-1 {
			col = plan.Palette.Accent
		} else if strProp(c.Props, "color", "") == "" {
			// Monochrome bars with final bar highlighted by accent
			col = plan.Palette.Text
		}
		dc.SetColor(ColorWithAlpha(col, alpha))
		if bh > 2 {
			dc.DrawRoundedRectangle(bx, by, barW, bh, 6*lc.Scale)
			dc.Fill()
		}

		// Value above bar
		if bp > 0.3 {
			dc.SetFontFace(valFace)
			dc.SetColor(ColorWithAlpha(plan.Palette.Text, bp*alpha))
			dc.DrawStringAnchored(formatCompactNumber(values[i]*bp), bx+barW/2, by-10*lc.Scale, 0.5, 0)
		}

		// Label below baseline
		dc.SetFontFace(lblFace)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored(labels[i], bx+barW/2, plotY+plotH+24*lc.Scale, 0.5, 0)
	}
	dc.Pop()
}

func drawLineChart(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	labels := toStringSlice(c.Props["labels"])
	values := toFloatSlice(c.Props["values"])
	title := strProp(c.Props, "title", "")
	delay := numProp(c.Props, "delay", 0.0)
	lineCol := plan.Palette.Accent
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			lineCol = parsed
		}
	}

	n := len(labels)
	if len(values) < n {
		n = len(values)
	}
	if n < 2 {
		return
	}
	minVal, maxVal := values[0], values[0]
	for i := 1; i < n; i++ {
		if values[i] < minVal {
			minVal = values[i]
		}
		if values[i] > maxVal {
			maxVal = values[i]
		}
	}
	if minVal > 0 {
		minVal = 0
	}
	span := maxVal - minVal
	if span <= 0 {
		span = 1
	}

	boxW := math.Min(item.Box.W, lc.Safe.W*0.86)
	boxH := math.Min(item.Box.H, lc.Safe.H*0.76)
	cx, cy := item.Box.Center()
	x := cx - boxW/2
	y := cy - boxH/2

	padX := 48 * lc.Scale
	topPad := 38 * lc.Scale
	if title != "" {
		topPad = 82 * lc.Scale
	}
	botPad := 46 * lc.Scale
	plotW := boxW - padX*2
	plotH := boxH - topPad - botPad
	plotY := y + topPad

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, boxW, boxH, 16*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	if title != "" {
		tf := lc.Fonts.Face(assets.FontInterSemiBold, 24*lc.Scale)
		dc.SetFontFace(tf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.DrawString(title, x+padX, y+38*lc.Scale)
	}

	// Gridlines
	dc.SetLineWidth(1 * lc.Scale)
	for g := 0; g <= 3; g++ {
		gy := plotY + plotH*float64(g)/3.0
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.5*alpha))
		dc.DrawLine(x+padX, gy, x+padX+plotW, gy)
		dc.Stroke()
	}

	pts := make([][2]float64, n)
	for i := 0; i < n; i++ {
		px := x + padX + plotW*float64(i)/float64(n-1)
		py := plotY + plotH*(1.0-(values[i]-minVal)/span)
		pts[i] = [2]float64{px, py}
	}

	prog := motion.Ease("ease-out", motion.Progress(localT, delay+0.15, 0.9))
	if prog > 0.01 {
		maxSeg := prog * float64(n-1)
		fullSegs := int(math.Floor(maxSeg))
		frac := maxSeg - float64(fullSegs)

		// Soft translucent area under line
		dc.MoveTo(pts[0][0], plotY+plotH)
		dc.LineTo(pts[0][0], pts[0][1])
		lastX, lastY := pts[0][0], pts[0][1]
		for i := 1; i <= fullSegs && i < n; i++ {
			dc.LineTo(pts[i][0], pts[i][1])
			lastX, lastY = pts[i][0], pts[i][1]
		}
		if fullSegs < n-1 && frac > 0 {
			lastX = motion.Lerp(pts[fullSegs][0], pts[fullSegs+1][0], frac)
			lastY = motion.Lerp(pts[fullSegs][1], pts[fullSegs+1][1], frac)
			dc.LineTo(lastX, lastY)
		}
		dc.LineTo(lastX, plotY+plotH)
		dc.ClosePath()
		dc.SetColor(ColorWithAlpha(lineCol, 0.14*alpha))
		dc.Fill()

		// Line stroke
		dc.MoveTo(pts[0][0], pts[0][1])
		for i := 1; i <= fullSegs && i < n; i++ {
			dc.LineTo(pts[i][0], pts[i][1])
		}
		if fullSegs < n-1 && frac > 0 {
			dc.LineTo(lastX, lastY)
		}
		dc.SetColor(ColorWithAlpha(lineCol, alpha))
		dc.SetLineWidth(4 * lc.Scale)
		dc.SetLineCapRound()
		dc.SetLineJoinRound()
		dc.Stroke()

		// Dots + moving glowing tracker head
		for i := 0; i <= fullSegs && i < n; i++ {
			dc.SetColor(ColorWithAlpha(lineCol, alpha))
			dc.DrawCircle(pts[i][0], pts[i][1], 5.5*lc.Scale)
			dc.FillPreserve()
			dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
			dc.SetLineWidth(2 * lc.Scale)
			dc.Stroke()
		}
		if fullSegs < n-1 || prog < 1.0 {
			dc.SetColor(ColorWithAlpha(lineCol, 0.28*alpha))
			dc.DrawCircle(lastX, lastY, 13*lc.Scale)
			dc.Fill()
			dc.SetColor(ColorWithAlpha(lineCol, alpha))
			dc.DrawCircle(lastX, lastY, 6*lc.Scale)
			dc.Fill()
		}
	}

	lblFace := lc.Fonts.Face(assets.FontInterRegular, 14*lc.Scale)
	dc.SetFontFace(lblFace)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
	for i := 0; i < n; i++ {
		dc.DrawStringAnchored(labels[i], pts[i][0], plotY+plotH+24*lc.Scale, 0.5, 0)
	}
	dc.Pop()
}

func drawIcon(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, anim string, rawP, eased float64) {
	c := item.Comp
	name := strProp(c.Props, "name", "star")
	sz := int(math.Round(numProp(c.Props, "size", 64) * lc.Scale))
	if sz < 16 {
		sz = 16
	}
	col := plan.Palette.Accent
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}

	cx, cy := item.Box.Center()
	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)

	key := fmt.Sprintf("icon:%s:%d:%s", name, sz, ColorHex(col))
	var img image.Image
	if cached, ok := rasterAssetCache.Load(key); ok {
		img = cached.(image.Image)
	} else if svgBytes, _, err := assets.ResolveIcon(name, DefaultCacheDir()); err == nil {
		if rast, err := assets.RasterizeSVG(svgBytes, sz, sz, &col); err == nil {
			rasterAssetCache.Store(key, rast)
			img = rast
		}
	}

	if img != nil {
		dc.DrawImageAnchored(img, int(math.Round(cx)), int(math.Round(cy)), 0.5, 0.5)
	} else {
		// Clean offline built-in geometric vector fallback
		drawOfflineVectorIcon(dc, name, cx, cy, float64(sz)*0.44, ColorWithAlpha(col, alpha), lc.Scale)
	}
	dc.Pop()
}

func drawOfflineVectorIcon(dc *gg.Context, name string, cx, cy, r float64, col color.Color, scale float64) {
	dc.SetColor(col)
	dc.SetLineWidth(math.Max(2.5*scale, r*0.14))
	dc.SetLineCapRound()
	dc.SetLineJoinRound()

	low := strings.ToLower(name)
	switch {
	case strings.Contains(low, "check"):
		dc.DrawCircle(cx, cy, r)
		dc.Stroke()
		dc.MoveTo(cx-r*0.42, cy)
		dc.LineTo(cx-r*0.1, cy+r*0.32)
		dc.LineTo(cx+r*0.44, cy-r*0.28)
		dc.Stroke()
	case strings.Contains(low, "arrow"):
		dc.MoveTo(cx-r*0.65, cy)
		dc.LineTo(cx+r*0.65, cy)
		dc.MoveTo(cx+r*0.2, cy-r*0.45)
		dc.LineTo(cx+r*0.65, cy)
		dc.LineTo(cx+r*0.2, cy+r*0.45)
		dc.Stroke()
	case strings.Contains(low, "bolt") || strings.Contains(low, "zap"):
		dc.MoveTo(cx+r*0.12, cy-r*0.85)
		dc.LineTo(cx-r*0.5, cy+r*0.1)
		dc.LineTo(cx+r*0.02, cy+r*0.1)
		dc.LineTo(cx-r*0.18, cy+r*0.85)
		dc.LineTo(cx+r*0.52, cy-r*0.12)
		dc.LineTo(cx+r*0.0, cy-r*0.12)
		dc.ClosePath()
		dc.Fill()
	case strings.Contains(low, "play"):
		dc.MoveTo(cx-r*0.42, cy-r*0.62)
		dc.LineTo(cx+r*0.68, cy)
		dc.LineTo(cx-r*0.42, cy+r*0.62)
		dc.ClosePath()
		dc.Fill()
	case strings.Contains(low, "code"):
		dc.MoveTo(cx-r*0.35, cy-r*0.45)
		dc.LineTo(cx-r*0.75, cy)
		dc.LineTo(cx-r*0.35, cy+r*0.45)
		dc.MoveTo(cx+r*0.35, cy-r*0.45)
		dc.LineTo(cx+r*0.75, cy)
		dc.LineTo(cx+r*0.35, cy+r*0.45)
		dc.Stroke()
	default:
		// Crisp 4-point sparkle/star
		dc.MoveTo(cx, cy-r)
		dc.LineTo(cx+r*0.28, cy-r*0.28)
		dc.LineTo(cx+r, cy)
		dc.LineTo(cx+r*0.28, cy+r*0.28)
		dc.LineTo(cx, cy+r)
		dc.LineTo(cx-r*0.28, cy+r*0.28)
		dc.LineTo(cx-r, cy)
		dc.LineTo(cx-r*0.28, cy-r*0.28)
		dc.ClosePath()
		dc.Fill()
	}
}

func drawEmoji(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, anim string, rawP, eased float64) {
	c := item.Comp
	ch := strProp(c.Props, "char", "✨")
	sz := int(math.Round(numProp(c.Props, "size", 72) * lc.Scale))
	if sz < 20 {
		sz = 20
	}

	cx, cy := item.Box.Center()
	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)

	key := fmt.Sprintf("emoji:%s:%d", ch, sz)
	var img image.Image
	if cached, ok := rasterAssetCache.Load(key); ok {
		img = cached.(image.Image)
	} else if svgBytes, _, err := assets.ResolveEmoji(ch, DefaultCacheDir()); err == nil {
		if rast, err := assets.RasterizeSVG(svgBytes, sz, sz, nil); err == nil {
			rasterAssetCache.Store(key, rast)
			img = rast
		}
	}

	if img != nil {
		dc.DrawImageAnchored(img, int(math.Round(cx)), int(math.Round(cy)), 0.5, 0.5)
	} else {
		// Clean offline vector glyph fallback
		r := float64(sz) * 0.48
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
		dc.DrawCircle(cx, cy, r)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.SetLineWidth(2 * lc.Scale)
		dc.Stroke()
		drawOfflineVectorIcon(dc, "sparkle", cx, cy, r*0.55, plan.Palette.Accent, lc.Scale)
	}
	dc.Pop()
}

func drawImage(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	src := strProp(c.Props, "src", "")
	fit := strings.ToLower(strProp(c.Props, "fit", "contain"))
	caption := strProp(c.Props, "caption", "")
	zoomStart := numProp(c.Props, "zoomStart", 1.0)
	zoomEnd := numProp(c.Props, "zoomEnd", 1.0)
	panX := numProp(c.Props, "panX", 0.0)
	panY := numProp(c.Props, "panY", 0.0)
	isBg := item.Anchor == "bg" || strings.EqualFold(strProp(c.Props, "layer", ""), "bg")
	defaultRadius := 14.0
	if isBg {
		defaultRadius = 0.0
	}
	radius := numProp(c.Props, "radius", defaultRadius) * lc.Scale
	if zoomStart <= 0 {
		zoomStart = 1.0
	}
	if zoomEnd <= 0 {
		zoomEnd = 1.0
	}

	var boxW, boxH, cx, cy float64
	if isBg {
		boxW = lc.W
		boxH = lc.H
		cx = lc.W * 0.5
		cy = lc.H * 0.5
		if anim == "spring-pop" || anim == "" {
			anim = "none"
		}
	} else {
		boxW = math.Min(item.Box.W, lc.Safe.W*0.92)
		boxH = math.Min(item.Box.H, lc.Safe.H*0.84)
		if caption != "" {
			boxH -= 32 * lc.Scale
		}
		cx, cy = item.Box.Center()
		if caption != "" {
			cy -= 14 * lc.Scale
		}
	}

	dc.Push()
	alpha := 1.0
	if isBg && anim == "none" {
		alpha = 1.0
	} else {
		alpha = applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	}

	var img image.Image
	if cached, ok := rasterAssetCache.Load("img:" + src); ok {
		img = cached.(image.Image)
	} else if src != "" {
		if loaded, _, err := assets.LoadImage(src, DefaultCacheDir()); err == nil {
			rgba := toRGBAImage(loaded)
			rasterAssetCache.Store("img:"+src, rgba)
			img = rgba
		}
	}

	if img != nil {
		sb := img.Bounds()
		sw, sh := float64(sb.Dx()), float64(sb.Dy())
		if sw > 0 && sh > 0 {
			dur := 3.0
			if sc != nil && sc.DurationSec > 0 {
				dur = sc.DurationSec
			}
			kbP := motion.Ease("ease-in-out", motion.Clamp01(localT/dur))
			kbZoom := motion.Lerp(zoomStart, zoomEnd, kbP)
			fx, fy := ResolveFocalPoint(c, "img:"+src, img)

			sx := boxW / sw
			sy := boxH / sh

			if fit == "blur-fill" {
				clipX := cx - boxW/2
				clipY := cy - boxH/2
				if !isBg {
					DrawCardShadow(dc, clipX, clipY, boxW, boxH, radius, alpha, lc.Scale, plan.Palette.IsDark)
				}
				dc.DrawRoundedRectangle(clipX, clipY, boxW, boxH, radius)
				dc.Clip()

				// 1. Blurred smart-cover backdrop filling full box
				DrawBlurFillBackdropCached(dc, img, clipX, clipY, boxW, boxH, fx, fy, alpha)

				// 2. Crisp contain foreground centered inside box
				containScale := math.Min(sx, sy) * kbZoom
				fgW := sw * containScale
				fgH := sh * containScale
				fgX := cx - fgW/2 + panX*kbP*lc.Scale
				fgY := cy - fgH/2 + panY*kbP*lc.Scale
				DrawCardShadow(dc, fgX, fgY, fgW, fgH, 8*lc.Scale, alpha*0.8, lc.Scale, true)
				drawFastScaledImage(dc, img, fgX, fgY, fgW, fgH, alpha)
				dc.ResetClip()

				if !isBg && radius > 0 {
					dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.75*alpha))
					dc.SetLineWidth(1.5 * lc.Scale)
					dc.DrawRoundedRectangle(clipX, clipY, boxW, boxH, radius)
					dc.Stroke()
				}
			} else {
				baseScale := math.Min(sx, sy)
				if fit == "cover" {
					baseScale = math.Max(sx, sy)
				}
				scale := baseScale * kbZoom
				dw := sw * scale
				dh := sh * scale
				clipW := math.Min(sw*baseScale, boxW)
				clipH := math.Min(sh*baseScale, boxH)
				if fit == "cover" || isBg {
					clipW = boxW
					clipH = boxH
				}
				clipX := cx - clipW/2
				clipY := cy - clipH/2

				var x0, y0 float64
				if fit == "cover" {
					offX, offY := ComputeSmartCoverOffset(dw, dh, clipW, clipH, fx, fy)
					x0 = clipX + offX + panX*kbP*lc.Scale
					y0 = clipY + offY + panY*kbP*lc.Scale
					// Keep edges sealed inside clip rect
					if x0 > clipX {
						x0 = clipX
					}
					if x0 < clipX+clipW-dw {
						x0 = clipX + clipW - dw
					}
					if y0 > clipY {
						y0 = clipY
					}
					if y0 < clipY+clipH-dh {
						y0 = clipY + clipH - dh
					}
				} else {
					x0 = cx - dw/2 + panX*kbP*lc.Scale
					y0 = cy - dh/2 + panY*kbP*lc.Scale
				}

				if !isBg {
					DrawCardShadow(dc, clipX, clipY, clipW, clipH, radius, alpha, lc.Scale, plan.Palette.IsDark)
				}
				dc.DrawRoundedRectangle(clipX, clipY, clipW, clipH, radius)
				dc.Clip()
				if isIdentityTransform(dc) && alpha >= 0.99 && radius <= 0.1 {
					drawFastCoverDirect(dc, img, x0, y0, dw, dh, clipX, clipY, clipW, clipH)
				} else {
					drawFastScaledImage(dc, img, x0, y0, dw, dh, alpha)
				}
				dc.ResetClip()

				if !isBg && radius > 0 {
					dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.75*alpha))
					dc.SetLineWidth(1.5 * lc.Scale)
					dc.DrawRoundedRectangle(clipX, clipY, clipW, clipH, radius)
					dc.Stroke()
				}
			}

			if isBg {
				hasTop, hasBottom, hasCenter := AnalyzeSceneScrimRegions(sc, c)
				scrimMode := strProp(c.Props, "scrim", "auto")
				DrawContrastScrim(dc, 0, 0, lc.W, lc.H, scrimMode, hasTop, hasBottom, hasCenter, alpha)
			}
		}
	} else {
		// Graceful placeholder frame if local path/URL not found
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
		dc.DrawRoundedRectangle(cx-boxW/2, cy-boxH/2, boxW, boxH, math.Max(0, radius))
		dc.FillPreserve()
		if !isBg {
			dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
			dc.SetLineWidth(1.5 * lc.Scale)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		face := lc.Fonts.Face(assets.FontJetBrainsRegular, 16*lc.Scale)
		dc.SetFontFace(face)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored("Image: "+src, cx, cy, 0.5, 0.35)
	}

	if caption != "" && !isBg {
		cf := lc.Fonts.Face(assets.FontInterRegular, math.Max(18*lc.Scale, 17*lc.Scale))
		dc.SetFontFace(cf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawStringAnchored(caption, cx, cy+boxH/2+24*lc.Scale, 0.5, 0)
	}
	dc.Pop()
}

func toStringSlice(raw any) []string {
	arr, ok := raw.([]any)
	if !ok {
		return nil
	}
	out := make([]string, len(arr))
	for i, el := range arr {
		out[i] = openui.ToString(el)
	}
	return out
}

func toFloatSlice(raw any) []float64 {
	arr, ok := raw.([]any)
	if !ok {
		return nil
	}
	out := make([]float64, len(arr))
	for i, el := range arr {
		out[i] = openui.ToNumber(el)
	}
	return out
}

func formatCompactNumber(v float64) string {
	if math.Abs(v-math.Round(v)) < 0.05 {
		return fmt.Sprintf("%d", int64(math.Round(v)))
	}
	return fmt.Sprintf("%.1f", v)
}
