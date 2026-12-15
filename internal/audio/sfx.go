package audio

import (
	"math"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
)

// SampleRate is the standard 48kHz stereo audio rate for KINTAX mixer.
const SampleRate = 48000

// SFXNames lists all 20 built-in Go-synthesized SFX presets.
var SFXNames = []string{
	"key-tap", "key-soft", "key-mech",
	"click", "click-soft", "click-double",
	"pop", "pop-bright", "pop-deep",
	"whoosh-fast", "whoosh-soft", "whoosh-deep",
	"riser", "riser-short",
	"hit", "hit-sub",
	"ding", "ding-chime",
	"glitch", "glitch-short",
}

// DSPRecipeNames lists the 8 manifest procedural DSP SFX recipe IDs.
var DSPRecipeNames = []string{
	"dsp_bubble_pop",
	"dsp_hover_tick",
	"dsp_sub_boom",
	"dsp_air_whoosh",
	"dsp_countdown_beep",
	"dsp_radar_ping",
	"dsp_success_chord",
	"dsp_tape_stop",
}

// ResolveSFXName normalizes aliases to one of the 20 built-in SFX names or 8 DSP recipe IDs.
func ResolveSFXName(name string) string {
	n := strings.ToLower(strings.TrimSpace(name))
	switch n {
	case "keys", "key", "type":
		return "key-tap"
	case "whoosh", "whoosh_fast_air", "whoosh-fast-air":
		return "whoosh-fast"
	case "transition_soft_slide", "transition-soft-slide":
		return "whoosh-soft"
	case "impact_sub_boom", "impact-sub-boom":
		return "dsp_sub_boom"
	case "ui_pop_button", "ui-pop-button":
		return "dsp_bubble_pop"
	case "whoosh_deep_warm", "whoosh-deep-warm":
		return "whoosh-soft"
	case "bell", "chime":
		return "ding"
	case "impact", "boom":
		return "hit"
	}
	norm := strings.ReplaceAll(n, "-", "_")
	for _, dsp := range DSPRecipeNames {
		if norm == dsp {
			return dsp
		}
	}
	for _, valid := range SFXNames {
		if n == valid {
			return valid
		}
	}
	return "click"
}

// SynthesizeSFX renders a deterministic 48kHz stereo SFX buffer ([][2]float64).
func SynthesizeSFX(name string) [][2]float64 {
	canon := ResolveSFXName(name)
	rng := motion.SeededRNG("kintax-sfx", canon)

	switch canon {
	case "key-tap":
		return synthClickNoise(0.045, 2200, 900, 0.45, rng)
	case "key-soft":
		return synthClickNoise(0.040, 1400, 600, 0.30, rng)
	case "key-mech":
		return synthMechKey(0.065, rng)
	case "click":
		return synthToneBurst(0.045, 1650, 520, 0.55)
	case "click-soft":
		return synthToneBurst(0.040, 1100, 420, 0.38)
	case "click-double":
		a := synthToneBurst(0.035, 1500, 520, 0.48)
		b := synthToneBurst(0.040, 1950, 680, 0.50)
		gap := int(0.055 * SampleRate)
		out := make([][2]float64, gap+len(b))
		copy(out, a)
		for i := range b {
			out[gap+i][0] += b[i][0]
			out[gap+i][1] += b[i][1]
		}
		return out
	case "pop":
		return synthPitchSweep(0.09, 280, 740, 0.65)
	case "pop-bright":
		return synthPitchSweep(0.08, 420, 1120, 0.60)
	case "pop-deep":
		return synthPitchSweep(0.11, 140, 420, 0.70)
	case "whoosh-fast":
		return synthWhoosh(0.32, 350, 2600, 0.55, rng)
	case "whoosh-soft":
		return synthWhoosh(0.45, 240, 1400, 0.38, rng)
	case "whoosh-deep":
		return synthWhoosh(0.50, 120, 900, 0.62, rng)
	case "riser":
		return synthRiser(1.4, 160, 1300, 0.48, rng)
	case "riser-short":
		return synthRiser(0.7, 220, 1400, 0.45, rng)
	case "hit":
		return synthHit(0.45, 180, 46, 0.85, rng)
	case "hit-sub":
		return synthHit(0.60, 110, 34, 0.90, rng)
	case "ding":
		return synthDing(0.85, 880, 0.55)
	case "ding-chime":
		return synthChime(1.05, []float64{880, 1318.5, 1760}, 0.42)
	case "glitch":
		return synthGlitch(0.24, 0.55, rng)
	case "glitch-short":
		return synthGlitch(0.11, 0.50, rng)
	case "dsp_bubble_pop":
		return synthDSPBubblePop()
	case "dsp_hover_tick":
		return synthDSPHoverTick(rng)
	case "dsp_sub_boom":
		return synthDSPSubBoom()
	case "dsp_air_whoosh":
		return synthDSPAirWhoosh(rng)
	case "dsp_countdown_beep":
		return synthDSPCountdownBeep()
	case "dsp_radar_ping":
		return synthDSPRadarPing()
	case "dsp_success_chord":
		return synthDSPSuccessChord()
	case "dsp_tape_stop":
		return synthDSPTapeStop()
	default:
		return synthToneBurst(0.045, 1650, 520, 0.5)
	}
}

