package render

import (
	"image"
	"image/color"
	"image/draw"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/fogleman/gg"
	"golang.org/x/image/font"
)

// RenderFrame is a pure deterministic function of (plan, t).
func RenderFrame(plan *VideoPlan, t float64, fonts *assets.FontCache) *image.RGBA {
	if plan == nil || len(plan.Scenes) == 0 {
		return image.NewRGBA(image.Rect(0, 0, 1280, 720))
	}
	if t < 0 {
		t = 0
	}
	if t > plan.TotalDuration {
		t = plan.TotalDuration
	}

	// Find active scene.
	sceneIdx := len(plan.Scenes) - 1
	for i := range plan.Scenes {
		sc := &plan.Scenes[i]
		if t < sc.StartSec+sc.DurationSec || i == len(plan.Scenes)-1 {
			sceneIdx = i
			break
		}
	}

	cur := &plan.Scenes[sceneIdx]
	localT := t - cur.StartSec
	if localT < 0 {
		localT = 0
	}

	// Check incoming transition from previous scene (supports shared-element morphId match-cuts).
	if sceneIdx > 0 && cur.Transition != "cut" && cur.TransitionDur > 0 && localT < cur.TransitionDur {
		prev := &plan.Scenes[sceneIdx-1]
		prevImg := RenderSceneFrame(plan, prev, prev.DurationSec, fonts)
		curImg := RenderSceneFrame(plan, cur, localT, fonts)
		p := motion.Ease("ease-in-out", localT/cur.TransitionDur)
		out := compositeTransition(prevImg, curImg, cur.Transition, p, plan.Palette.Bg)
		compositeMorphElements(out, plan, prev, cur, p, localT, fonts)
		return out
	}

	return RenderSceneFrame(plan, cur, localT, fonts)
}

// RenderSceneFrame renders one scene at scene-local time localT (pure function).
func RenderSceneFrame(plan *VideoPlan, sc *ScenePlan, localT float64, fonts *assets.FontCache) *image.RGBA {
	dc := gg.NewContext(plan.Width, plan.Height)
	bg := plan.Palette.Bg
	if sc.BgHex != "" {
		if c, ok := ParseHexColor(sc.BgHex); ok {
			bg = c
		}
	}
	dc.SetColor(bg)
	dc.Clear()

	lc := NewLayoutContext(plan.Width, plan.Height, fonts)
	lc.Fonts.SetOffline(plan.Offline, DefaultCacheDir())
	placed := lc.LayoutSceneVisuals(sc.Visuals, sc.Layout)
	dt := resolveDesignTransform(plan, sc, lc)

	// Apply scene-level camera transform + CameraFocus targets around placed boxes.
	dc.Push()
	if dt.Clip {
		dc.DrawRectangle(dt.OffX, dt.OffY, dt.W*dt.Scale, dt.H*dt.Scale)
		dc.Clip()
	}
	applySceneCameraAndFocus(dc, sc, placed, localT, lc)

	// Draw MeshBg & GridPulse backgrounds first, main components & primitives in declaration order, overlays on top.
	for _, item := range placed {
		if item.Comp.Type == "GridPulse" || item.Comp.Type == "MeshBg" {
			if isGraphicPrimitiveType(item.Comp.Type) {
				drawGraphicPrimitive(dc, lc, plan, sc, dt, item.Comp, localT, 0)
			} else {
				drawComponent(dc, lc, plan, sc, item, localT)
			}
		}
	}
	for _, item := range placed {
		t := item.Comp.Type
		if t != "GridPulse" && t != "MeshBg" && !isOverlayLayerType(t) {
			if isGraphicPrimitiveType(t) {
				drawGraphicPrimitive(dc, lc, plan, sc, dt, item.Comp, localT, 0)
			} else {
				drawComponent(dc, lc, plan, sc, item, localT)
			}
		}
	}
	for _, item := range placed {
		if isOverlayLayerType(item.Comp.Type) {
			drawComponent(dc, lc, plan, sc, item, localT)
		}
	}
	if dt.Clip {
		dc.ResetClip()
	}
	dc.Pop()

	img := dc.Image().(*image.RGBA)
	ApplyFilmFinish(img, plan, int(math.Round(localT*float64(plan.FPS))))
	return img
}

