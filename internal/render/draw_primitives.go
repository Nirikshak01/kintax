package render

import (
	"image"
	"image/color"
	"math"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
)

// DesignTransform maps design-space coordinates into native canvas pixels.
type DesignTransform struct {
	W, H  float64
	Scale float64
	OffX  float64
	OffY  float64
	Clip  bool
}

func resolveDesignTransform(plan *VideoPlan, sc *ScenePlan, lc LayoutContext) DesignTransform {
	if sc != nil && sc.DesignW > 0 && sc.DesignH > 0 {
		sx := float64(plan.Width) / sc.DesignW
		sy := float64(plan.Height) / sc.DesignH
		s := math.Min(sx, sy)
		if strings.EqualFold(sc.DesignFit, "cover") {
			s = math.Max(sx, sy)
		}
		ox := (float64(plan.Width) - sc.DesignW*s) * 0.5
		oy := (float64(plan.Height) - sc.DesignH*s) * 0.5
		return DesignTransform{
			W:     sc.DesignW,
			H:     sc.DesignH,
			Scale: s,
			OffX:  ox,
			OffY:  oy,
			Clip:  strings.EqualFold(sc.DesignFit, "letterbox"),
		}
	}
	s := lc.Scale
	if s <= 0 {
		s = 1
	}
	return DesignTransform{
		W:     float64(plan.Width) / s,
		H:     float64(plan.Height) / s,
		Scale: s,
		OffX:  0,
		OffY:  0,
	}
}

func isGraphicPrimitiveType(t string) bool {
	switch t {
	case "DefGrad", "MeshBg", "PatternRect", "GlassRect", "Frame", "Pill", "Divider", "Barcode",
		"Group", "Rect", "Circle", "Ellipse", "Star", "Polygon", "Line", "Path", "Text":
		return true
	}
	return false
}

func resolveColorProp(props map[string]any, key string, def color.RGBA) (color.RGBA, bool) {
	hex := strProp(props, key, "")
	if hex == "" || strings.EqualFold(hex, "none") {
		return def, false
	}
	if c, ok := ParseHexColor(hex); ok {
		return c, true
	}
	return def, false
}

func parseGradProp(raw any) (DefGrad, bool) {
	switch v := raw.(type) {
	case *openui.ComponentValue:
		if v == nil || v.Type != "DefGrad" {
			return DefGrad{}, false
		}
		cols := parseColorSlice(v.Props["colors"])
		if len(cols) < 2 {
			return DefGrad{}, false
		}
		stops := make([]GradientStop, len(cols))
		for i, hex := range cols {
			c, ok := ParseHexColor(hex)
			if !ok {
				c = color.RGBA{255, 255, 255, 255}
			}
			stops[i] = GradientStop{Offset: float64(i) / float64(len(cols)-1), Color: c}
		}
		return DefGrad{
			Type:  strings.ToLower(strProp(v.Props, "type", "linear")),
			Angle: numProp(v.Props, "angle", 45),
			CX:    numProp(v.Props, "cx", 0.5),
			CY:    numProp(v.Props, "cy", 0.5),
			R:     numProp(v.Props, "r", 0.5),
			Stops: stops,
		}, true
	case string:
		// Shorthand: "linear:45:#ff2d6e,#6366f1" or "radial:#fff,#000"
		parts := strings.Split(v, ":")
		if len(parts) < 2 {
			return DefGrad{}, false
		}
		gType := strings.ToLower(strings.TrimSpace(parts[0]))
		angle := 45.0
		colorPart := parts[1]
		if len(parts) >= 3 {
			if a, err := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64); err == nil {
				angle = a
			}
			colorPart = parts[2]
		}
		hexes := strings.Split(colorPart, ",")
		if len(hexes) < 2 {
			return DefGrad{}, false
		}
		stops := make([]GradientStop, 0, len(hexes))
		for i, hx := range hexes {
			c, ok := ParseHexColor(hx)
			if !ok {
				continue
			}
			stops = append(stops, GradientStop{Offset: float64(i) / float64(len(hexes)-1), Color: c})
		}
		if len(stops) < 2 {
			return DefGrad{}, false
		}
		return DefGrad{Type: gType, Angle: angle, CX: 0.5, CY: 0.5, R: 0.5, Stops: stops}, true
	}
	return DefGrad{}, false
}