func synthClickNoise(dur, hiFreq, loFreq, amp float64, rng interface{ Float64() float64 }) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	lp := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		env := math.Exp(-t * 95)
		freq := hiFreq - (hiFreq-loFreq)*math.Min(1, t/dur)
		phase += 2 * math.Pi * freq / SampleRate
		noise := rng.Float64()*2 - 1
		lp = lp*0.6 + noise*0.4
		s := (math.Sin(phase)*0.55 + lp*0.45) * env * amp
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthMechKey(dur float64, rng interface{ Float64() float64 }) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		// Initial tactile snap + secondary bottom-out thock
		e1 := math.Exp(-t * 140)
		e2 := 0.0
		if t > 0.014 {
			e2 = math.Exp(-(t - 0.014) * 110)
		}
		n1 := (rng.Float64()*2 - 1) * e1 * 0.45
		thock := math.Sin(2*math.Pi*320*t)*e1*0.4 + math.Sin(2*math.Pi*210*t)*e2*0.45
		s := (n1 + thock) * 0.55
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthToneBurst(dur, fStart, fEnd, amp float64) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		p := t / dur
		freq := fStart + (fEnd-fStart)*p
		phase += 2 * math.Pi * freq / SampleRate
		env := math.Exp(-t * 85)
		s := math.Sin(phase) * env * amp
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthPitchSweep(dur, fStart, fEnd, amp float64) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		p := t / dur
		freq := fStart + (fEnd-fStart)*math.Sqrt(p)
		phase += 2 * math.Pi * freq / SampleRate
		env := math.Sin(math.Pi*p) * math.Exp(-p*2.2)
		s := math.Sin(phase) * env * amp
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthWhoosh(dur, fLow, fHigh, amp float64, rng interface{ Float64() float64 }) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	lpL, lpR := 0.0, 0.0
	hpL, hpR := 0.0, 0.0
	prevL, prevR := 0.0, 0.0
	for i := 0; i < n; i++ {
		p := float64(i) / float64(n)
		env := math.Sin(math.Pi * p)
		env = env * env
		cutoff := fLow + (fHigh-fLow)*math.Sin(math.Pi*p)
		alpha := math.Min(0.95, 2*math.Pi*cutoff/SampleRate)

		nL := rng.Float64()*2 - 1
		nR := rng.Float64()*2 - 1
		lpL += alpha * (nL - lpL)
		lpR += alpha * (nR - lpR)
		hpL = 0.96 * (hpL + lpL - prevL)
		hpR = 0.96 * (hpR + lpR - prevR)
		prevL, prevR = lpL, lpR

		pan := 0.5 + 0.35*(p*2-1)
		out[i][0] = hpL * env * amp * (1 - pan*0.4)
		out[i][1] = hpR * env * amp * (0.6 + pan*0.4)
	}
	return out
}

