package render

import (
	"image"
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/fogleman/gg"
)

func drawMotionCard(dc *gg.Context, lc LayoutContext, plan *VideoPlan, item PlacedComponent, localT float64, anim string, rawP, eased float64) {
	c := item.Comp
	variant := strings.ToLower(strings.TrimSpace(strProp(c.Props, "variant", "title")))
	title := strProp(c.Props, "title", "")
	subtitle := strProp(c.Props, "subtitle", "")
	body := strProp(c.Props, "body", "")
	meta := strProp(c.Props, "meta", "")
	avatar := strProp(c.Props, "avatar", "")
	media := strProp(c.Props, "media", "")
	delay := numProp(c.Props, "delay", item.DefaultDelay)

	accent := plan.Palette.Accent
	if hex := strProp(c.Props, "accent", ""); hex != "" {
		if parsed, ok := ParseHexColor(hex); ok {
			accent = parsed
		}
	}

	maxW := math.Min(item.Box.W, lc.Safe.W*0.92)
	maxH := math.Min(item.Box.H, lc.Safe.H*0.82)
	if variant == "stat" || variant == "title" {
		maxW = math.Min(maxW, 860*lc.Scale)
	}
	if variant == "profile" || variant == "social" || variant == "social-post" {
		maxW = math.Min(maxW, 760*lc.Scale)
	}
	cardW := maxW
	cardH := math.Min(maxH, math.Max(240*lc.Scale, maxH*0.86))
	if lc.H > lc.W*1.05 && variant == "product" {
		cardH = math.Min(maxH, lc.Safe.H*0.66)
	}

	cx, cy := item.Box.Center()
	x := cx - cardW/2
	y := cy - cardH/2
	rad := 20 * lc.Scale

	dc.Push()
	alpha := applyEntranceTransform(dc, lc, item.Box, anim, rawP, eased)
	DrawCardShadow(dc, x, y, cardW, cardH, rad, alpha, lc.Scale, plan.Palette.IsDark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Surface, 0.96*alpha))
	dc.DrawRoundedRectangle(x, y, cardW, cardH, rad)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.6 * lc.Scale)
	dc.Stroke()

	dc.Push()
	dc.DrawRoundedRectangle(x, y, cardW, cardH, rad)
	dc.Clip()

	pad := math.Min(34*lc.Scale, math.Min(cardW, cardH)*0.09)
	innerW := cardW - pad*2
	innerH := cardH - pad*2
	ix := x + pad
	iy := y + pad

	switch variant {
	case "quote":
		drawMotionCardQuote(dc, lc, plan, accent, ix, iy, innerW, innerH, title, subtitle, body, meta, alpha)
	case "stat":
		drawMotionCardStat(dc, lc, plan, accent, ix, iy, innerW, innerH, title, subtitle, body, meta, localT, delay, alpha)
	case "profile":
		drawMotionCardProfile(dc, lc, plan, accent, ix, iy, innerW, innerH, title, subtitle, body, meta, avatar, alpha)
	case "product":
		drawMotionCardProduct(dc, lc, plan, accent, ix, iy, innerW, innerH, title, subtitle, body, meta, media, alpha)
	case "social", "social-post":
		drawMotionCardSocial(dc, lc, plan, accent, ix, iy, innerW, innerH, title, subtitle, body, meta, avatar, alpha)
	default: // "title"
		drawMotionCardTitle(dc, lc, plan, accent, ix, iy, innerW, innerH, title, subtitle, body, meta, localT, delay, alpha)
	}

	dc.ResetClip()
	dc.Pop()
	dc.Pop()
}

