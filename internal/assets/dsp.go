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

// IsDSPRecipe reports whether id corresponds to one of the 8 built-in procedural DSP recipes.
func IsDSPRecipe(id string) bool {
	switch normalizeKey(id) {
	case "dsp_bubble_pop",
		"dsp_hover_tick",
		"dsp_sub_boom",
		"dsp_air_whoosh",
		"dsp_countdown_beep",
		"dsp_radar_ping",
		"dsp_success_chord",
		"dsp_tape_stop":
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

// SynthesizeDSPToWAV generates a 44.1kHz 16-bit mono PCM WAV file for the given
// DSP recipe ID and writes it to outPath.
func SynthesizeDSPToWAV(recipeID, outPath string) error {
	samples := synthesizeDSPSamples(normalizeKey(recipeID))
	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return fmt.Errorf("create dsp output dir: %w", err)
	}
	wavBytes := encodeMonoPCM16WAV(samples, dspSampleRate)
	if err := os.WriteFile(outPath, wavBytes, 0o644); err != nil {
		return fmt.Errorf("write dsp wav: %w", err)
	}
	return nil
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
			// Swept low-pass / air noise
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

func encodeMonoPCM16WAV(samples []int16, sampleRate int) []byte {
	dataSize := len(samples) * 2
	buf := make([]byte, 44+dataSize)

	copy(buf[0:4], "RIFF")
	binary.LittleEndian.PutUint32(buf[4:8], uint32(36+dataSize))
	copy(buf[8:12], "WAVE")
	copy(buf[12:16], "fmt ")
	binary.LittleEndian.PutUint32(buf[16:20], 16) // PCM chunk size
	binary.LittleEndian.PutUint16(buf[20:22], 1)  // PCM format
	binary.LittleEndian.PutUint16(buf[22:24], 1)  // Mono
	binary.LittleEndian.PutUint32(buf[24:28], uint32(sampleRate))
	binary.LittleEndian.PutUint32(buf[28:32], uint32(sampleRate*2))
	binary.LittleEndian.PutUint16(buf[32:34], 2)  // Block align
	binary.LittleEndian.PutUint16(buf[34:36], 16) // Bits per sample
	copy(buf[36:40], "data")
	binary.LittleEndian.PutUint32(buf[40:44], uint32(dataSize))

	for i, s := range samples {
		binary.LittleEndian.PutUint16(buf[44+i*2:46+i*2], uint16(s))
	}
	return buf
}
