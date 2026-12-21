import type { CSSProperties } from "react";
import type { CameraKeyframe, CameraNode } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  lerp,
  linear,
} from "./physics";

/**
 * Normalized bounding box inside the stage (0..100% coordinate space).
 */
export interface NormalizedBounds {
  /** Horizontal center (0..100%) */
  cx: number;
  /** Vertical center (0..100%) */
  cy: number;
  /** Width (0..100%) */
  w: number;
  /** Height (0..100%) */
  h: number;
}

export interface CameraSample {
  /** Horizontal pan offset in cqw */
  x: number;
  /** Vertical pan offset in cqh */
  y: number;
  /** Uniform zoom scale (>= 1 recommended to avoid revealing edges) */
  zoom: number;
  /** Rotation angle in degrees */
  rotate: number;
  /** Optional blur in px */
  blur: number;
}

export function getCameraEaseFn(
  ease: CameraKeyframe["ease"] | CameraNode["ease"] | undefined
): (u: number) => number {
  switch (ease) {
    case "linear":
      return linear;
    case "cubic":
      return easeOutCubic;
    case "spring":
      return easeOutExpo;
    case "ease-in-out":
    default:
      return easeInOutQuint;
  }
}

/**
 * Clamps camera translation (tx in cqw, ty in cqh) so the scaled viewport
 * NEVER exposes empty/black bars beyond the stage edges.
 *
 * At zoom <= 1, only (0, 0) fits without revealing stage edges.
 * At zoom > 1, transformOrigin="center center" allows panning up to
 * ±50 * (zoom - 1) in stage percentage units.
 */
export function clampCameraViewport(
  tx: number,
  ty: number,
  zoom: number
): { tx: number; ty: number } {
  const safeZoom = Number.isFinite(zoom) ? Math.max(0.1, zoom) : 1;
  if (safeZoom <= 1) {
    return { tx: 0, ty: 0 };
  }
  const maxPan = 50 * (safeZoom - 1);
  return {
    tx: Number(clamp(Number.isFinite(tx) ? tx : 0, -maxPan, maxPan).toFixed(4)),
    ty: Number(clamp(Number.isFinite(ty) ? ty : 0, -maxPan, maxPan).toFixed(4)),
  };
}

/**
 * Pure deterministic piecewise interpolation across CameraKeyframe[].
 * Before the first keyframe, holds the first keyframe (or defaults).
 * After the last keyframe, holds the last keyframe.
 */
export function sampleCameraKeyframes(
  keyframes: readonly CameraKeyframe[] | undefined,
  localT: number,
  defaults: Partial<CameraSample> = {}
): CameraSample | null {
  if (!keyframes || keyframes.length === 0) return null;

  const base: CameraSample = {
    x: defaults.x ?? 0,
    y: defaults.y ?? 0,
    zoom: defaults.zoom ?? 1,
    rotate: defaults.rotate ?? 0,
    blur: defaults.blur ?? 0,
  };

  // Sort deterministically without mutating caller array
  const sorted = [...keyframes]
    .filter((k) => Number.isFinite(k.at))
    .sort((a, b) => a.at - b.at);

  if (sorted.length === 0) return null;

  // Carry forward missing optional properties so partial keyframes inherit prior state
  const resolved: Array<Required<Pick<CameraKeyframe, "at">> & CameraSample & { ease: CameraKeyframe["ease"] }> = [];
  let acc: CameraSample = { ...base };
  for (const kf of sorted) {
    acc = {
      x: kf.x !== undefined && Number.isFinite(kf.x) ? kf.x : acc.x,
      y: kf.y !== undefined && Number.isFinite(kf.y) ? kf.y : acc.y,
      zoom: kf.zoom !== undefined && Number.isFinite(kf.zoom) ? Math.max(0.25, kf.zoom) : acc.zoom,
      rotate: kf.rotate !== undefined && Number.isFinite(kf.rotate) ? kf.rotate : acc.rotate,
      blur: kf.blur !== undefined && Number.isFinite(kf.blur) ? Math.max(0, kf.blur) : acc.blur,
    };
    resolved.push({
      at: kf.at,
      ...acc,
      ease: kf.ease ?? "ease-in-out",
    });
  }

  const safeT = Number.isFinite(localT) ? localT : 0;

  if (safeT <= resolved[0].at) {
    const first = resolved[0];
    return {
      x: first.x,
      y: first.y,
      zoom: first.zoom,
      rotate: first.rotate,
      blur: first.blur,
    };
  }

  const last = resolved[resolved.length - 1];
  if (safeT >= last.at) {
    return {
      x: last.x,
      y: last.y,
      zoom: last.zoom,
      rotate: last.rotate,
      blur: last.blur,
    };
  }

  for (let i = 0; i < resolved.length - 1; i++) {
    const a = resolved[i];
    const b = resolved[i + 1];
    if (safeT >= a.at && safeT <= b.at) {
      const span = Math.max(0.0001, b.at - a.at);
      const rawU = clamp((safeT - a.at) / span, 0, 1);
      const easeFn = getCameraEaseFn(b.ease);
      const u = easeFn(rawU);
      return {
        x: Number(lerp(a.x, b.x, u).toFixed(4)),
        y: Number(lerp(a.y, b.y, u).toFixed(4)),
        zoom: Number(lerp(a.zoom, b.zoom, u).toFixed(4)),
        rotate: Number(lerp(a.rotate, b.rotate, u).toFixed(4)),
        blur: Number(lerp(a.blur, b.blur, u).toFixed(4)),
      };
    }
  }

  return {
    x: last.x,
    y: last.y,
    zoom: last.zoom,
    rotate: last.rotate,
    blur: last.blur,
  };
}