func synthRiser(dur, fStart, fEnd, amp float64, rng interface{ Float64() float64 }) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	lp := 0.0
	for i := 0; i < n; i++ {
		p := float64(i) / float64(n)
		freq := fStart * math.Pow(fEnd/fStart, p)
		phase += 2 * math.Pi * freq / SampleRate
		env := p * p
		if p > 0.94 {
			env *= (1 - p) / 0.06
		}
		noise := rng.Float64()*2 - 1
		lp = lp*0.85 + noise*0.15
		tone := 0.6*math.Sin(phase) + 0.25*math.Sin(phase*1.5) + 0.35*lp
		s := tone * env * amp
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthHit(dur, fStart, fEnd, amp float64, rng interface{ Float64() float64 }) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		freq := fEnd + (fStart-fEnd)*math.Exp(-t*28)
		phase += 2 * math.Pi * freq / SampleRate
		bodyEnv := math.Exp(-t * 7.5)
		snapEnv := math.Exp(-t * 85)
		snap := (rng.Float64()*2 - 1) * snapEnv * 0.45
		body := math.Sin(phase) * bodyEnv
		s := math.Tanh((body+snap)*1.4) * amp
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthDing(dur, freq, amp float64) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		env := math.Exp(-t*4.5) * math.Min(1, t/0.005)
		s := (0.7*math.Sin(2*math.Pi*freq*t) + 0.25*math.Sin(2*math.Pi*freq*2.0*t)*math.Exp(-t*7) + 0.1*math.Sin(2*math.Pi*freq*3.0*t)*math.Exp(-t*10)) * env * amp
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthChime(dur float64, freqs []float64, amp float64) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	for idx, f := range freqs {
		offset := int(float64(idx) * 0.07 * SampleRate)
		for i := offset; i < n; i++ {
			t := float64(i-offset) / SampleRate
			env := math.Exp(-t*4.0) * math.Min(1, t/0.005)
			s := math.Sin(2*math.Pi*f*t) * env * amp
			out[i][0] += s * (0.85 - float64(idx)*0.1)
			out[i][1] += s * (0.65 + float64(idx)*0.15)
		}
	}
	return out
}

func synthGlitch(dur, amp float64, rng interface{ Float64() float64 }) [][2]float64 {
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	sliceLen := int(0.018 * SampleRate)
	freq := 440.0
	mode := 0
	for i := 0; i < n; i++ {
		if i%sliceLen == 0 {
			freq = 180 + rng.Float64()*2200
			mode = int(rng.Float64() * 3)
		}
		t := float64(i) / SampleRate
		env := 1.0 - float64(i)/float64(n)
		var s float64
		switch mode {
		case 0:
			if math.Sin(2*math.Pi*freq*t) >= 0 {
				s = 0.6
			} else {
				s = -0.6
			}
		case 1:
			s = (rng.Float64()*2 - 1) * 0.55
		default:
			s = math.Sin(2*math.Pi*freq*t) * 0.65
		}
		s *= env * amp
		out[i] = [2]float64{s, -s * 0.7}
	}
	return out
}

