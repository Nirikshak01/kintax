import React from "react";
import type { SwissGridFrameNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

export const SwissGridFrameView: React.FC<{ node: SwissGridFrameNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const cols = Math.max(1, Math.min(8, Math.round(node.columns ?? 4)));
  const rows = Math.max(1, Math.min(6, Math.round(node.rows ?? 3)));
  const hairlineOp = clamp(node.hairlineOpacity ?? 0.2, 0.04, 0.8);
  const lineColor = themeTokens.isDark
    ? `rgba(255, 255, 255, ${hairlineOp})`
    : `rgba(15, 23, 42, ${hairlineOp})`;
  const cornerMeta = node.cornerMeta ?? ["INDEX 01", "GRID", "2026", "KINTAX"];

  return (
    <div
      data-component="SwissGridFrame"
      data-cols={cols}
      data-rows={rows}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "100%",
        padding: "clamp(16px, 2.8cqmin, 36px)",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: lineColor,
        boxSizing: "border-box",
        ...enterCss,
      }}
    >
      {/* Hairline structural grid overlay */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
          pointerEvents: "none",
          zIndex: 0,
        }}
      >
        {Array.from({ length: cols * rows }).map((_, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          return (
            <div
              key={`${node.id}-cell-${idx}`}
              style={{
                borderRightWidth: c < cols - 1 ? "1px" : "0px",
                borderRightStyle: "solid",
                borderRightColor: lineColor,
                borderBottomWidth: r < rows - 1 ? "1px" : "0px",
                borderBottomStyle: "solid",
                borderBottomColor: lineColor,
                padding: "4px 6px",
              }}
            >
              {node.indexLabels && (
                <span
                  style={{
                    fontFamily: themeTokens.fonts.mono,
                    fontSize: "clamp(8px, 1cqmin, 10px)",
                    letterSpacing: "0.08em",
                    color: themeTokens.colors.muted,
                    opacity: 0.72,
                  }}
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Corner editorial metadata */}
      {cornerMeta[0] && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "-10px",
            left: "12px",
            padding: "0 6px",
            backgroundColor: themeTokens.colors.bg,
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(8px, 1.05cqmin, 11px)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: themeTokens.colors.muted,
            zIndex: 2,
          }}
        >
          {cornerMeta[0]}
        </span>
      )}
      {cornerMeta[1] && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "-10px",
            right: "12px",
            padding: "0 6px",
            backgroundColor: themeTokens.colors.bg,
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(8px, 1.05cqmin, 11px)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: themeTokens.colors.muted,
            zIndex: 2,
          }}
        >
          {cornerMeta[1]}
        </span>
      )}
      {cornerMeta[2] && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            bottom: "-10px",
            left: "12px",
            padding: "0 6px",
            backgroundColor: themeTokens.colors.bg,
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(8px, 1.05cqmin, 11px)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: themeTokens.colors.muted,
            zIndex: 2,
          }}
        >
          {cornerMeta[2]}
        </span>
      )}
      {cornerMeta[3] && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            bottom: "-10px",
            right: "12px",
            padding: "0 6px",
            backgroundColor: themeTokens.colors.bg,
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(8px, 1.05cqmin, 11px)",
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: themeTokens.colors.muted,
            zIndex: 2,
          }}
        >
          {cornerMeta[3]}
        </span>
      )}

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
    </div>
  );
};
