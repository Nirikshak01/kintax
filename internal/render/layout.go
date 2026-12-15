package render

import (
	"math"
	"sort"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
	"golang.org/x/image/font"
)

// Rect represents a 2D bounding box in pixel coordinates.
type Rect struct {
	X, Y, W, H float64
}

// Center returns the center point of r.
func (r Rect) Center() (float64, float64) {
	return r.X + r.W/2, r.Y + r.H/2
}

// LayoutContext provides frame geometry and font measurement helpers.
type LayoutContext struct {
	W, H    float64
	Scale   float64
	MarginX float64
	MarginY float64
	Safe    Rect
	Fonts   *assets.FontCache
}

// NewLayoutContext creates a LayoutContext for the given pixel dimensions.
func NewLayoutContext(w, h int, fonts *assets.FontCache) LayoutContext {
	fw, fh := float64(w), float64(h)
	minDim := math.Min(fw, fh)
	scale := minDim / 720.0
	mx := fw * 0.08
	my := fh * 0.08
	return LayoutContext{
		W:       fw,
		H:       fh,
		Scale:   scale,
		MarginX: mx,
		MarginY: my,
		Safe:    Rect{X: mx, Y: my, W: fw - 2*mx, H: fh - 2*my},
		Fonts:   fonts,
	}
}

// FontSizePixels converts a named size tier ("xs".."2xl") into scaled pixels.
func (lc LayoutContext) FontSizePixels(sizeTier string) float64 {
	var base float64
	switch strings.ToLower(sizeTier) {
	case "xs":
		base = 22
	case "sm":
		base = 28
	case "md":
		base = 34
	case "lg":
		base = 48
	case "xl":
		base = 64
	case "2xl":
		base = 82
	default:
		base = 44
	}
	return base * lc.Scale
}

// AnchorBox returns the target center and available box size for a named anchor inside safe margins.
// In portrait (9:16), horizontal pairs ("left"/"right", "top-left"/"top-right", "bottom-left"/"bottom-right")
// automatically reflow into vertical stacks so content never squeezes into narrow columns.
func (lc LayoutContext) AnchorBox(anchor string) (cx, cy, maxW, maxH float64) {
	s := lc.Safe
	maxW = s.W
	maxH = s.H
	portrait := lc.H > lc.W*1.05
	switch strings.ToLower(strings.TrimSpace(anchor)) {
	case "top":
		return s.X + s.W/2, s.Y + s.H*0.18, s.W, s.H * 0.34
	case "bottom":
		return s.X + s.W/2, s.Y + s.H*0.82, s.W, s.H * 0.34
	case "left":
		if portrait {
			return s.X + s.W/2, s.Y + s.H*0.26, s.W, s.H * 0.46
		}
		return s.X + s.W*0.245, s.Y + s.H/2, s.W * 0.47, s.H
	case "right":
		if portrait {
			return s.X + s.W/2, s.Y + s.H*0.74, s.W, s.H * 0.46
		}
		return s.X + s.W*0.755, s.Y + s.H/2, s.W * 0.47, s.H
	case "top-left":
		if portrait {
			return s.X + s.W/2, s.Y + s.H*0.16, s.W, s.H * 0.28
		}
		return s.X + s.W*0.245, s.Y + s.H*0.20, s.W * 0.47, s.H * 0.36
	case "top-right":
		if portrait {
			return s.X + s.W/2, s.Y + s.H*0.36, s.W, s.H * 0.28
		}
		return s.X + s.W*0.755, s.Y + s.H*0.20, s.W * 0.47, s.H * 0.36
	case "bottom-left":
		if portrait {
			return s.X + s.W/2, s.Y + s.H*0.64, s.W, s.H * 0.28
		}
		return s.X + s.W*0.245, s.Y + s.H*0.80, s.W * 0.47, s.H * 0.36
	case "bottom-right":
		if portrait {
			return s.X + s.W/2, s.Y + s.H*0.84, s.W, s.H * 0.28
		}
		return s.X + s.W*0.755, s.Y + s.H*0.80, s.W * 0.47, s.H * 0.36
	default: // "center", "auto", ""
		return s.X + s.W/2, s.Y + s.H/2, s.W, s.H
	}
}

// FittedText holds wrapped lines and the auto-fitted font size/metrics.
type FittedText struct {
	Lines      []string
	FontSize   float64
	LineHeight float64
	TotalW     float64
	TotalH     float64
	Face       font.Face
}

