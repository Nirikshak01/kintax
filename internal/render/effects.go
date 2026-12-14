package render

import (
	"bytes"
	"image"
	"image/color"
	_ "image/png"
	"math"
	"sync"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/fogleman/gg"
)

var (
	blueNoiseOnce sync.Once
	blueNoiseImg  image.Image
)

func loadBlueNoiseTile(cacheDir string, offline bool) image.Image {
	blueNoiseOnce.Do(func() {
		if data, _, _, err := assets.ResolveManifestTexture("blue_noise_128", cacheDir, offline); err == nil && len(data) > 0 {
			if img, _, lErr := image.Decode(bytes.NewReader(data)); lErr == nil {
				blueNoiseImg = img
			}
		}
	})
	return blueNoiseImg
}

// DrawCardShadow draws a fast multi-pass soft drop shadow + optional top edge highlight.
func DrawCardShadow(dc *gg.Context, x, y, w, h, radius, alpha, scale float64, isDark bool) {
	if alpha <= 0.01 {
		return
	}
	passes := []struct {
		spread, dy, op float64
	}{
		{18 * scale, 10 * scale, 0.06},
		{10 * scale, 5 * scale, 0.09},
		{4 * scale, 2 * scale, 0.12},
	}
	baseOp := 1.0
	if isDark {
		baseOp = 1.45
	}
	for _, p := range passes {
		dc.SetColor(color.RGBA{0, 0, 0, uint8(motion.Clamp01(p.op*alpha*baseOp) * 255)})
		dc.DrawRoundedRectangle(x-p.spread*0.5, y+p.dy-p.spread*0.3, w+p.spread, h+p.spread, radius+p.spread*0.25)
		dc.Fill()
	}
}

