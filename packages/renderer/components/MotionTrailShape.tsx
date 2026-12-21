import React from "react";
import type { MotionTrailShapeNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) path sampler for MotionTrailShape elements and comet tails.
 */
export function sampleMotionTrailPoint(
  path: MotionTrailShapeNode["path"],
  u: number
): { x: number; y: number } {
  const angle = u * Math.PI * 2;
  switch (path) {
    case "orbit":
      return {
        x: 500 + Math.cos(angle) * 280,
        y: 160 + Math.sin(angle) * 105,
      };
    case "wave": {
      const wrapU = ((u % 1) + 1) % 1;
      return {
        x: 80 + wrapU * 840,
        y: 160 + Math.sin(wrapU * Math.PI * 4) * 85,
      };
    }
    case "bounce": {
      const wrapU = ((u % 1) + 1) % 1;
      return {
        x: 110 + wrapU * 780,
        y: 250 - Math.abs(Math.sin(wrapU * Math.PI * 3)) * 175,
      };
    }
    case "arc":
    default: {
      const t = (Math.sin(angle) + 1) / 2;
      const x = 140 + t * 720;
      const y = 240 - Math.sin(t * Math.PI) * 175;
      return { x, y };
    }
  }
}

export const MotionTrailShapeView: React.FC<{ node: MotionTrailShapeNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const shape = node.shape ?? "pill";
  const path = node.path ?? "arc";
  const color = node.color ?? themeTokens.colors.accent;
  const count = Math.max(1, Math.min(8, Math.round(node.count ?? 3)));
  const blurLength = Math.max(3, Math.min(12, Math.round(node.blurLength ?? 8)));
  const filterId = `kintax-trail-blur-${node.id}`;

  return (
    <div
      data-component="MotionTrailShape"
      data-shape={shape}
      data-path={path}
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        ...enterCss,
      }}
    >
      <svg
        viewBox="0 0 1000 320"
        style={{ width: "100%", height: "auto", maxHeight: "36cqh", overflow: "visible" }}
        aria-hidden="true"
      >
        <defs>
          <filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {Array.from({ length: count }).map((_, sIdx) => {
          const baseU = elapsed * 0.42 + sIdx / count;
          const head = sampleMotionTrailPoint(path, baseU);
          const trailSteps = Array.from({ length: blurLength }, (__, k) => k + 1).reverse();

          const renderGlyph = (x: number, y: number, opacity: number, scale: number, useBlur: boolean, key: string) => {
            const rx = shape === "circle" ? 18 * scale : shape === "capsule" ? 34 * scale : 28 * scale;
            const ry = shape === "circle" ? 18 * scale : shape === "capsule" ? 12 * scale : 14 * scale;
            return (
              <rect
                key={key}
                x={x - rx}
                y={y - ry}
                width={rx * 2}
                height={ry * 2}
                rx={ry}
                ry={ry}
                fill={color}
                opacity={opacity}
                filter={useBlur ? `url(#${filterId})` : undefined}
              />
            );
          };

          return (
            <g key={`${node.id}-shape-${sIdx}`}>
              {trailSteps.map((k) => {
                const pt = sampleMotionTrailPoint(path, baseU - k * 0.018);
                const frac = 1 - k / (blurLength + 1);
                return renderGlyph(
                  pt.x,
                  pt.y,
                  Number((frac * 0.34).toFixed(3)),
                  Number((0.72 + frac * 0.25).toFixed(3)),
                  k >= 2,
                  `${node.id}-t-${sIdx}-${k}`
                );
              })}
              {renderGlyph(head.x, head.y, 1, 1, false, `${node.id}-h-${sIdx}`)}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