// FitTextByID wraps text cleanly using a manifest font ID (e.g. theme DisplayFont/BodyFont) and auto-fits inside maxW x maxH.
func (lc LayoutContext) FitTextByID(text, fontID, weight string, startSize, minSize, maxW, maxH float64) FittedText {
	return lc.fitTextWithFace(text, func(sz float64) font.Face {
		return lc.Fonts.FaceByID(fontID, weight, sz)
	}, startSize, minSize, maxW, maxH)
}

// FitText wraps text cleanly to maxW and shrinks font size if needed so it fits within maxW x maxH.
func (lc LayoutContext) FitText(text string, fam assets.FontFamily, startSize, minSize, maxW, maxH float64) FittedText {
	return lc.fitTextWithFace(text, func(sz float64) font.Face {
		return lc.Fonts.Face(fam, sz)
	}, startSize, minSize, maxW, maxH)
}

func (lc LayoutContext) fitTextWithFace(text string, faceFn func(float64) font.Face, startSize, minSize, maxW, maxH float64) FittedText {
	if text == "" {
		return FittedText{FontSize: startSize, LineHeight: startSize * 1.25}
	}
	if minSize < 16*lc.Scale {
		minSize = 16 * lc.Scale
	}
	size := startSize
	for step := 0; step < 18; step++ {
		face := faceFn(size)
		lines := wrapLines(text, face, maxW)
		lh := size * 1.24
		totalH := float64(len(lines)) * lh
		maxLineW := 0.0
		for _, ln := range lines {
			w := measureString(face, ln)
			if w > maxLineW {
				maxLineW = w
			}
		}
		if (maxLineW <= maxW && totalH <= maxH) || size <= minSize {
			return FittedText{
				Lines:      lines,
				FontSize:   size,
				LineHeight: lh,
				TotalW:     maxLineW,
				TotalH:     totalH,
				Face:       face,
			}
		}
		size *= 0.88
		if size < minSize {
			size = minSize
		}
	}
	face := faceFn(minSize)
	lines := wrapLines(text, face, maxW)
	lh := minSize * 1.24
	return FittedText{
		Lines:      lines,
		FontSize:   minSize,
		LineHeight: lh,
		TotalW:     maxW,
		TotalH:     float64(len(lines)) * lh,
		Face:       face,
	}
}

func measureString(face font.Face, s string) float64 {
	if face == nil || s == "" {
		return 0
	}
	return float64(font.MeasureString(face, s)) / 64.0
}

// measureStringTracked measures s with per-glyph tracking (in pixels) and kerning.
func measureStringTracked(face font.Face, s string, trackingPx float64) float64 {
	if face == nil || s == "" {
		return 0
	}
	if math.Abs(trackingPx) < 0.01 {
		return measureString(face, s)
	}
	var total float64
	var prev rune
	first := true
	for _, r := range s {
		if !first {
			total += float64(face.Kern(prev, r))/64.0 + trackingPx
		}
		adv, ok := face.GlyphAdvance(r)
		if ok {
			total += float64(adv) / 64.0
		}
		prev = r
		first = false
	}
	return total
}

// snapSubpixel snaps a coordinate to quarter-pixel boundaries for crisp, jitter-free scaled typography.
func snapSubpixel(v, scale float64) float64 {
	if scale <= 0 {
		scale = 1
	}
	step := 4.0 * math.Max(1.0, scale)
	return math.Round(v*step) / step
}

// drawTrackedString draws s at baseline (x, y) with per-glyph tracking (px) and scale-aware subpixel positioning.
func drawTrackedString(dc *gg.Context, face font.Face, s string, x, y, trackingPx, scale float64) {
	if face == nil || s == "" {
		return
	}
	dc.SetFontFace(face)
	sx := snapSubpixel(x, scale)
	sy := snapSubpixel(y, scale)
	if math.Abs(trackingPx) < 0.01 {
		dc.DrawString(s, sx, sy)
		return
	}
	curX := sx
	var prev rune
	first := true
	for _, r := range s {
		if !first {
			curX += float64(face.Kern(prev, r))/64.0 + trackingPx
		}
		dc.DrawString(string(r), snapSubpixel(curX, scale), sy)
		if adv, ok := face.GlyphAdvance(r); ok {
			curX += float64(adv) / 64.0
		}
		prev = r
		first = false
	}
}