func isOverlayLayerType(t string) bool {
	switch t {
	case "LowerThird", "Captions", "Cursor", "Annotate", "ZoomLens":
		return true
	}
	return false
}

func compositeTransition(prev, cur *image.RGBA, kind string, p float64, bg color.RGBA) *image.RGBA {
	b := cur.Bounds()
	w, h := b.Dx(), b.Dy()
	out := image.NewRGBA(b)
	// Fill opaque stage-ground first to prevent any white-flash artifacts.
	draw.Draw(out, b, &image.Uniform{C: bg}, image.Point{}, draw.Src)

	switch kind {
	case "fade":
		blendImages(out, prev, cur, p)
	case "wipe-left":
		split := int(float64(w) * p)
		draw.Draw(out, b, prev, b.Min, draw.Src)
		draw.Draw(out, image.Rect(0, 0, split, h), cur, image.Point{0, 0}, draw.Src)
	case "wipe-right":
		split := int(float64(w) * (1 - p))
		draw.Draw(out, b, prev, b.Min, draw.Src)
		draw.Draw(out, image.Rect(split, 0, w, h), cur, image.Point{split, 0}, draw.Src)
	case "slide-up":
		dy := int(float64(h) * (1 - p))
		draw.Draw(out, image.Rect(0, 0, w, h), prev, image.Point{0, int(float64(h) * p * 0.2)}, draw.Src)
		draw.Draw(out, image.Rect(0, dy, w, h), cur, image.Point{0, 0}, draw.Src)
	case "slide-left":
		dx := int(float64(w) * (1 - p))
		draw.Draw(out, image.Rect(0, 0, w, h), prev, image.Point{int(float64(w) * p * 0.2), 0}, draw.Src)
		draw.Draw(out, image.Rect(dx, 0, w, h), cur, image.Point{0, 0}, draw.Src)
	case "zoom-in", "zoom-out":
		blendImages(out, prev, cur, p)
	case "zoom-through":
		// Velocity-matched forward camera dive: prev zooms 1.0->1.32 out, cur zooms 0.88->1.0 in.
		vp := motion.Ease("easeInOutQuart", p)
		prevScaled := scaleRGBA(prev, motion.Lerp(1.0, 1.32, vp))
		curScaled := scaleRGBA(cur, motion.Lerp(0.88, 1.0, vp))
		blendImages(out, prevScaled, curScaled, vp)
	case "rack-focus":
		// Optical rack-focus blur-cut: prev blurs out during first half, cur sharpens in during second half.
		if p < 0.5 {
			r := int(math.Round((p / 0.5) * 18.0))
			blurred := BlurImage(prev, r)
			blendImages(out, blurred, cur, p*0.35)
		} else {
			r := int(math.Round(((1.0 - p) / 0.5) * 18.0))
			blurred := BlurImage(cur, r)
			blendImages(out, prev, blurred, 0.35+(p-0.5)*1.3)
		}
	case "wipe-diagonal":
		vp := motion.Ease("easeInOutQuart", p)
		copy(out.Pix, prev.Pix)
		diagMax := float64(w)*0.75 + float64(h)*0.45
		thresh := vp * (diagMax + 24.0)
		for y := 0; y < h; y++ {
			rowOff := y * out.Stride
			fy := float64(y) * 0.45
			for x := 0; x < w; x++ {
				d := float64(x)*0.75 + fy
				if d < thresh-12 {
					off := rowOff + x*4
					copy(out.Pix[off:off+4], cur.Pix[off:off+4])
				} else if d < thresh+12 {
					a := motion.Clamp01((thresh + 12 - d) / 24.0)
					off := rowOff + x*4
					out.Pix[off] = uint8(float64(prev.Pix[off])*(1-a) + float64(cur.Pix[off])*a)
					out.Pix[off+1] = uint8(float64(prev.Pix[off+1])*(1-a) + float64(cur.Pix[off+1])*a)
					out.Pix[off+2] = uint8(float64(prev.Pix[off+2])*(1-a) + float64(cur.Pix[off+2])*a)
					out.Pix[off+3] = 255
				}
			}
		}
	default:
		draw.Draw(out, b, cur, b.Min, draw.Src)
	}
	return out
}

