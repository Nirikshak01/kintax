import type { CSSProperties } from "react";
import type {
  VideoClipCrop,
  VideoMaskShape,
  VideoPipCorner,
  VideoSpeedRampStop,
} from "../../lang/types";
import { clamp, lerp } from "./physics";

export interface ComputeClipTimeOptions {
  trimStart?: number;
  trimEnd?: number;
  speed?: number;
  speedRamp?: readonly VideoSpeedRampStop[];
  freezeAt?: number;
  freezeDuration?: number;
}

export function normalizeSpeedRamp(
  ramp: readonly VideoSpeedRampStop[] | undefined
): VideoSpeedRampStop[] {
  if (!ramp || ramp.length === 0) return [];
  return [...ramp]
    .filter((s) => Number.isFinite(s.at) && Number.isFinite(s.speed))
    .map((s) => ({
      at: Math.max(0, s.at),
      speed: clamp(s.speed, 0.05, 8),
    }))
    .sort((a, b) => a.at - b.at);
}

/**
 * Computes the exact integral of a piecewise-linear speed ramp over [0, elapsed].
 * Guarantees C1-smooth, strictly monotonic, 100% deterministic media timestamps.
 */
function integrateSpeedRamp(
  elapsed: number,
  stops: readonly VideoSpeedRampStop[],
  baseSpeed: number
): number {
  if (elapsed <= 0) return 0;
  if (stops.length === 0) {
    return elapsed * baseSpeed;
  }

  let total = 0;
  let cursorT = 0;
  let cursorSpeed = stops[0].at === 0 ? stops[0].speed : baseSpeed;

  for (const stop of stops) {
    if (stop.at <= cursorT) {
      cursorSpeed = stop.speed;
      continue;
    }
    if (elapsed <= stop.at) {
      const segDur = stop.at - cursorT;
      const frac = clamp((elapsed - cursorT) / segDur, 0, 1);
      const speedAtEnd = lerp(cursorSpeed, stop.speed, frac);
      total += 0.5 * (cursorSpeed + speedAtEnd) * (elapsed - cursorT);
      return total;
    }
    total += 0.5 * (cursorSpeed + stop.speed) * (stop.at - cursorT);
    cursorT = stop.at;
    cursorSpeed = stop.speed;
  }

  if (elapsed > cursorT) {
    total += cursorSpeed * (elapsed - cursorT);
  }
  return total;
}

/**
 * Pure deterministic media timestamp mapper for VideoClip v2.
 * Supports:
 * - `trimStart` / `trimEnd`
 * - constant `speed`
 * - piecewise-linear `speedRamp` integral
 * - `freezeAt` + `freezeDuration` freeze-frame callouts
 */
export function computeClipTime(
  localT: number,
  opts: ComputeClipTimeOptions | number = {},
  speedArg?: number,
  speedRampArg?: readonly VideoSpeedRampStop[]
): { time: number; freezeActive: boolean } {
  // Support both computeClipTime(t, opts) and computeClipTime(t, trimStart, speed, speedRamp)
  const resolved: ComputeClipTimeOptions =
    typeof opts === "number"
      ? { trimStart: opts, speed: speedArg, speedRamp: speedRampArg }
      : opts;

  const trimStart = Math.max(0, resolved.trimStart ?? 0);
  const trimEnd =
    resolved.trimEnd !== undefined && Number.isFinite(resolved.trimEnd)
      ? Math.max(trimStart, resolved.trimEnd)
      : undefined;
  const baseSpeed = clamp(
    resolved.speed !== undefined && Number.isFinite(resolved.speed)
      ? resolved.speed
      : 1,
    0.05,
    8
  );
  const stops = normalizeSpeedRamp(resolved.speedRamp);

  let effectiveT = Math.max(0, Number.isFinite(localT) ? localT : 0);
  let freezeActive = false;

  if (
    resolved.freezeAt !== undefined &&
    Number.isFinite(resolved.freezeAt) &&
    resolved.freezeDuration !== undefined &&
    resolved.freezeDuration > 0
  ) {
    const freezeAt = Math.max(0, resolved.freezeAt);
    const freezeDur = Math.max(0, resolved.freezeDuration);
    if (effectiveT >= freezeAt && effectiveT < freezeAt + freezeDur) {
      effectiveT = freezeAt;
      freezeActive = true;
    } else if (effectiveT >= freezeAt + freezeDur) {
      effectiveT -= freezeDur;
    }
  }

  const delta = integrateSpeedRamp(effectiveT, stops, baseSpeed);
  let mapped = trimStart + delta;
  if (trimEnd !== undefined) {
    mapped = Math.min(mapped, trimEnd);
  }

  return {
    time: Number(Math.max(0, mapped).toFixed(4)),
    freezeActive,
  };
}

