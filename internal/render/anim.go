package render

import (
	"math"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
)

// AnimState holds evaluated per-primitive transform & property overrides at localT.
type AnimState struct {
	HasX, HasY               bool
	X, Y                     float64
	DX, DY                   float64
	Rot                      float64
	Scale                    float64
	Op                       float64
	HasTrim                  bool
	Trim                     float64
	HasTracking              bool
	Tracking                 float64
}

// evalPrimitiveAnim evaluates the `anim` prop (string preset, keyframe object, or array of keyframe objects)
// at time localT (shifted by staggerOffset).
func evalPrimitiveAnim(raw any, localT, staggerOffset float64) AnimState {
	st := AnimState{
		Scale: 1.0,
		Op:    1.0,
	}
	if raw == nil {
		return st
	}
	t := localT - staggerOffset

	switch v := raw.(type) {
	case string:
		applyStringAnimPreset(&st, v, t)
	case map[string]any:
		applyKeyframeObject(&st, v, t)
	case []any:
		for _, item := range v {
			switch el := item.(type) {
			case string:
				applyStringAnimPreset(&st, el, t)
			case map[string]any:
				applyKeyframeObject(&st, el, t)
			}
		}
	}
	return st
}

func applyStringAnimPreset(st *AnimState, preset string, t float64) {
	pStr := strings.TrimSpace(preset)
	if pStr == "" || pStr == "none" {
		return
	}
	lower := strings.ToLower(pStr)
	if strings.HasPrefix(lower, "spin:") {
		degPerSec, err := strconv.ParseFloat(strings.TrimPrefix(lower, "spin:"), 64)
		if err == nil && t > 0 {
			st.Rot += degPerSec * t
		}
		return
	}
	if strings.HasPrefix(lower, "pulse:") {
		amp, err := strconv.ParseFloat(strings.TrimPrefix(lower, "pulse:"), 64)
		if err == nil && t >= 0 {
			st.Scale *= 1.0 + (amp-1.0)*0.5*(1.0+math.Sin(t*3.2))
		}
		return
	}
	if t < 0 {
		st.Op = 0
		return
	}
	p := motion.Progress(t, 0, 0.52)
	e := motion.Ease(pStr, p)
	switch lower {
	case "fade-in":
		st.Op *= motion.Clamp01(e)
	case "snappy", "overshoot", "spring-pop", "bouncy", "zoom-in":
		st.Op *= motion.Clamp01(p * 2.4)
		st.Scale *= motion.Lerp(0.84, 1.0, e)
	case "easeoutexpo", "ease-out-expo", "cinematic":
		st.Op *= motion.Clamp01(p * 2.2)
		st.DY += motion.Lerp(28, 0, e)
	case "slide-up":
		st.Op *= motion.Clamp01(p * 2.4)
		st.DY += motion.Lerp(36, 0, e)
	case "slide-down":
		st.Op *= motion.Clamp01(p * 2.4)
		st.DY += motion.Lerp(-36, 0, e)
	case "slide-left":
		st.Op *= motion.Clamp01(p * 2.4)
		st.DX += motion.Lerp(44, 0, e)
	case "slide-right":
		st.Op *= motion.Clamp01(p * 2.4)
		st.DX += motion.Lerp(-44, 0, e)
	}
}

func applyKeyframeObject(st *AnimState, kf map[string]any, t float64) {
	prop := strings.ToLower(strProp(kf, "prop", ""))
	if prop == "" {
		return
	}
	from := numProp(kf, "from", 0)
	to := numProp(kf, "to", 1)
	delay := numProp(kf, "delay", 0)
	dur := numProp(kf, "dur", 0.5)
	if dur <= 0.001 {
		dur = 0.5
	}
	ease := strProp(kf, "ease", "easeOutExpo")
	repeat := boolProp(kf, "repeat", false)
	yoyo := boolProp(kf, "yoyo", false)

	var p float64
	if t <= delay {
		p = 0
	} else if repeat || yoyo {
		cycle := (t - delay) / dur
		if yoyo {
			idx := int(math.Floor(cycle))
			frac := cycle - float64(idx)
			if idx%2 == 1 {
				frac = 1.0 - frac
			}
			p = frac
		} else {
			p = cycle - math.Floor(cycle)
		}
	} else {
		p = motion.Clamp01((t - delay) / dur)
	}

	e := motion.Ease(ease, p)
	val := motion.Lerp(from, to, e)

	switch prop {
	case "x":
		st.HasX = true
		st.X = val
	case "y":
		st.HasY = true
		st.Y = val
	case "dx":
		st.DX += val
	case "dy":
		st.DY += val
	case "rot", "rotation":
		st.Rot += val
	case "scale":
		st.Scale *= val
	case "op", "opacity":
		st.Op *= motion.Clamp01(val)
	case "trim":
		st.HasTrim = true
		st.Trim = motion.Clamp01(val)
	case "tracking":
		st.HasTracking = true
		st.Tracking = val
	}
}

func parseColorSlice(raw any) []string {
	arr, ok := raw.([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(arr))
	for _, it := range arr {
		s := strings.TrimSpace(openui.ToString(it))
		if s != "" {
			out = append(out, s)
		}
	}
	return out
}