/**
 * Applies a symmetric dead-zone (in normalized 0..0.5 stage fraction, e.g. 0.08)
 * around the center so tiny target jitters don't cause distracting camera micro-pans.
 * Input `deltaPct` is in stage percentage units (-50..+50).
 */
export function computeDeadZoneOffset(
  deltaPct: number,
  deadZoneFraction = 0.08
): number {
  const dzPct = clamp(deadZoneFraction, 0, 0.45) * 100;
  if (Math.abs(deltaPct) <= dzPct) return 0;
  return deltaPct > 0 ? deltaPct - dzPct : deltaPct + dzPct;
}

/**
 * Pure deterministic spring-damped follow tracker.
 * Computes the camera pan (tx, ty) and zoom required to center a target
 * given its NormalizedBounds (0..100%) inside the stage, applying deadZone,
 * damping (0..0.98), and viewport clamping so edges never show black bars.
 *
 * When a pure `sampleBoundsAtTime(t)` callback is supplied, integrates a
 * fixed deterministic 1/30s window backwards from `localT` (zero mutable state).
 */
export function computeDampedFollowState(
  node: Pick<
    CameraNode,
    | "follow"
    | "followZoom"
    | "followFrom"
    | "followDuration"
    | "followEasing"
    | "ease"
    | "deadZone"
    | "damping"
  >,
  localT: number,
  sceneDuration: number,
  targetBounds: NormalizedBounds | null | undefined,
  sampleBoundsAtTime?: (sampleT: number) => NormalizedBounds | null | undefined
): { scaleFactor: number; tx: number; ty: number; focusBounds: NormalizedBounds | null } {
  if (!node.follow) {
    return { scaleFactor: 1, tx: 0, ty: 0, focusBounds: null };
  }

  const resolvedBounds = targetBounds ?? sampleBoundsAtTime?.(localT) ?? null;
  if (
    !resolvedBounds ||
    !Number.isFinite(resolvedBounds.cx) ||
    !Number.isFinite(resolvedBounds.cy)
  ) {
    return { scaleFactor: 1, tx: 0, ty: 0, focusBounds: null };
  }

  const followFrom = Math.max(0, node.followFrom ?? 0);
  const followDuration = Math.max(
    0.05,
    node.followDuration ?? Math.max(0.25, sceneDuration - followFrom)
  );
  const rawFollowU = clamp((localT - followFrom) / followDuration, 0, 1);
  const followEaseFn = getCameraEaseFn(node.followEasing ?? node.ease);
  const followU = followEaseFn(rawFollowU);

  const targetZoom = Math.max(1, node.followZoom ?? 1.65);
  const scaleFactor = lerp(1, targetZoom, followU);

  const deadZone = clamp(node.deadZone ?? 0.08, 0, 0.45);
  const damping = clamp(node.damping ?? 0.85, 0, 0.98);

  const computeRawPan = (bounds: NormalizedBounds) => {
    const dxPct = computeDeadZoneOffset(bounds.cx - 50, deadZone);
    const dyPct = computeDeadZoneOffset(bounds.cy - 50, deadZone);
    return clampCameraViewport(-targetZoom * dxPct, -targetZoom * dyPct, targetZoom);
  };

  let targetPan = computeRawPan(resolvedBounds);

  // Deterministic exponential smoothing over a fixed lookback window if sampler provided
  if (sampleBoundsAtTime && damping > 0 && localT > followFrom) {
    const step = 1 / 30;
    const alpha = clamp(1 - Math.pow(damping, 1.5), 0.06, 1);
    const startT = Math.max(followFrom, localT - 1.2);
    const steps = Math.max(1, Math.min(36, Math.round((localT - startT) / step)));
    let accX = 0;
    let accY = 0;
    let initialized = false;
    for (let i = 0; i <= steps; i++) {
      const sampleT = lerp(startT, localT, i / steps);
      const b = sampleBoundsAtTime(sampleT);
      if (!b || !Number.isFinite(b.cx) || !Number.isFinite(b.cy)) continue;
      const p = computeRawPan(b);
      if (!initialized) {
        accX = p.tx;
        accY = p.ty;
        initialized = true;
      } else {
        accX = lerp(accX, p.tx, alpha);
        accY = lerp(accY, p.ty, alpha);
      }
    }
    if (initialized) {
      targetPan = clampCameraViewport(accX, accY, targetZoom);
    }
  }

  const clampedPan = clampCameraViewport(
    lerp(0, targetPan.tx, followU),
    lerp(0, targetPan.ty, followU),
    scaleFactor
  );

  return {
    scaleFactor: Number(scaleFactor.toFixed(4)),
    tx: Number(clampedPan.tx.toFixed(3)),
    ty: Number(clampedPan.ty.toFixed(3)),
    focusBounds: resolvedBounds,
  };
}

