package assets

import (
	"encoding/binary"
	"fmt"
	"math"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
)

const dspSampleRate = 44100

var allDSPRecipes = []string{
	// v2.5/v3.4 recipes (8)
	"dsp_bubble_pop",
	"dsp_hover_tick",
	"dsp_sub_boom",
	"dsp_air_whoosh",
	"dsp_countdown_beep",
	"dsp_radar_ping",
	"dsp_success_chord",
	"dsp_tape_stop",
	// v3.4.7 Micro-SFX DSP v2 stereo recipes (7)
	"key_tick_crisp",
	"ui_hover_soft",
	"sparkle_chime",
	"neon_hum_rise",
	"sub_boom_clean",
	"whoosh_air_fast",
	"shutter_snap",
}

// AllDSPRecipes returns a copy of all built-in offline procedural DSP recipe IDs.
func AllDSPRecipes() []string {
	out := make([]string, len(allDSPRecipes))
	copy(out, allDSPRecipes)
	return out
}

// IsDSPRecipe reports whether id corresponds to one of the built-in procedural DSP recipes.
func IsDSPRecipe(id string) bool {
	switch normalizeKey(id) {
	case "dsp_bubble_pop",
		"dsp_hover_tick",
		"dsp_sub_boom",
		"dsp_air_whoosh",
		"dsp_countdown_beep",
		"dsp_radar_ping",
		"dsp_success_chord",
		"dsp_tape_stop",
		"key_tick_crisp",
		"ui_hover_soft",
		"sparkle_chime",
		"neon_hum_rise",
		"sub_boom_clean",
		"whoosh_air_fast",
		"shutter_snap":
		return true
	default:
		return false
	}
}

// FallbackDSPIDForQuery maps an arbitrary SFX key (e.g. "whoosh-soft", "shutter-click")
// to the closest procedural DSP recipe for offline/missing-asset synthesis.
func FallbackDSPIDForQuery(sfxID string) string {
	n := normalizeKey(sfxID)
	if IsDSPRecipe(n) {
		return n
	}
	switch {
	case strings.Contains(n, "key_tick") || strings.Contains(n, "keystroke") || strings.Contains(n, "typewriter"):
		return "key_tick_crisp"
	case strings.Contains(n, "shutter") || strings.Contains(n, "snap"):
		return "shutter_snap"
	case strings.Contains(n, "sparkle"):
		return "sparkle_chime"
	case strings.Contains(n, "neon") || strings.Contains(n, "hum"):
		return "neon_hum_rise"
	case strings.Contains(n, "hover"):
		return "ui_hover_soft"
	case strings.Contains(n, "whoosh") || strings.Contains(n, "sweep") || strings.Contains(n, "air") || strings.Contains(n, "riser"):
		return "dsp_air_whoosh"
	case strings.Contains(n, "boom") || strings.Contains(n, "drop") || strings.Contains(n, "sub") || strings.Contains(n, "hit"):
		return "dsp_sub_boom"
	case strings.Contains(n, "pop") || strings.Contains(n, "bubble") || strings.Contains(n, "blip"):
		return "dsp_bubble_pop"
	case strings.Contains(n, "beep") || strings.Contains(n, "count"):
		return "dsp_countdown_beep"
	case strings.Contains(n, "ping") || strings.Contains(n, "radar") || strings.Contains(n, "bell"):
		return "dsp_radar_ping"
	case strings.Contains(n, "chord") || strings.Contains(n, "chime") || strings.Contains(n, "success"):
		return "dsp_success_chord"
	case strings.Contains(n, "tape") || strings.Contains(n, "stop"):
		return "dsp_tape_stop"
	default:
		return "dsp_hover_tick"
	}
}

// SynthesizeDSPToWAV generates a 44.1kHz 16-bit stereo PCM WAV file with an explicit
// 2-channel header for the given DSP recipe ID and writes it to outPath.
func SynthesizeDSPToWAV(recipeID, outPath string) error {
	left, right := synthesizeDSPStereoSamples(normalizeKey(recipeID))
	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return fmt.Errorf("create dsp output dir: %w", err)
	}
	wavBytes := encodeStereoPCM16WAV(left, right, dspSampleRate)
	if err := os.WriteFile(outPath, wavBytes, 0o644); err != nil {
		return fmt.Errorf("write dsp wav: %w", err)
	}
	return nil
}

