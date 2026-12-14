package audio

import (
	"math"
	"strings"
)

// BGMTracks lists the 4 built-in loopable Go-synthesized BGM tracks.
var BGMTracks = []string{
	"tech-pulse",
	"ambient-drift",
	"focus-beat",
	"minimal-arp",
}

// SynthesizeBGMLoop generates a seamless 8-second loop at 48kHz stereo.
func SynthesizeBGMLoop(track string) [][2]float64 {
	const loopSec = 8.0
	n := int(loopSec * SampleRate)
	out := make([][2]float64, n)

	switch strings.ToLower(strings.TrimSpace(track)) {
	case "ambient-drift":
		synthAmbientDrift(out, loopSec)
	case "focus-beat":
		synthFocusBeat(out, loopSec)
	case "minimal-arp":
		synthMinimalArp(out, loopSec)
	default: // "tech-pulse"
		synthTechPulse(out, loopSec)
	}

	// Ensure exact click-free loop boundaries with 15ms edge cosine taper.
	taper := int(0.015 * SampleRate)
	for i := 0; i < taper && i < n/2; i++ {
		w := 0.5 * (1 - math.Cos(math.Pi*float64(i)/float64(taper)))
		out[i][0] *= w
		out[i][1] *= w
		out[n-1-i][0] *= w
		out[n-1-i][1] *= w
	}
	return out
}

func synthTechPulse(out [][2]float64, loopSec float64) {
	// 120 BPM => 0.5s per beat, 0.125s per 16th note (64 steps in 8s)
	chords := [4][3]float64{
		{110.0, 164.81, 220.0}, // A minor/5
		{98.00, 146.83, 196.0}, // G
		{87.31, 130.81, 174.6}, // F
		{98.00, 146.83, 196.0}, // G
	}
	stepDur := loopSec / 64.0
	for i := range out {
		t := float64(i) / SampleRate
		barIdx := int(t/2.0) % 4
		chord := chords[barIdx]

		// Warm pad
		pad := 0.0
		for _, f := range chord {
			pad += math.Sin(2*math.Pi*f*t) * 0.10
		}

		// Pulsing 16th-note sub-bass + soft kick on quarter notes
		stepPos := math.Mod(t, stepDur) / stepDur
		pulseEnv := math.Exp(-stepPos * 4.5)
		bass := math.Sin(2*math.Pi*chord[0]*0.5*t) * pulseEnv * 0.34

		beatPos := math.Mod(t, 0.5)
		kick := math.Sin(2*math.Pi*(45+95*math.Exp(-beatPos*35))*beatPos) * math.Exp(-beatPos*11) * 0.36

		// Gentle stereo shimmer arp
		arpIdx := int(t/(stepDur*2)) % 3
		arpEnv := math.Exp(-math.Mod(t, stepDur*2) * 14)
		arp := math.Sin(2*math.Pi*chord[arpIdx]*2*t) * arpEnv * 0.16

		l := pad + bass + kick + arp*1.15
		r := pad + bass + kick + arp*0.85
		out[i] = [2]float64{l, r}
	}
}

func synthAmbientDrift(out [][2]float64, loopSec float64) {
	_ = loopSec
	// Harmonic integer-cycle frequencies over 8.0s for seamless looping
	freqs := []float64{130.8125, 196.0, 246.875, 293.625, 392.0}
	for i := range out {
		t := float64(i) / SampleRate
		lfoL := 0.5 + 0.5*math.Sin(2*math.Pi*0.125*t)
		lfoR := 0.5 + 0.5*math.Cos(2*math.Pi*0.125*t)
		var l, r float64
		for idx, f := range freqs {
			w := 0.11 / float64(1+idx/2)
			s := math.Sin(2*math.Pi*f*t) * w
			if idx%2 == 0 {
				l += s * (0.6 + 0.4*lfoL)
				r += s * (0.6 + 0.4*lfoR)
			} else {
				l += s * (0.6 + 0.4*lfoR)
				r += s * (0.6 + 0.4*lfoL)
			}
		}
		out[i] = [2]float64{l, r}
	}
}

func synthFocusBeat(out [][2]float64, loopSec float64) {
	_ = loopSec
	notes := []float64{220, 261.63, 329.63, 392.0}
	for i := range out {
		t := float64(i) / SampleRate
		beat := math.Mod(t, 0.5)
		halfBeat := math.Mod(t, 0.25)

		kick := math.Sin(2*math.Pi*(48+85*math.Exp(-beat*32))*beat) * math.Exp(-beat*12) * 0.42
		hat := math.Sin(2*math.Pi*6400*halfBeat) * math.Exp(-halfBeat*65) * 0.08
		note := notes[int(t/2.0)%len(notes)]
		chord := (math.Sin(2*math.Pi*note*t) + 0.6*math.Sin(2*math.Pi*note*1.5*t)) * 0.12 * (0.6 + 0.4*math.Sin(2*math.Pi*2*t))

		out[i] = [2]float64{kick + hat + chord*1.1, kick + hat + chord*0.9}
	}
}

func synthMinimalArp(out [][2]float64, loopSec float64) {
	_ = loopSec
	scale := []float64{261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 392.0}
	step := 0.25
	for i := range out {
		t := float64(i) / SampleRate
		idx := int(t/step) % len(scale)
		lt := math.Mod(t, step)
		env := math.Exp(-lt*10) * math.Min(1, lt/0.008)
		f := scale[idx]
		pluck := (math.Sin(2*math.Pi*f*t) + 0.35*math.Sin(2*math.Pi*f*2*t)) * env * 0.24
		sub := math.Sin(2*math.Pi*130.81*t) * 0.14
		pan := 0.5 + 0.25*math.Sin(2*math.Pi*0.25*t)
		out[i] = [2]float64{sub + pluck*(1-pan*0.3), sub + pluck*(0.7+pan*0.3)}
	}
}
