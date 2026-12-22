import React from "react";
import type { GlassCardNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

export const GlassCardView: React.FC<{ node: GlassCardNode }> = ({ node }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const blur = clamp(node.blur ?? 20, 0, 48);
  const borderOp = clamp(node.borderOpacity ?? 0.2, 0, 0.8);
  const angle = Number((((node.specularAngle ?? 135) + localT * 18) % 360).toFixed(2));
  const tint = node.tint ?? "var(--kx-surface)";

  return (
    <div
      data-component="GlassCard"
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "100%",
        borderRadius: "var(--kx-radius-card)",
        backgroundColor: tint,
        backgroundImage: `linear-gradient(${angle}deg, color-mix(in srgb, var(--kx-ink) ${Math.round(borderOp * 32)}%, transparent) 0%, transparent 48%, color-mix(in srgb, var(--kx-accent) ${Math.round(borderOp * 18)}%, transparent) 100%)`,
        backdropFilter: `blur(${blur}px) saturate(145%)`,
        WebkitBackdropFilter: `blur(${blur}px) saturate(145%)`,
        border: "1px solid var(--kx-surface-border)",
        boxShadow: "var(--kx-shadow-elevated)",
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
              "radial-gradient(color-mix(in srgb, var(--kx-ink) 45%, transparent) 0.75px, transparent 0.75px)",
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