func drawMotionCardTitle(dc *gg.Context, lc LayoutContext, plan *VideoPlan, accent interface{ RGBA() (uint32, uint32, uint32, uint32) }, x, y, w, h float64, title, subtitle, body, meta string, localT, delay, alpha float64) {
	_ = accent
	curY := y
	if subtitle != "" {
		pillFace := lc.Fonts.Face(assets.FontJetBrainsBold, 16*lc.Scale)
		pw := math.Min(w, measureString(pillFace, strings.ToUpper(subtitle))+28*lc.Scale)
		ph := 30 * lc.Scale
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.18*alpha))
		dc.DrawRoundedRectangle(x, curY, pw, ph, ph/2)
		dc.Fill()
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.SetFontFace(pillFace)
		dc.DrawStringAnchored(strings.ToUpper(subtitle), x+pw/2, curY+ph/2, 0.5, 0.35)
		curY += ph + 18*lc.Scale
	}
	tFit := lc.FitTextByID(title, plan.Palette.DisplayFont, "700", 52*lc.Scale, 24*lc.Scale, w, h*0.52)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(tFit.Face)
	for i, ln := range tFit.Lines {
		dc.DrawString(ln, x, curY+tFit.FontSize*0.86+float64(i)*tFit.LineHeight)
	}
	curY += tFit.TotalH + 14*lc.Scale

	ruleP := motion.Ease("easeOutExpo", motion.Progress(localT, delay+0.12, 0.45))
	dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
	dc.DrawRoundedRectangle(x, curY, math.Min(w*0.35, 140*lc.Scale)*ruleP, 4*lc.Scale, 2*lc.Scale)
	dc.Fill()
	curY += 18 * lc.Scale

	metaReserve := 0.0
	if meta != "" {
		metaReserve = 28 * lc.Scale
	}
	if body != "" && curY < y+h-metaReserve-16*lc.Scale {
		bFit := lc.FitText(body, assets.FontInterRegular, 22*lc.Scale, 17*lc.Scale, w, y+h-metaReserve-curY)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(bFit.Face)
		for i, ln := range bFit.Lines {
			dc.DrawString(ln, x, curY+bFit.FontSize*0.85+float64(i)*bFit.LineHeight)
		}
	}
	if meta != "" {
		mf := lc.Fonts.Face(assets.FontJetBrainsRegular, 16*lc.Scale)
		dc.SetFontFace(mf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, 0.85*alpha))
		dc.DrawString(meta, x, y+h-4*lc.Scale)
	}
}

func drawMotionCardQuote(dc *gg.Context, lc LayoutContext, plan *VideoPlan, accent interface{ RGBA() (uint32, uint32, uint32, uint32) }, x, y, w, h float64, title, subtitle, body, meta string, alpha float64) {
	_ = accent
	// Left vertical accent bar
	dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
	dc.DrawRoundedRectangle(x, y, 5*lc.Scale, h, 2.5*lc.Scale)
	dc.Fill()

	qx := x + 24*lc.Scale
	qw := w - 24*lc.Scale
	qMark := lc.Fonts.Face(assets.FontInstrumentSerifRegular, 74*lc.Scale)
	dc.SetFontFace(qMark)
	dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.9*alpha))
	dc.DrawString("“", qx, y+44*lc.Scale)

	quoteText := title
	if body != "" && len(body) > len(title) {
		quoteText = body
	}
	qFit := lc.FitText(quoteText, assets.FontInterSemiBold, 32*lc.Scale, 20*lc.Scale, qw, h*0.64)
	qy := y + 58*lc.Scale
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(qFit.Face)
	for i, ln := range qFit.Lines {
		dc.DrawString(ln, qx, qy+qFit.FontSize*0.86+float64(i)*qFit.LineHeight)
	}

	attrib := subtitle
	if attrib == "" {
		attrib = meta
	} else if meta != "" {
		attrib = attrib + "  •  " + meta
	}
	if attrib != "" {
		af := lc.Fonts.Face(assets.FontInterRegular, 19*lc.Scale)
		dc.SetFontFace(af)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawString(attrib, qx, y+h-6*lc.Scale)
	}
}

