import React from "react";
import type { TiltStage3DNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

/**
 * Pure f(t) 3D perspective stage angle computation.
 */
export function computeTiltStageAngles(
  rotateX: number,
  rotateY: number,
  rotateZ: number,
  animateTilt: boolean,
  elapsed: number
): { rx: number; ry: number; rz: number } {
  if (!animateTilt) {
    return {
      rx: Number(rotateX.toFixed(2)),
      ry: Number(rotateY.toFixed(2)),
      rz: Number(rotateZ.toFixed(2)),
    };
  }
  return {
    rx: Number((rotateX + Math.sin(elapsed * 0.85) * 3.2).toFixed(2)),
    ry: Number((rotateY + Math.cos(elapsed * 0.65) * 4.5).toFixed(2)),
    rz: Number((rotateZ + Math.sin(elapsed * 0.45) * 0.8).toFixed(2)),
  };
}

export const TiltStage3DView: React.FC<{ node: TiltStage3DNode }> = ({
  node,
}) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);
  const angles = computeTiltStageAngles(
    node.rotateX ?? 14,
    node.rotateY ?? -14,
    node.rotateZ ?? 0,
    node.animateTilt ?? true,
    elapsed
  );
  const perspective = Math.max(400, node.perspective ?? 1200);

  return (
    <div
      data-component="TiltStage3D"
      data-rotate-x={angles.rx}
      data-rotate-y={angles.ry}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        perspective: `${perspective}px`,
        padding: "clamp(10px, 2.2cqmin, 28px)",
        boxSizing: "border-box",
        ...enterCss,
      }}
    >
      {/* Grounded soft floor shadow */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          bottom: "2%",
          left: "14%",
          right: "14%",
          height: "16%",
          borderRadius: "999px",
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0) 72%)",
          filter: "blur(14px)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      <div
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: "100%",
          transformStyle: "preserve-3d",
          transform: `rotateX(${angles.rx}deg) rotateY(${angles.ry}deg) rotateZ(${angles.rz}deg)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "clamp(10px, 1.8cqmin, 20px)",
        }}
      >
        <ComponentListRenderer nodes={node.children} />
      </div>
    </div>
  );
};