func synthesizeDSPStereoSamples(recipe string) ([]int16, []int16) {
	rng := rand.New(rand.NewSource(42))

	switch recipe {
	// --- v3.4.7 Micro-SFX DSP Library v2 (stereo) ---
	case "key_tick_crisp":
		// Ultra-short (18ms) filtered high-transient mechanical key click
		dur := 0.018
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		w0 := 2 * math.Pi * 4100.0 / dspSampleRate
		alpha := math.Sin(w0) / (2.0 * 3.2)
		b0, b2 := alpha, -alpha
		a0, a1, a2 := 1.0+alpha, -2.0*math.Cos(w0), 1.0-alpha
		var x1, x2, y1, y2 float64
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			x0 := rng.Float64()*2 - 1
			bp := (b0*x0 + b2*x2 - a1*y1 - a2*y2) / a0
			x2, x1 = x1, x0
			y2, y1 = y1, bp
			// Combine subtle woody body resonance + filtered click transient
			body := 0.28 * math.Sin(2*math.Pi*1900.0*t) * math.Exp(-t/0.0035)
			att := math.Min(1, t/0.0005)
			env := att * math.Exp(-t/0.0042)
			sig := 0.85*(env*bp*0.9 + body)
			left[i] = floatToPCM16(sig * 0.96)
			right[i] = floatToPCM16(sig * 1.0)
		}
		return left, right

	case "ui_hover_soft":
		// Gentle (45ms) sine pitch-up blip (600Hz -> 920Hz)
		dur := 0.045
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		phase := 0.0
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			p := t / dur
			freq := 600.0 + (920.0-600.0)*math.Sqrt(p)
			phase += 2 * math.Pi * freq / dspSampleRate
			att := math.Min(1, t/0.003)
			rel := math.Sin(math.Pi * (1.0 - p))
			if p < 0.5 {
				rel = 1.0
			}
			env := att * math.Exp(-t/0.022) * rel
			val := 0.62 * env * math.Sin(phase)
			left[i] = floatToPCM16(val * 0.94)
			right[i] = floatToPCM16(val * 1.0)
		}
		return left, right

	case "sparkle_chime":
		// Airy (320ms) harmonic shimmer chord (C6 / G6 / B6) with soft stereo decay
		dur := 0.32
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		freqs := []float64{1046.50, 1567.98, 1975.53}
		detune := []float64{-2.5, 0.0, 3.2}
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			att := math.Min(1, t/0.008)
			env := att * math.Exp(-t/0.11)
			sumL, sumR := 0.0, 0.0
			for idx, f := range freqs {
				shimmer := 0.85 + 0.15*math.Sin(2*math.Pi*(6.5+float64(idx))*t)
				sumL += shimmer * math.Sin(2*math.Pi*(f+detune[idx])*t)
				sumR += shimmer * math.Sin(2*math.Pi*(f-detune[idx])*t+0.35)
			}
			left[i] = floatToPCM16(0.24 * env * sumL)
			right[i] = floatToPCM16(0.24 * env * sumR)
		}
		return left, right

	case "neon_hum_rise":
		// Smooth (450ms) low-mid synth swell with subtle filtered air & stereo width
		dur := 0.45
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		phaseL, phaseR := 0.0, 0.25
		var airLP float64
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			p := t / dur
			freq := 110.0 + 185.0*p*p
			phaseL += 2 * math.Pi * (freq - 0.8) / dspSampleRate
			phaseR += 2 * math.Pi * (freq + 0.8) / dspSampleRate
			// Gentle rise & soft tail
			env := math.Pow(math.Sin(math.Pi*p), 0.75)
			toneL := 0.55*math.Sin(phaseL) + 0.25*math.Sin(2*phaseL)
			toneR := 0.55*math.Sin(phaseR) + 0.25*math.Sin(2*phaseR)
			white := rng.Float64()*2 - 1
			airLP += (0.04 + 0.22*p) * (white - airLP)
			air := 0.18 * airLP
			left[i] = floatToPCM16(0.55 * env * (toneL + air))
			right[i] = floatToPCM16(0.55 * env * (toneR - air*0.85))
		}
		return left, right

	case "sub_boom_clean":
		// Tight (380ms) cinema sub-bass drop (110Hz -> 38Hz), zero clipping via tanh soft clip
		dur := 0.38
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		phase := 0.0
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			freq := 38.0 + (110.0-38.0)*math.Exp(-t/0.068)
			phase += 2 * math.Pi * freq / dspSampleRate
			att := math.Min(1, t/0.004)
			env := att * math.Exp(-t/0.145)
			sub := math.Sin(phase) + 0.16*math.Sin(2*phase)*math.Exp(-t/0.04)
			val := 0.82 * env * math.Tanh(1.15*sub)
			left[i] = floatToPCM16(val)
			right[i] = floatToPCM16(val)
		}
		return left, right

	case "whoosh_air_fast":
		// Band-passed noise sweep (240ms) with smooth stereo pan movement (L -> R)
		dur := 0.24
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		var lp, prev float64
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			p := t / dur
			white := rng.Float64()*2 - 1
			// Swept bandpass approximation (LP followed by 1-pole HP delta)
			alpha := 0.08 + 0.56*math.Sin(math.Pi*p)
			lp += alpha * (white - lp)
			bp := lp - 0.82*prev
			prev = lp
			env := math.Pow(math.Sin(math.Pi*p), 1.35)
			// Equal-power stereo pan from left (0.2) to right (0.8)
			pan := 0.15 + 0.70*p
			gainL := math.Cos(pan * math.Pi * 0.5)
			gainR := math.Sin(pan * math.Pi * 0.5)
			sig := 0.92 * env * bp
			left[i] = floatToPCM16(sig * gainL)
			right[i] = floatToPCM16(sig * gainR)
		}
		return left, right

	case "shutter_snap":
		// Crisp (35ms) tactile camera/UI dual-click snap
		dur := 0.035
		n := int(dur * dspSampleRate)
		left := make([]int16, n)
		right := make([]int16, n)
		var lp float64
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			white := rng.Float64()*2 - 1
			lp += 0.35 * (white - lp)
			// Primary mechanical click at 0ms + subtle secondary latch at 14ms
			env1 := math.Min(1, t/0.0007) * math.Exp(-t/0.0045)
			var env2 float64
			if t >= 0.014 {
				dt := t - 0.014
				env2 = 0.45 * math.Min(1, dt/0.0006) * math.Exp(-dt/0.0038)
			}
			click := (env1 + env2) * (0.7*lp + 0.35*math.Sin(2*math.Pi*2400.0*t))
			left[i] = floatToPCM16(0.86 * click * 0.95)
			right[i] = floatToPCM16(0.86 * click)
		}
		return left, right

	default:
		mono := synthesizeDSPSamples(recipe)
		right := make([]int16, len(mono))
		copy(right, mono)
		return mono, right
	}
}

