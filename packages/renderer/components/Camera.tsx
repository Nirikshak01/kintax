import React, { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { CameraNode, CursorClickNode, CursorDragNode } from "../../lang/types";
import {
  clampCameraViewport,
  computeDampedFollowState,
  computeSpotlightStyle,
  getCameraEaseFn,
  rectsToNormalizedBounds,
  sampleCameraKeyframes,
  type NormalizedBounds,
} from "../core/camera";
import {
  clamp,
  easeOutExpo,
  getImpactShake,
  lerp,
} from "../core/physics";
import { computeCursorClickState, type RectLike } from "./CursorClick";
import { computeCursorDragState } from "./CursorDrag";
import { useSceneTime, useTargetBoundsRegistry } from "./context";
import { resolveTarget } from "./targets";

export interface CameraRigProps {
  node: CameraNode;
  sceneCursors?: Array<{ node: CursorClickNode | CursorDragNode; parentDelay: number }>;
  children: React.ReactNode;
}

export interface CameraFollowGeometry {
  targetRect: RectLike;
  stageRect: RectLike;
}

/**
 * Pure helper to sample active cursor normalized bounds deterministically at any
 * timestamp `sampleT` (zero DOM reads, zero mutable state).
 */
export function sampleActiveCursorBounds(
  sceneCursors:
    | readonly { node: CursorClickNode | CursorDragNode; parentDelay: number }[]
    | undefined,
  sampleT: number,
  resolvedTargets?: Record<string, NormalizedBounds>
): NormalizedBounds | null {
  if (!sceneCursors || sceneCursors.length === 0) return null;

  let best: NormalizedBounds | null = null;
  for (const entry of sceneCursors) {
    const cur = entry.node;
    const targetBound = cur.target ? resolvedTargets?.[cur.target] : undefined;
    const targetPt = targetBound
      ? { x: targetBound.cx, y: targetBound.cy }
      : undefined;

    if (cur.kind === "CursorDrag") {
      const s = computeCursorDragState(cur, sampleT, entry.parentDelay, targetPt);
      if (s.visible) {
        best = { cx: s.xPct, cy: s.yPct, w: 12, h: 12 };
      }
    } else {
      const s = computeCursorClickState(cur, sampleT, entry.parentDelay, targetPt);
      if (s.visible) {
        best = { cx: s.xPct, cy: s.yPct, w: 12, h: 12 };
      }
    }
  }
  return best;
}

/**
 * Pure helper computing deterministic pan (cqw/cqh) and zoom for Camera(follow)
 * from the target's un-transformed bounding box inside stageRect, bounded so
 * the stage never drifts out of frame.
 */
export function computeCameraFollowTransform(
  node: CameraNode,
  localT: number,
  sceneDuration: number,
  geom: CameraFollowGeometry | null | undefined
): { scaleFactor: number; tx: number; ty: number } {
  if (!node.follow || !geom) {
    return { scaleFactor: 1, tx: 0, ty: 0 };
  }
  const normalized = rectsToNormalizedBounds(geom.targetRect, geom.stageRect);
  if (!normalized) {
    return { scaleFactor: 1, tx: 0, ty: 0 };
  }

  // Backward-compatible exact follow when deadZone is not explicitly configured
  const hasV2Options =
    node.deadZone !== undefined || node.damping !== undefined;
  if (hasV2Options) {
    const res = computeDampedFollowState(node, localT, sceneDuration, normalized);
    return { scaleFactor: res.scaleFactor, tx: res.tx, ty: res.ty };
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

  const dxPct = normalized.cx - 50;
  const dyPct = normalized.cy - 50;
  const clampedTarget = clampCameraViewport(
    -targetZoom * dxPct,
    -targetZoom * dyPct,
    targetZoom
  );

  return {
    scaleFactor: Number(scaleFactor.toFixed(4)),
    tx: Number(lerp(0, clampedTarget.tx, followU).toFixed(3)),
    ty: Number(lerp(0, clampedTarget.ty, followU).toFixed(3)),
  };
}

export function computeCameraTransform(
  node: CameraNode,
  localT: number,
  sceneDuration: number,
  followGeom?: CameraFollowGeometry | null,
  options?: {
    targetBounds?: NormalizedBounds | null;
    sampleBoundsAtTime?: (sampleT: number) => NormalizedBounds | null | undefined;
  }
): {
  scale: number;
  tx: number;
  ty: number;
  rot: number;
  filter: string;
  shakeActive: boolean;
  focusBounds: NormalizedBounds | null;
} {
  const safeDur = Math.max(0.1, sceneDuration);
  const rawU = clamp(localT / safeDur, 0, 1);
  const easeFn = getCameraEaseFn(node.ease);
  const u = easeFn(rawU);
  const intensity = clamp(node.intensity ?? 0.5, 0, 1);

  let scale = 1;
  let tx = 0; // cqw
  let ty = 0; // cqh
  let rot = 0; // deg
  let kfBlur = 0;

  // Camera v2 multi-keyframe path takes precedence over preset motion when provided
  const kfSample = sampleCameraKeyframes(node.keyframes, localT, {
    zoom: node.zoomFrom ?? 1,
    x: node.panX ?? 0,
    y: node.panY ?? 0,
    rotate: node.tiltDeg ?? 0,
    blur: node.rackBlurFrom ?? 0,
  });

  if (kfSample) {
    scale = kfSample.zoom;
    tx = kfSample.x;
    ty = kfSample.y;
    rot = kfSample.rotate;
    kfBlur = kfSample.blur;
  } else {
    switch (node.motion) {
      case "push-in": {
        const from = node.zoomFrom ?? 1;
        const to = node.zoomTo ?? 1 + 0.09 * intensity;
        scale = lerp(from, to, u);
        break;
      }
      case "pull-out": {
        const from = node.zoomFrom ?? 1 + 0.09 * intensity;
        const to = node.zoomTo ?? 1;
        scale = lerp(from, to, u);
        break;
      }
      case "pan-left": {
        scale = lerp(node.zoomFrom ?? 1.04, node.zoomTo ?? 1.04, u);
        tx = lerp(2.0 * intensity, -2.0 * intensity, u);
        break;
      }
      case "pan-right": {
        scale = lerp(node.zoomFrom ?? 1.04, node.zoomTo ?? 1.04, u);
        tx = lerp(-2.0 * intensity, 2.0 * intensity, u);
        break;
      }
      case "ken-burns": {
        const from = node.zoomFrom ?? 1.0;
        const to = node.zoomTo ?? 1 + 0.08 * intensity;
        scale = lerp(from, to, u);
        tx = lerp(-1.5 * intensity, 1.5 * intensity, u);
        ty = lerp(1.2 * intensity, -1.2 * intensity, u);
        rot = lerp(-0.6 * intensity, 0.6 * intensity, u);
        break;
      }
      case "tilt-drift": {
        scale = lerp(node.zoomFrom ?? 1.02, node.zoomTo ?? 1.04, u);
        rot = lerp(-1.2 * intensity, 1.2 * intensity, u);
        break;
      }
      case "handheld": {
        scale = lerp(node.zoomFrom ?? 1.02, node.zoomTo ?? 1.04, u);
        tx = Math.sin(localT * 1.65) * 0.75 * intensity;
        ty = Math.cos(localT * 2.15) * 0.65 * intensity;
        rot = Math.sin(localT * 1.1) * 0.5 * intensity;
        break;
      }
      case "whip-zoom": {
        const punch = easeOutExpo(clamp(rawU / 0.25, 0, 1));
        const from = node.zoomFrom ?? 1.38;
        const settle = 1 + 0.04 * intensity;
        const to = node.zoomTo ?? 1 + 0.09 * intensity;
        scale =
          rawU < 0.25
            ? lerp(from, settle, punch)
            : lerp(settle, to, clamp((rawU - 0.25) / 0.75, 0, 1));
        rot = lerp(-1.6 * intensity, 0, punch);
        break;
      }
      case "static":
      default: {
        scale = lerp(node.zoomFrom ?? 1, node.zoomTo ?? 1, u);
        break;
      }
    }

    // Explicit pan/tilt overrides compose cleanly on top of preset
    if (node.panX !== undefined) {
      tx += lerp(0, node.panX, u);
    }
    if (node.panY !== undefined) {
      ty += lerp(0, node.panY, u);
    }
    if (node.tiltDeg !== undefined) {
      rot += lerp(0, node.tiltDeg, u);
    }
  }

  // Optional follow-target or cursor tracking composes cleanly
  let focusBounds: NormalizedBounds | null = null;
  if (node.follow) {
    if (options?.targetBounds || options?.sampleBoundsAtTime) {
      const followV2 = computeDampedFollowState(
        node,
        localT,
        sceneDuration,
        options.targetBounds,
        options.sampleBoundsAtTime
      );
      scale *= followV2.scaleFactor;
      tx += followV2.tx;
      ty += followV2.ty;
      focusBounds = followV2.focusBounds;
    } else if (followGeom) {
      const follow = computeCameraFollowTransform(
        node,
        localT,
        sceneDuration,
        followGeom
      );
      scale *= follow.scaleFactor;
      tx += follow.tx;
      ty += follow.ty;
      focusBounds = rectsToNormalizedBounds(
        followGeom.targetRect,
        followGeom.stageRect
      );
    }
  }

  // Viewport clamping guarantees zero exposed stage edges during keyframe/follow pans
  if (kfSample || node.follow) {
    const clamped = clampCameraViewport(tx, ty, scale);
    tx = clamped.tx;
    ty = clamped.ty;
  }

  // Deterministic impact micro-shake
  const shake = getImpactShake(
    localT,
    node.shakeAt,
    node.shakeIntensity,
    node.shakeDuration
  );
  const shakeActive = shake.x !== 0 || shake.y !== 0 || shake.rotDeg !== 0;
  tx += shake.x;
  ty += shake.y;
  rot += shake.rotDeg;

  // Deterministic rack-focus blur (or keyframe blur)
  let blurPx = kfBlur;
  if (node.rackBlurFrom !== undefined || node.rackBlurTo !== undefined) {
    const rackP = easeOutExpo(clamp(rawU / 0.45, 0, 1));
    blurPx = Math.max(
      blurPx,
      lerp(node.rackBlurFrom ?? 0, node.rackBlurTo ?? 0, rackP)
    );
  }
  const filter = blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : "none";

  return { scale, tx, ty, rot, filter, shakeActive, focusBounds };
}

export const CameraRig: React.FC<CameraRigProps> = ({
  node,
  sceneCursors,
  children,
}) => {
  const { localT, sceneDuration, sceneId, aspect } = useSceneTime();
  const boundsRegistry = useTargetBoundsRegistry();
  const rigRef = useRef<HTMLDivElement>(null);
  const [followGeom, setFollowGeom] = useState<CameraFollowGeometry | null>(null);

  useLayoutEffect(() => {
    if (!node.follow || node.follow === "cursor" || typeof document === "undefined") {
      setFollowGeom((prev) => (prev === null ? prev : null));
      return;
    }
    const rigEl = rigRef.current;
    if (!rigEl) return;
    const sceneEl = rigEl.closest("[data-scene-id]") as HTMLElement | null;
    if (!sceneEl) return;

    const prevTransform = rigEl.style.transform;
    rigEl.style.transform = "none";
    try {
      const targetEl = resolveTarget(sceneEl, node.follow);
      if (!targetEl) {
        setFollowGeom((prev) => (prev === null ? prev : null));
        return;
      }
      const stageRect = rigEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const normalized = rectsToNormalizedBounds(targetRect, stageRect);
      if (normalized) {
        boundsRegistry.registerBounds(node.follow, normalized);
      }
      setFollowGeom((prev) => {
        if (
          prev &&
          Math.abs(prev.stageRect.width - stageRect.width) < 0.5 &&
          Math.abs(prev.stageRect.height - stageRect.height) < 0.5 &&
          Math.abs(prev.targetRect.left - targetRect.left) < 0.5 &&
          Math.abs(prev.targetRect.top - targetRect.top) < 0.5 &&
          Math.abs(prev.targetRect.width - targetRect.width) < 0.5 &&
          Math.abs(prev.targetRect.height - targetRect.height) < 0.5
        ) {
          return prev;
        }
        return {
          stageRect: {
            left: stageRect.left,
            top: stageRect.top,
            width: stageRect.width,
            height: stageRect.height,
          },
          targetRect: {
            left: targetRect.left,
            top: targetRect.top,
            width: targetRect.width,
            height: targetRect.height,
          },
        };
      });
    } finally {
      rigEl.style.transform = prevTransform;
    }
  }, [node.follow, sceneId, aspect, localT, boundsRegistry]);

  const isCursorFollow = node.follow === "cursor";
  const allBounds = boundsRegistry.snapshotBounds();
  const cursorSampleNow = isCursorFollow
    ? sampleActiveCursorBounds(sceneCursors, localT, allBounds) ??
      boundsRegistry.getBounds("cursor") ??
      null
    : null;

  const { scale, tx, ty, rot, filter, shakeActive, focusBounds } =
    computeCameraTransform(node, localT, sceneDuration, followGeom, {
      targetBounds: isCursorFollow
        ? cursorSampleNow
        : node.follow
          ? boundsRegistry.getBounds(node.follow) ?? null
          : null,
      sampleBoundsAtTime: isCursorFollow
        ? (sampleT) => sampleActiveCursorBounds(sceneCursors, sampleT, allBounds)
        : undefined,
    });

  const spotlightStyle = computeSpotlightStyle(
    focusBounds,
    node.spotlightDim ?? 0.55,
    Boolean(node.spotlight && node.follow)
  );

  const rigStyle: CSSProperties = {
    transform: `translate3d(${tx.toFixed(3)}cqw, ${ty.toFixed(3)}cqh, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(3)}deg)`,
    filter,
  };

  return (
    <div
      ref={rigRef}
      className="kx-camera-rig"
      data-camera-motion={node.motion}
      data-camera-follow={node.follow}
      data-camera-keyframes={node.keyframes ? node.keyframes.length : undefined}
      data-camera-spotlight={spotlightStyle ? "true" : undefined}
      data-shake-active={shakeActive ? "true" : "false"}
      style={rigStyle}
    >
      {children}
      {spotlightStyle && (
        <div
          data-camera-spotlight-overlay="true"
          data-audit-ignore="true"
          aria-hidden="true"
          style={spotlightStyle}
        />
      )}
    </div>
  );
};