func synthDSPBubblePop() [][2]float64 {
	// Sine pitch sweep 180Hz->580Hz over 45ms, exp decay tau=18ms, 2ms attack
	const dur = 0.09
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		p := math.Min(1.0, t/0.045)
		freq := 180.0 + (580.0-180.0)*p
		phase += 2 * math.Pi * freq / SampleRate
		att := math.Min(1.0, t/0.002)
		env := att * math.Exp(-t/0.018)
		s := math.Sin(phase) * env * 0.68
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthDSPHoverTick(rng interface{ Float64() float64 }) [][2]float64 {
	// Bandpass-filtered white noise burst (fc=3200Hz, Q=4.0), 12ms exp decay
	const dur = 0.06
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	w0 := 2 * math.Pi * 3200.0 / SampleRate
	alpha := math.Sin(w0) / (2 * 4.0)
	b0, b2 := alpha, -alpha
	a0, a1, a2 := 1+alpha, -2*math.Cos(w0), 1-alpha
	var x1, x2, y1, y2 float64
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		x0 := rng.Float64()*2 - 1
		y0 := (b0*x0 + b2*x2 - a1*y1 - a2*y2) / a0
		x2, x1 = x1, x0
		y2, y1 = y1, y0
		env := math.Exp(-t / 0.012)
		s := math.Tanh(y0*1.8) * env * 0.55
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthDSPSubBoom() [][2]float64 {
	// Sine pitch drop 110Hz->38Hz over 120ms + soft-clip, 850ms exp release
	const dur = 0.90
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		freq := 38.0 + (110.0-38.0)*math.Exp(-t/0.045)
		phase += 2 * math.Pi * freq / SampleRate
		env := math.Min(1.0, t/0.004) * math.Exp(-t/0.24)
		s := math.Tanh(math.Sin(phase)*1.35) * env * 0.85
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthDSPAirWhoosh(rng interface{ Float64() float64 }) [][2]float64 {
	// Stereo pink-ish noise through bandpass sweep 250Hz->2800Hz->400Hz + Hann envelope
	const dur = 0.42
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	var b0L, b1L, b0R, b1R, bpL, bpR float64
	for i := 0; i < n; i++ {
		p := float64(i) / float64(n)
		hann := 0.5 * (1 - math.Cos(2*math.Pi*p))
		fc := 250.0 + 2550.0*math.Sin(math.Pi*p)
		if p > 0.5 {
			fc = 400.0 + 2400.0*math.Sin(math.Pi*p)
		}
		alpha := math.Min(0.85, 2*math.Pi*fc/SampleRate)
		wL, wR := rng.Float64()*2-1, rng.Float64()*2-1
		b0L = 0.92*b0L + 0.08*wL
		b1L = 0.70*b1L + 0.30*b0L
		b0R = 0.92*b0R + 0.08*wR
		b1R = 0.70*b1R + 0.30*b0R
		bpL += alpha * (b1L - bpL)
		bpR += alpha * (b1R - bpR)
		panL := 0.9 - 0.3*p
		panR := 0.6 + 0.3*p
		out[i] = [2]float64{bpL * hann * panL * 0.9, bpR * hann * panR * 0.9}
	}
	return out
}

func synthDSPCountdownBeep() [][2]float64 {
	// Pure 880Hz sine (120ms) x3 + 1760Hz final beep (300ms), 4ms Hann fades
	const dur = 1.65
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	beeps := []struct {
		at, d, freq float64
	}{
		{0.0, 0.12, 880},
		{0.45, 0.12, 880},
		{0.90, 0.12, 880},
		{1.35, 0.30, 1760},
	}
	for _, b := range beeps {
		start := int(b.at * SampleRate)
		cnt := int(b.d * SampleRate)
		fade := int(0.004 * SampleRate)
		for i := 0; i < cnt && start+i < n; i++ {
			t := float64(i) / SampleRate
			env := 1.0
			if i < fade {
				env = 0.5 * (1 - math.Cos(math.Pi*float64(i)/float64(fade)))
			} else if cnt-i < fade {
				env = 0.5 * (1 - math.Cos(math.Pi*float64(cnt-i)/float64(fade)))
			}
			s := math.Sin(2*math.Pi*b.freq*t) * env * 0.55
			out[start+i][0] += s
			out[start+i][1] += s
		}
	}
	return out
}

func synthDSPRadarPing() [][2]float64 {
	// 1320Hz sine + subtle 2640Hz 2nd harmonic (-18dB), 5ms attack, 900ms exp decay
	const dur = 0.95
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	h2Gain := math.Pow(10.0, -18.0/20.0)
	for i := 0; i < n; i++ {
		t := float64(i) / SampleRate
		att := math.Min(1.0, t/0.005)
		env := att * math.Exp(-t/0.26)
		s := (math.Sin(2*math.Pi*1320*t) + h2Gain*math.Sin(2*math.Pi*2640*t)) * env * 0.58
		out[i] = [2]float64{s, s}
	}
	return out
}

func synthDSPSuccessChord() [][2]float64 {
	// Arpeggiated C5-E5-G5-C6 triangle+sine bells staggered by 55ms, 600ms release
	freqs := []float64{523.25, 659.25, 783.99, 1046.50}
	const dur = 0.85
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	for idx, f := range freqs {
		start := int(float64(idx) * 0.055 * SampleRate)
		for i := start; i < n; i++ {
			t := float64(i-start) / SampleRate
			att := math.Min(1.0, t/0.005)
			env := att * math.Exp(-t/0.22)
			tri := 2.0/math.Pi*math.Asin(math.Sin(2*math.Pi*f*t))
			s := (0.65*math.Sin(2*math.Pi*f*t) + 0.35*tri) * env * 0.32
			panL := 0.85 - 0.1*float64(idx)
			panR := 0.55 + 0.1*float64(idx)
			out[i][0] += s * panL
			out[i][1] += s * panR
		}
	}
	return out
}

func synthDSPTapeStop() [][2]float64 {
	// Linearly decelerate playback rate multiplier 1.0->0.05 over 450ms + LPF 12kHz->600Hz
	const dur = 0.45
	n := int(dur * SampleRate)
	out := make([][2]float64, n)
	phase := 0.0
	lp := 0.0
	for i := 0; i < n; i++ {
		p := float64(i) / float64(n)
		mult := 1.0 - 0.95*p
		freq := 330.0 * mult
		phase += 2 * math.Pi * freq / SampleRate
		raw := 0.65*math.Sin(phase) + 0.35*math.Sin(phase*1.5)
		lpf := 12000.0 - 11400.0*p
		alpha := math.Min(0.95, 2*math.Pi*lpf/SampleRate)
		lp += alpha * (raw - lp)
		env := 1.0 - p*p
		s := lp * env * 0.62
		out[i] = [2]float64{s, s}
	}
	return out
}
