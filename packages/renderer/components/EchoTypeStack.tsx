import React from "react";
import type { EchoTypeStackNode } from "../../lang/types";
import { clamp, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) echo clone displacement and opacity state.
 */
export function computeEchoLayerState(
  layerIdx: number,
  totalCopies: number,
  elapsed: number,
  offsetY: number,
  stagger: number
): { yPx: number; opacity: number; progress: number } {
  const safeTotal = Math.max(1, totalCopies);
  const p = easeOutExpo(clamp((elapsed - layerIdx * stagger) / 0.55, 0, 1));
  const wave = Math.sin(elapsed * 2.1 - layerIdx * 0.45) * 4;
  const yPx = Number(((layerIdx - (safeTotal - 1) / 2) * offsetY * p + wave).toFixed(2));
  const isCenter = layerIdx === 0;
  const opacity = Number(
    (p * (isCenter ? 1 : lerp(0.86, 0.2, layerIdx / safeTotal))).toFixed(3)
  );
  return { yPx, opacity, progress: Number(p.toFixed(4)) };
}

export const EchoTypeStackView: React.FC<{ node: EchoTypeStackNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const copies = Math.max(2, Math.min(9, Math.round(node.copies ?? 5)));
  const offsetY = node.offsetY ?? 22;
  const stagger = Math.max(0, node.stagger ?? 0.08);
  const outlineAlt = node.outlineAlternating ?? true;
  const palette =
    node.gradientColors && node.gradientColors.length > 0
      ? node.gradientColors
      : [themeTokens.colors.ink, themeTokens.colors.accent, themeTokens.colors.secondary];

  const layers = Array.from({ length: copies }, (_, i) => i).reverse();

  return (
    <div
      data-component="EchoTypeStack"
      data-copies={copies}
      style={{
        position: "relative",
        width: "100%",
        height: `clamp(140px, ${Math.min(58, 18 + copies * 6.5)}cqmin, 460px)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        ...enterCss,
      }}
    >
      {layers.map((idx) => {
        const state = computeEchoLayerState(idx, copies, elapsed, offsetY, stagger);
        const color = palette[idx % palette.length];
        const isOutlined = outlineAlt && idx % 2 === 1;

        return (
          <div
            key={`${node.id}-echo-${idx}`}
            style={{
              position: "absolute",
              fontFamily: themeTokens.fonts.display,
              fontSize: "clamp(32px, 8.6cqmin, 108px)",
              fontWeight: 900,
              lineHeight: 0.94,
              letterSpacing: "-0.045em",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
              color: isOutlined ? "transparent" : color,
              WebkitTextStroke: isOutlined ? `2px ${color}` : undefined,
              opacity: state.opacity,
              transform: `translate3d(0, ${state.yPx}px, 0)`,
              zIndex: copies - idx,
              userSelect: "none",
            }}
          >
            {node.text}
          </div>
        );
      })}
    </div>
  );
};
