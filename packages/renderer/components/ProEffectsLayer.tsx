import React from "react";
import type { CSSProperties } from "react";
import type { EffectRamp, SceneEffect } from "../../lang/types";
import { clamp, deterministicUnit, easeOutExpo, lerp } from "../core/physics";

export interface ProEffectsLayerProps {
  effects?: SceneEffect[];
  effectRamp?: EffectRamp;
  t: number;
  duration: number;
  zIndexBase?: number;
  scope?: "stage" | "scene";
}

/**
 * Pure deterministic time-ramp multiplier for ProEffectsLayer (`none` -> 1, `in` -> 0..1, `out` -> 1..0).
 */
export function computeEffectRampMultiplier(
  ramp: EffectRamp | undefined,
  t: number,
  duration: number
): number {
  if (!ramp || ramp === "none") return 1;
  const dur = Math.max(0.05, duration || 1);
  const p = clamp(Math.max(0, t) / dur, 0, 1);
  return Number((ramp === "in" ? p : 1 - p).toFixed(4));
}

/**
 * Pure deterministic helper returning mask/filter styles for wrapper-level Pro Effects
 * (`diagonal-wipe-mask`, `circle-iris-mask`, `duotone-grade`).
 */
export function computeProEffectWrapperStyle(
  effects: SceneEffect[] | undefined,
  t: number,
  duration: number
): CSSProperties {
  if (!effects || effects.length === 0) return {};
  const style: CSSProperties = {};
  const revealSpan = clamp(Math.min(0.65, duration * 0.45), 0.25, 0.75);
  const p = easeOutExpo(clamp(t / revealSpan, 0, 1));

  if (effects.includes("diagonal-wipe-mask")) {
    if (p < 0.995) {
      const a = lerp(0, 130, p);
      const b = lerp(-20, 110, p);
      style.clipPath = `polygon(0% 0%, ${a.toFixed(1)}% 0%, ${b.toFixed(1)}% 100%, 0% 100%)`;
    }
  } else if (effects.includes("circle-iris-mask")) {
    if (p < 0.995) {
      const r = lerp(4, 145, p);
      style.clipPath = `circle(${r.toFixed(2)}% at 50% 50%)`;
    }
  }

  if (effects.includes("duotone-grade")) {
    style.filter = "grayscale(0.75) contrast(1.16) sepia(0.28)";
  }

  return style;
}

/**
 * Pure deterministic check for periodic `rgb-glitch-burst` and sustained
 * `chromatic-aberration` RGB channel offset (px).
 */
export function computeGlitchBurstChromaticPx(
  effects: SceneEffect[] | undefined,
  t: number,
  effectRamp?: EffectRamp,
  duration?: number
): number {
  if (!effects || effects.length === 0) return 0;
  const ramp = computeEffectRampMultiplier(effectRamp, t, duration ?? 4);
  let total = 0;

  if (effects.includes("chromatic-aberration")) {
    const breathe = 0.8 + 0.2 * Math.sin(Math.max(0, t) * 2.4);
    total += 3.2 * breathe * ramp;
  }

  if (effects.includes("rgb-glitch-burst")) {
    const bucket = Math.floor(Math.max(0, t) * 18);
    const trigger = deterministicUnit("rgb-burst-trig", bucket);
    if (trigger >= 0.78) {
      const mag = deterministicUnit("rgb-burst-mag", bucket);
      total = Math.max(total, (2.5 + mag * 4.5) * Math.max(0.25, ramp));
    }
  }

  return Number(total.toFixed(2));
}