func scaleRGBA(src *image.RGBA, factor float64) *image.RGBA {
	if src == nil || math.Abs(factor-1.0) < 0.002 {
		return src
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	cx, cy := float64(w)*0.5, float64(h)*0.5
	inv := 1.0 / factor
	for y := 0; y < h; y++ {
		sy := int(math.Round(cy + (float64(y)-cy)*inv))
		if sy < 0 || sy >= h {
			continue
		}
		sRow := sy * src.Stride
		dRow := y * dst.Stride
		for x := 0; x < w; x++ {
			sx := int(math.Round(cx + (float64(x)-cx)*inv))
			if sx < 0 || sx >= w {
				continue
			}
			soff := sRow + sx*4
			doff := dRow + x*4
			dst.Pix[doff] = src.Pix[soff]
			dst.Pix[doff+1] = src.Pix[soff+1]
			dst.Pix[doff+2] = src.Pix[soff+2]
			dst.Pix[doff+3] = src.Pix[soff+3]
		}
	}
	return dst
}

func blendImages(dst, a, b *image.RGBA, alpha float64) {
	if alpha <= 0 {
		copy(dst.Pix, a.Pix)
		return
	}
	if alpha >= 1 {
		copy(dst.Pix, b.Pix)
		return
	}
	w1 := uint32(math.Round((1 - alpha) * 256))
	w2 := 256 - w1
	ap, bp, dp := a.Pix, b.Pix, dst.Pix
	for i := 0; i+3 < len(dp); i += 4 {
		dp[i] = uint8((uint32(ap[i])*w1 + uint32(bp[i])*w2) >> 8)
		dp[i+1] = uint8((uint32(ap[i+1])*w1 + uint32(bp[i+1])*w2) >> 8)
		dp[i+2] = uint8((uint32(ap[i+2])*w1 + uint32(bp[i+2])*w2) >> 8)
		dp[i+3] = 255
	}
}

func drawComponent(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	delay := numProp(c.Props, "delay", 0.0)
	if localT < delay {
		return
	}
	anim := strProp(c.Props, "animation", "spring-pop")
	animT := motion.Progress(localT, delay, 0.55)
	eased := motion.Ease(anim, animT)

	// Optional exit animation in the final 0.40s of the scene.
	exitAnim := strProp(c.Props, "exit", "none")
	didPush := false
	if exitAnim != "" && exitAnim != "none" && sc.DurationSec > 0.6 && localT > sc.DurationSec-0.40 {
		ep := motion.Ease("ease-in", motion.Clamp01((localT-(sc.DurationSec-0.40))/0.40))
		if ep >= 0.99 {
			return
		}
		dc.Push()
		didPush = true
		cx, cy := item.Box.Center()
		dc.Translate(cx, cy)
		switch exitAnim {
		case "slide-up":
			dc.Translate(0, -32*lc.Scale*ep)
		case "slide-down":
			dc.Translate(0, 32*lc.Scale*ep)
		case "slide-left":
			dc.Translate(-40*lc.Scale*ep, 0)
		case "slide-right":
			dc.Translate(40*lc.Scale*ep, 0)
		case "zoom-out", "zoom-in", "spring-pop":
			s := motion.Lerp(1.0, 0.85, ep)
			dc.Scale(s, s)
		}
		dc.Translate(-cx, -cy)
	}
	if didPush {
		defer dc.Pop()
	}

	switch c.Type {
	case "GridPulse":
		drawGridPulse(dc, lc, plan, c, localT)
	case "KineticText":
		drawKineticText(dc, lc, plan, item, anim, animT, eased)
	case "TypewriterText":
		drawTypewriterText(dc, lc, plan, item, localT)
	case "WordHighlight":
		drawWordHighlight(dc, lc, plan, item, localT)
	case "Captions":
		drawCaptions(dc, lc, plan, sc, item, localT)
	case "LowerThird":
		drawLowerThird(dc, lc, plan, item, localT)
	case "BulletList":
		drawBulletList(dc, lc, plan, item, localT)
	case "BigStat":
		drawBigStat(dc, lc, plan, item, anim, animT, eased)
	case "Counter":
		drawCounter(dc, lc, plan, item, localT)
	case "Badge":
		drawBadge(dc, lc, plan, item, anim, animT, eased)
	case "CodeBlock":
		drawCodeBlock(dc, lc, plan, item, localT, anim, animT, eased)
	case "TerminalWindow":
		drawTerminalWindow(dc, lc, plan, item, localT, anim, animT, eased)
	case "BrowserFrame":
		drawBrowserFrame(dc, lc, plan, sc, item, localT, anim, animT, eased)
	case "PhoneMockup":
		drawPhoneMockup(dc, lc, plan, sc, item, localT, anim, animT, eased)
	case "Card":
		drawCard(dc, lc, plan, sc, item, localT, anim, animT, eased)
	case "ChatBubble":
		drawChatBubble(dc, lc, plan, item, anim, animT, eased)
	case "Keycap":
		drawKeycap(dc, lc, plan, item, localT, anim, animT, eased)
	case "Cursor":
		drawCursor(dc, lc, plan, sc, item, localT)
	case "BarChart":
		drawBarChart(dc, lc, plan, item, localT, anim, animT, eased)
	case "LineChart":
		drawLineChart(dc, lc, plan, item, localT, anim, animT, eased)
	case "Icon":
		drawIcon(dc, lc, plan, item, anim, animT, eased)
	case "Emoji":
		drawEmoji(dc, lc, plan, item, anim, animT, eased)
	case "Image":
		drawImage(dc, lc, plan, sc, item, localT, anim, animT, eased)
	case "VideoClip":
		drawVideoClip(dc, lc, plan, sc, item, localT)
	case "UnderlineDraw":
		drawUnderlineDraw(dc, lc, plan, item, localT)
	// M3 Pro Components
	case "MaskText":
		drawMaskText(dc, lc, plan, item, localT)
	case "CipherText":
		drawCipherText(dc, lc, plan, item, localT)
	case "MarkerHighlight":
		drawMarkerHighlight(dc, lc, plan, item, localT)
	case "WordMorph":
		drawWordMorph(dc, lc, plan, item, localT)
	case "PathDraw":
		drawPathDraw(dc, lc, plan, item, localT)
	case "Annotate":
		drawAnnotate(dc, lc, plan, sc, item, localT)
	case "NodeGraph":
		drawNodeGraph(dc, lc, plan, item, localT, anim, animT, eased)
	case "Odometer":
		drawOdometer(dc, lc, plan, item, localT, anim, animT, eased)
	case "AreaChart":
		drawAreaChart(dc, lc, plan, item, localT, anim, animT, eased)
	case "DonutChart":
		drawDonutChart(dc, lc, plan, item, localT, anim, animT, eased)
	case "SplitBar":
		drawSplitBar(dc, lc, plan, item, localT, anim, animT, eased)
	case "BentoGrid":
		drawBentoGrid(dc, lc, plan, sc, item, localT, anim, animT, eased)
	case "CodeDiff":
		drawCodeDiff(dc, lc, plan, item, localT, anim, animT, eased)
	case "CompareSlider":
		drawCompareSlider(dc, lc, plan, sc, item, localT, anim, animT, eased)
	case "ZoomLens":
		drawZoomLens(dc, lc, plan, sc, item, localT)
	case "DeviceFrame":
		drawDeviceFrame(dc, lc, plan, sc, item, localT, anim, animT, eased)
	default:
		drawFallbackBox(dc, lc, plan, item, eased)
	}
}

func applyEntranceTransform(dc *gg.Context, lc LayoutContext, box Rect, anim string, rawP, eased float64) float64 {
	cx, cy := box.Center()
	alpha := motion.Clamp01(rawP * 2.2)
	if anim == "none" {
		return 1.0
	}
	dc.Translate(cx, cy)
	switch anim {
	case "spring-pop", "zoom-in":
		s := motion.Lerp(0.84, 1.0, eased)
		dc.Scale(s, s)
	case "slide-up":
		dc.Translate(0, motion.Lerp(32*lc.Scale, 0, eased))
	case "slide-down":
		dc.Translate(0, motion.Lerp(-32*lc.Scale, 0, eased))
	case "slide-left":
		dc.Translate(motion.Lerp(40*lc.Scale, 0, eased), 0)
	case "slide-right":
		dc.Translate(motion.Lerp(-40*lc.Scale, 0, eased), 0)
	}
	dc.Translate(-cx, -cy)
	return alpha
}

func drawGridPulse(dc *gg.Context, lc LayoutContext, plan *VideoPlan, c *openui.ComponentValue, localT float64) {
	col := plan.Palette.Text
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}
	baseOpacity := numProp(c.Props, "opacity", 0.08)
	spacing := numProp(c.Props, "spacing", 56) * lc.Scale
	if spacing < 20 {
		spacing = 20
	}
	speed := numProp(c.Props, "speed", 1.2)
	pulse := 0.78 + 0.22*math.Sin(localT*speed*2.0)

	dc.SetColor(ColorWithAlpha(col, baseOpacity*pulse))
	dc.SetLineWidth(1.0 * lc.Scale)
	for x := math.Mod(lc.W/2, spacing); x < lc.W; x += spacing {
		dc.DrawLine(x, 0, x, lc.H)
	}
	for y := math.Mod(lc.H/2, spacing); y < lc.H; y += spacing {
		dc.DrawLine(0, y, lc.W, y)
	}
	dc.Stroke()
}