func drawGraphicPrimitive(
	dc *gg.Context,
	lc LayoutContext,
	plan *VideoPlan,
	sc *ScenePlan,
	dt DesignTransform,
	c *openui.ComponentValue,
	localT float64,
	staggerOffset float64,
) {
	if c == nil || c.Type == "DefGrad" {
		return
	}
	anim := evalPrimitiveAnim(c.Props["anim"], localT, staggerOffset)
	if anim.Op <= 0.002 {
		return
	}

	blend := strings.ToLower(strProp(c.Props, "blend", "normal"))
	if blend != "normal" && blend != "" && c.Type != "Group" && c.Type != "MeshBg" && c.Type != "GlassRect" {
		// Render primitive to offscreen buffer and composite with blend mode
		off := gg.NewContext(plan.Width, plan.Height)
		drawGraphicPrimitiveDirect(off, lc, plan, sc, dt, c, localT, staggerOffset, anim)
		if dst, ok := dc.Image().(*image.RGBA); ok {
			if src, ok2 := off.Image().(*image.RGBA); ok2 {
				CompositeRGBA(dst, src, image.Point{}, blend, 1.0)
			}
		}
		return
	}

	drawGraphicPrimitiveDirect(dc, lc, plan, sc, dt, c, localT, staggerOffset, anim)
}