func drawMotionCardStat(dc *gg.Context, lc LayoutContext, plan *VideoPlan, accent interface{ RGBA() (uint32, uint32, uint32, uint32) }, x, y, w, h float64, title, subtitle, body, meta string, localT, delay, alpha float64) {
	_ = accent
	curY := y
	if subtitle != "" {
		sf := lc.Fonts.Face(assets.FontInterSemiBold, 20*lc.Scale)
		dc.SetFontFace(sf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawString(strings.ToUpper(subtitle), x, curY+20*lc.Scale)
		curY += 34 * lc.Scale
	}

	valFit := lc.FitTextByID(title, plan.Palette.DisplayFont, "700", 86*lc.Scale, 34*lc.Scale, w, h*0.50)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(valFit.Face)
	for i, ln := range valFit.Lines {
		dc.DrawString(ln, x, curY+valFit.FontSize*0.85+float64(i)*valFit.LineHeight)
	}
	curY += valFit.TotalH + 14*lc.Scale

	if meta != "" {
		mf := lc.Fonts.Face(assets.FontJetBrainsBold, 17*lc.Scale)
		mw := math.Min(w, measureString(mf, meta)+24*lc.Scale)
		mh := 30 * lc.Scale
		p := motion.Ease("snappy", motion.Progress(localT, delay+0.12, 0.4))
		dc.SetColor(ColorWithAlpha(plan.Palette.Success, 0.18*alpha*p))
		dc.DrawRoundedRectangle(x, curY, mw, mh, 8*lc.Scale)
		dc.Fill()
		dc.SetFontFace(mf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Success, alpha*p))
		dc.DrawStringAnchored(meta, x+mw/2, curY+mh/2, 0.5, 0.35)
		curY += mh + 12*lc.Scale
	}
	if body != "" && curY < y+h-18*lc.Scale {
		bFit := lc.FitText(body, assets.FontInterRegular, 21*lc.Scale, 17*lc.Scale, w, y+h-curY)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(bFit.Face)
		for i, ln := range bFit.Lines {
			dc.DrawString(ln, x, curY+bFit.FontSize*0.85+float64(i)*bFit.LineHeight)
		}
	}
}

func drawMotionCardProfile(dc *gg.Context, lc LayoutContext, plan *VideoPlan, accent interface{ RGBA() (uint32, uint32, uint32, uint32) }, x, y, w, h float64, title, subtitle, body, meta, avatar string, alpha float64) {
	_ = accent
	avR := math.Min(38*lc.Scale, h*0.20)
	ax := x + avR
	ay := y + avR
	drawAvatarCircle(dc, lc, plan, avatar, title, ax, ay, avR, alpha)

	tx := x + avR*2 + 20*lc.Scale
	tw := w - (avR*2 + 20*lc.Scale)
	tFit := lc.FitText(title, assets.FontInterBold, 30*lc.Scale, 20*lc.Scale, tw, 44*lc.Scale)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(tFit.Face)
	dc.DrawString(tFit.Lines[0], tx, y+tFit.FontSize*0.95)
	if subtitle != "" {
		sf := lc.Fonts.Face(assets.FontJetBrainsRegular, 18*lc.Scale)
		dc.SetFontFace(sf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.DrawString(subtitle, tx, y+tFit.FontSize*0.95+28*lc.Scale)
	}

	curY := y + avR*2 + 22*lc.Scale
	if body != "" && curY < y+h-26*lc.Scale {
		bFit := lc.FitText(body, assets.FontInterRegular, 22*lc.Scale, 17*lc.Scale, w, (y+h)-curY-26*lc.Scale)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, 0.9*alpha))
		dc.SetFontFace(bFit.Face)
		for i, ln := range bFit.Lines {
			dc.DrawString(ln, x, curY+bFit.FontSize*0.85+float64(i)*bFit.LineHeight)
		}
	}
	if meta != "" {
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.DrawLine(x, y+h-34*lc.Scale, x+w, y+h-34*lc.Scale)
		dc.Stroke()
		mf := lc.Fonts.Face(assets.FontJetBrainsBold, 17*lc.Scale)
		dc.SetFontFace(mf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawString(meta, x, y+h-8*lc.Scale)
	}
}