/**
 * Pure CSS percentage crop style using transform scaling + origin so video fills
 * the clipped frame cleanly without aspect distortion.
 */
export function computeClipCropStyle(crop?: VideoClipCrop): CSSProperties {
  if (!crop) return {};
  const x = clamp(crop.x, 0, 99);
  const y = clamp(crop.y, 0, 99);
  const w = clamp(crop.w, 1, 100 - x);
  const h = clamp(crop.h, 1, 100 - y);
  if (x <= 0 && y <= 0 && w >= 100 && h >= 100) return {};

  const top = y;
  const left = x;
  const right = Math.max(0, 100 - (x + w));
  const bottom = Math.max(0, 100 - (y + h));
  return {
    clipPath: `inset(${top.toFixed(2)}% ${right.toFixed(2)}% ${bottom.toFixed(2)}% ${left.toFixed(2)}%)`,
    transform: `scale(${(100 / Math.max(w, h)).toFixed(4)})`,
    transformOrigin: `${(x + w * 0.5).toFixed(2)}% ${(y + h * 0.5).toFixed(2)}%`,
  };
}

/**
 * Pure mask shape styles for VideoClip v2.
 */
export function computeClipMaskStyle(
  maskShape: VideoMaskShape | undefined,
  roundedFallback = true
): { borderRadius: string; clipPath?: string; aspectRatio?: string; border?: string } {
  const shape: VideoMaskShape =
    maskShape ?? (roundedFallback ? "rounded" : "none");
  switch (shape) {
    case "circle":
      return { borderRadius: "9999px", aspectRatio: "1 / 1" };
    case "squircle":
      return { borderRadius: "24%" };
    case "phone":
      return {
        borderRadius: "clamp(14px, 3.2cqmin, 40px)",
        border: "max(2px, 0.38cqmin) solid rgba(255,255,255,0.22)",
        aspectRatio: "9 / 19.5",
      };
    case "browser":
      return {
        borderRadius: "clamp(8px, 1.4cqmin, 18px)",
        border: "1px solid var(--kx-surface-border)",
      };
    case "rounded":
      return { borderRadius: "var(--kx-radius-media)" };
    case "none":
    default:
      return { borderRadius: "0px" };
  }
}

/**
 * Pure corner PiP positioning style for VideoClip v2.
 */
export function computeClipPipStyle(
  pip: VideoPipCorner | undefined,
  pipScale = 0.28,
  isPortrait = false
): CSSProperties | null {
  if (!pip || pip === "none") return null;
  const s = clamp(Number.isFinite(pipScale) ? pipScale : 0.28, 0.14, 0.55);
  const widthPct = Number((s * (isPortrait ? 135 : 100)).toFixed(2));
  const edgeX = isPortrait ? "4.5cqw" : "3.2cqw";
  const edgeY = isPortrait ? "4cqh" : "4.2cqh";

  const pos: CSSProperties = {
    position: "absolute",
    zIndex: 24,
    width: `${clamp(widthPct, 16, 62)}cqw`,
    boxShadow: "0 1.2cqmin 3.2cqmin rgba(0, 0, 0, 0.45)",
  };

  if (pip === "top-left") {
    pos.top = edgeY;
    pos.left = edgeX;
  } else if (pip === "top-right") {
    pos.top = edgeY;
    pos.right = edgeX;
  } else if (pip === "bottom-left") {
    pos.bottom = edgeY;
    pos.left = edgeX;
  } else {
    pos.bottom = edgeY;
    pos.right = edgeX;
  }
  return pos;
}