func drawKineticText(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, anim string, rawP, eased float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	tier := strProp(c.Props, "size", "xl")
	col := plan.Palette.Text
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}

	ft := lc.FitTextByID(text, plan.Palette.DisplayFont, "700", lc.FontSizePixels(tier), 18*lc.Scale, item.Box.W*0.95, item.Box.H)

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	dc.SetColor(ColorWithAlpha(col, alpha))
	dc.SetFontFace(ft.Face)

	cx, cy := item.Box.Center()
	startY := cy - ft.TotalH/2 + ft.FontSize*0.85
	for i, line := range ft.Lines {
		dc.DrawStringAnchored(line, cx, startY+float64(i)*ft.LineHeight, 0.5, 0)
	}
	dc.Pop()
}

func drawBigStat(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, anim string, rawP, eased float64) {
	c := item.Comp
	value := strProp(c.Props, "value", "")
	label := strProp(c.Props, "label", "")
	col := plan.Palette.Text
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			col = parsed
		}
	}

	valFit := lc.FitTextByID(value, plan.Palette.DisplayFont, "700", 112*lc.Scale, 36*lc.Scale, item.Box.W*0.9, item.Box.H*0.65)
	lblFit := lc.FitTextByID(label, plan.Palette.BodyFont, "400", 30*lc.Scale, 16*lc.Scale, item.Box.W*0.85, item.Box.H*0.25)

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	cx, cy := item.Box.Center()

	totalH := valFit.TotalH
	if label != "" {
		totalH += 14*lc.Scale + lblFit.TotalH
	}
	y := cy - totalH/2 + valFit.FontSize*0.82

	dc.SetColor(ColorWithAlpha(col, alpha))
	dc.SetFontFace(valFit.Face)
	for i, line := range valFit.Lines {
		dc.DrawStringAnchored(line, cx, y+float64(i)*valFit.LineHeight, 0.5, 0)
	}

	if label != "" {
		lblY := y + valFit.TotalH + 8*lc.Scale
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(lblFit.Face)
		for i, line := range lblFit.Lines {
			dc.DrawStringAnchored(line, cx, lblY+float64(i)*lblFit.LineHeight, 0.5, 0)
		}
	}
	dc.Pop()
}