// drawTrackedStringAnchored draws s anchored at (ax, ay) with per-glyph tracking (px).
func drawTrackedStringAnchored(dc *gg.Context, face font.Face, s string, x, y, ax, ay, trackingPx, scale float64) {
	if face == nil || s == "" {
		return
	}
	if math.Abs(trackingPx) < 0.01 {
		dc.SetFontFace(face)
		dc.DrawStringAnchored(s, snapSubpixel(x, scale), snapSubpixel(y, scale), ax, ay)
		return
	}
	w := measureStringTracked(face, s, trackingPx)
	m := face.Metrics()
	capH := float64(m.CapHeight) / 64.0
	if capH <= 0 {
		capH = float64(m.Ascent) / 64.0 * 0.72
	}
	drawX := x - ax*w
	drawY := y + ay*capH
	drawTrackedString(dc, face, s, drawX, drawY, trackingPx, scale)
}

func wrapLinesTracked(text string, face font.Face, maxW, trackingPx float64) []string {
	paragraphs := strings.Split(text, "\n")
	var out []string
	for _, para := range paragraphs {
		words := strings.Fields(para)
		if len(words) == 0 {
			out = append(out, "")
			continue
		}
		cur := words[0]
		for _, w := range words[1:] {
			cand := cur + " " + w
			if measureStringTracked(face, cand, trackingPx) <= maxW {
				cur = cand
			} else {
				out = append(out, cur)
				cur = w
			}
		}
		out = append(out, cur)
	}
	return out
}

// FitTextTracked wraps and auto-fits text with explicit tracking (em) and lineHeight multiplier.
func (lc LayoutContext) FitTextTracked(text string, faceFn func(float64) font.Face, startSize, minSize, maxW, maxH, trackingEm, lineHeightMult float64) FittedText {
	if lineHeightMult <= 0 {
		lineHeightMult = 1.16
	}
	if text == "" {
		return FittedText{FontSize: startSize, LineHeight: startSize * lineHeightMult}
	}
	if minSize < 16*lc.Scale {
		minSize = 16 * lc.Scale
	}
	size := startSize
	for step := 0; step < 18; step++ {
		face := faceFn(size)
		trackPx := trackingEm * size
		lines := wrapLinesTracked(text, face, maxW, trackPx)
		lh := size * lineHeightMult
		totalH := float64(len(lines)) * lh
		maxLineW := 0.0
		for _, ln := range lines {
			w := measureStringTracked(face, ln, trackPx)
			if w > maxLineW {
				maxLineW = w
			}
		}
		if (maxLineW <= maxW && totalH <= maxH) || size <= minSize {
			return FittedText{
				Lines:      lines,
				FontSize:   size,
				LineHeight: lh,
				TotalW:     maxLineW,
				TotalH:     totalH,
				Face:       face,
			}
		}
		size *= 0.88
		if size < minSize {
			size = minSize
		}
	}
	face := faceFn(minSize)
	trackPx := trackingEm * minSize
	lines := wrapLinesTracked(text, face, maxW, trackPx)
	lh := minSize * lineHeightMult
	return FittedText{
		Lines:      lines,
		FontSize:   minSize,
		LineHeight: lh,
		TotalW:     maxW,
		TotalH:     float64(len(lines)) * lh,
		Face:       face,
	}
}

func wrapLines(text string, face font.Face, maxW float64) []string {
	paragraphs := strings.Split(text, "\n")
	var out []string
	for _, para := range paragraphs {
		words := strings.Fields(para)
		if len(words) == 0 {
			out = append(out, "")
			continue
		}
		cur := words[0]
		for _, w := range words[1:] {
			cand := cur + " " + w
			if measureString(face, cand) <= maxW {
				cur = cand
			} else {
				out = append(out, cur)
				cur = w
			}
		}
		out = append(out, cur)
	}
	return out
}

// PlacedComponent assigns a non-overlapping layout box to a visual component.
type PlacedComponent struct {
	Comp         *openui.ComponentValue
	Box          Rect
	Anchor       string
	Order        int
	DefaultDelay float64
}

