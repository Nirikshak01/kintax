import type { CSSProperties } from "react";
import type { EnterAnim, MotionPreset } from "../../lang/types";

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

export interface MotionPresetConfig {
  defaultSpring: SpringPresetName;
  durationScale: number;
  staggerScale: number;
}

export const MOTION_PRESETS: Record<MotionPreset, MotionPresetConfig> = {
  calm: { defaultSpring: "editorial", durationScale: 1.25, staggerScale: 1.3 },
  snappy: { defaultSpring: "snappy", durationScale: 0.85, staggerScale: 0.8 },
  bouncy: { defaultSpring: "bouncy", durationScale: 1.0, staggerScale: 0.95 },
};

export function resolveMotionPreset(
  preset?: MotionPreset
): MotionPresetConfig | undefined {
  return preset ? MOTION_PRESETS[preset] : undefined;
}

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
  duration = 0.6,
  bpm = 120,
  motionPreset?: MotionPreset
): EnterStyleResult {
  const mCfg = resolveMotionPreset(motionPreset);
  const safeDuration = Math.max(0.05, duration * (mCfg?.durationScale ?? 1));
  const springFor = (fallback: SpringPresetName): SpringPresetName =>
    mCfg ? mCfg.defaultSpring : fallback;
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
      case "stretch-x":
        return {
          opacity: 0,
          transform: "scaleX(2.4)",
          filter: "none",
          clipPath: "none",
        };
      case "slam-blur":
        return {
          opacity: 0,
          transform: "scale(2.1)",
          filter: "blur(18px)",
          clipPath: "none",
        };
      case "flip-3d":
        return {
          opacity: 0,
          transform: "perspective(900px) rotateX(-75deg)",
          filter: "none",
          clipPath: "none",
        };
      case "glitch-cut":
        return {
          opacity: 0,
          transform: "none",
          filter: "none",
          clipPath: "none",
        };
      case "letter-stretch":
        return {
          opacity: 0,
          transform: "scaleX(2.15) scaleY(0.76)",
          filter: "none",
          clipPath: "none",
        };
      case "word-stagger-pop":
        return {
          opacity: 0,
          transform: "translate3d(0, 2.4cqh, 0) scale(0.68)",
          filter: "none",
          clipPath: "none",
        };
      case "svg-draw-on":
        return {
          opacity: 0,
          transform: "none",
          filter: "none",
          clipPath: "inset(0 100% 0 0)",
        };
      case "beat-pulse":
        return {
          opacity: 0,
          transform: "scale(0.92)",
          filter: "none",
          clipPath: "none",
        };
      case "glow-type":
        return {
          opacity: 0,
          transform: "translate3d(0, 0.8cqh, 0)",
          filter: "brightness(1.45) blur(4px)",
          clipPath: "inset(0 100% 0 0)",
        };
      case "neon-trace":
        return {
          opacity: 0,
          transform: "scale(0.96)",
          filter: "brightness(1.35)",
          clipPath: "inset(0 100% 0 0)",
        };
      case "spring-drop":
        return {
          opacity: 0,
          transform: "translate3d(0, -10cqh, 0) scale(0.96)",
          filter: "none",
          clipPath: "none",
        };
      case "elastic-pop":
        return {
          opacity: 0,
          transform: "scale(0.45)",
          filter: "none",
          clipPath: "none",
        };
      case "blur-zoom-in":
        return {
          opacity: 0,
          transform: "scale(1.38)",
          filter: "blur(20px)",
          clipPath: "none",
        };
      case "split-line-rise":
        return {
          opacity: 0,
          transform: "translate3d(0, 110%, 0)",
          filter: "none",
          clipPath: "inset(0 0 100% 0)",
        };
      case "mask-circle-open":
        return {
          opacity: 0,
          transform: "scale(1.04)",
          filter: "none",
          clipPath: "circle(0% at 50% 50%)",
        };
      case "card-deal":
        return {
          opacity: 0,
          transform: "translate3d(-12cqw, 6cqh, 0) rotate(-14deg) scale(0.88)",
          filter: "none",
          clipPath: "none",
        };
      case "ripple-in":
        return {
          opacity: 0,
          transform: "scale(0.86)",
          filter: "blur(6px)",
          clipPath: "circle(12% at 50% 50%)",
        };
      case "kinetic-skew":
        return {
          opacity: 0,
          transform: "translate3d(-6cqw, 0, 0) skewX(-22deg)",
          filter: "none",
          clipPath: "none",
        };
    }
  }

  const p = clamp(elapsed / safeDuration, 0, 1);

  switch (anim) {
    case "spring-up": {
      const s = spring(localT, { preset: springFor("snappy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.22 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const y = lerp(4, 0, s);
      return {
        opacity,
        transform: `translate3d(0, ${y.toFixed(3)}cqh, 0)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "spring-scale": {
      const s = spring(localT, { preset: springFor("bouncy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.18 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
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
      const s = spring(localT, { preset: springFor("editorial"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.22 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const x = lerp(8, 0, s);
      return {
        opacity,
        transform: `translate3d(${x.toFixed(3)}cqw, 0, 0)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "slide-right": {
      const s = spring(localT, { preset: springFor("editorial"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.22 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const x = lerp(-8, 0, s);
      return {
        opacity,
        transform: `translate3d(${x.toFixed(3)}cqw, 0, 0)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "pop-tilt": {
      const s = spring(localT, { preset: springFor("bouncy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.18 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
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

    case "stretch-x": {
      const s = spring(localT, { preset: springFor("snappy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.14 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const sx = lerp(2.4, 1, s);
      return {
        opacity,
        transform: Math.abs(sx - 1) < 0.0002 ? "none" : `scaleX(${sx.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "slam-blur": {
      const e = easeOutExpo(p);
      const scale = lerp(2.1, 1, e);
      const blur = lerp(18, 0, e);
      const opacity = clamp(remap(p, 0, 0.12, 0, 1, easeOutCubic), 0, 1);
      return {
        opacity,
        transform:
          Math.abs(scale - 1) < 0.0002 ? "none" : `scale(${scale.toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
      };
    }

    case "flip-3d": {
      const s = spring(localT, { preset: springFor("snappy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.16 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const rot = lerp(-75, 0, s);
      return {
        opacity,
        transform:
          Math.abs(rot) < 0.05
            ? "none"
            : `perspective(900px) rotateX(${rot.toFixed(2)}deg)`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "glitch-cut": {
      if (elapsed >= 0.28) {
        return {
          opacity: 1,
          transform: "none",
          filter: "none",
          clipPath: "none",
        };
      }
      const step = Math.floor(elapsed * 30);
      const u1 = deterministicUnit("glitch-cut-x", step);
      const u2 = deterministicUnit("glitch-cut-y", step);
      const u3 = deterministicUnit("glitch-cut-top", step);
      const u4 = deterministicUnit("glitch-cut-bot", step);
      const uOp = deterministicUnit("glitch-cut-op", step);

      const dx = (u1 - 0.5) * 7.5;
      const dy = (u2 - 0.5) * 1.8;
      const topPct = Math.round(u3 * 22);
      const botPct = Math.round(u4 * 18);
      const opacity = uOp < 0.18 ? 0.35 : 1;

      return {
        opacity,
        transform: `translate3d(${dx.toFixed(2)}cqw, ${dy.toFixed(2)}cqh, 0)`,
        filter: u1 > 0.65 ? "contrast(1.35) saturate(1.4)" : "none",
        clipPath:
          topPct > 0 || botPct > 0
            ? `inset(${topPct}% 0 ${botPct}% 0)`
            : "none",
      };
    }

    case "letter-stretch": {
      const s = spring(localT, { preset: springFor("bouncy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.14 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const sx = lerp(2.15, 1, s);
      const sy = lerp(0.76, 1, s);
      const settled = Math.abs(sx - 1) < 0.0005 && Math.abs(sy - 1) < 0.0005;
      return {
        opacity,
        transform: settled
          ? "none"
          : `scaleX(${sx.toFixed(4)}) scaleY(${sy.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "word-stagger-pop": {
      const s = spring(localT, { preset: springFor("bouncy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.15 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const scale = lerp(0.68, 1, s);
      const y = lerp(2.4, 0, s);
      const settled = Math.abs(scale - 1) < 0.0005 && Math.abs(y) < 0.002;
      return {
        opacity,
        transform: settled
          ? "none"
          : `translate3d(0, ${y.toFixed(3)}cqh, 0) scale(${scale.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "svg-draw-on": {
      const e = easeOutExpo(p);
      const rightInset = lerp(100, 0, e);
      const opacity = clamp(remap(p, 0, 0.12, 0, 1, easeOutCubic), 0, 1);
      return {
        opacity,
        transform: "none",
        filter: "none",
        clipPath:
          rightInset <= 0.1 ? "none" : `inset(0 ${rightInset.toFixed(2)}% 0 0)`,
      };
    }

    case "beat-pulse": {
      const enterE = easeOutCubic(clamp(elapsed / 0.24, 0, 1));
      const pulse = computeBeatPulse(localT, bpm);
      const scale = lerp(0.92, pulse.scale, enterE);
      return {
        opacity: Number(enterE.toFixed(4)),
        transform: `scale(${scale.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "glow-type": {
      const e = easeOutExpo(p);
      const rightInset = lerp(100, 0, e);
      const blur = lerp(4, 0, e);
      const bright = lerp(1.45, 1, e);
      return {
        opacity: Number(clamp(p * 3.2, 0, 1).toFixed(4)),
        transform: e >= 0.999 ? "none" : `translate3d(0, ${lerp(0.8, 0, e).toFixed(3)}cqh, 0)`,
        filter: e >= 0.995 ? "none" : `brightness(${bright.toFixed(2)}) blur(${blur.toFixed(2)}px)`,
        clipPath: rightInset <= 0.1 ? "none" : `inset(0 ${rightInset.toFixed(2)}% 0 0)`,
      };
    }

    case "neon-trace": {
      const e = easeOutExpo(p);
      const rightInset = lerp(100, 0, e);
      const bright = lerp(1.35, 1, e);
      return {
        opacity: Number(clamp(p * 3.0, 0, 1).toFixed(4)),
        transform: e >= 0.999 ? "none" : `scale(${lerp(0.96, 1, e).toFixed(4)})`,
        filter: e >= 0.995 ? "none" : `brightness(${bright.toFixed(2)})`,
        clipPath: rightInset <= 0.1 ? "none" : `inset(0 ${rightInset.toFixed(2)}% 0 0)`,
      };
    }

    case "spring-drop": {
      const s = spring(localT, { preset: springFor("bouncy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.18 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const y = lerp(-10, 0, s);
      const scale = lerp(0.96, 1, s);
      return {
        opacity,
        transform: Math.abs(y) < 0.01 ? "none" : `translate3d(0, ${y.toFixed(3)}cqh, 0) scale(${scale.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "elastic-pop": {
      const s = spring(localT, { preset: springFor("bouncy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.14 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const scale = lerp(0.45, 1, s);
      return {
        opacity,
        transform: Math.abs(scale - 1) < 0.0004 ? "none" : `scale(${scale.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "blur-zoom-in": {
      const e = easeOutExpo(p);
      const scale = lerp(1.38, 1, e);
      const blur = lerp(20, 0, e);
      return {
        opacity: Number(clamp(p * 2.6, 0, 1).toFixed(4)),
        transform: Math.abs(scale - 1) < 0.0004 ? "none" : `scale(${scale.toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
      };
    }

    case "split-line-rise": {
      const e = easeOutExpo(p);
      const yPct = lerp(110, 0, e);
      const insetBot = lerp(100, 0, e);
      return {
        opacity: Number(clamp(p * 3.0, 0, 1).toFixed(4)),
        transform: yPct < 0.1 ? "none" : `translate3d(0, ${yPct.toFixed(2)}%, 0)`,
        filter: "none",
        clipPath: insetBot <= 0.1 ? "none" : `inset(0 0 ${insetBot.toFixed(2)}% 0)`,
      };
    }

    case "mask-circle-open": {
      const e = easeOutExpo(p);
      const radius = lerp(0, 145, e);
      return {
        opacity: Number(clamp(p * 3.2, 0, 1).toFixed(4)),
        transform: e >= 0.999 ? "none" : `scale(${lerp(1.04, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: radius >= 140 ? "none" : `circle(${radius.toFixed(2)}% at 50% 50%)`,
      };
    }

    case "card-deal": {
      const s = spring(localT, { preset: springFor("snappy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.2 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const x = lerp(-12, 0, s);
      const y = lerp(6, 0, s);
      const rot = lerp(-14, 0, s);
      const scale = lerp(0.88, 1, s);
      const settled = Math.abs(x) < 0.01 && Math.abs(y) < 0.01 && Math.abs(rot) < 0.05;
      return {
        opacity,
        transform: settled
          ? "none"
          : `translate3d(${x.toFixed(2)}cqw, ${y.toFixed(2)}cqh, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
        filter: "none",
        clipPath: "none",
      };
    }

    case "ripple-in": {
      const e = easeOutExpo(p);
      const radius = lerp(12, 145, e);
      const blur = lerp(6, 0, e);
      const scale = lerp(0.86, 1, e);
      return {
        opacity: Number(clamp(p * 2.8, 0, 1).toFixed(4)),
        transform: Math.abs(scale - 1) < 0.0004 ? "none" : `scale(${scale.toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: radius >= 140 ? "none" : `circle(${radius.toFixed(2)}% at 50% 50%)`,
      };
    }

    case "kinetic-skew": {
      const s = spring(localT, { preset: springFor("snappy"), delay });
      const opacity = clamp(remap(elapsed, 0, 0.16 * (mCfg?.durationScale ?? 1), 0, 1, easeOutCubic), 0, 1);
      const x = lerp(-6, 0, s);
      const skew = lerp(-22, 0, s);
      const settled = Math.abs(x) < 0.01 && Math.abs(skew) < 0.08;
      return {
        opacity,
        transform: settled ? "none" : `translate3d(${x.toFixed(2)}cqw, 0, 0) skewX(${skew.toFixed(2)}deg)`,
        filter: "none",
        clipPath: "none",
      };
    }
  }
}

export interface BeatPulseResult {
  beatPhase: number;
  pulseStrength: number;
  scale: number;
}

/**
 * Deterministic BPM-synced beat pulse helper purely from time `t` and `bpm`.
 */
export function computeBeatPulse(t: number, bpm = 120): BeatPulseResult {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? clamp(bpm, 30, 300) : 120;
  const beatsPerSec = safeBpm / 60;
  const beatPhase = (((Math.max(0, t) * beatsPerSec) % 1) + 1) % 1;
  // Sharp attack on downbeat (beatPhase near 0), smooth exponential decay
  const pulseStrength = Number(Math.exp(-5.5 * beatPhase).toFixed(4));
  const scale = Number((1 + 0.045 * pulseStrength).toFixed(4));
  return { beatPhase: Number(beatPhase.toFixed(4)), pulseStrength, scale };
}

export interface ImpactShakeResult {
  x: number;
  y: number;
  rotDeg: number;
}

/**
 * Deterministic impact camera micro-shake purely from localT.
 * Returns { x: 0, y: 0, rotDeg: 0 } outside [shakeAt, shakeAt + duration].
 */
export function getImpactShake(
  localT: number,
  shakeAt?: number,
  intensity = 0.6,
  duration = 0.35
): ImpactShakeResult {
  if (
    shakeAt === undefined ||
    !Number.isFinite(shakeAt) ||
    !Number.isFinite(intensity) ||
    !Number.isFinite(duration) ||
    intensity <= 0 ||
    duration <= 0
  ) {
    return { x: 0, y: 0, rotDeg: 0 };
  }

  const elapsed = localT - shakeAt;
  if (elapsed < 0 || elapsed >= duration) {
    return { x: 0, y: 0, rotDeg: 0 };
  }

  const u = clamp(elapsed / duration, 0, 1);
  const decay = Math.exp(-6 * u) * (1 - u);
  const clampedIntensity = clamp(intensity, 0, 1);
  const amp = clampedIntensity * 2.4;

  const x =
    (Math.sin(elapsed * 95) * 0.65 + Math.cos(elapsed * 142) * 0.35) *
    amp *
    decay;
  const y =
    (Math.cos(elapsed * 82) * 0.65 + Math.sin(elapsed * 128) * 0.35) *
    amp *
    0.85 *
    decay;
  const rotDeg = Math.sin(elapsed * 73) * clampedIntensity * 1.8 * decay;

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    rotDeg: Number(rotDeg.toFixed(4)),
  };
}

/**
 * Deterministic directional motion blur amount (0..28px) from transition progress.
 * Strictly returns 0 at progress <= 0 or >= 1 and peaks at progress = 0.5.
 */
export function getVelocityBlur(progress: number, prevProgress?: number): number {
  const p = clamp(progress, 0, 1);
  if (p <= 0 || p >= 1) return 0;

  const bell = Math.sin(Math.PI * p);
  if (prevProgress !== undefined && Number.isFinite(prevProgress)) {
    const delta = Math.abs(p - clamp(prevProgress, 0, 1));
    const boost = clamp(0.65 + delta * 12, 0.65, 1.4);
    return Number(clamp(bell * 18 * boost, 0, 28).toFixed(3));
  }

  return Number(clamp(bell * 22, 0, 28).toFixed(3));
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
