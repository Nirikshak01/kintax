import React from "react";
import type { CSSProperties } from "react";
import type { DepthStackNode } from "../../lang/types";
import { clamp, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

export interface DepthStackLayer {
  index: number;
  text: string;
  zPx: number;
  yOffsetCq: number;
  scale: number;
  opacity: number;
  isFocal: boolean;
}

/**
 * Pure deterministic Z-depth layer geometry calculator driven by localT.
 */
export function computeDepthStackLayers(
  node: DepthStackNode,
  localT: number,
  effectiveDelay: number
): DepthStackLayer[] {
  const lines = node.lines.length > 0 ? node.lines : ["KINTAX"];
  const count = Math.max(1, node.copies);
  const elapsed = Math.max(0, localT - effectiveDelay);
  const reveal = easeOutExpo(
    clamp(elapsed / Math.max(0.25, node.duration), 0, 1)
  );
  // Subtle continuous tunnel breath after entrance
  const drift = Math.sin(elapsed * node.speed * 1.35) * 0.5 + 0.5;
  const maxStepZ = 95 * node.depth;

  const layers: DepthStackLayer[] = [];
  for (let i = 0; i < count; i++) {
    const line = lines[i % lines.length];
    // index 0 is deepest in background; count - 1 is frontmost focal layer
    const depthRank = count - 1 - i;
    const normRank = count > 1 ? depthRank / (count - 1) : 0;
    const animatedRank = lerp(normRank * 1.35, normRank, reveal);
    const zPx = -(animatedRank * maxStepZ + normRank * drift * 18 * node.depth);
    const scale = clamp(1 - animatedRank * 0.24, 0.45, 1.05);
    const baseOpacity =
      depthRank === 0 ? 1 : clamp(0.72 - normRank * 0.52, 0.12, 0.8);
    const opacity =
      localT < effectiveDelay
        ? 0
        : Number((baseOpacity * clamp(reveal * 1.35 - normRank * 0.25, 0, 1)).toFixed(4));
    const yOffsetCq = -animatedRank * 5.2 * node.depth;

    layers.push({
      index: i,
      text: line,
      zPx: Number(zPx.toFixed(2)),
      yOffsetCq: Number(yOffsetCq.toFixed(3)),
      scale: Number(scale.toFixed(4)),
      opacity,
      isFocal: depthRank === 0,
    });
  }

  return layers;
}

export const DepthStackView: React.FC<{ node: DepthStackNode }> = ({
  node,
}) => {
  const { localT, parentDelay, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.5)
    )
  );
  const isPortrait = aspect === "9:16";
  const layers = computeDepthStackLayers(node, localT, effectiveDelay);

  const stageStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    maxWidth: "min(84cqw, 100%)",
    margin: "0 auto",
    minHeight: isPortrait ? "18cqh" : "26cqh",
    display: "flex",
    alignItems: "center",
    justifyContent:
      node.align === "left"
        ? "flex-start"
        : node.align === "right"
          ? "flex-end"
          : "center",
    perspective: "900px",
    transformStyle: "preserve-3d",
    ...enterCss,
  };

  const fontSize = isPortrait
    ? "clamp(20px, min(8.6cqw, 6.2cqh), 124px)"
    : "clamp(20px, min(7.2cqw, 11.2cqh), 148px)";

  return (
    <div
      data-component="DepthStack"
      data-layer-count={layers.length}
      style={stageStyle}
    >
      {layers.map((layer) => {
        const textColor =
          layer.isFocal && node.accentLast
            ? "var(--kx-accent)"
            : node.color ?? "var(--kx-ink)";
        const layerStyle: CSSProperties = {
          position: layer.isFocal ? "relative" : "absolute",
          left: layer.isFocal ? undefined : 0,
          right: layer.isFocal ? undefined : 0,
          textAlign: node.align,
          fontFamily: "var(--kx-font-display)",
          fontWeight: 900,
          fontSize,
          lineHeight: 0.96,
          letterSpacing: "-0.03em",
          color: layer.isFocal ? textColor : "transparent",
          WebkitTextFillColor: layer.isFocal ? textColor : "transparent",
          WebkitTextStroke: layer.isFocal
            ? undefined
            : `max(1px, 0.14cqmin) ${node.color ?? "var(--kx-ink)"}`,
          opacity: layer.opacity,
          transform: `translate3d(0, ${layer.yOffsetCq}cqh, ${layer.zPx}px) scale(${layer.scale})`,
          transformOrigin: "center center",
          whiteSpace: "nowrap",
          pointerEvents: "none",
          zIndex: layer.index + 1,
        };

        return (
          <div
            key={layer.index}
            aria-hidden={layer.isFocal ? undefined : "true"}
            data-depth-layer={layer.index}
            data-focal={layer.isFocal ? "true" : undefined}
            style={layerStyle}
          >
            {layer.text}
          </div>
        );
      })}
    </div>
  );
};