func synthesizeDSPSamples(recipe string) []int16 {
	rng := rand.New(rand.NewSource(42))

	switch recipe {
	case "dsp_bubble_pop":
		dur := 0.08
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		phase := 0.0
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			progress := math.Min(1, t/0.045)
			freq := 180.0 + (580.0-180.0)*progress
			phase += 2 * math.Pi * freq / dspSampleRate
			att := math.Min(1, t/0.002)
			env := att * math.Exp(-t/0.018)
			out[i] = floatToPCM16(0.75 * env * math.Sin(phase))
		}
		return out

	case "dsp_hover_tick":
		dur := 0.06
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		// Simple 2-pole bandpass around 3200Hz (Q=4.0)
		w0 := 2 * math.Pi * 3200.0 / dspSampleRate
		alpha := math.Sin(w0) / (2.0 * 4.0)
		b0 := alpha
		b2 := -alpha
		a0 := 1.0 + alpha
		a1 := -2.0 * math.Cos(w0)
		a2 := 1.0 - alpha
		var x1, x2, y1, y2 float64
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			x0 := (rng.Float64()*2 - 1)
			y0 := (b0*x0 + b2*x2 - a1*y1 - a2*y2) / a0
			x2, x1 = x1, x0
			y2, y1 = y1, y0
			env := math.Exp(-t / 0.012)
			out[i] = floatToPCM16(0.8 * env * y0)
		}
		return out

	case "dsp_sub_boom":
		dur := 0.45
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		phase := 0.0
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			freq := 36.0 + (110.0-36.0)*math.Exp(-t/0.08)
			phase += 2 * math.Pi * freq / dspSampleRate
			att := math.Min(1, t/0.005)
			env := att * math.Exp(-t/0.16)
			out[i] = floatToPCM16(0.85 * env * math.Sin(phase))
		}
		return out

	case "dsp_air_whoosh":
		dur := 0.36
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		var lp float64
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			p := t / dur
			alpha := 0.05 + 0.45*math.Sin(math.Pi*p)
			white := rng.Float64()*2 - 1
			lp = lp + alpha*(white-lp)
			env := math.Sin(math.Pi * p)
			out[i] = floatToPCM16(0.65 * env * env * lp)
		}
		return out

	case "dsp_countdown_beep":
		dur := 0.14
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			att := math.Min(1, t/0.004)
			env := att * math.Exp(-t/0.05)
			val := math.Sin(2 * math.Pi * 880.0 * t)
			out[i] = floatToPCM16(0.7 * env * val)
		}
		return out

	case "dsp_radar_ping":
		dur := 0.45
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			att := math.Min(1, t/0.003)
			env := att * math.Exp(-t/0.14)
			val := 0.75*math.Sin(2*math.Pi*1320.0*t) + 0.25*math.Sin(2*math.Pi*2640.0*t)
			out[i] = floatToPCM16(0.7 * env * val)
		}
		return out

	case "dsp_success_chord":
		dur := 0.50
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		freqs := []float64{523.25, 659.25, 783.99, 987.77}
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			att := math.Min(1, t/0.012)
			env := att * math.Exp(-t/0.19)
			sum := 0.0
			for _, f := range freqs {
				sum += math.Sin(2 * math.Pi * f * t)
			}
			out[i] = floatToPCM16(0.22 * env * sum)
		}
		return out

	case "dsp_tape_stop":
		dur := 0.40
		n := int(dur * dspSampleRate)
		out := make([]int16, n)
		phase := 0.0
		for i := 0; i < n; i++ {
			t := float64(i) / dspSampleRate
			p := t / dur
			freq := 440.0 * math.Pow(1.0-0.88*p, 2.0)
			phase += 2 * math.Pi * freq / dspSampleRate
			env := (1.0 - p*0.7) * math.Min(1, t/0.005)
			out[i] = floatToPCM16(0.65 * env * math.Tanh(1.4*math.Sin(phase)))
		}
		return out

	default:
		return synthesizeDSPSamples("dsp_hover_tick")
	}
}