func drawGraphicPrimitiveDirect(
	dc *gg.Context,
	lc LayoutContext,
	plan *VideoPlan,
	sc *ScenePlan,
	dt DesignTransform,
	c *openui.ComponentValue,
	localT float64,
	staggerOffset float64,
	anim AnimState,
) {
	switch c.Type {
	case "MeshBg":
		hexes := parseColorSlice(c.Props["colors"])
		blobs := make([]color.RGBA, 0, len(hexes))
		for _, hx := range hexes {
			if col, ok := ParseHexColor(hx); ok {
				blobs = append(blobs, col)
			}
		}
		if len(blobs) == 0 {
			blobs = []color.RGBA{plan.Palette.Accent, plan.Palette.Surface}
		}
		base, hasBase := resolveColorProp(c.Props, "base", plan.Palette.Bg)
		if !hasBase {
			base = plan.Palette.Bg
		}
		flowSpeed := numProp(c.Props, "flowSpeed", 0.6)
		op := numProp(c.Props, "opacity", 1.0) * anim.Op
		if op >= 0.99 {
			DrawMeshBg(dc, plan.Width, plan.Height, base, blobs, flowSpeed, localT)
		} else if op > 0.01 {
			off := gg.NewContext(plan.Width, plan.Height)
			DrawMeshBg(off, plan.Width, plan.Height, base, blobs, flowSpeed, localT)
			if dst, ok := dc.Image().(*image.RGBA); ok {
				if src, ok2 := off.Image().(*image.RGBA); ok2 {
					CompositeRGBA(dst, src, image.Point{}, "normal", op)
				}
			}
		}

	case "PatternRect":
		pattern := strProp(c.Props, "pattern", "hairline_grid")
		x := numProp(c.Props, "x", 0)
		y := numProp(c.Props, "y", 0)
		w := numProp(c.Props, "w", dt.W)
		h := numProp(c.Props, "h", dt.H)
		col, ok := resolveColorProp(c.Props, "color", plan.Palette.Text)
		if !ok {
			col = plan.Palette.Text
		}
		op := numProp(c.Props, "opacity", 0.10) * anim.Op
		spacing := numProp(c.Props, "spacing", 36)
		sw := numProp(c.Props, "strokeWidth", 1.0)
		angle := numProp(c.Props, "angle", 45)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		DrawPatternRect(dc, x+anim.DX, y+anim.DY, w, h, pattern, col, op, spacing, sw, angle)
		dc.Pop()

	case "GlassRect":
		x := numProp(c.Props, "x", 0) + anim.DX
		y := numProp(c.Props, "y", 0) + anim.DY
		if anim.HasX {
			x = anim.X
		}
		if anim.HasY {
			y = anim.Y
		}
		w := numProp(c.Props, "w", 400)
		h := numProp(c.Props, "h", 240)
		radius := numProp(c.Props, "radius", 20)
		blur := int(math.Round(numProp(c.Props, "blur", 18) * dt.Scale))
		tint, hasTint := resolveColorProp(c.Props, "tint", color.RGBA{20, 24, 36, 255})
		if !hasTint {
			tint = color.RGBA{20, 24, 36, 255}
		}
		tintAlpha := numProp(c.Props, "tintAlpha", 0.32) * anim.Op
		borderAlpha := numProp(c.Props, "borderAlpha", 0.28) * anim.Op

		px := dt.OffX + x*dt.Scale
		py := dt.OffY + y*dt.Scale
		pw := w * dt.Scale
		ph := h * dt.Scale
		if anim.Scale != 1.0 {
			cx, cy := px+pw/2, py+ph/2
			pw *= anim.Scale
			ph *= anim.Scale
			px = cx - pw/2
			py = cy - ph/2
		}
		DrawGlassRect(dc, px, py, pw, ph, radius*dt.Scale, blur, tint, tintAlpha, borderAlpha, dt.Scale)

	case "Group":
		children := extractChildrenSlice(c.Props["children"])
		if len(children) == 0 {
			return
		}
		gx := numProp(c.Props, "x", 0) + anim.DX
		gy := numProp(c.Props, "y", 0) + anim.DY
		if anim.HasX {
			gx = anim.X
		}
		if anim.HasY {
			gy = anim.Y
		}
		rot := numProp(c.Props, "rot", 0) + anim.Rot
		scale := numProp(c.Props, "scale", 1.0) * anim.Scale
		op := numProp(c.Props, "op", 1.0) * anim.Op
		blend := strings.ToLower(strProp(c.Props, "blend", "normal"))
		stagger := numProp(c.Props, "stagger", 0.0)
		if op <= 0.002 {
			return
		}

		if (blend != "normal" && blend != "") || op < 0.995 {
			off := gg.NewContext(plan.Width, plan.Height)
			childDT := dt
			off.Push()
			off.Translate(dt.OffX+gx*dt.Scale, dt.OffY+gy*dt.Scale)
			if rot != 0 {
				off.Rotate(rot * math.Pi / 180.0)
			}
			if scale != 1.0 {
				off.Scale(scale, scale)
			}
			// Render children relative to (0,0) in group space by resetting dt offset on offscreen
			off.Pop()
			// Pass transformed DesignTransform when no rotation, or draw directly on offscreen with matrix
			_ = childDT
			for i, ch := range children {
				drawGroupChild(off, lc, plan, sc, dt, gx, gy, rot, scale, ch, localT, staggerOffset+float64(i)*stagger)
			}
			if dst, ok := dc.Image().(*image.RGBA); ok {
				if src, ok2 := off.Image().(*image.RGBA); ok2 {
					CompositeRGBA(dst, src, image.Point{}, blend, op)
				}
			}
			return
		}

		for i, ch := range children {
			drawGroupChild(dc, lc, plan, sc, dt, gx, gy, rot, scale, ch, localT, staggerOffset+float64(i)*stagger)
		}

	case "Rect":
		x := numProp(c.Props, "x", 0) + anim.DX
		y := numProp(c.Props, "y", 0) + anim.DY
		if anim.HasX {
			x = anim.X
		}
		if anim.HasY {
			y = anim.Y
		}
		w := numProp(c.Props, "w", 100)
		h := numProp(c.Props, "h", 100)
		radius := numProp(c.Props, "radius", 0)
		rot := numProp(c.Props, "rot", 0) + anim.Rot
		op := numProp(c.Props, "op", 1.0) * anim.Op
		sw := numProp(c.Props, "strokeWidth", 2)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		cx, cy := x+w/2, y+h/2
		if rot != 0 || anim.Scale != 1.0 {
			dc.Translate(cx, cy)
			if rot != 0 {
				dc.Rotate(rot * math.Pi / 180.0)
			}
			if anim.Scale != 1.0 {
				dc.Scale(anim.Scale, anim.Scale)
			}
			dc.Translate(-cx, -cy)
		}

		if radius > 0 {
			dc.DrawRoundedRectangle(x, y, w, h, radius)
		} else {
			dc.DrawRectangle(x, y, w, h)
		}
		if grad, ok := parseGradProp(c.Props["grad"]); ok {
			dc.SetFillStyle(grad.BuildGGPattern(x, y, w, h))
			dc.FillPreserve()
		} else if fill, ok := resolveColorProp(c.Props, "fill", color.RGBA{}); ok {
			dc.SetColor(ColorWithAlpha(fill, op))
			dc.FillPreserve()
		}
		if stroke, ok := resolveColorProp(c.Props, "stroke", color.RGBA{}); ok && sw > 0 {
			dc.SetColor(ColorWithAlpha(stroke, op))
			dc.SetLineWidth(sw)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		dc.Pop()

	case "Circle":
		cx := numProp(c.Props, "cx", dt.W/2) + anim.DX
		cy := numProp(c.Props, "cy", dt.H/2) + anim.DY
		if anim.HasX {
			cx = anim.X
		}
		if anim.HasY {
			cy = anim.Y
		}
		r := numProp(c.Props, "r", 50) * anim.Scale
		op := numProp(c.Props, "op", 1.0) * anim.Op
		sw := numProp(c.Props, "strokeWidth", 2)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.DrawCircle(cx, cy, math.Max(0, r))
		if grad, ok := parseGradProp(c.Props["grad"]); ok {
			dc.SetFillStyle(grad.BuildGGPattern(cx-r, cy-r, r*2, r*2))
			dc.FillPreserve()
		} else if fill, ok := resolveColorProp(c.Props, "fill", color.RGBA{}); ok {
			dc.SetColor(ColorWithAlpha(fill, op))
			dc.FillPreserve()
		}
		if stroke, ok := resolveColorProp(c.Props, "stroke", color.RGBA{}); ok && sw > 0 {
			dc.SetColor(ColorWithAlpha(stroke, op))
			dc.SetLineWidth(sw)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		dc.Pop()

	case "Ellipse":
		cx := numProp(c.Props, "cx", dt.W/2) + anim.DX
		cy := numProp(c.Props, "cy", dt.H/2) + anim.DY
		rx := numProp(c.Props, "rx", 80) * anim.Scale
		ry := numProp(c.Props, "ry", 50) * anim.Scale
		rot := numProp(c.Props, "rot", 0) + anim.Rot
		op := numProp(c.Props, "op", 1.0) * anim.Op
		sw := numProp(c.Props, "strokeWidth", 2)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		if rot != 0 {
			dc.Translate(cx, cy)
			dc.Rotate(rot * math.Pi / 180.0)
			dc.Translate(-cx, -cy)
		}
		dc.DrawEllipse(cx, cy, math.Max(0, rx), math.Max(0, ry))
		if grad, ok := parseGradProp(c.Props["grad"]); ok {
			dc.SetFillStyle(grad.BuildGGPattern(cx-rx, cy-ry, rx*2, ry*2))
			dc.FillPreserve()
		} else if fill, ok := resolveColorProp(c.Props, "fill", color.RGBA{}); ok {
			dc.SetColor(ColorWithAlpha(fill, op))
			dc.FillPreserve()
		}
		if stroke, ok := resolveColorProp(c.Props, "stroke", color.RGBA{}); ok && sw > 0 {
			dc.SetColor(ColorWithAlpha(stroke, op))
			dc.SetLineWidth(sw)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		dc.Pop()

	case "Star":
		cx := numProp(c.Props, "cx", dt.W/2) + anim.DX
		cy := numProp(c.Props, "cy", dt.H/2) + anim.DY
		rOut := numProp(c.Props, "rOuter", 60) * anim.Scale
		rIn := numProp(c.Props, "rInner", rOut*0.42) * anim.Scale
		pts := int(numProp(c.Props, "points", 8))
		if pts < 3 {
			pts = 5
		}
		spin := numProp(c.Props, "spin", 0)
		rot := numProp(c.Props, "rot", 0) + anim.Rot + spin*localT
		op := numProp(c.Props, "op", 1.0) * anim.Op
		sw := numProp(c.Props, "strokeWidth", 2)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.Translate(cx, cy)
		dc.Rotate(rot * math.Pi / 180.0)
		for i := 0; i < pts*2; i++ {
			rad := rIn
			if i%2 == 0 {
				rad = rOut
			}
			a := float64(i)*math.Pi/float64(pts) - math.Pi/2
			px, py := math.Cos(a)*rad, math.Sin(a)*rad
			if i == 0 {
				dc.MoveTo(px, py)
			} else {
				dc.LineTo(px, py)
			}
		}
		dc.ClosePath()
		if fill, ok := resolveColorProp(c.Props, "fill", plan.Palette.Accent); ok {
			dc.SetColor(ColorWithAlpha(fill, op))
			dc.FillPreserve()
		}
		if stroke, ok := resolveColorProp(c.Props, "stroke", color.RGBA{}); ok && sw > 0 {
			dc.SetColor(ColorWithAlpha(stroke, op))
			dc.SetLineWidth(sw)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		dc.Pop()

	case "Polygon":
		cx := numProp(c.Props, "cx", dt.W/2) + anim.DX
		cy := numProp(c.Props, "cy", dt.H/2) + anim.DY
		r := numProp(c.Props, "r", 60) * anim.Scale
		sides := int(numProp(c.Props, "sides", 6))
		if sides < 3 {
			sides = 3
		}
		spin := numProp(c.Props, "spin", 0)
		rot := numProp(c.Props, "rot", 0) + anim.Rot + spin*localT
		op := numProp(c.Props, "op", 1.0) * anim.Op
		sw := numProp(c.Props, "strokeWidth", 2)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.Translate(cx, cy)
		dc.Rotate(rot * math.Pi / 180.0)
		dc.DrawRegularPolygon(sides, 0, 0, math.Max(0, r), 0)
		if fill, ok := resolveColorProp(c.Props, "fill", color.RGBA{}); ok {
			dc.SetColor(ColorWithAlpha(fill, op))
			dc.FillPreserve()
		}
		if stroke, ok := resolveColorProp(c.Props, "stroke", color.RGBA{}); ok && sw > 0 {
			dc.SetColor(ColorWithAlpha(stroke, op))
			dc.SetLineWidth(sw)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		dc.Pop()

	case "Line":
		x1 := numProp(c.Props, "x1", 0) + anim.DX
		y1 := numProp(c.Props, "y1", 0) + anim.DY
		x2 := numProp(c.Props, "x2", 100) + anim.DX
		y2 := numProp(c.Props, "y2", 100) + anim.DY
		col, ok := resolveColorProp(c.Props, "color", plan.Palette.Text)
		if !ok {
			col = plan.Palette.Text
		}
		sw := numProp(c.Props, "strokeWidth", 2)
		op := numProp(c.Props, "op", 1.0) * anim.Op
		trim := 1.0
		if anim.HasTrim {
			trim = anim.Trim
		}
		if trim <= 0.002 {
			return
		}
		ex := motion.Lerp(x1, x2, trim)
		ey := motion.Lerp(y1, y2, trim)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.SetColor(ColorWithAlpha(col, op))
		dc.SetLineWidth(sw)
		switch strings.ToLower(strProp(c.Props, "cap", "round")) {
		case "butt":
			dc.SetLineCapButt()
		case "square":
			dc.SetLineCapSquare()
		default:
			dc.SetLineCapRound()
		}
		dc.DrawLine(x1, y1, ex, ey)
		dc.Stroke()
		dc.Pop()

	case "Divider":
		x1 := numProp(c.Props, "x1", 0) + anim.DX
		y1 := numProp(c.Props, "y1", 0) + anim.DY
		x2 := numProp(c.Props, "x2", 200) + anim.DX
		y2 := numProp(c.Props, "y2", 0) + anim.DY
		style := strings.ToLower(strProp(c.Props, "style", "solid"))
		col, ok := resolveColorProp(c.Props, "color", plan.Palette.Border)
		if !ok {
			col = plan.Palette.Border
		}
		sw := numProp(c.Props, "strokeWidth", 1.5)
		gap := numProp(c.Props, "gap", 5)
		trim := 1.0
		if anim.HasTrim {
			trim = anim.Trim
		}
		ex := motion.Lerp(x1, x2, trim)
		ey := motion.Lerp(y1, y2, trim)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.SetColor(ColorWithAlpha(col, anim.Op))
		dc.SetLineWidth(sw)
		switch style {
		case "double":
			dx := ex - x1
			dy := ey - y1
			l := math.Hypot(dx, dy)
			nx, ny := 0.0, 1.0
			if l > 0 {
				nx, ny = -dy/l, dx/l
			}
			dc.DrawLine(x1+nx*gap*0.5, y1+ny*gap*0.5, ex+nx*gap*0.5, ey+ny*gap*0.5)
			dc.DrawLine(x1-nx*gap*0.5, y1-ny*gap*0.5, ex-nx*gap*0.5, ey-ny*gap*0.5)
			dc.Stroke()
		case "dashed":
			dc.SetDash(gap*1.8, gap*1.2)
			dc.DrawLine(x1, y1, ex, ey)
			dc.Stroke()
			dc.SetDash()
		default:
			dc.DrawLine(x1, y1, ex, ey)
			dc.Stroke()
		}
		dc.Pop()

	case "Frame":
		x := numProp(c.Props, "x", 0) + anim.DX
		y := numProp(c.Props, "y", 0) + anim.DY
		w := numProp(c.Props, "w", 300)
		h := numProp(c.Props, "h", 200)
		style := strings.ToLower(strProp(c.Props, "style", "corners"))
		col, ok := resolveColorProp(c.Props, "color", plan.Palette.Accent)
		if !ok {
			col = plan.Palette.Accent
		}
		sw := numProp(c.Props, "strokeWidth", 2)
		cl := numProp(c.Props, "cornerLen", 24)
		radius := numProp(c.Props, "radius", 0)

		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.SetColor(ColorWithAlpha(col, anim.Op))
		dc.SetLineWidth(sw)
		switch style {
		case "border":
			if radius > 0 {
				dc.DrawRoundedRectangle(x, y, w, h, radius)
			} else {
				dc.DrawRectangle(x, y, w, h)
			}
			dc.Stroke()
		case "double":
			dc.DrawRectangle(x, y, w, h)
			dc.Stroke()
			dc.DrawRectangle(x+6, y+6, math.Max(2, w-12), math.Max(2, h-12))
			dc.Stroke()
		default: // "corners"
			// Top-left
			dc.DrawLine(x, y+cl, x, y)
			dc.DrawLine(x, y, x+cl, y)
			// Top-right
			dc.DrawLine(x+w-cl, y, x+w, y)
			dc.DrawLine(x+w, y, x+w, y+cl)
			// Bottom-right
			dc.DrawLine(x+w, y+h-cl, x+w, y+h)
			dc.DrawLine(x+w, y+h, x+w-cl, y+h)
			// Bottom-left
			dc.DrawLine(x+cl, y+h, x, y+h)
			dc.DrawLine(x, y+h, x, y+h-cl)
			dc.Stroke()
		}
		dc.Pop()

	case "Pill":
		text := strProp(c.Props, "text", "")
		x := numProp(c.Props, "x", dt.W/2) + anim.DX
		y := numProp(c.Props, "y", dt.H/2) + anim.DY
		bg, hasBg := resolveColorProp(c.Props, "bg", plan.Palette.Accent)
		if !hasBg {
			bg = plan.Palette.Accent
		}
		fg, hasFg := resolveColorProp(c.Props, "color", plan.Palette.AccentFg)
		if !hasFg {
			fg = plan.Palette.AccentFg
		}
		fontStyle := strProp(c.Props, "font", "mono")
		size := numProp(c.Props, "size", 16)
		padX := numProp(c.Props, "padX", 18)
		padY := numProp(c.Props, "padY", 8)
		face := lc.Fonts.FaceByStyle(fontStyle, "700", size*dt.Scale)
		tw := measureStringTracked(face, text, 0.06*size*dt.Scale) / dt.Scale
		pw := tw + padX*2
		ph := size*1.2 + padY*2
		radius := numProp(c.Props, "radius", ph/2)

		px := dt.OffX + (x-pw/2)*dt.Scale
		py := dt.OffY + (y-ph/2)*dt.Scale
		dc.Push()
		dc.SetColor(ColorWithAlpha(bg, anim.Op))
		dc.DrawRoundedRectangle(px, py, pw*dt.Scale, ph*dt.Scale, radius*dt.Scale)
		dc.FillPreserve()
		if bc, ok := resolveColorProp(c.Props, "borderColor", color.RGBA{}); ok {
			dc.SetColor(ColorWithAlpha(bc, anim.Op))
			dc.SetLineWidth(1.5 * dt.Scale)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
		dc.SetColor(ColorWithAlpha(fg, anim.Op))
		drawTrackedStringAnchored(dc, face, text, dt.OffX+x*dt.Scale, dt.OffY+y*dt.Scale, 0.5, 0.5, 0.06*size*dt.Scale, dt.Scale)
		dc.Pop()

	case "Barcode":
		x := numProp(c.Props, "x", 0) + anim.DX
		y := numProp(c.Props, "y", 0) + anim.DY
		w := numProp(c.Props, "w", 160)
		h := numProp(c.Props, "h", 44)
		code := strProp(c.Props, "code", "KTX-2026-01")
		col, ok := resolveColorProp(c.Props, "color", plan.Palette.Text)
		if !ok {
			col = plan.Palette.Text
		}
		showText := boolProp(c.Props, "showText", true)

		barH := h
		if showText {
			barH = h * 0.72
		}
		rng := motion.SeededRNG("barcode", code)
		dc.Push()
		dc.Translate(dt.OffX, dt.OffY)
		dc.Scale(dt.Scale, dt.Scale)
		dc.SetColor(ColorWithAlpha(col, anim.Op))
		curX := x
		for curX < x+w-2 {
			bw := 1.5 + float64(rng.Intn(3))*1.4
			gap := 1.5 + float64(rng.Intn(2))*1.5
			if curX+bw > x+w {
				bw = x + w - curX
			}
			dc.DrawRectangle(curX, y, bw, barH)
			curX += bw + gap
		}
		dc.Fill()
		dc.Pop()

		if showText {
			face := lc.Fonts.FaceByStyle("mono", "400", math.Max(9, h*0.22)*dt.Scale)
			dc.Push()
			dc.SetColor(ColorWithAlpha(col, anim.Op*0.85))
			drawTrackedStringAnchored(dc, face, code, dt.OffX+(x+w*0.5)*dt.Scale, dt.OffY+(y+h-h*0.1)*dt.Scale, 0.5, 0.5, 2.0*dt.Scale, dt.Scale)
			dc.Pop()
		}

	case "Path":
		dStr := strProp(c.Props, "d", "")
		subpaths := parseSVGPathToPolylines(dStr)
		if len(subpaths) == 0 {
			return
		}
		x := numProp(c.Props, "x", 0) + anim.DX
		y := numProp(c.Props, "y", 0) + anim.DY
		pScale := numProp(c.Props, "scale", 1.0) * anim.Scale
		sw := numProp(c.Props, "strokeWidth", 3.0)
		op := numProp(c.Props, "op", 1.0) * anim.Op
		trim := numProp(c.Props, "trim", 1.0)
		if anim.HasTrim {
			trim = anim.Trim
		}
		trim = motion.Clamp01(trim)
		if trim <= 0.002 {
			return
		}

		dc.Push()
		dc.Translate(dt.OffX+x*dt.Scale, dt.OffY+y*dt.Scale)
		dc.Scale(dt.Scale*pScale, dt.Scale*pScale)

		if fill, ok := resolveColorProp(c.Props, "fill", color.RGBA{}); ok && trim > 0.35 {
			fa := motion.Clamp01((trim - 0.35) / 0.65)
			for _, sp := range subpaths {
				if len(sp) < 3 {
					continue
				}
				dc.MoveTo(sp[0][0], sp[0][1])
				for _, pt := range sp[1:] {
					dc.LineTo(pt[0], pt[1])
				}
				dc.ClosePath()
			}
			dc.SetColor(ColorWithAlpha(fill, op*fa))
			dc.Fill()
		}

		if stroke, ok := resolveColorProp(c.Props, "stroke", plan.Palette.Accent); ok && sw > 0 {
			type seg struct {
				x0, y0, x1, y1, l float64
				moveTo            bool
			}
			var segs []seg
			totalLen := 0.0
			for _, sp := range subpaths {
				for i := 1; i < len(sp); i++ {
					l := math.Hypot(sp[i][0]-sp[i-1][0], sp[i][1]-sp[i-1][1])
					segs = append(segs, seg{sp[i-1][0], sp[i-1][1], sp[i][0], sp[i][1], l, i == 1})
					totalLen += l
				}
			}
			limitLen := totalLen * trim
			drawn := 0.0
			dc.SetColor(ColorWithAlpha(stroke, op))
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
		}
		dc.Pop()

	case "Text":
		text := strProp(c.Props, "text", "")
		if text == "" {
			return
		}
		x := numProp(c.Props, "x", dt.W/2) + anim.DX
		y := numProp(c.Props, "y", dt.H/2) + anim.DY
		if anim.HasX {
			x = anim.X
		}
		if anim.HasY {
			y = anim.Y
		}
		fontStyle := strProp(c.Props, "font", "sans")
		size := numProp(c.Props, "size", 48)
		weight := strProp(c.Props, "weight", "700")
		col, ok := resolveColorProp(c.Props, "color", plan.Palette.Text)
		if !ok {
			col = plan.Palette.Text
		}
		baseTrackingEm := numProp(c.Props, "tracking", 0.0)
		trackingEm := baseTrackingEm
		if anim.HasTracking {
			trackingEm = anim.Tracking
		}
		lhMult := numProp(c.Props, "lineHeight", 1.12)
		if lhMult <= 0 {
			lhMult = 1.12
		}
		align := strings.ToLower(strProp(c.Props, "align", "center"))
		rot := numProp(c.Props, "rot", 0) + anim.Rot
		maxW := numProp(c.Props, "maxW", 0)
		op := numProp(c.Props, "op", 1.0) * anim.Op

		// Wrap lines at invariant base scale and maximum animated tracking so line counts never snap mid-animation.
		basePxSize := size * dt.Scale
		face := lc.Fonts.FaceByStyle(fontStyle, weight, basePxSize)
		wrapTrackingEm := math.Max(baseTrackingEm, maxAnimatedTracking(c.Props["anim"], baseTrackingEm))
		wrapTrackPx := wrapTrackingEm * basePxSize
		drawTrackPx := trackingEm * basePxSize
		var lines []string
		if maxW > 0 {
			lines = wrapLinesTracked(text, face, maxW*dt.Scale, wrapTrackPx)
		} else {
			lines = strings.Split(text, "\n")
		}
		ax := 0.5
		switch align {
		case "left":
			ax = 0.0
		case "right":
			ax = 1.0
		}

		px := dt.OffX + x*dt.Scale
		py := dt.OffY + y*dt.Scale
		lhPx := basePxSize * lhMult
		totalH := float64(len(lines)) * lhPx
		startY := py - totalH/2 + basePxSize*0.82

		dc.Push()
		if rot != 0 || anim.Scale != 1.0 {
			dc.Translate(px, py)
			if rot != 0 {
				dc.Rotate(rot * math.Pi / 180.0)
			}
			if anim.Scale != 1.0 {
				dc.Scale(anim.Scale, anim.Scale)
			}
			dc.Translate(-px, -py)
		}
		dc.SetColor(ColorWithAlpha(col, op))
		for i, ln := range lines {
			drawTrackedStringAnchored(dc, face, ln, px, startY+float64(i)*lhPx, ax, 0.0, drawTrackPx, dt.Scale)
		}
		dc.Pop()
	}
}

func maxAnimatedTracking(raw any, base float64) float64 {
	maxT := base
	checkObj := func(m map[string]any) {
		if prop, _ := m["prop"].(string); strings.EqualFold(strings.TrimSpace(prop), "tracking") {
			if _, ok := m["from"]; ok {
				if f := numProp(m, "from", maxT); f > maxT {
					maxT = f
				}
			}
			if _, ok := m["to"]; ok {
				if t := numProp(m, "to", maxT); t > maxT {
					maxT = t
				}
			}
		}
	}
	switch v := raw.(type) {
	case map[string]any:
		checkObj(v)
	case []any:
		for _, el := range v {
			if m, ok := el.(map[string]any); ok {
				checkObj(m)
			}
		}
	}
	return maxT
}

func drawGroupChild(
	dc *gg.Context,
	lc LayoutContext,
	plan *VideoPlan,
	sc *ScenePlan,
	dt DesignTransform,
	gx, gy, rot, scale float64,
	ch *openui.ComponentValue,
	localT, staggerOffset float64,
) {
	if ch == nil {
		return
	}
	dc.Push()
	dc.Translate(dt.OffX+gx*dt.Scale, dt.OffY+gy*dt.Scale)
	if rot != 0 {
		dc.Rotate(rot * math.Pi / 180.0)
	}
	if scale != 1.0 {
		dc.Scale(scale, scale)
	}
	subDT := DesignTransform{
		W:     dt.W,
		H:     dt.H,
		Scale: dt.Scale,
		OffX:  0,
		OffY:  0,
	}
	drawGraphicPrimitive(dc, lc, plan, sc, subDT, ch, localT, staggerOffset)
	dc.Pop()
}
