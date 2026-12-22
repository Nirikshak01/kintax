import type { CSSProperties } from "react";
import type { ExitAnim, IdleAnim, SurfaceStyle } from "../../lang/types";

export interface ExitComputedStyle {
  active: boolean;
  progress: number;
  opacity: number;
  transform?: string;
  filter?: string;
  pointerEvents?: CSSProperties["pointerEvents"];
}

/**
 * Pure f(t) lifecycle exit animation calculator.
 * Leaves elements completely untouched before `exitAt`.
 */
export function computeExitStyle(
  t: number,
  exitAt?: number,
  exit: ExitAnim = "fade",
  exitDuration = 0.3
): ExitComputedStyle {
  if (exitAt === undefined || t <= exitAt) {
    return { active: false, progress: 0, opacity: 1 };
  }
  const dur = Math.max(0.05, exitDuration);
  const raw = Math.max(0, Math.min(1, (t - exitAt) / dur));
  // Cubic ease-in for decisive departure
  const p = raw * raw * (3 - 2 * raw);
  const opacity = Number((1 - p).toFixed(4));
  const pointerEvents: CSSProperties["pointerEvents"] =
    p >= 0.98 ? "none" : undefined;

  switch (exit) {
    case "scale-out": {
      const scale = Number((1 - 0.14 * p).toFixed(4));
      return {
        active: true,
        progress: p,
        opacity,
        transform: `scale(${scale})`,
        pointerEvents,
      };
    }
    case "slide-down": {
      const y = Number((28 * p).toFixed(2));
      return {
        active: true,
        progress: p,
        opacity,
        transform: `translate3d(0, ${y}px, 0)`,
        pointerEvents,
      };
    }
    case "blur-out": {
      const blur = Number((14 * p).toFixed(2));
      const scale = Number((1 + 0.03 * p).toFixed(4));
      return {
        active: true,
        progress: p,
        opacity,
        transform: `scale(${scale})`,
        filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
        pointerEvents,
      };
    }
    case "fade":
    default:
      return { active: true, progress: p, opacity, pointerEvents };
  }
}

export interface IdleComputedStyle {
  active: boolean;
  transform?: string;
  opacity: number;
}

/**
 * Pure deterministic f(t) micro-motion applied AFTER a node finishes entering.
 */
export function computeIdleMotion(
  idle: IdleAnim | undefined,
  t: number,
  enterDoneAt: number
): IdleComputedStyle {
  if (!idle || idle === "none" || t < enterDoneAt) {
    return { active: false, opacity: 1 };
  }
  const dt = t - enterDoneAt;
  switch (idle) {
    case "float": {
      const y = Math.sin(dt * 1.9) * 5.5;
      const rot = Math.sin(dt * 0.95) * 0.45;
      return {
        active: true,
        opacity: 1,
        transform: `translate3d(0, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(3)}deg)`,
      };
    }
    case "pulse": {
      const s = 1 + Math.sin(dt * 3.1) * 0.022;
      return {
        active: true,
        opacity: 1,
        transform: `scale(${s.toFixed(4)})`,
      };
    }
    case "breathe": {
      const wave = 0.5 + 0.5 * Math.sin(dt * 1.5);
      const s = 1 + wave * 0.014;
      const op = 0.92 + wave * 0.08;
      return {
        active: true,
        opacity: Number(op.toFixed(4)),
        transform: `scale(${s.toFixed(4)})`,
      };
    }
    default:
      return { active: false, opacity: 1 };
  }
}

/**
 * Shared frosted glass / outline surface styling for BentoGrid cells,
 * PromptBox, CommandPill, DeviceFrame, CodeBlock, and ChatBubble.
 */
export function getSurfaceStyle(
  surface: SurfaceStyle | undefined,
  isDark: boolean,
  themeSurfaceFallback?: string
): CSSProperties {
  if (!surface || surface === "solid") {
    return {};
  }
  if (surface === "glass") {
    const bg = isDark
      ? "linear-gradient(155deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 100%), color-mix(in srgb, var(--kx-bg-elevated) 52%, transparent)"
      : "linear-gradient(155deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.36) 100%)";
    return {
      background: bg,
      backdropFilter: "blur(18px) saturate(150%)",
      WebkitBackdropFilter: "blur(18px) saturate(150%)",
      border: isDark
        ? "1px solid rgba(255,255,255,0.16)"
        : "1px solid rgba(255,255,255,0.58)",
      boxShadow: isDark
        ? "inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(255,255,255,0.04), 0 22px 54px rgba(0,0,0,0.42)"
        : "inset 0 1px 0 rgba(255,255,255,0.85), 0 18px 40px color-mix(in srgb, var(--kx-ink) 10%, transparent)",
    };
  }
  // surface === "outline"
  return {
    background: themeSurfaceFallback ? "transparent" : "transparent",
    backdropFilter: "none",
    WebkitBackdropFilter: "none",
    border: isDark
      ? "1px solid color-mix(in srgb, var(--kx-ink) 24%, transparent)"
      : "1px solid color-mix(in srgb, var(--kx-ink) 22%, transparent)",
    boxShadow: "none",
  };
}
