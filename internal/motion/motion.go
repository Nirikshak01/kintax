package motion

import (
	"hash/fnv"
	"math"
	"math/rand"
)

// Clamp01 clamps v into [0, 1].
func Clamp01(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}

// Progress computes normalized time [0, 1] for an animation starting at delay over duration.
func Progress(t, delay, duration float64) float64 {
	if duration <= 0 {
		if t >= delay {
			return 1
		}
		return 0
	}
	return Clamp01((t - delay) / duration)
}

// Ease applies a named easing or spring preset to p in [0, 1].
func Ease(preset string, p float64) float64 {
	p = Clamp01(p)
	switch preset {
	case "linear":
		return p
	case "ease-in":
		return p * p * p
	case "ease-out", "fade-in", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in":
		inv := 1 - p
		return 1 - inv*inv*inv
	case "ease-in-out":
		if p < 0.5 {
			return 4 * p * p * p
		}
		inv := -2*p + 2
		return 1 - (inv*inv*inv)/2
	case "spring-pop", "spring":
		return Spring(p, 180, 16)
	case "back-out":
		const c1 = 1.70158
		const c3 = c1 + 1
		x := p - 1
		return 1 + c3*x*x*x + c1*x*x
	default:
		inv := 1 - p
		return 1 - inv*inv*inv
	}
}

// Spring evaluates an underdamped spring curve at normalized progress p in [0, 1].
// It settles near 1.0 with a crisp overshoot.
func Spring(p, stiffness, damping float64) float64 {
	if p <= 0 {
		return 0
	}
	if p >= 1 {
		return 1
	}
	// Map normalized p into ~0.65s virtual spring time.
	t := p * 0.65
	omega0 := math.Sqrt(stiffness)
	zeta := damping / (2 * omega0)
	if zeta < 1 {
		omegaD := omega0 * math.Sqrt(1-zeta*zeta)
		env := math.Exp(-zeta * omega0 * t)
		val := 1 - env*(math.Cos(omegaD*t)+(zeta/math.Sqrt(1-zeta*zeta))*math.Sin(omegaD*t))
		// Smoothly blend last 10% to exact 1.0
		if p > 0.9 {
			blend := (p - 0.9) / 0.1
			return val*(1-blend) + 1.0*blend
		}
		return val
	}
	env := math.Exp(-omega0 * t)
	return 1 - env*(1+omega0*t)
}

// Lerp linearly interpolates between a and b.
func Lerp(a, b, t float64) float64 {
	return a + (b-a)*t
}

// SeededRNG returns a deterministic PRNG seeded from string keys.
func SeededRNG(keys ...string) *rand.Rand {
	h := fnv.New64a()
	for _, k := range keys {
		_, _ = h.Write([]byte(k))
		_, _ = h.Write([]byte{0})
	}
	return rand.New(rand.NewSource(int64(h.Sum64())))
}