func floatToPCM16(v float64) int16 {
	if v > 1.0 {
		v = 1.0
	} else if v < -1.0 {
		v = -1.0
	}
	return int16(v * 32767.0)
}

func encodeStereoPCM16WAV(left, right []int16, sampleRate int) []byte {
	n := len(left)
	if len(right) < n {
		n = len(right)
	}
	const numChannels = 2
	const bytesPerSample = 2
	blockAlign := numChannels * bytesPerSample // 4
	dataSize := n * blockAlign
	buf := make([]byte, 44+dataSize)

	copy(buf[0:4], "RIFF")
	binary.LittleEndian.PutUint32(buf[4:8], uint32(36+dataSize))
	copy(buf[8:12], "WAVE")
	copy(buf[12:16], "fmt ")
	binary.LittleEndian.PutUint32(buf[16:20], 16) // PCM chunk size
	binary.LittleEndian.PutUint16(buf[20:22], 1)  // PCM format
	binary.LittleEndian.PutUint16(buf[22:24], numChannels)
	binary.LittleEndian.PutUint32(buf[24:28], uint32(sampleRate))
	binary.LittleEndian.PutUint32(buf[28:32], uint32(sampleRate*blockAlign))
	binary.LittleEndian.PutUint16(buf[32:34], uint16(blockAlign))
	binary.LittleEndian.PutUint16(buf[34:36], 16) // Bits per sample
	copy(buf[36:40], "data")
	binary.LittleEndian.PutUint32(buf[40:44], uint32(dataSize))

	for i := 0; i < n; i++ {
		off := 44 + i*blockAlign
		binary.LittleEndian.PutUint16(buf[off:off+2], uint16(left[i]))
		binary.LittleEndian.PutUint16(buf[off+2:off+4], uint16(right[i]))
	}
	return buf
}
