import React from "react";
import type { StaggeredGridMaskNode } from "../../lang/types";
import { clamp, deterministicUnit, easeOutExpo, enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

/**
 * Pure f(t) tile order delay calculator for StaggeredGridMask.
 */
export function computeGridMaskTileOrder(
  row: number,
  col: number,
  rows: number,
  cols: number,
  pattern: StaggeredGridMaskNode["pattern"],
  seed = 1
): number {
  switch (pattern) {
    case "rows":
      return row / Math.max(1, rows);
    case "spiral": {
      const cr = (rows - 1) / 2;
      const cc = (cols - 1) / 2;
      const dist = Math.hypot(row - cr, col - cc);
      const maxDist = Math.hypot(cr, cc) || 1;
      return clamp(dist / maxDist, 0, 1);
    }
    case "random-det":
      return deterministicUnit(row * cols + col + seed * 31);
    case "diagonal":
    default:
      return (row + col) / Math.max(1, rows + cols - 2);
  }
}

export const StaggeredGridMaskView: React.FC<{ node: StaggeredGridMaskNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const cols = Math.max(2, Math.min(10, Math.round(node.cols ?? 6)));
  const rows = Math.max(2, Math.min(8, Math.round(node.rows ?? 4)));
  const pattern = node.pattern ?? "diagonal";
  const revealDur = Math.max(0.25, node.duration || 0.9);
  const coverBg = themeTokens.colors.bg;

  return (
    <div
      data-component="StaggeredGridMask"
      data-pattern={pattern}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: "clamp(10px, 1.8cqmin, 20px)",
        ...enterCss,
      }}
    >
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "clamp(10px, 1.8cqmin, 20px)",
        }}
      >
        <ComponentListRenderer nodes={node.children} />
      </div>

      {/* Deterministic NxM matrix reveal mask tiles */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 2,
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
          pointerEvents: "none",
        }}
      >
        {Array.from({ length: rows * cols }).map((_, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const order = computeGridMaskTileOrder(r, c, rows, cols, pattern);
          const tileStart = order * revealDur * 0.6;
          const p = easeOutExpo(clamp((elapsed - tileStart) / (revealDur * 0.45), 0, 1));
          const scale = Number((1 - p).toFixed(3));
          if (p >= 0.999) {
            return <div key={`${node.id}-tile-${idx}`} />;
          }
          return (
            <div
              key={`${node.id}-tile-${idx}`}
              style={{
                backgroundColor: coverBg,
                transform: `scale(${scale})`,
                opacity: Number((1 - p * 0.25).toFixed(3)),
                transformOrigin: "center center",
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