func drawBadge(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, anim string, rawP, eased float64) {
	c := item.Comp
	text := strProp(c.Props, "text", "")
	variant := strProp(c.Props, "variant", "solid")
	accent := plan.Palette.Accent
	if hex := strProp(c.Props, "color", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			accent = parsed
		}
	}

	fontSize := 22 * lc.Scale
	padX := 22 * lc.Scale
	var face font.Face
	var tw, pillW float64
	for step := 0; step < 8; step++ {
		face = lc.Fonts.Face(assets.FontInterSemiBold, fontSize)
		tw = measureString(face, text)
		pillW = tw + padX*2
		if pillW <= item.Box.W*0.92 || fontSize <= 11*lc.Scale {
			break
		}
		fontSize *= 0.85
		padX *= 0.88
	}
	pillW = math.Min(item.Box.W*0.94, pillW)
	pillH := math.Max(28*lc.Scale, fontSize*1.9)
	cx, cy := item.Box.Center()
	px := cx - pillW/2
	py := cy - pillH/2

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	switch strings.ToLower(variant) {
	case "outline":
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
		dc.DrawRoundedRectangle(px, py, pillW, pillH, pillH/2)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(accent, alpha))
		dc.SetLineWidth(2 * lc.Scale)
		dc.Stroke()
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	case "accent":
		dc.SetColor(ColorWithAlpha(accent, alpha))
		dc.DrawRoundedRectangle(px, py, pillW, pillH, pillH/2)
		dc.Fill()
		dc.SetColor(ColorWithAlpha(plan.Palette.AccentFg, alpha))
	default: // "solid"
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
		dc.DrawRoundedRectangle(px, py, pillW, pillH, pillH/2)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.SetLineWidth(1.5 * lc.Scale)
		dc.Stroke()
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	}
	dc.SetFontFace(face)
	dc.DrawStringAnchored(text, cx, cy, 0.5, 0.35)
	dc.Pop()
}