// ApplyFilmFinish adds subtle radial vignette and 2.5% tileable blue-noise grain (pure deterministic).
func ApplyFilmFinish(img *image.RGBA, plan *VideoPlan, frameTick int) {
	if img == nil || plan == nil || !plan.Grain {
		return
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= 0 || h <= 0 {
		return
	}

	bn := loadBlueNoiseTile(DefaultCacheDir(), plan.Offline)
	var bnRGBA *image.RGBA
	var bnw, bnh int
	if bn != nil {
		if rgba, ok := bn.(*image.RGBA); ok {
			bnRGBA = rgba
			bnw, bnh = rgba.Bounds().Dx(), rgba.Bounds().Dy()
		}
	}

	cx := float64(w) * 0.5
	cy := float64(h) * 0.5
	invRx := 1.0 / cx
	invRy := 1.0 / cy
	vignetteStrength := 0.10
	if !plan.Palette.IsDark {
		vignetteStrength = 0.045
	}

	// Shift tile smoothly by prime offset every frame tick so grain doesn't freeze rigidly
	offX := (frameTick * 37) & 127
	offY := (frameTick * 59) & 127

	pix := img.Pix
	stride := img.Stride
	for y := 0; y < h; y++ {
		dy := (float64(y) - cy) * invRy
		dy2 := dy * dy
		rowOff := y * stride
		for x := 0; x < w; x++ {
			dx := (float64(x) - cx) * invRx
			r2 := dx*dx + dy2
			vig := 1.0
			if r2 > 0.35 {
				vig = 1.0 - vignetteStrength*motion.Clamp01((r2-0.35)/1.4)
			}

			var noise int
			if bnRGBA != nil && bnw > 0 && bnh > 0 {
				tx := (x + offX) % bnw
				ty := (y + offY) % bnh
				v := int(bnRGBA.Pix[ty*bnRGBA.Stride+tx*4])
				noise = (v - 128) >> 5 // ~ +/- 4 out of 255 (~2.5%)
			} else {
				// Fast deterministic blue-ish interleaved spatial hash
				hv := uint32(x+offX)*73856093 ^ uint32(y+offY)*19349663 ^ uint32(frameTick)*83492791
				hv ^= hv >> 13
				noise = int(hv&7) - 3
			}

			i := rowOff + x*4
			r := int(float64(pix[i])*vig) + noise
			g := int(float64(pix[i+1])*vig) + noise
			bl := int(float64(pix[i+2])*vig) + noise
			if r < 0 {
				r = 0
			} else if r > 255 {
				r = 255
			}
			if g < 0 {
				g = 0
			} else if g > 255 {
				g = 255
			}
			if bl < 0 {
				bl = 0
			} else if bl > 255 {
				bl = 255
			}
			pix[i] = uint8(r)
			pix[i+1] = uint8(g)
			pix[i+2] = uint8(bl)
		}
	}
}

// applySceneCameraAndFocus applies Scene.Camera (or gentle ambient drift) PLUS active CameraFocus targets.
func applySceneCameraAndFocus(dc *gg.Context, sc *ScenePlan, placed []PlacedComponent, localT float64, lc LayoutContext) {
	dur := math.Max(sc.DurationSec, 0.001)
	p := motion.Clamp01(localT / dur)

	// Base camera scale / offset around frame center
	cx, cy := lc.W/2, lc.H/2
	baseZoom := 1.0
	baseDX, baseDY := 0.0, 0.0

	switch sc.Camera {
	case "", "none":
		// Continuous subtle ambient motion so frames never freeze statically during speech
		baseZoom = motion.ContinuousDrift(localT, dur)
	case "static":
		baseZoom = 1.0
	case "zoom-in":
		baseZoom = motion.Lerp(1.0, 1.09, motion.Ease("ease-in-out", p))
	case "zoom-out":
		baseZoom = motion.Lerp(1.09, 1.0, motion.Ease("ease-in-out", p))
	case "pan-left":
		baseDX = motion.Lerp(lc.W*0.02, -lc.W*0.02, p)
	case "pan-right":
		baseDX = motion.Lerp(-lc.W*0.02, lc.W*0.02, p)
	case "shake":
		tick := int(math.Floor(localT * 24))
		rng := motion.SeededRNG(sc.ContentHash, string(rune(tick)))
		amp := 5.0 * lc.Scale * (1.0 - p*0.6)
		baseDX = (rng.Float64()*2 - 1) * amp
		baseDY = (rng.Float64()*2 - 1) * amp
	}

	// Evaluate active CameraFocus directives matching placed component IDs
	focusZoom := 1.0
	targetX, targetY := cx, cy
	for _, cf := range sc.CameraFocuses {
		end := cf.EndSec
		if end <= cf.StartSec {
			end = dur
		}
		if localT < cf.StartSec || localT > end {
			continue
		}
		// Smooth ease in/out inside [StartSec, EndSec]
		inP := motion.Ease("ease-out-expo", motion.Clamp01((localT-cf.StartSec)/0.45))
		outP := 1.0
		if end-localT < 0.40 && end < dur-0.05 {
			outP = motion.Ease("ease-in-out", motion.Clamp01((end-localT)/0.40))
		}
		blend := inP * outP
		for _, pl := range placed {
			if pl.Comp != nil && (pl.Comp.ID == cf.TargetID || strProp(pl.Comp.Props, "morphId", "") == cf.TargetID) {
				tx, ty := pl.Box.Center()
				focusZoom = motion.Lerp(1.0, cf.Zoom, blend)
				targetX = motion.Lerp(cx, tx, blend)
				targetY = motion.Lerp(cy, ty, blend)
				break
			}
		}
	}

	dc.Translate(cx+baseDX, cy+baseDY)
	dc.Scale(baseZoom*focusZoom, baseZoom*focusZoom)
	dc.Translate(-targetX, -targetY)
}

func lerpRect(a, b Rect, t float64) Rect {
	return Rect{
		X: motion.Lerp(a.X, b.X, t),
		Y: motion.Lerp(a.Y, b.Y, t),
		W: motion.Lerp(a.W, b.W, t),
		H: motion.Lerp(a.H, b.H, t),
	}
}

// compositeMorphElements renders shared-element match-cuts for any component with matching morphId
// between prev and cur scenes across transition progress p in [0, 1].
func compositeMorphElements(out *image.RGBA, plan *VideoPlan, prev, cur *ScenePlan, p, localT float64, fonts *assets.FontCache) {
	if out == nil || prev == nil || cur == nil || fonts == nil {
		return
	}
	lc := NewLayoutContext(plan.Width, plan.Height, fonts)
	prevPlaced := lc.LayoutSceneVisuals(prev.Visuals, prev.Layout)
	curPlaced := lc.LayoutSceneVisuals(cur.Visuals, cur.Layout)

	prevByMorph := make(map[string]PlacedComponent)
	for _, it := range prevPlaced {
		if it.Comp != nil {
			if mid := strProp(it.Comp.Props, "morphId", ""); mid != "" {
				prevByMorph[mid] = it
			}
		}
	}
	if len(prevByMorph) == 0 {
		return
	}

	var matched []PlacedComponent
	mp := motion.Ease("ease-in-out-quart", p)
	for _, curIt := range curPlaced {
		if curIt.Comp == nil {
			continue
		}
		mid := strProp(curIt.Comp.Props, "morphId", "")
		if mid == "" {
			continue
		}
		if prevIt, ok := prevByMorph[mid]; ok {
			morphed := curIt
			morphed.Box = lerpRect(prevIt.Box, curIt.Box, mp)
			matched = append(matched, morphed)
		}
	}
	if len(matched) == 0 {
		return
	}
	dc := gg.NewContextForImage(out)
	for _, it := range matched {
		drawComponent(dc, lc, plan, cur, it, localT+0.55)
	}
	if morphedImg, ok := dc.Image().(*image.RGBA); ok {
		copy(out.Pix, morphedImg.Pix)
	}
}
