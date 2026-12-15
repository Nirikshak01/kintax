package render

import (
	"fmt"
	"image"
	"image/color"
	"math"
	"sort"
	"strings"
	"sync"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
	"golang.org/x/image/draw"
)

var focalPointCache sync.Map // key: string -> [2]float64

// DetectFocalPoint estimates the primary subject focal point (fx, fy in [0..1])
// using edge-gradient saliency, border-contrast separation, and portrait upper-bias.
func DetectFocalPoint(img image.Image) (float64, float64) {
	if img == nil {
		return 0.5, 0.35
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w < 4 || h < 4 {
		return 0.5, 0.35
	}

	const grid = 48
	var lum [grid][grid]float64
	var sat [grid][grid]float64

	for gy := 0; gy < grid; gy++ {
		sy := b.Min.Y + (gy*h)/grid
		if sy >= b.Max.Y {
			sy = b.Max.Y - 1
		}
		for gx := 0; gx < grid; gx++ {
			sx := b.Min.X + (gx*w)/grid
			if sx >= b.Max.X {
				sx = b.Max.X - 1
			}
			r, g, bl, _ := img.At(sx, sy).RGBA()
			fr := float64(r) / 65535.0
			fg := float64(g) / 65535.0
			fb := float64(bl) / 65535.0
			lum[gy][gx] = 0.299*fr + 0.587*fg + 0.114*fb
			mx := math.Max(fr, math.Max(fg, fb))
			mn := math.Min(fr, math.Min(fg, fb))
			sat[gy][gx] = mx - mn
		}
	}

	// Estimate border luminance (outer ring) so subject separating from background scores high
	borderSum := 0.0
	borderCnt := 0
	for i := 0; i < grid; i++ {
		borderSum += lum[0][i] + lum[grid-1][i] + lum[i][0] + lum[i][grid-1]
		borderCnt += 4
	}
	borderMean := borderSum / float64(borderCnt)

	type cell struct {
		x, y, s float64
	}
	cells := make([]cell, 0, (grid-2)*(grid-2))
	for gy := 1; gy < grid-1; gy++ {
		ny := (float64(gy) + 0.5) / grid
		for gx := 1; gx < grid-1; gx++ {
			nx := (float64(gx) + 0.5) / grid
			gxGrad := math.Abs(lum[gy][gx+1] - lum[gy][gx-1])
			gyGrad := math.Abs(lum[gy+1][gx] - lum[gy-1][gx])
			grad := gxGrad + gyGrad
			bDiff := math.Abs(lum[gy][gx] - borderMean)
			// Mild center-upper prior (helps keep faces/heads framed in portrait shots)
			dx := nx - 0.5
			dy := ny - 0.36
			prior := 0.85 + 0.30*math.Exp(-(dx*dx+dy*dy)/0.25)
			score := (grad*2.2 + bDiff*1.1 + sat[gy][gx]*0.5) * prior
			cells = append(cells, cell{x: nx, y: ny, s: score})
		}
	}

	sort.Slice(cells, func(i, j int) bool {
		return cells[i].s > cells[j].s
	})

	topN := len(cells) / 5
	if topN < 8 {
		topN = len(cells)
	}
	var sumW, sumX, sumY float64
	for i := 0; i < topN; i++ {
		if cells[i].s <= 0.01 {
			continue
		}
		sumW += cells[i].s
		sumX += cells[i].x * cells[i].s
		sumY += cells[i].y * cells[i].s
	}
	if sumW <= 1e-6 {
		return 0.5, 0.35
	}
	fx := math.Max(0.10, math.Min(0.90, sumX/sumW))
	fy := math.Max(0.10, math.Min(0.90, sumY/sumW))
	return fx, fy
}

// ResolveFocalPoint returns manual (focalX, focalY) if provided in [0..1], or auto-detects and caches saliency.
func ResolveFocalPoint(c *openui.ComponentValue, cacheKey string, img image.Image) (float64, float64) {
	hasManualX := false
	hasManualY := false
	fx := 0.5
	fy := 0.35
	if c != nil {
		if v, ok := c.Props["focalX"]; ok && v != nil {
			fx = motion.Clamp01(numProp(c.Props, "focalX", 0.5))
			hasManualX = true
		}
		if v, ok := c.Props["focalY"]; ok && v != nil {
			fy = motion.Clamp01(numProp(c.Props, "focalY", 0.35))
			hasManualY = true
		}
	}
	if hasManualX && hasManualY {
		return fx, fy
	}
	var autoX, autoY float64
	if cacheKey != "" {
		if cached, ok := focalPointCache.Load(cacheKey); ok {
			pt := cached.([2]float64)
			autoX, autoY = pt[0], pt[1]
		} else if img != nil {
			autoX, autoY = DetectFocalPoint(img)
			focalPointCache.Store(cacheKey, [2]float64{autoX, autoY})
		} else {
			autoX, autoY = 0.5, 0.35
		}
	} else if img != nil {
		autoX, autoY = DetectFocalPoint(img)
	} else {
		autoX, autoY = 0.5, 0.35
	}
	if !hasManualX {
		fx = autoX
	}
	if !hasManualY {
		fy = autoY
	}
	return fx, fy
}

// ComputeSmartCoverOffset returns top-left draw offset (offX, offY) relative to (boxX, boxY)
// so scaled image (dw, dh) covers (boxW, boxH) centered as closely as possible on (fx, fy)
// without leaving any empty borders.
func ComputeSmartCoverOffset(dw, dh, boxW, boxH, fx, fy float64) (float64, float64) {
	offX := boxW*0.5 - fx*dw
	offY := boxH*0.5 - fy*dh
	if dw <= boxW {
		offX = (boxW - dw) * 0.5
	} else {
		if offX > 0 {
			offX = 0
		}
		if offX < boxW-dw {
			offX = boxW - dw
		}
	}
	if dh <= boxH {
		offY = (boxH - dh) * 0.5
	} else {
		if offY > 0 {
			offY = 0
		}
		if offY < boxH-dh {
			offY = boxH - dh
		}
	}
	return offX, offY
}

// IsBackgroundMedia determines whether an Image or VideoClip should act as a full-bleed background layer.
func IsBackgroundMedia(c *openui.ComponentValue, sc *ScenePlan) bool {
	if c == nil || (c.Type != "Image" && c.Type != "VideoClip") {
		return false
	}
	layer := strings.ToLower(strProp(c.Props, "layer", "auto"))
	if layer == "bg" || layer == "background" {
		return true
	}
	if layer == "foreground" || layer == "fg" {
		return false
	}
	anchor := strings.ToLower(strProp(c.Props, "anchor", "center"))
	if anchor != "" && anchor != "center" && anchor != "auto" {
		return false
	}
	fit := strings.ToLower(strProp(c.Props, "fit", ""))
	if c.Type == "Image" && fit == "" {
		fit = "contain"
	}
	if c.Type == "VideoClip" && fit == "" {
		fit = "cover"
	}
	if fit != "cover" && fit != "blur-fill" {
		return false
	}
	if sc == nil {
		return false
	}
	if strings.EqualFold(sc.Layout, "split") {
		return false
	}
	// If another foreground/overlay element (title, captions, lower third, badge, stat, etc.) shares the scene,
	// promote full-center cover/blur-fill media to a full-bleed background layer with scrim.
	for _, v := range sc.Visuals {
		if v == nil || v == c {
			continue
		}
		return true
	}
	// Even alone, VideoClip with cover or blur-fill fills edge-to-edge cleanly.
	return c.Type == "VideoClip" || fit == "blur-fill"
}

// AnalyzeSceneScrimRegions checks whether a scene has top, bottom, or center foreground overlays over background media.
func AnalyzeSceneScrimRegions(sc *ScenePlan, bgComp *openui.ComponentValue) (hasTop, hasBottom, hasCenter bool) {
	if sc == nil {
		return false, false, false
	}
	for _, v := range sc.Visuals {
		if v == nil || v == bgComp {
			continue
		}
		switch v.Type {
		case "Captions", "LowerThird":
			anc := strings.ToLower(strProp(v.Props, "anchor", "bottom"))
			if strings.Contains(anc, "top") {
				hasTop = true
			} else {
				hasBottom = true
			}
		default:
			anc := strings.ToLower(strProp(v.Props, "anchor", "center"))
			if strings.Contains(anc, "top") {
				hasTop = true
			} else if strings.Contains(anc, "bottom") {
				hasBottom = true
			} else {
				hasCenter = true
			}
		}
	}
	return hasTop, hasBottom, hasCenter
}

// DrawContrastScrim paints a directional dark gradient scrim over a background layer so overlaid titles/captions stay crisp.
func DrawContrastScrim(dc *gg.Context, x, y, w, h float64, mode string, hasTop, hasBottom, hasCenter bool, alpha float64) {
	m := strings.ToLower(strings.TrimSpace(mode))
	if m == "none" || alpha <= 0.01 {
		return
	}
	if m == "" || m == "auto" {
		if hasCenter {
			dc.SetColor(color.NRGBA{6, 8, 14, uint8(92 * alpha)})
			dc.DrawRectangle(x, y, w, h)
			dc.Fill()
		}
		if hasTop {
			g := gg.NewLinearGradient(x, y, x, y+h*0.38)
			g.AddColorStop(0, color.NRGBA{6, 8, 14, uint8(168 * alpha)})
			g.AddColorStop(1, color.NRGBA{6, 8, 14, 0})
			dc.SetFillStyle(g)
			dc.DrawRectangle(x, y, w, h*0.38)
			dc.Fill()
		}
		if hasBottom {
			g := gg.NewLinearGradient(x, y+h*0.55, x, y+h)
			g.AddColorStop(0, color.NRGBA{6, 8, 14, 0})
			g.AddColorStop(1, color.NRGBA{6, 8, 14, uint8(185 * alpha)})
			dc.SetFillStyle(g)
			dc.DrawRectangle(x, y+h*0.55, w, h*0.45)
			dc.Fill()
		}
		if !hasTop && !hasBottom && !hasCenter {
			dc.SetColor(color.NRGBA{6, 8, 14, uint8(64 * alpha)})
			dc.DrawRectangle(x, y, w, h)
			dc.Fill()
		}
		return
	}
	if m == "dark" || m == "full" {
		dc.SetColor(color.NRGBA{6, 8, 14, uint8(115 * alpha)})
		dc.DrawRectangle(x, y, w, h)
		dc.Fill()
		return
	}
	if m == "top" {
		g := gg.NewLinearGradient(x, y, x, y+h*0.45)
		g.AddColorStop(0, color.NRGBA{6, 8, 14, uint8(185 * alpha)})
		g.AddColorStop(1, color.NRGBA{6, 8, 14, 0})
		dc.SetFillStyle(g)
		dc.DrawRectangle(x, y, w, h*0.45)
		dc.Fill()
		return
	}
	if m == "bottom" {
		g := gg.NewLinearGradient(x, y+h*0.5, x, y+h)
		g.AddColorStop(0, color.NRGBA{6, 8, 14, 0})
		g.AddColorStop(1, color.NRGBA{6, 8, 14, uint8(195 * alpha)})
		dc.SetFillStyle(g)
		dc.DrawRectangle(x, y+h*0.5, w, h*0.5)
		dc.Fill()
	}
}

// DrawBlurFillBackdrop renders a smart-cover blurred backdrop inside (x, y, w, h) for mismatched aspect ratios.
// This variant does not cache the blurred bitmap (used for per-frame video clips).
func DrawBlurFillBackdrop(dc *gg.Context, srcImg image.Image, x, y, w, h, fx, fy, alpha float64) {
	drawBlurFillBackdrop(dc, srcImg, x, y, w, h, fx, fy, alpha, false)
}

// DrawBlurFillBackdropCached is DrawBlurFillBackdrop with a cache keyed by the
// source image pointer so static photos do not re-blur every frame.
func DrawBlurFillBackdropCached(dc *gg.Context, srcImg image.Image, x, y, w, h, fx, fy, alpha float64) {
	drawBlurFillBackdrop(dc, srcImg, x, y, w, h, fx, fy, alpha, true)
}

func drawBlurFillBackdrop(dc *gg.Context, srcImg image.Image, x, y, w, h, fx, fy, alpha float64, useCache bool) {
	if srcImg == nil || w <= 2 || h <= 2 {
		return
	}
	sb := srcImg.Bounds()
	sw, sh := float64(sb.Dx()), float64(sb.Dy())
	if sw <= 0 || sh <= 0 {
		return
	}

	bw := maxInt(64, int(math.Round(w*0.25)))
	bh := maxInt(64, int(math.Round(h*0.25)))
	cacheKey := ""
	if useCache {
		cacheKey = fmt.Sprintf("blurfill:%p:%dx%d:%.3f:%.3f", srcImg, bw, bh, fx, fy)
	}
	var blurred *image.RGBA
	if useCache {
		if cVal, ok := rasterAssetCache.Load(cacheKey); ok {
			blurred = cVal.(*image.RGBA)
		}
	}
	if blurred == nil {
		rgbaSrc := toRGBAImage(srcImg)
		scale := math.Max(float64(bw)/sw, float64(bh)/sh)
		dw, dh := sw*scale, sh*scale
		ox, oy := ComputeSmartCoverOffset(dw, dh, float64(bw), float64(bh), fx, fy)
		tmpRGBA := image.NewRGBA(image.Rect(0, 0, bw, bh))
		dstR := image.Rect(int(math.Round(ox)), int(math.Round(oy)), int(math.Round(ox+dw)), int(math.Round(oy+dh)))
		draw.ApproxBiLinear.Scale(tmpRGBA, dstR, rgbaSrc, rgbaSrc.Bounds(), draw.Src, nil)
		blurred = BlurImage(tmpRGBA, maxInt(8, bw/14))
		if useCache {
			rasterAssetCache.Store(cacheKey, blurred)
		}
	}

	dc.Push()
	dc.DrawRectangle(x, y, w, h)
	dc.Clip()
	fullCanvas := x <= 0.5 && y <= 0.5 && w >= float64(dc.Width())-0.5 && h >= float64(dc.Height())-0.5
	if fullCanvas && isIdentityTransform(dc) && alpha >= 0.99 {
		if dstRGBA, ok := dc.Image().(*image.RGBA); ok {
			dstR := image.Rect(int(math.Round(x)), int(math.Round(y)), int(math.Round(x+w)), int(math.Round(y+h))).Intersect(dstRGBA.Bounds())
			if !dstR.Empty() {
				draw.ApproxBiLinear.Scale(dstRGBA, dstR, blurred, blurred.Bounds(), draw.Over, nil)
			}
		}
	} else {
		drawFastScaledImage(dc, blurred, x, y, w, h, alpha)
	}
	// Dim slightly so sharp foreground content pops cleanly
	dc.SetColor(color.NRGBA{6, 8, 14, uint8(82 * motion.Clamp01(alpha))})
	dc.DrawRectangle(x, y, w, h)
	dc.Fill()
	dc.ResetClip()
	dc.Pop()
}
