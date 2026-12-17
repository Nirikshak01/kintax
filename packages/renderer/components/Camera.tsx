import React from "react";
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
import { useSceneTime } from "./context";

export interface CameraRigProps {
  node: CameraNode;
  children: React.ReactNode;
}

export function computeCameraTransform(
  node: CameraNode,
  localT: number,
  sceneDuration: number
): { scale: number; tx: number; ty: number; rot: number; filter: string; shakeActive: boolean } {
  const safeDur = Math.max(0.1, sceneDuration);
  const rawU = clamp(localT / safeDur, 0, 1);

  const easeFn =
    node.ease === "linear"
      ? linear
      : node.ease === "cubic"
        ? easeOutCubic
        : node.ease === "spring"
          ? easeOutExpo
          : easeInOutQuint;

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
  const { localT, sceneDuration } = useSceneTime();
  const { scale, tx, ty, rot, filter, shakeActive } = computeCameraTransform(
    node,
    localT,
    sceneDuration
  );

  const rigStyle: CSSProperties = {
    transform: `translate3d(${tx.toFixed(3)}cqw, ${ty.toFixed(3)}cqh, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(3)}deg)`,
    filter,
  };

  return (
    <div
      className="kx-camera-rig"
      data-camera-motion={node.motion}
      data-shake-active={shakeActive ? "true" : "false"}
      style={rigStyle}
    >
      {children}
    </div>
  );
};