func drawMotionCardProduct(dc *gg.Context, lc LayoutContext, plan *VideoPlan, accent interface{ RGBA() (uint32, uint32, uint32, uint32) }, x, y, w, h float64, title, subtitle, body, meta, media string, alpha float64) {
	_ = accent
	portrait := lc.H > lc.W*1.05 || w < 480*lc.Scale
	var medRect, textRect Rect
	if portrait {
		mh := h * 0.42
		medRect = Rect{X: x, Y: y, W: w, H: mh}
		textRect = Rect{X: x, Y: y + mh + 18*lc.Scale, W: w, H: h - mh - 18*lc.Scale}
	} else {
		mw := w * 0.42
		medRect = Rect{X: x, Y: y, W: mw, H: h}
		textRect = Rect{X: x + mw + 26*lc.Scale, Y: y, W: w - mw - 26*lc.Scale, H: h}
	}

	// Product showcase panel
	dc.SetColor(ColorWithAlpha(plan.Palette.Bg, alpha))
	dc.DrawRoundedRectangle(medRect.X, medRect.Y, medRect.W, medRect.H, 14*lc.Scale)
	dc.FillPreserve()
	dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
	dc.SetLineWidth(1.2 * lc.Scale)
	dc.Stroke()

	var loadedImg image.Image
	if media != "" {
		if cached, ok := rasterAssetCache.Load("img:" + media); ok {
			loadedImg = cached.(image.Image)
		} else if img, _, err := assets.LoadImage(media, DefaultCacheDir()); err == nil {
			rasterAssetCache.Store("img:"+media, img)
			loadedImg = img
		}
	}
	mcx, mcy := medRect.Center()
	if loadedImg != nil {
		sb := loadedImg.Bounds()
		sw, sh := float64(sb.Dx()), float64(sb.Dy())
		sc := math.Max(medRect.W/sw, medRect.H/sh)
		fx, fy := DetectFocalPoint(loadedImg)
		ox, oy := ComputeSmartCoverOffset(sw*sc, sh*sc, medRect.W, medRect.H, fx, fy)
		dc.Push()
		dc.DrawRoundedRectangle(medRect.X, medRect.Y, medRect.W, medRect.H, 14*lc.Scale)
		dc.Clip()
		dc.Translate(medRect.X+ox, medRect.Y+oy)
		dc.Scale(sc, sc)
		dc.DrawImage(loadedImg, 0, 0)
		dc.ResetClip()
		dc.Pop()
	} else {
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, 0.22*alpha))
		dc.DrawCircle(mcx, mcy, math.Min(medRect.W, medRect.H)*0.30)
		dc.Fill()
		drawOfflineVectorIcon(dc, "bolt", mcx, mcy, math.Min(medRect.W, medRect.H)*0.22, plan.Palette.Accent, lc.Scale)
	}

	curY := textRect.Y
	if meta != "" {
		mf := lc.Fonts.Face(assets.FontJetBrainsBold, 16*lc.Scale)
		pw := math.Min(textRect.W, measureString(mf, meta)+22*lc.Scale)
		ph := 28 * lc.Scale
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.DrawRoundedRectangle(textRect.X, curY, pw, ph, 7*lc.Scale)
		dc.Fill()
		dc.SetFontFace(mf)
		dc.SetColor(ColorWithAlpha(plan.Palette.AccentFg, alpha))
		dc.DrawStringAnchored(meta, textRect.X+pw/2, curY+ph/2, 0.5, 0.35)
		curY += ph + 14*lc.Scale
	}
	tFit := lc.FitText(title, assets.FontInterBold, 34*lc.Scale, 20*lc.Scale, textRect.W, textRect.H*0.42)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.SetFontFace(tFit.Face)
	for i, ln := range tFit.Lines {
		dc.DrawString(ln, textRect.X, curY+tFit.FontSize*0.86+float64(i)*tFit.LineHeight)
	}
	curY += tFit.TotalH + 8*lc.Scale

	desc := body
	if desc == "" {
		desc = subtitle
	}
	if desc != "" && curY < textRect.Y+textRect.H-16*lc.Scale {
		dFit := lc.FitText(desc, assets.FontInterRegular, 20*lc.Scale, 16*lc.Scale, textRect.W, textRect.Y+textRect.H-curY)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.SetFontFace(dFit.Face)
		for i, ln := range dFit.Lines {
			dc.DrawString(ln, textRect.X, curY+dFit.FontSize*0.85+float64(i)*dFit.LineHeight)
		}
	}
}

