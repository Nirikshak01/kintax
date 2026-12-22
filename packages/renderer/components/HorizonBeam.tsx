import React from "react";
import type { HorizonBeamNode } from "../../lang/types";
import { clamp, easeOutExpo } from "../core/physics";
import { useSceneTime } from "./context";

export const HorizonBeamView: React.FC<{ node: HorizonBeamNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens } = useSceneTime();
  const glowScale = themeTokens.glow ?? 1;
  const elapsed = Math.max(0, localT - (parentDelay + node.delay));
  const expand = easeOutExpo(clamp(elapsed / Math.max(0.15, node.duration), 0, 1));
  const isVertical = node.orientation === "vertical";
  const colors =
    node.colors.length >= 2
      ? node.colors
      : ["var(--kx-accent)", "var(--kx-secondary)", "var(--kx-accent)"];
  const bloom = clamp(node.bloom ?? 0.52, 0, 1) * glowScale;
  const sweepShift = Number((((elapsed * node.sweepSpeed * 38) % 100) + 100) % 100);
  const gradAngle = isVertical ? "180deg" : "90deg";
  const gradient = `linear-gradient(${gradAngle}, transparent 0%, ${colors.join(", ")}, transparent 100%)`;

  return (
    <div
      data-component="HorizonBeam"
      data-orientation={node.orientation}
      data-audit-ignore="true"
      aria-hidden="true"
      style={{
        position: "relative",
        width: isVertical ? "clamp(12px, 3cqw, 36px)" : "100%",
        height: isVertical ? "100%" : "clamp(12px, 3cqh, 36px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      {/* Soft ambient optical wash scaled by brand glow */}
      {bloom > 0 && (
        <div
          style={{
            position: "absolute",
            width: isVertical ? `${(16 + bloom * 26).toFixed(1)}px` : `${(expand * 100).toFixed(2)}%`,
            height: isVertical ? `${(expand * 100).toFixed(2)}%` : `${(14 + bloom * 24).toFixed(1)}px`,
            background: gradient,
            backgroundSize: isVertical ? "100% 200%" : "200% 100%",
            backgroundPosition: isVertical ? `50% ${sweepShift}%` : `${sweepShift}% 50%`,
            filter: "blur(20px)",
            opacity: Number((bloom * 0.36 * expand).toFixed(3)),
            borderRadius: "var(--kx-radius-pill)",
          }}
        />
      )}
      {/* Clean hairline beam core */}
      <div
        style={{
          position: "relative",
          width: isVertical ? "clamp(1.5px, 0.22cqmin, 3px)" : `${(expand * 100).toFixed(2)}%`,
          height: isVertical ? `${(expand * 100).toFixed(2)}%` : "clamp(1.5px, 0.22cqmin, 3px)",
          background: `linear-gradient(${gradAngle}, transparent 0%, ${colors[0]} 22%, ${colors[Math.floor(colors.length / 2)]} 50%, ${colors[colors.length - 1]} 78%, transparent 100%)`,
          boxShadow:
            glowScale > 0
              ? `0 0 ${Math.round(10 * glowScale)}px color-mix(in srgb, ${colors[0]} ${Math.round(40 * glowScale)}%, transparent)`
              : "none",
          borderRadius: "var(--kx-radius-pill)",
          opacity: Number((expand * (glowScale > 0 ? 0.9 : 0.65)).toFixed(3)),
        }}
      />
    </div>
  );
};