// LayoutSceneVisuals distributes scene components into non-overlapping slots using anchors and auto-stacking.
func (lc LayoutContext) LayoutSceneVisuals(visuals []*openui.ComponentValue, layoutMode string) []PlacedComponent {
	var placed []PlacedComponent
	type orderedComp struct {
		comp  *openui.ComponentValue
		order int
	}
	var flowGroups = make(map[string][]orderedComp)
	var groupOrder []string

	isBackgroundOrOverlay := func(t string, c *openui.ComponentValue) bool {
		switch t {
		case "GridPulse", "Captions", "Cursor", "LowerThird", "UnderlineDraw", "CameraFocus", "Annotate":
			return true
		case "ZoomLens":
			if _, isRef := c.Props["target"].(string); isRef {
				return true
			}
		}
		return false
	}

	tmpScene := &ScenePlan{Visuals: visuals, Layout: layoutMode}
	for idx, c := range visuals {
		if c == nil {
			continue
		}
		if isGraphicPrimitiveType(c.Type) {
			placed = append(placed, PlacedComponent{
				Comp:   c,
				Anchor: "design",
				Box:    Rect{X: 0, Y: 0, W: lc.W, H: lc.H},
				Order:  idx,
			})
			continue
		}
		if IsBackgroundMedia(c, tmpScene) {
			placed = append(placed, PlacedComponent{
				Comp:   c,
				Anchor: "bg",
				Box:    Rect{X: 0, Y: 0, W: lc.W, H: lc.H},
				Order:  idx,
			})
			continue
		}
		if isBackgroundOrOverlay(c.Type, c) {
			anchor := strProp(c.Props, "anchor", "center")
			cx, cy, mw, mh := lc.AnchorBox(anchor)
			placed = append(placed, PlacedComponent{
				Comp:   c,
				Anchor: anchor,
				Box:    Rect{X: cx - mw/2, Y: cy - mh/2, W: mw, H: mh},
				Order:  idx,
			})
			continue
		}
		anchor := strProp(c.Props, "anchor", "auto")
		if anchor == "auto" || anchor == "" {
			anchor = "center"
		}
		if _, ok := flowGroups[anchor]; !ok {
			groupOrder = append(groupOrder, anchor)
		}
		flowGroups[anchor] = append(flowGroups[anchor], orderedComp{comp: c, order: idx})
	}

	// Reserve occupied top/bottom bands so "center" components never overlap explicit top/bottom headers.
	topClearY := lc.Safe.Y
	bottomClearY := lc.Safe.Y + lc.Safe.H
	for _, gAnchor := range []string{"top", "top-left", "top-right"} {
		if grp := flowGroups[gAnchor]; len(grp) > 0 {
			_, cy, mw, mh := lc.AnchorBox(gAnchor)
			hSum := 0.0
			for _, oc := range grp {
				hSum += lc.estimateComponentHeight(oc.comp, mw, mh/float64(len(grp)))
			}
			bot := clampBoxY(cy-hSum/2, hSum, lc.Safe) + hSum + 18*lc.Scale
			if bot > topClearY {
				topClearY = bot
			}
		}
	}
	for _, gAnchor := range []string{"bottom", "bottom-left", "bottom-right"} {
		if grp := flowGroups[gAnchor]; len(grp) > 0 {
			_, cy, mw, mh := lc.AnchorBox(gAnchor)
			hSum := 0.0
			for _, oc := range grp {
				hSum += lc.estimateComponentHeight(oc.comp, mw, mh/float64(len(grp)))
			}
			top := clampBoxY(cy-hSum/2, hSum, lc.Safe) - 18*lc.Scale
			if top < bottomClearY {
				bottomClearY = top
			}
		}
	}

	for _, anchor := range groupOrder {
		group := flowGroups[anchor]
		cx, cy, maxW, maxH := lc.AnchorBox(anchor)
		regionSafe := lc.Safe
		if anchor == "center" && (topClearY > lc.Safe.Y || bottomClearY < lc.Safe.Y+lc.Safe.H) && bottomClearY-topClearY > 160*lc.Scale {
			regionSafe = Rect{X: lc.Safe.X, Y: topClearY, W: lc.Safe.W, H: bottomClearY - topClearY}
			cy = regionSafe.Y + regionSafe.H/2
			maxH = regionSafe.H
		}
		if len(group) == 1 {
			h := lc.estimateComponentHeight(group[0].comp, maxW, maxH)
			placed = append(placed, PlacedComponent{
				Comp:   group[0].comp,
				Anchor: anchor,
				Box:    Rect{X: cx - maxW/2, Y: clampBoxY(cy-h/2, h, regionSafe), W: maxW, H: h},
				Order:  group[0].order,
			})
			continue
		}
		// Side-by-side split in 16:9 / 1:1, automatically stacking vertically in 9:16 portrait.
		if strings.EqualFold(layoutMode, "split") && anchor == "center" && lc.W >= lc.H {
			gap := 24 * lc.Scale
			colW := (maxW - gap*float64(len(group)-1)) / float64(len(group))
			startX := cx - maxW/2
			for i, oc := range group {
				h := lc.estimateComponentHeight(oc.comp, colW, maxH)
				placed = append(placed, PlacedComponent{
					Comp:   oc.comp,
					Anchor: anchor,
					Box:    Rect{X: startX + float64(i)*(colW+gap), Y: clampBoxY(cy-h/2, h, regionSafe), W: colW, H: h},
					Order:  oc.order,
				})
			}
			continue
		}
		// Stack multiple components sharing the same anchor cleanly without overlap.
		gap := 20 * lc.Scale
		heights := make([]float64, len(group))
		totalH := 0.0
		for i, oc := range group {
			h := lc.estimateComponentHeight(oc.comp, maxW, maxH/float64(len(group)))
			heights[i] = h
			totalH += h
		}
		totalH += gap * float64(len(group)-1)
		if totalH > maxH && totalH > 0 {
			shrink := maxH / totalH
			gap *= shrink
			totalH = 0
			for i := range heights {
				heights[i] *= shrink
				totalH += heights[i]
			}
			totalH += gap * float64(len(group)-1)
		}
		y := clampBoxY(cy-totalH/2, totalH, regionSafe)
		for i, oc := range group {
			placed = append(placed, PlacedComponent{
				Comp:   oc.comp,
				Anchor: anchor,
				Box:    Rect{X: cx - maxW/2, Y: y, W: maxW, H: heights[i]},
				Order:  oc.order,
			})
			y += heights[i] + gap
		}
	}

	sort.SliceStable(placed, func(i, j int) bool {
		return placed[i].Order < placed[j].Order
	})

	// Assign 90ms (60-120ms) automatic stagger across non-background foreground elements
	fgIdx := 0
	for i := range placed {
		t := placed[i].Comp.Type
		if placed[i].Anchor == "bg" || t == "GridPulse" || t == "MeshBg" || t == "Captions" || t == "Cursor" {
			continue
		}
		placed[i].DefaultDelay = float64(fgIdx) * 0.09
		fgIdx++
	}

	return placed
}

