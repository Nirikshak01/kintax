import React, { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { CameraNode } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  getImpactShake,
  lerp,
  linear,
} from "../core/physics";
import type { RectLike } from "./CursorClick";
import { useSceneTime } from "./context";

export interface CameraRigProps {
  node: CameraNode;
  children: React.ReactNode;
}

export interface CameraFollowGeometry {
  targetRect: RectLike;
  stageRect: RectLike;
}

function getEaseFn(ease: CameraNode["ease"] | undefined) {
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
  const { targetRect, stageRect } = geom;
  if (
    !Number.isFinite(stageRect.width) ||
    !Number.isFinite(stageRect.height) ||
    stageRect.width <= 0 ||
    stageRect.height <= 0
  ) {
    return { scaleFactor: 1, tx: 0, ty: 0 };
  }

  const followFrom = Math.max(0, node.followFrom ?? 0);
  const followDuration = Math.max(
    0.05,
    node.followDuration ?? Math.max(0.25, sceneDuration - followFrom)
  );
  const rawFollowU = clamp((localT - followFrom) / followDuration, 0, 1);
  const followEaseFn = getEaseFn(node.followEasing ?? node.ease);
  const followU = followEaseFn(rawFollowU);

  const targetZoom = Math.max(1, node.followZoom ?? 1.35);
  const scaleFactor = lerp(1, targetZoom, followU);

  const stageCenterX = stageRect.left + stageRect.width * 0.5;
  const stageCenterY = stageRect.top + stageRect.height * 0.5;
  const targetCenterX = targetRect.left + targetRect.width * 0.5;
  const targetCenterY = targetRect.top + targetRect.height * 0.5;

  const dxPct = ((targetCenterX - stageCenterX) / stageRect.width) * 100;
  const dyPct = ((targetCenterY - stageCenterY) / stageRect.height) * 100;

  const maxPan = Math.max(0, 50 * (targetZoom - 1));
  const targetTx = clamp(-targetZoom * dxPct, -maxPan, maxPan);
  const targetTy = clamp(-targetZoom * dyPct, -maxPan, maxPan);

  return {
    scaleFactor: Number(scaleFactor.toFixed(4)),
    tx: Number(lerp(0, targetTx, followU).toFixed(3)),
    ty: Number(lerp(0, targetTy, followU).toFixed(3)),
  };
}

export function computeCameraTransform(
  node: CameraNode,
  localT: number,
  sceneDuration: number,
  followGeom?: CameraFollowGeometry | null
): { scale: number; tx: number; ty: number; rot: number; filter: string; shakeActive: boolean } {
  const safeDur = Math.max(0.1, sceneDuration);
  const rawU = clamp(localT / safeDur, 0, 1);

  const easeFn = getEaseFn(node.ease);

  const u = easeFn(rawU);
  const intensity = clamp(node.intensity ?? 0.5, 0, 1);

  let scale = 1;
  let tx = 0; // cqw
  let ty = 0; // cqh
  let rot = 0; // deg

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

  // Optional follow-target tracking composes cleanly on top of preset
  const follow = computeCameraFollowTransform(node, localT, sceneDuration, followGeom);
  scale *= follow.scaleFactor;
  tx += follow.tx;
  ty += follow.ty;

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

  // Deterministic rack-focus blur effect over the opening 45% of scene
  let filter = "none";
  if (node.rackBlurFrom !== undefined || node.rackBlurTo !== undefined) {
    const rackP = easeOutExpo(clamp(rawU / 0.45, 0, 1));
    const blurPx = lerp(node.rackBlurFrom ?? 0, node.rackBlurTo ?? 0, rackP);
    if (blurPx > 0.05) {
      filter = `blur(${blurPx.toFixed(2)}px)`;
    }
  }

  return { scale, tx, ty, rot, filter, shakeActive };
}

export const CameraRig: React.FC<CameraRigProps> = ({ node, children }) => {
  const { localT, sceneDuration, sceneId, aspect } = useSceneTime();
  const rigRef = useRef<HTMLDivElement>(null);
  const [followGeom, setFollowGeom] = useState<CameraFollowGeometry | null>(null);

  useLayoutEffect(() => {
    if (!node.follow || typeof document === "undefined") {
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
      const safeId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(node.follow)
          : node.follow.replace(/"/g, '\\"');
      const targetEl = sceneEl.querySelector(
        `[data-kintax-id="${safeId}"]`
      ) as HTMLElement | null;
      if (!targetEl) {
        setFollowGeom((prev) => (prev === null ? prev : null));
        return;
      }
      const stageRect = rigEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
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
  }, [node.follow, sceneId, aspect, localT]);

  const { scale, tx, ty, rot, filter, shakeActive } = computeCameraTransform(
    node,
    localT,
    sceneDuration,
    followGeom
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
      data-shake-active={shakeActive ? "true" : "false"}
      style={rigStyle}
    >
      {children}
    </div>
  );
};