func drawCard(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	title := strProp(c.Props, "title", "")
	subtitle := strProp(c.Props, "subtitle", "")
	layout := strProp(c.Props, "layout", "column")
	rawChildren, _ := c.Props["children"].([]any)

	cardW := math.Min(item.Box.W, lc.Safe.W*0.86)
	cardH := math.Min(item.Box.H, lc.Safe.H*0.82)
	cx, cy := item.Box.Center()
	x := cx - cardW/2
	y := cy - cardH/2
	rad := 18 * lc.Scale

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, alpha))
	dc.DrawRoundedRectangle(x, y, cardW, cardH, rad)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()

	pad := 28 * lc.Scale
	innerY := y + pad
	innerW := cardW - 2*pad

	if title != "" {
		tFit := lc.FitText(title, assets.FontInterSemiBold, 28*lc.Scale, 16*lc.Scale, innerW, 56*lc.Scale)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.SetFontFace(tFit.Face)
		dc.DrawString(title, x+pad, innerY+tFit.FontSize*0.85)
		innerY += tFit.TotalH + 6*lc.Scale
	}
	if subtitle != "" {
		sFit := lc.FitText(subtitle, assets.FontInterRegular, 18*lc.Scale, 13*lc.Scale, innerW, 36*lc.Scale)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(sFit.Face)
		dc.DrawString(subtitle, x+pad, innerY+sFit.FontSize*0.85)
		innerY += sFit.TotalH + 14*lc.Scale
	} else if title != "" {
		innerY += 10 * lc.Scale
	}

	var children []*openui.ComponentValue
	for _, rc := range rawChildren {
		if ch, ok := rc.(*openui.ComponentValue); ok && ch != nil {
			children = append(children, ch)
		}
	}
	remH := (y + cardH - pad) - innerY
	if len(children) > 0 && remH > 20 {
		gap := 14 * lc.Scale
		if layout == "row" {
			colW := (innerW - gap*float64(len(children)-1)) / float64(len(children))
			for i, ch := range children {
				box := Rect{X: x + pad + float64(i)*(colW+gap), Y: innerY, W: colW, H: remH}
				drawComponent(dc, lc, plan, sc, PlacedComponent{Comp: ch, Box: box, Anchor: "center"}, localT)
			}
		} else {
			rowH := (remH - gap*float64(len(children)-1)) / float64(len(children))
			for i, ch := range children {
				box := Rect{X: x + pad, Y: innerY + float64(i)*(rowH+gap), W: innerW, H: rowH}
				drawComponent(dc, lc, plan, sc, PlacedComponent{Comp: ch, Box: box, Anchor: "center"}, localT)
			}
		}
	}
	dc.Pop()
}

func drawFallbackBox(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, eased float64) {
	cx, cy := item.Box.Center()
	w := math.Min(item.Box.W*0.6, 360*lc.Scale)
	h := math.Min(item.Box.H*0.6, 90*lc.Scale)
	dc.Push()
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, eased))
	dc.DrawRoundedRectangle(cx-w/2, cy-h/2, w, h, 12*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, eased))
	dc.SetLineWidth(1.5 * lc.Scale)
	dc.Stroke()
	face := lc.Fonts.Face(assets.FontJetBrainsRegular, 20*lc.Scale)
	dc.SetFontFace(face)
	dc.SetColor(ColorWithAlpha(plan.Palette.Muted, eased))
	dc.DrawStringAnchored(item.Comp.Type, cx, cy, 0.5, 0.35)
	dc.Pop()
}

func drawAlignedWrapped(dc *gg.Context, face font.Face, lines []string, x, y, lh float64, ax float64) {
	dc.SetFontFace(face)
	for i, line := range lines {
		dc.DrawStringAnchored(line, x, y+float64(i)*lh, ax, 0)
	}
}