func clampBoxY(y, h float64, safe Rect) float64 {
	if y < safe.Y {
		return safe.Y
	}
	if y+h > safe.Y+safe.H {
		y = safe.Y + safe.H - h
		if y < safe.Y {
			return safe.Y
		}
	}
	return y
}

func (lc LayoutContext) estimateComponentHeight(c *openui.ComponentValue, maxW, maxH float64) float64 {
	switch c.Type {
	case "Badge":
		return 48 * lc.Scale
	case "Keycap":
		return 76 * lc.Scale
	case "Icon", "Emoji":
		sz := numProp(c.Props, "size", 64) * lc.Scale
		return math.Min(maxH, sz+16*lc.Scale)
	case "BigStat", "Counter", "Odometer", "WordMorph":
		return math.Min(maxH, 185*lc.Scale)
	case "KineticText", "TypewriterText", "WordHighlight", "MaskText", "CipherText", "MarkerHighlight", "TextAnimator":
		text := strProp(c.Props, "text", "")
		tier := strProp(c.Props, "size", "xl")
		if tier == "auto" {
			tier = "2xl"
		}
		if c.Type == "TypewriterText" && strProp(c.Props, "size", "") == "" {
			tier = "lg"
		}
		ft := lc.FitText(text, assets.FontInterBold, lc.FontSizePixels(tier), 18*lc.Scale, maxW*0.92, maxH*0.85)
		return math.Min(maxH, ft.TotalH+28*lc.Scale)
	case "Slider":
		return math.Min(maxH, 102*lc.Scale)
	case "Toggle":
		return math.Min(maxH, 82*lc.Scale)
	case "Checkbox":
		return math.Min(maxH, 74*lc.Scale)
	case "ChipGroup":
		return math.Min(maxH, 68*lc.Scale)
	case "Marquee":
		return math.Min(maxH, 56*lc.Scale)
	case "CardStack":
		return math.Min(maxH, 240*lc.Scale)
	case "WorldCamera":
		return lc.H
	case "BulletList":
		items, _ := c.Props["items"].([]any)
		return math.Min(maxH, float64(len(items)*48+64)*lc.Scale)
	case "SplitBar":
		return math.Min(maxH, 250*lc.Scale)
	case "PathDraw":
		return math.Min(maxH, 280*lc.Scale)
	case "BentoGrid":
		return maxH
	case "Card", "MotionCard", "BrowserFrame", "PhoneMockup", "CodeBlock", "TerminalWindow", "BarChart", "LineChart", "Image",
		"DeviceFrame", "NodeGraph", "AreaChart", "DonutChart", "CodeDiff", "CompareSlider", "ZoomLens", "VideoClip":
		return math.Min(maxH, lc.Safe.H*0.84)
	case "ChatBubble":
		return math.Min(maxH, 110*lc.Scale)
	default:
		return math.Min(maxH, 140*lc.Scale)
	}
}
