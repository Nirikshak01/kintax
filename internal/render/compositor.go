package render

import (
	"image"
	"image/color"
	"math"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/fogleman/gg"
)

// GradientStop defines a color stop at normalized offset [0..1].
type GradientStop struct {
	Offset float64
	Color  color.RGBA
}

// DefGrad defines a linear or radial gradient fill.
type DefGrad struct {
	Type   string // "linear" | "radial"
	Angle  float64
	CX, CY float64 // Normalized [0..1] for radial
	R      float64 // Normalized radius [0..1] for radial
	Stops  []GradientStop
}

// BuildGGPattern constructs a gg.Pattern for the given bounding box.
func (g DefGrad) BuildGGPattern(x, y, w, h float64) gg.Pattern {
	var pat gg.Gradient
	if g.Type == "radial" {
		cx := x + g.CX*w
		cy := y + g.CY*h
		r := g.R * math.Max(w, h)
		if r <= 1 {
			r = math.Max(w, h) * 0.5
		}
		pat = gg.NewRadialGradient(cx, cy, 0, cx, cy, r)
	} else {
		rad := g.Angle * math.Pi / 180.0
		dx := math.Cos(rad)
		dy := math.Sin(rad)
		cx := x + w*0.5
		cy := y + h*0.5
		span := (math.Abs(w*dx) + math.Abs(h*dy)) * 0.5
		pat = gg.NewLinearGradient(cx-dx*span, cy-dy*span, cx+dx*span, cy+dy*span)
	}
	for _, st := range g.Stops {
		pat.AddColorStop(motion.Clamp01(st.Offset), st.Color)
	}
	return pat
}

