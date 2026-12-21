import React from "react";
import type { GlassCardNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

export const GlassCardView: React.FC<{ node: GlassCardNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const blur = clamp(node.blur ?? 20, 0, 48);
  const borderOp = clamp(node.borderOpacity ?? 0.2, 0, 0.8);
  const angle = Number((((node.specularAngle ?? 135) + localT * 18) % 360).toFixed(2));
  const tint =
    node.tint ??
    (themeTokens.isDark ? "rgba(18, 22, 34, 0.48)" : "rgba(255, 255, 255, 0.52)");

  return (
    <div
      data-component="GlassCard"
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "100%",
        borderRadius: "clamp(16px, 2.6cqmin, 30px)",
        backgroundColor: tint,
        backgroundImage: `linear-gradient(${angle}deg, rgba(255,255,255,${(borderOp * 0.85).toFixed(3)}) 0%, rgba(255,255,255,0.02) 48%, rgba(255,255,255,${(borderOp * 0.45).toFixed(3)}) 100%)`,
        backdropFilter: `blur(${blur}px) saturate(160%)`,
        WebkitBackdropFilter: `blur(${blur}px) saturate(160%)`,
        border: `1px solid rgba(255, 255, 255, ${borderOp.toFixed(3)})`,
        boxShadow: themeTokens.isDark
          ? "inset 0 1px 0 rgba(255,255,255,0.32), 0 24px 60px rgba(0,0,0,0.44)"
          : "inset 0 1px 0 rgba(255,255,255,0.88), 0 20px 48px rgba(15,23,42,0.12)",
        padding: "clamp(16px, 2.8cqmin, 36px)",
        display: "flex",
        flexDirection: "column",
        gap: "clamp(10px, 1.8cqmin, 20px)",
        overflow: "hidden",
        ...enterCss,
      }}
    >
      {node.noiseOpacity > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            opacity: clamp(node.noiseOpacity, 0, 0.3),
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.5) 0.75px, transparent 0.75px)",
            backgroundSize: "6px 6px",
            pointerEvents: "none",
          }}
        />
      )}
      <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: "inherit" }}>
        <ComponentListRenderer nodes={node.children} />
      </div>
    </div>
  );
};