func drawMotionCardSocial(dc *gg.Context, lc LayoutContext, plan *VideoPlan, accent interface{ RGBA() (uint32, uint32, uint32, uint32) }, x, y, w, h float64, title, subtitle, body, meta, avatar string, alpha float64) {
	_ = accent
	avR := 26 * lc.Scale
	drawAvatarCircle(dc, lc, plan, avatar, title, x+avR, y+avR, avR, alpha)

	tx := x + avR*2 + 16*lc.Scale
	tf := lc.Fonts.Face(assets.FontInterBold, 22*lc.Scale)
	dc.SetFontFace(tf)
	dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
	dc.DrawString(title, tx, y+22*lc.Scale)
	if subtitle != "" {
		sf := lc.Fonts.Face(assets.FontInterRegular, 17*lc.Scale)
		dc.SetFontFace(sf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, alpha))
		dc.DrawString(subtitle, tx, y+44*lc.Scale)
	}

	curY := y + avR*2 + 20*lc.Scale
	postText := body
	if postText == "" {
		postText = subtitle
	}
	if postText != "" {
		pFit := lc.FitText(postText, assets.FontInterRegular, 25*lc.Scale, 18*lc.Scale, w, (y+h)-curY-34*lc.Scale)
		dc.SetColor(ColorWithAlpha(plan.Palette.Text, alpha))
		dc.SetFontFace(pFit.Face)
		for i, ln := range pFit.Lines {
			dc.DrawString(ln, x, curY+pFit.FontSize*0.85+float64(i)*pFit.LineHeight)
		}
	}

	if meta != "" {
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, alpha))
		dc.DrawLine(x, y+h-34*lc.Scale, x+w, y+h-34*lc.Scale)
		dc.Stroke()
		mf := lc.Fonts.Face(assets.FontJetBrainsRegular, 16*lc.Scale)
		dc.SetFontFace(mf)
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.DrawString(meta, x, y+h-8*lc.Scale)
	}
}

func drawAvatarCircle(dc *gg.Context, lc LayoutContext, plan *VideoPlan, avatar, title string, cx, cy, r, alpha float64) {
	var img image.Image
	if avatar != "" && (strings.Contains(avatar, ".") || strings.Contains(avatar, "/")) {
		if cached, ok := rasterAssetCache.Load("img:" + avatar); ok {
			img = cached.(image.Image)
		} else if loaded, _, err := assets.LoadImage(avatar, DefaultCacheDir()); err == nil {
			rasterAssetCache.Store("img:"+avatar, loaded)
			img = loaded
		}
	}
	if img != nil {
		sb := img.Bounds()
		sw, sh := float64(sb.Dx()), float64(sb.Dy())
		sc := math.Max((r*2)/sw, (r*2)/sh)
		dc.Push()
		dc.DrawCircle(cx, cy, r)
		dc.Clip()
		dc.Translate(cx-(sw*sc)/2, cy-(sh*sc)/2)
		dc.Scale(sc, sc)
		dc.DrawImage(img, 0, 0)
		dc.ResetClip()
		dc.Pop()
		dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
		dc.SetLineWidth(2 * lc.Scale)
		dc.DrawCircle(cx, cy, r)
		dc.Stroke()
		return
	}

	dc.SetColor(ColorWithAlpha(plan.Palette.Accent, alpha))
	dc.DrawCircle(cx, cy, r)
	dc.Fill()
	initial := "K"
	src := avatar
	if src == "" {
		src = title
	}
	for _, rn := range src {
		initial = strings.ToUpper(string(rn))
		break
	}
	af := lc.Fonts.Face(assets.FontInterBold, r*0.82)
	dc.SetFontFace(af)
	dc.SetColor(ColorWithAlpha(plan.Palette.AccentFg, alpha))
	dc.DrawStringAnchored(initial, cx, cy, 0.5, 0.35)
}