export const ProEffectsLayer: React.FC<ProEffectsLayerProps> = ({
  effects,
  effectRamp,
  t,
  duration,
  zIndexBase = 37,
  scope = "scene",
}) => {
  if (!effects || effects.length === 0) return null;

  const activeT = Math.max(0, t);
  const ramp = computeEffectRampMultiplier(effectRamp, activeT, duration);
  const cycleSpan = Math.max(1.2, duration || 2.4);
  const sweepPhase = (activeT % cycleSpan) / cycleSpan;
  const sweepPos = lerp(-20, 120, sweepPhase);

  const glitchPx = computeGlitchBurstChromaticPx(effects, activeT, effectRamp, duration);
  const glitchBucket = Math.floor(activeT * 18);
  const sliceTop = Math.round(deterministicUnit("rgb-slice-top", glitchBucket) * 68);
  const sliceHeight = Math.round(
    6 + deterministicUnit("rgb-slice-h", glitchBucket) * 14
  );

  // Light leak drifting anchor (pure f(t))
  const leakX = 16 + Math.sin(activeT * 0.85) * 12;
  const leakY = 18 + Math.cos(activeT * 0.65) * 10;

  // CRT scanline subtle deterministic flicker
  const crtFlicker = 0.86 + 0.14 * Math.sin(activeT * 28.0);

  // Vignette pulse oscillation
  const vigPulse = 0.42 + 0.28 * (0.5 + 0.5 * Math.sin(activeT * 2.6));

  return (
    <div
      data-pro-effects-layer={scope}
      data-effects={effects.join(",")}
      data-effect-ramp={effectRamp ?? "none"}
      data-ramp-multiplier={ramp.toFixed(4)}
      data-audit-ignore="true"
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: zIndexBase,
        overflow: "hidden",
      }}
    >
      {effects.includes("halftone-dots") && (
        <div
          data-pro-effect="halftone-dots"
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "radial-gradient(circle, var(--kx-ink) 1px, transparent 1.2px)",
            backgroundSize: "10px 10px",
            opacity: Number((0.14 * ramp).toFixed(4)),
            mixBlendMode: "overlay",
          }}
        />
      )}

      {effects.includes("duotone-grade") && (
        <div
          data-pro-effect="duotone-grade"
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(135deg, var(--kx-accent) 0%, transparent 55%, var(--kx-secondary) 100%)",
            opacity: Number((0.22 * ramp).toFixed(4)),
            mixBlendMode: "color",
          }}
        />
      )}

      {effects.includes("depth-of-field-blur") && (
        <div
          data-pro-effect="depth-of-field-blur"
          style={{
            position: "absolute",
            inset: 0,
            backdropFilter: `blur(${(6 * ramp).toFixed(2)}px)`,
            WebkitBackdropFilter: `blur(${(6 * ramp).toFixed(2)}px)`,
            maskImage:
              "radial-gradient(ellipse 68% 62% at 50% 50%, transparent 45%, #000 92%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 68% 62% at 50% 50%, transparent 45%, #000 92%)",
          }}
        />
      )}

      {effects.includes("laser-sweep") && (
        <div
          data-pro-effect="laser-sweep"
          style={{
            position: "absolute",
            top: "-25%",
            bottom: "-25%",
            left: `${sweepPos.toFixed(2)}%`,
            width: "14%",
            transform: "skewX(-18deg)",
            background:
              "linear-gradient(90deg, transparent 0%, var(--kx-accent) 48%, rgba(255,255,255,0.85) 50%, var(--kx-accent) 52%, transparent 100%)",
            opacity: Number((0.34 * ramp).toFixed(4)),
            filter: "blur(6px)",
            mixBlendMode: "screen",
          }}
        />
      )}

      {effects.includes("chromatic-aberration") && (
        <div
          data-pro-effect="chromatic-aberration"
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(90deg, rgba(255,0,76,0.12) 0%, transparent 14%, transparent 86%, rgba(0,228,255,0.12) 100%)",
            opacity: Number((0.85 * ramp).toFixed(4)),
            mixBlendMode: "screen",
          }}
        />
      )}

      {effects.includes("light-leak") && (
        <div
          data-pro-effect="light-leak"
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(circle at ${leakX.toFixed(1)}% ${leakY.toFixed(1)}%, rgba(255,146,72,0.34) 0%, rgba(255,94,98,0.16) 28%, transparent 62%), radial-gradient(circle at ${(100 - leakX).toFixed(1)}% ${(100 - leakY).toFixed(1)}%, rgba(168,85,247,0.22) 0%, transparent 52%)`,
            opacity: Number((0.92 * ramp).toFixed(4)),
            mixBlendMode: "screen",
          }}
        />
      )}

      {effects.includes("crt-scanlines") && (
        <div
          data-pro-effect="crt-scanlines"
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "repeating-linear-gradient(0deg, rgba(0,0,0,0.24) 0px, rgba(0,0,0,0.24) 1px, transparent 1px, transparent 3px), repeating-linear-gradient(90deg, rgba(255,0,0,0.025) 0px, rgba(0,255,0,0.025) 1px, rgba(0,120,255,0.025) 2px, transparent 3px)",
            opacity: Number((0.62 * crtFlicker * ramp).toFixed(4)),
          }}
        />
      )}

      {effects.includes("vignette-pulse") && (
        <div
          data-pro-effect="vignette-pulse"
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 72% 68% at 50% 50%, transparent 38%, rgba(0,0,0,0.78) 100%)",
            opacity: Number((vigPulse * ramp).toFixed(4)),
          }}
        />
      )}

      {effects.includes("rgb-glitch-burst") && (
        <div
          data-pro-effect="rgb-glitch-burst"
          data-glitch-active={glitchPx > 0 ? "true" : "false"}
          style={{
            position: "absolute",
            inset: 0,
            opacity: glitchPx > 0 ? ramp : 0,
          }}
        >
          {glitchPx > 0 && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: `${sliceTop}%`,
                  height: `${sliceHeight}%`,
                  background:
                    "linear-gradient(90deg, rgba(255,0,85,0.22), transparent 35%, rgba(0,240,255,0.22))",
                  mixBlendMode: "screen",
                  transform: `translate3d(${(glitchPx * 1.4).toFixed(1)}px, 0, 0)`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundImage:
                    "repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 4px)",
                }}
              />
            </>
          )}
        </div>
      )}

      {effects.includes("diagonal-wipe-mask") && (
        <div data-pro-effect="diagonal-wipe-mask" style={{ display: "none" }} />
      )}
      {effects.includes("circle-iris-mask") && (
        <div data-pro-effect="circle-iris-mask" style={{ display: "none" }} />
      )}
    </div>
  );
};
