package render

import (
	"image"
	"math"

	"github.com/fogleman/gg"
	"golang.org/x/image/draw"
)

// toRGBAImage returns an *image.RGBA view/copy of img so cached raster assets
// can be scaled directly with golang.org/x/image/draw without per-frame
// color-model conversion overhead.
func toRGBAImage(img image.Image) *image.RGBA {
	if img == nil {
		return nil
	}
	if r, ok := img.(*image.RGBA); ok {
		return r
	}
	b := img.Bounds()
	dst := image.NewRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(dst, dst.Bounds(), img, b.Min, draw.Src)
	return dst
}

// isIdentityTransform reports whether dc's current affine matrix is the identity.
// gg does not export the matrix, so probe the three basis points instead.
func isIdentityTransform(dc *gg.Context) bool {
	if dc == nil {
		return false
	}
	x0, y0 := dc.TransformPoint(0, 0)
	x1, y1 := dc.TransformPoint(1, 0)
	x2, y2 := dc.TransformPoint(0, 1)
	const eps = 1e-6
	return math.Abs(x0) < eps && math.Abs(y0) < eps &&
		math.Abs(x1-1) < eps && math.Abs(y1) < eps &&
		math.Abs(x2) < eps && math.Abs(y2-1) < eps
}

// drawFastScaledImage draws img into the destination rectangle (x, y, w, h)
// under the current gg transform/clip, using a single clipped scale operation.
func drawFastScaledImage(dc *gg.Context, img image.Image, x, y, w, h, alpha float64) {
	if img == nil || w <= 0 || h <= 0 {
		return
	}
	sb := img.Bounds()
	sw, sh := float64(sb.Dx()), float64(sb.Dy())
	if sw <= 0 || sh <= 0 {
		return
	}
	dc.Push()
	dc.Translate(x, y)
	dc.Scale(w/sw, h/sh)
	dc.DrawImage(img, 0, 0)
	dc.Pop()
}

// drawFastCoverDirect blits a cover-fitted image straight into the destination
// RGBA buffer when no gg transform is active and the clip is an axis-aligned
// rectangle (full-bleed backgrounds). It scales only the visible source
// sub-rectangle through ApproxBiLinear, avoiding a large intermediate buffer.
func drawFastCoverDirect(dc *gg.Context, img image.Image, x, y, w, h, clipX, clipY, clipW, clipH float64) {
	if img == nil || w <= 0 || h <= 0 {
		return
	}
	dst, ok := dc.Image().(*image.RGBA)
	if !ok {
		drawFastScaledImage(dc, img, x, y, w, h, 1)
		return
	}
	clip := image.Rect(
		int(math.Round(clipX)), int(math.Round(clipY)),
		int(math.Round(clipX+clipW)), int(math.Round(clipY+clipH)),
	)
	drawRect := image.Rect(
		int(math.Round(x)), int(math.Round(y)),
		int(math.Round(x+w)), int(math.Round(y+h)),
	)
	dstRect := drawRect.Intersect(clip).Intersect(dst.Bounds())
	if dstRect.Empty() {
		return
	}
	src := toRGBAImage(img)
	if src == nil {
		return
	}
	sb := src.Bounds()

	// Map the visible destination sub-rect back to source coordinates so we
	// only resample the pixels that actually land on screen.
	u0 := (float64(dstRect.Min.X) - x) / w
	v0 := (float64(dstRect.Min.Y) - y) / h
	u1 := (float64(dstRect.Max.X) - x) / w
	v1 := (float64(dstRect.Max.Y) - y) / h
	u0, u1 = clampFloat(u0, 0, 1), clampFloat(u1, 0, 1)
	v0, v1 = clampFloat(v0, 0, 1), clampFloat(v1, 0, 1)
	srcRect := image.Rect(
		sb.Min.X+int(math.Floor(u0*float64(sb.Dx()))),
		sb.Min.Y+int(math.Floor(v0*float64(sb.Dy()))),
		sb.Min.X+int(math.Ceil(u1*float64(sb.Dx()))),
		sb.Min.Y+int(math.Ceil(v1*float64(sb.Dy()))),
	).Intersect(sb)
	if srcRect.Empty() {
		return
	}
	draw.ApproxBiLinear.Scale(dst, dstRect, src, srcRect, draw.Over, nil)
}

func clampFloat(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}