// BlurImage performs an O(W*H) StackBlur on src and returns a new *image.RGBA.
func BlurImage(src *image.RGBA, radius int) *image.RGBA {
	if src == nil {
		return nil
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	if w <= 0 || h <= 0 {
		return dst
	}
	if radius < 1 {
		copyRGBA(dst, src)
		return dst
	}
	if radius > 254 {
		radius = 254
	}

	wm := w - 1
	hm := h - 1
	div := radius + radius + 1
	rSum := make([]int, w*h)
	gSum := make([]int, w*h)
	bSum := make([]int, w*h)
	aSum := make([]int, w*h)

	vmin := make([]int, maxInt(w, h))
	divsum := (div + 1) >> 1
	divsum *= divsum
	dv := make([]int, 256*divsum)
	for i := 0; i < 256*divsum; i++ {
		dv[i] = i / divsum
	}

	stack := make([][4]int, div)
	r1 := radius + 1

	// Horizontal pass
	yw := 0
	for y := 0; y < h; y++ {
		var rInSum, gInSum, bInSum, aInSum int
		var rOutSum, gOutSum, bOutSum, aOutSum int
		var rTot, gTot, bTot, aTot int

		for i := -radius; i <= radius; i++ {
			px := clampInt(i, 0, wm)
			off := src.PixOffset(b.Min.X+px, b.Min.Y+y)
			sir := &stack[i+radius]
			sir[0] = int(src.Pix[off])
			sir[1] = int(src.Pix[off+1])
			sir[2] = int(src.Pix[off+2])
			sir[3] = int(src.Pix[off+3])
			rbs := r1 - absInt(i)
			rTot += sir[0] * rbs
			gTot += sir[1] * rbs
			bTot += sir[2] * rbs
			aTot += sir[3] * rbs
			if i > 0 {
				rInSum += sir[0]
				gInSum += sir[1]
				bInSum += sir[2]
				aInSum += sir[3]
			} else {
				rOutSum += sir[0]
				gOutSum += sir[1]
				bOutSum += sir[2]
				aOutSum += sir[3]
			}
		}
		stackPtr := radius

		for x := 0; x < w; x++ {
			idx := yw + x
			rSum[idx] = dv[rTot]
			gSum[idx] = dv[gTot]
			bSum[idx] = dv[bTot]
			aSum[idx] = dv[aTot]

			rTot -= rOutSum
			gTot -= gOutSum
			bTot -= bOutSum
			aTot -= aOutSum

			stackStart := stackPtr - radius + div
			sir := &stack[stackStart%div]

			rOutSum -= sir[0]
			gOutSum -= sir[1]
			bOutSum -= sir[2]
			aOutSum -= sir[3]

			if y == 0 {
				vmin[x] = minInt(x+radius+1, wm)
			}
			off := src.PixOffset(b.Min.X+vmin[x], b.Min.Y+y)
			sir[0] = int(src.Pix[off])
			sir[1] = int(src.Pix[off+1])
			sir[2] = int(src.Pix[off+2])
			sir[3] = int(src.Pix[off+3])

			rInSum += sir[0]
			gInSum += sir[1]
			bInSum += sir[2]
			aInSum += sir[3]

			rTot += rInSum
			gTot += gInSum
			bTot += bInSum
			aTot += aInSum

			stackPtr = (stackPtr + 1) % div
			sir = &stack[stackPtr]

			rOutSum += sir[0]
			gOutSum += sir[1]
			bOutSum += sir[2]
			aOutSum += sir[3]

			rInSum -= sir[0]
			gInSum -= sir[1]
			bInSum -= sir[2]
			aInSum -= sir[3]
		}
		yw += w
	}

	// Vertical pass
	for x := 0; x < w; x++ {
		var rInSum, gInSum, bInSum, aInSum int
		var rOutSum, gOutSum, bOutSum, aOutSum int
		var rTot, gTot, bTot, aTot int

		yp := -radius * w
		for i := -radius; i <= radius; i++ {
			yi := maxInt(0, yp) + x
			sir := &stack[i+radius]
			sir[0] = rSum[yi]
			sir[1] = gSum[yi]
			sir[2] = bSum[yi]
			sir[3] = aSum[yi]

			rbs := r1 - absInt(i)
			rTot += sir[0] * rbs
			gTot += sir[1] * rbs
			bTot += sir[2] * rbs
			aTot += sir[3] * rbs

			if i > 0 {
				rInSum += sir[0]
				gInSum += sir[1]
				bInSum += sir[2]
				aInSum += sir[3]
			} else {
				rOutSum += sir[0]
				gOutSum += sir[1]
				bOutSum += sir[2]
				aOutSum += sir[3]
			}
			if i < hm {
				yp += w
			}
		}
		yi := x
		stackPtr := radius

		for y := 0; y < h; y++ {
			off := dst.PixOffset(x, y)
			dst.Pix[off] = uint8(clampInt(dv[rTot], 0, 255))
			dst.Pix[off+1] = uint8(clampInt(dv[gTot], 0, 255))
			dst.Pix[off+2] = uint8(clampInt(dv[bTot], 0, 255))
			dst.Pix[off+3] = uint8(clampInt(dv[aTot], 0, 255))

			rTot -= rOutSum
			gTot -= gOutSum
			bTot -= bOutSum
			aTot -= aOutSum

			stackStart := stackPtr - radius + div
			sir := &stack[stackStart%div]

			rOutSum -= sir[0]
			gOutSum -= sir[1]
			bOutSum -= sir[2]
			aOutSum -= sir[3]

			if x == 0 {
				vmin[y] = minInt(y+r1, hm) * w
			}
			p := x + vmin[y]
			sir[0] = rSum[p]
			sir[1] = gSum[p]
			sir[2] = bSum[p]
			sir[3] = aSum[p]

			rInSum += sir[0]
			gInSum += sir[1]
			bInSum += sir[2]
			aInSum += sir[3]

			rTot += rInSum
			gTot += gInSum
			bTot += bInSum
			aTot += aInSum

			stackPtr = (stackPtr + 1) % div
			sir = &stack[stackPtr]

			rOutSum += sir[0]
			gOutSum += sir[1]
			bOutSum += sir[2]
			aOutSum += sir[3]

			rInSum -= sir[0]
			gInSum -= sir[1]
			bInSum -= sir[2]
			aInSum -= sir[3]

			yi += w
		}
	}
	return dst
}

// CompositeRGBA blends src onto dst at offset using blend mode ("normal", "screen", "multiply", "add", "overlay").
func CompositeRGBA(dst, src *image.RGBA, offset image.Point, mode string, opacity float64) {
	if dst == nil || src == nil || opacity <= 0 {
		return
	}
	if opacity > 1 {
		opacity = 1
	}
	db := dst.Bounds()
	sb := src.Bounds()
	for sy := sb.Min.Y; sy < sb.Max.Y; sy++ {
		dy := sy - sb.Min.Y + offset.Y
		if dy < db.Min.Y || dy >= db.Max.Y {
			continue
		}
		for sx := sb.Min.X; sx < sb.Max.X; sx++ {
			dx := sx - sb.Min.X + offset.X
			if dx < db.Min.X || dx >= db.Max.X {
				continue
			}
			soff := src.PixOffset(sx, sy)
			sa := (float64(src.Pix[soff+3]) / 255.0) * opacity
			if sa <= 0.001 {
				continue
			}
			sr := float64(src.Pix[soff]) / 255.0
			sg := float64(src.Pix[soff+1]) / 255.0
			sbv := float64(src.Pix[soff+2]) / 255.0
			// Un-premultiply if alpha < 1
			if origA := float64(src.Pix[soff+3]) / 255.0; origA > 0.001 && origA < 0.999 {
				sr = math.Min(1, sr/origA)
				sg = math.Min(1, sg/origA)
				sbv = math.Min(1, sbv/origA)
			}

			doff := dst.PixOffset(dx, dy)
			dr := float64(dst.Pix[doff]) / 255.0
			dg := float64(dst.Pix[doff+1]) / 255.0
			dbv := float64(dst.Pix[doff+2]) / 255.0

			var rr, rg, rb float64
			switch mode {
			case "screen":
				rr = 1 - (1-dr)*(1-sr)
				rg = 1 - (1-dg)*(1-sg)
				rb = 1 - (1-dbv)*(1-sbv)
			case "multiply":
				rr = dr * sr
				rg = dg * sg
				rb = dbv * sbv
			case "add":
				rr = math.Min(1, dr+sr)
				rg = math.Min(1, dg+sg)
				rb = math.Min(1, dbv+sbv)
			case "overlay":
				rr = blendOverlay(dr, sr)
				rg = blendOverlay(dg, sg)
				rb = blendOverlay(dbv, sbv)
			default: // "normal"
				rr, rg, rb = sr, sg, sbv
			}

			outR := dr*(1-sa) + rr*sa
			outG := dg*(1-sa) + rg*sa
			outB := dbv*(1-sa) + rb*sa

			dst.Pix[doff] = uint8(clampInt(int(math.Round(outR*255)), 0, 255))
			dst.Pix[doff+1] = uint8(clampInt(int(math.Round(outG*255)), 0, 255))
			dst.Pix[doff+2] = uint8(clampInt(int(math.Round(outB*255)), 0, 255))
			dst.Pix[doff+3] = 255
		}
	}
}

func blendOverlay(a, b float64) float64 {
	if a < 0.5 {
		return 2 * a * b
	}
	return 1 - 2*(1-a)*(1-b)
}

// DrawMeshBg renders a multi-point radial blurred color mesh with slow organic drift.
func DrawMeshBg(dc *gg.Context, w, h int, base color.RGBA, blobs []color.RGBA, flowSpeed, localT float64) {
	if w <= 0 || h <= 0 || len(blobs) == 0 {
		return
	}
	// Render at 1/4 resolution for silky-smooth blur and fast performance.
	sw := maxInt(32, w/4)
	sh := maxInt(18, h/4)
	mesh := image.NewRGBA(image.Rect(0, 0, sw, sh))

	// Fill base background
	for i := 0; i < len(mesh.Pix); i += 4 {
		mesh.Pix[i] = base.R
		mesh.Pix[i+1] = base.G
		mesh.Pix[i+2] = base.B
		mesh.Pix[i+3] = 255
	}

	type blobPos struct {
		cx, cy, rad float64
		col         color.RGBA
	}
	positions := make([]blobPos, len(blobs))
	for i, col := range blobs {
		angle := float64(i)*2.094 + localT*flowSpeed*(0.45+0.15*float64(i%3))
		orbitX := 0.24 * math.Cos(angle)
		orbitY := 0.22 * math.Sin(angle*0.85+float64(i))
		cx := (0.5 + orbitX) * float64(sw)
		cy := (0.5 + orbitY) * float64(sh)
		rad := float64(maxInt(sw, sh)) * (0.42 + 0.08*math.Sin(localT*flowSpeed+float64(i)))
		positions[i] = blobPos{cx: cx, cy: cy, rad: rad, col: col}
	}

	for y := 0; y < sh; y++ {
		for x := 0; x < sw; x++ {
			accR := float64(base.R)
			accG := float64(base.G)
			accB := float64(base.B)
			for _, bp := range positions {
				dx := float64(x) - bp.cx
				dy := float64(y) - bp.cy
				d2 := (dx*dx + dy*dy) / (bp.rad * bp.rad)
				if d2 >= 1.0 {
					continue
				}
				wgt := math.Pow(1.0-d2, 2.0) * 0.72
				accR = accR*(1-wgt) + float64(bp.col.R)*wgt
				accG = accG*(1-wgt) + float64(bp.col.G)*wgt
				accB = accB*(1-wgt) + float64(bp.col.B)*wgt
			}
			off := mesh.PixOffset(x, y)
			mesh.Pix[off] = uint8(clampInt(int(accR), 0, 255))
			mesh.Pix[off+1] = uint8(clampInt(int(accG), 0, 255))
			mesh.Pix[off+2] = uint8(clampInt(int(accB), 0, 255))
			mesh.Pix[off+3] = 255
		}
	}

	blurred := BlurImage(mesh, maxInt(6, sw/16))
	dstImg, ok := dc.Image().(*image.RGBA)
	if !ok {
		return
	}
	upscaleBilinearRGBA(dstImg, blurred)
}

func upscaleBilinearRGBA(dst, src *image.RGBA) {
	dw, dh := dst.Bounds().Dx(), dst.Bounds().Dy()
	sw, sh := src.Bounds().Dx(), src.Bounds().Dy()
	if dw <= 0 || dh <= 0 || sw <= 1 || sh <= 1 {
		return
	}
	sxScale := float64(sw-1) / float64(dw)
	syScale := float64(sh-1) / float64(dh)
	for y := 0; y < dh; y++ {
		fy := float64(y) * syScale
		y0 := int(fy)
		y1 := minInt(y0+1, sh-1)
		wy := fy - float64(y0)
		wy0 := 1.0 - wy
		for x := 0; x < dw; x++ {
			fx := float64(x) * sxScale
			x0 := int(fx)
			x1 := minInt(x0+1, sw-1)
			wx := fx - float64(x0)
			wx0 := 1.0 - wx

			p00 := src.PixOffset(x0, y0)
			p10 := src.PixOffset(x1, y0)
			p01 := src.PixOffset(x0, y1)
			p11 := src.PixOffset(x1, y1)

			w00 := wx0 * wy0
			w10 := wx * wy0
			w01 := wx0 * wy
			w11 := wx * wy

			doff := dst.PixOffset(x, y)
			dst.Pix[doff] = uint8(float64(src.Pix[p00])*w00 + float64(src.Pix[p10])*w10 + float64(src.Pix[p01])*w01 + float64(src.Pix[p11])*w11)
			dst.Pix[doff+1] = uint8(float64(src.Pix[p00+1])*w00 + float64(src.Pix[p10+1])*w10 + float64(src.Pix[p01+1])*w01 + float64(src.Pix[p11+1])*w11)
			dst.Pix[doff+2] = uint8(float64(src.Pix[p00+2])*w00 + float64(src.Pix[p10+2])*w10 + float64(src.Pix[p01+2])*w01 + float64(src.Pix[p11+2])*w11)
			dst.Pix[doff+3] = 255
		}
	}
}

// DrawGlassRect renders a frosted-glass backdrop blur + tint + 1px inner highlight border over dc's current canvas.
func DrawGlassRect(dc *gg.Context, x, y, w, h, radius float64, blurRadius int, tint color.RGBA, tintAlpha, borderAlpha float64, scale float64) {
	if w <= 2 || h <= 2 {
		return
	}
	dst, ok := dc.Image().(*image.RGBA)
	if !ok {
		return
	}
	db := dst.Bounds()
	rx0 := clampInt(int(math.Floor(x)), db.Min.X, db.Max.X)
	ry0 := clampInt(int(math.Floor(y)), db.Min.Y, db.Max.Y)
	rx1 := clampInt(int(math.Ceil(x+w)), db.Min.X, db.Max.X)
	ry1 := clampInt(int(math.Ceil(y+h)), db.Min.Y, db.Max.Y)
	rw, rh := rx1-rx0, ry1-ry0
	if rw > 2 && rh > 2 && blurRadius > 0 {
		region := image.NewRGBA(image.Rect(0, 0, rw, rh))
		for py := 0; py < rh; py++ {
			srcOff := dst.PixOffset(rx0, ry0+py)
			dstOff := region.PixOffset(0, py)
			copy(region.Pix[dstOff:dstOff+rw*4], dst.Pix[srcOff:srcOff+rw*4])
		}
		blurred := BlurImage(region, blurRadius)
		dc.Push()
		dc.DrawRoundedRectangle(x, y, w, h, radius)
		dc.Clip()
		dc.DrawImage(blurred, rx0, ry0)
		dc.ResetClip()
		dc.Pop()
	}

	// Frosted tint fill
	dc.Push()
	dc.SetColor(ColorWithAlpha(tint, tintAlpha))
	dc.DrawRoundedRectangle(x, y, w, h, radius)
	dc.FillPreserve()
	// 1px inner highlight border
	dc.SetColor(color.NRGBA{255, 255, 255, uint8(motion.Clamp01(borderAlpha) * 255)})
	dc.SetLineWidth(math.Max(1.0, 1.2*scale))
	dc.Stroke()
	dc.Pop()
}

// DrawPatternRect renders "dots", "hairline_grid", or "stripes" inside (x, y, w, h).
func DrawPatternRect(dc *gg.Context, x, y, w, h float64, pattern string, col color.RGBA, opacity, spacing, strokeWidth, angleDeg float64) {
	if w <= 1 || h <= 1 || opacity <= 0.001 {
		return
	}
	if spacing < 6 {
		spacing = 24
	}
	if strokeWidth <= 0 {
		strokeWidth = 1
	}

	dc.Push()
	dc.DrawRectangle(x, y, w, h)
	dc.Clip()
	dc.SetColor(ColorWithAlpha(col, opacity))
	dc.SetLineWidth(strokeWidth)

	switch pattern {
	case "dots":
		r := math.Max(1.0, strokeWidth*1.2)
		for py := y + spacing*0.5; py < y+h; py += spacing {
			for px := x + spacing*0.5; px < x+w; px += spacing {
				dc.DrawCircle(px, py, r)
			}
		}
		dc.Fill()
	case "stripes":
		cx, cy := x+w*0.5, y+h*0.5
		diag := math.Hypot(w, h)
		dc.Translate(cx, cy)
		dc.Rotate(angleDeg * math.Pi / 180.0)
		for sx := -diag * 0.5; sx <= diag*0.5; sx += spacing {
			dc.DrawLine(sx, -diag*0.5, sx, diag*0.5)
		}
		dc.Stroke()
	default: // "hairline_grid"
		for px := x; px <= x+w; px += spacing {
			dc.DrawLine(px, y, px, y+h)
		}
		for py := y; py <= y+h; py += spacing {
			dc.DrawLine(x, py, x+w, py)
		}
		dc.Stroke()
	}
	dc.ResetClip()
	dc.Pop()
}

func copyRGBA(dst, src *image.RGBA) {
	b := src.Bounds()
	for y := 0; y < b.Dy(); y++ {
		soff := src.PixOffset(b.Min.X, b.Min.Y+y)
		doff := dst.PixOffset(0, y)
		copy(dst.Pix[doff:doff+b.Dx()*4], src.Pix[soff:soff+b.Dx()*4])
	}
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func absInt(v int) int {
	if v < 0 {
		return -v
	}
	return v
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
