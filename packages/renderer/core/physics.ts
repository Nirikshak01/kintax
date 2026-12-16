import type { CSSProperties } from "react";
import type { EnterAnim } from "../../lang/types";

export type EasingFn = (t: number) => number;

export type SpringPresetName = "snappy" | "bouncy" | "editorial" | "heavy";

export interface SpringConfig {
  stiffness?: number;
  damping?: number;
  mass?: number;
  delay?: number;
  preset?: SpringPresetName;
}

export const SPRING_PRESETS: Record<
  SpringPresetName,
  { stiffness: number; damping: number; mass: number }
> = {
  snappy: { stiffness: 380, damping: 28, mass: 1 },
  bouncy: { stiffness: 300, damping: 14, mass: 1 },
  editorial: { stiffness: 200, damping: 24, mass: 1.1 },
  heavy: { stiffness: 160, damping: 22, mass: 1.8 },
};

/* ============================================================================
 * Scalar & Interpolation Helpers
 * ========================================================================== */

export function clamp(v: number, min: number, max: number): number {
  if (Number.isNaN(v)) return min;
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function linear(t: number): number {
  return clamp(t, 0, 1);
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutExpo(t: number): number {
  const x = clamp(t, 0, 1);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutQuint(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5
    ? 16 * x * x * x * x * x
    : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

export function easeOutBack(t: number): number {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function remap(
  t: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
  easeFn: EasingFn = linear
): number {
  if (inMax === inMin) {
    return t >= inMax ? outMax : outMin;
  }
  const normalized = clamp((t - inMin) / (inMax - inMin), 0, 1);
  const eased = easeFn(normalized);
  return lerp(outMin, outMax, eased);
}

export function stagger(
  index: number,
  total: number,
  stepSec: number
): number {
  const safeTotal = Math.max(1, total);
  const clampedIndex = clamp(index, 0, safeTotal - 1);
  return Number((clampedIndex * Math.max(0, stepSec)).toFixed(4));
}

/**
 * Deterministic PRNG (Mulberry32 with optional string hashing).
 * Returns a pure function () => number in [0, 1), or if called with a single seed,
 * note: calling seededRandom(seed)() produces identical sequences on every render.
 */
export function seededRandom(seed: number | string): () => number {
  let state: number;
  if (typeof seed === "string") {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    state = h >>> 0;
  } else {
    state = (Math.floor(seed * 1000003) ^ 0x9e3779b9) >>> 0;
  }

  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic pure hash helper returning [0, 1) for a given seed + index
 * without needing stateful iterator calls.
 */
export function deterministicUnit(seed: number | string, index = 0): number {
  const rng = seededRandom(`${seed}:${index}`);
  return rng();
}

/* ============================================================================
 * Analytical Damped Harmonic Spring Solver (Pure Function of t)
 * ========================================================================== */

/**
 * Computes exact analytical displacement x(t) in [0 -> 1] (with natural overshoot
 * when underdamped) for a damped harmonic oscillator starting at x(0)=0, v(0)=0.
 */
export function spring(t: number, config: SpringConfig = {}): number {
  const presetValues = config.preset
    ? SPRING_PRESETS[config.preset]
    : SPRING_PRESETS.snappy;

  const stiffness = Math.max(1, config.stiffness ?? presetValues.stiffness);
  const damping = Math.max(0.1, config.damping ?? presetValues.damping);
  const mass = Math.max(0.1, config.mass ?? presetValues.mass);
  const delay = config.delay ?? 0;

  const localT = t - delay;
  if (localT <= 0) return 0;

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  // Fast settle check so values converge cleanly to exact 1.0
  const envelope = Math.exp(-zeta * omega0 * localT);
  if (envelope < 0.0002 && zeta <= 1) {
    return 1;
  }

  let value: number;

  if (Math.abs(zeta - 1) < 1e-4) {
    // Critically damped
    value = 1 - Math.exp(-omega0 * localT) * (1 + omega0 * localT);
  } else if (zeta < 1) {
    // Underdamped
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    value =
      1 -
      envelope *
        (Math.cos(omegaD * localT) +
          ((zeta * omega0) / omegaD) * Math.sin(omegaD * localT));
  } else {
    // Overdamped
    const gamma = omega0 * Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * zeta + gamma;
    const r2 = -omega0 * zeta - gamma;
    const exp1 = Math.exp(r1 * localT);
    const exp2 = Math.exp(r2 * localT);
    value = 1 - (r2 * exp1 - r1 * exp2) / (r2 - r1);
  }

  if (Math.abs(1 - value) < 0.0002 && localT > 0.25) {
    return 1;
  }

  return value;
}

/* ============================================================================
 * Deterministic Enter Style Calculator
 * ========================================================================== */

export interface EnterStyleResult {
  opacity: number;
  transform: string;
  filter: string;
  clipPath: string;
}

export function getEnterStyle(
  anim: EnterAnim,
  localT: number,
  delay = 0,
  duration = 0.6
): EnterStyleResult {
  const safeDuration = Math.max(0.05, duration);
  const elapsed = localT - delay;

  if (anim === "none") {
    const visible = elapsed >= 0 ? 1 : 0;
    return {
      opacity: visible,
      transform: "none",
      filter: "none",
      clipPath: "none",
    };
  }

  if (elapsed < 0) {
    switch (anim) {
      case "spring-up":
        return {
          opacity: 0,
          transform: "translate3d(0, 4cqh, 0)",
          filter: "none",
          clipPath: "none",
        };
      case "spring-scale":
        return {
          opacity: 0,
          transform: "scale(0.84)",
          filter: "none",
          clipPath: "none",
        };
      case "fade-blur":
        return {
          opacity: 0,
          transform: "translate3d(0, 1.5cqh, 0) scale(0.98)",
          filter: "blur(14px)",
          clipPath: "none",
        };
      case "mask-rise":
        return {
          opacity: 0,
          transform: "translate3d(0, 100%, 0)",
          filter: "none",
          clipPath: "inset(0 0 100% 0)",
        };
      case "slide-left":
        return {
          opacity: 0,
          transform: "translate3d(8cqw, 0, 0)",
          filter: "none",
          clipPath: "none",
        };
      case "slide-right":
        return {
          opacity: 0,
          transform: "translate3d(-8cqw, 0, 0)",
          filter: "none",
          clipPath: "none",
        };
      case "pop-tilt":
        return {
          opacity: 0,
          transform: "scale(0.75) rotate(-5deg)",
          filter: "none",
          clipPath: "none",
        };
      case "typewriter":
      case "scramble":
        return {
          opacity: 0,
          transform: "none",
          filter: "none",
          clipPath: "none",
        };
    }
  }

  const p = clamp(elapsed / safeDuration, 0, 1);

  switch (anim) {
    case "spring-up": {
      const s = spring(localT, { preset: "snappy", delay });
      const opacity = clamp(remap(elapsed, 0, 0.22, 0, 1, easeOutCubic), 0, 1);
      const y = lerp(4, 0, s);
      return {
        opacity,
        transform: `translate3d(0, ${y.toFixed(3)}cqh, 0)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "spring-scale": {
      const s = spring(localT, { preset: "bouncy", delay });
      const opacity = clamp(remap(elapsed, 0, 0.18, 0, 1, easeOutCubic), 0, 1);
      const scale = lerp(0.84, 1, s);
      return {
        opacity,
        transform: `scale(${scale.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "fade-blur": {
      const e = easeOutExpo(p);
      const blur = lerp(14, 0, e);
      const y = lerp(1.5, 0, e);
      const scale = lerp(0.98, 1, e);
      return {
        opacity: Number(e.toFixed(4)),
        transform: `translate3d(0, ${y.toFixed(3)}cqh, 0) scale(${scale.toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
      };
    }

    case "mask-rise": {
      const e = easeOutExpo(p);
      const insetBottom = lerp(100, 0, e);
      const yPercent = lerp(100, 0, e);
      const opacity = clamp(remap(p, 0, 0.15, 0, 1, easeOutCubic), 0, 1);
      return {
        opacity,
        transform: `translate3d(0, ${yPercent.toFixed(2)}%, 0)`,
        filter: "none",
        clipPath:
          insetBottom <= 0.1
            ? "none"
            : `inset(0 0 ${insetBottom.toFixed(2)}% 0)`,
      };
    }

    case "slide-left": {
      const s = spring(localT, { preset: "editorial", delay });
      const opacity = clamp(remap(elapsed, 0, 0.22, 0, 1, easeOutCubic), 0, 1);
      const x = lerp(8, 0, s);
      return {
        opacity,
        transform: `translate3d(${x.toFixed(3)}cqw, 0, 0)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "slide-right": {
      const s = spring(localT, { preset: "editorial", delay });
      const opacity = clamp(remap(elapsed, 0, 0.22, 0, 1, easeOutCubic), 0, 1);
      const x = lerp(-8, 0, s);
      return {
        opacity,
        transform: `translate3d(${x.toFixed(3)}cqw, 0, 0)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "pop-tilt": {
      const s = spring(localT, { preset: "bouncy", delay });
      const opacity = clamp(remap(elapsed, 0, 0.18, 0, 1, easeOutCubic), 0, 1);
      const scale = lerp(0.75, 1, s);
      const rot = lerp(-5, 0, s);
      return {
        opacity,
        transform: `scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "typewriter":
    case "scramble": {
      const opacity = clamp(remap(elapsed, 0, 0.08, 0, 1, easeOutCubic), 0, 1);
      return {
        opacity,
        transform: "none",
        filter: "none",
        clipPath: "none",
      };
    }
  }
}

export function enterStyleToCss(res: EnterStyleResult): CSSProperties {
  return {
    opacity: res.opacity,
    transform: res.transform,
    filter: res.filter,
    clipPath: res.clipPath,
  };
}

/**
 * Deterministic typewriter reveal substring for `t`.
 */
export function getTypewriterText(
  text: string,
  localT: number,
  delay = 0,
  duration = 0.8
): string {
  if (localT < delay) return "";
  const p = clamp((localT - delay) / Math.max(0.05, duration), 0, 1);
  const count = Math.floor(p * text.length);
  return text.slice(0, count);
}

const SCRAMBLE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*";

/**
 * Deterministic character scramble text decoder as a pure function of `t`.
 */
export function getScrambleText(
  text: string,
  localT: number,
  delay = 0,
  duration = 0.8,
  seed: string | number = "kintax"
): string {
  if (localT < delay) return "";
  const p = clamp((localT - delay) / Math.max(0.05, duration), 0, 1);
  // Guarantee clean full resolution by 65% of reveal duration (never stuck mid-scramble)
  const resolveP = clamp(p / 0.65, 0, 1);
  if (resolveP >= 1) return text;

  const resolvedCount = Math.floor(resolveP * text.length);
  // Quantize scramble frame step to 24Hz so characters change crisply without sub-frame jitter
  const stepBucket = Math.floor(localT * 24);
  let out = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === " " || ch === "\n") {
      out += ch;
      continue;
    }
    if (i < resolvedCount) {
      out += ch;
    } else {
      const idx = Math.floor(
        deterministicUnit(`${seed}:${stepBucket}`, i) * SCRAMBLE_GLYPHS.length
      );
      out += SCRAMBLE_GLYPHS[idx];
    }
  }

  return out;
}