/**
 * Generates a pure radial/rounded spotlight vignette style dimming everything
 * outside the followed target bounding box.
 */
export function computeSpotlightStyle(
  focusBounds: NormalizedBounds | null | undefined,
  dim = 0.55,
  enabled = false
): CSSProperties | null {
  if (!enabled || !focusBounds) return null;
  const clampedDim = clamp(dim, 0, 0.85);
  if (clampedDim <= 0.01) return null;

  const cx = clamp(focusBounds.cx, 0, 100);
  const cy = clamp(focusBounds.cy, 0, 100);
  const rx = clamp(Math.max(10, focusBounds.w * 0.85), 10, 65);
  const ry = clamp(Math.max(12, focusBounds.h * 0.95), 12, 70);
  const softRx = rx * 1.45;
  const softRy = ry * 1.45;

  return {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    zIndex: 32,
    background: `radial-gradient(ellipse ${softRx.toFixed(1)}% ${softRy.toFixed(1)}% at ${cx.toFixed(2)}% ${cy.toFixed(2)}%, transparent 0%, transparent 48%, rgba(0, 0, 0, ${(clampedDim * 0.55).toFixed(3)}) 76%, rgba(0, 0, 0, ${clampedDim.toFixed(3)}) 100%)`,
  };
}

/**
 * Helper to convert pixel DOM rects into normalized stage percentages (0..100%).
 */
export function rectsToNormalizedBounds(
  targetRect: { left: number; top: number; width: number; height: number },
  stageRect: { left: number; top: number; width: number; height: number }
): NormalizedBounds | null {
  if (
    !Number.isFinite(stageRect.width) ||
    !Number.isFinite(stageRect.height) ||
    stageRect.width <= 0 ||
    stageRect.height <= 0
  ) {
    return null;
  }
  const w = (targetRect.width / stageRect.width) * 100;
  const h = (targetRect.height / stageRect.height) * 100;
  const cx = ((targetRect.left + targetRect.width * 0.5 - stageRect.left) / stageRect.width) * 100;
  const cy = ((targetRect.top + targetRect.height * 0.5 - stageRect.top) / stageRect.height) * 100;
  return {
    cx: Number(cx.toFixed(3)),
    cy: Number(cy.toFixed(3)),
    w: Number(Math.max(0, w).toFixed(3)),
    h: Number(Math.max(0, h).toFixed(3)),
  };
}
