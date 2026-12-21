import React from "react";
import type { ParallaxLayerNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

/**
 * Pure f(t) camera-linked depth offset for ParallaxLayer containers.
 */
export function computeParallaxOffset(
  depth: number,
  strength: number,
  localT: number,
  sceneDuration = 4
): { xPct: number; yPct: number; scale: number } {
  const d = clamp(depth, -1, 1);
  const s = clamp(strength, 0, 3);
  const safeDur = Math.max(0.5, sceneDuration);
  const norm = clamp(localT / safeDur, 0, 1);

  const driftX = (norm - 0.5) * 4.2 + Math.sin(localT * 0.9) * 0.9;
  const driftY = Math.cos(localT * 0.7) * 0.8;

  const xPct = Number((driftX * d * s).toFixed(3));
  const yPct = Number((driftY * d * s).toFixed(3));
  const scale = Number((1 + Math.max(0, d) * 0.045 * s).toFixed(4));
  return { xPct, yPct, scale };
}

export const ParallaxLayerView: React.FC<{ node: ParallaxLayerNode }> = ({
  node,
}) => {
  const { localT, parentDelay, sceneDuration, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const offset = computeParallaxOffset(
    node.depth ?? 0.35,
    node.strength ?? 1,
    Math.max(0, localT - effectiveDelay),
    sceneDuration
  );

  return (
    <div
      data-component="ParallaxLayer"
      data-depth={node.depth}
      data-parallax-x={offset.xPct}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "clamp(10px, 1.8cqmin, 20px)",
        ...enterCss,
        transform: [
          enterCss.transform,
          `translate3d(${offset.xPct}%, ${offset.yPct}%, 0) scale(${offset.scale})`,
        ]
          .filter(Boolean)
          .join(" "),
        transformOrigin: "center center",
      }}
    >
      <ComponentListRenderer nodes={node.children} />
    </div>
  );
};
