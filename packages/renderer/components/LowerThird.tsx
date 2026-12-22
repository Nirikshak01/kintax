import React from "react";
import type { LowerThirdNode } from "../../lang/types";
import { clamp, easeOutExpo, enterStyleToCss, getEnterStyle, lerp, resolveMotionPreset } from "../core/physics";
import { useSceneTime } from "./context";

export const LowerThirdView: React.FC<{ node: LowerThirdNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid, motionPreset } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration, 120, motionPreset)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);
  const durScale = resolveMotionPreset(motionPreset)?.durationScale ?? 1;
  const slideP = easeOutExpo(clamp(elapsed / (0.48 * durScale), 0, 1));
  const style = node.ltStyle ?? "broadcast";
  const accent = node.accentColor ?? themeTokens.colors.accent;
  const isRight = node.align === "right";

  const bg =
    style === "glass"
      ? "color-mix(in srgb, var(--kx-surface) 72%, transparent)"
      : style === "minimal"
        ? "transparent"
        : style === "editorial"
          ? "var(--kx-bg)"
          : "color-mix(in srgb, var(--kx-surface) 95%, transparent)";

  return (
    <div
      data-component="LowerThird"
      data-style={style}
      style={{
        display: "flex",
        justifyContent: isRight ? "flex-end" : "flex-start",
        width: "100%",
        ...enterCss,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          flexDirection: isRight ? "row-reverse" : "row",
          alignItems: "stretch",
          maxWidth: "min(86cqw, 720px)",
          gap: "clamp(10px, 1.5cqmin, 16px)",
          padding:
            style === "minimal"
              ? "4px 0"
              : "clamp(10px, 1.6cqmin, 16px) clamp(14px, 2.2cqmin, 24px)",
          backgroundColor: bg,
          border:
            style === "minimal" ? "none" : "1px solid var(--kx-surface-border)",
          backdropFilter: style === "glass" ? "blur(16px)" : undefined,
          WebkitBackdropFilter: style === "glass" ? "blur(16px)" : undefined,
          borderRadius: style === "editorial" ? "0px" : "var(--kx-radius, clamp(8px, 1.3cqmin, 14px))",
          boxShadow:
            style === "minimal"
              ? "none"
              : "0 16px 38px rgba(0, 0, 0, 0.16)",
          transform: `translate3d(${((isRight ? 1 : -1) * lerp(28, 0, slideP)).toFixed(1)}px, 0, 0)`,
          opacity: slideP,
          textAlign: isRight ? "right" : "left",
        }}
      >
        {/* Animated accent spine */}
        <div
          style={{
            width: style === "editorial" ? "2px" : "4px",
            borderRadius: "999px",
            backgroundColor: accent,
            transform: `scaleY(${slideP.toFixed(3)})`,
            transformOrigin: "bottom center",
            flexShrink: 0,
          }}
        />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div
            style={{
              fontFamily: themeTokens.fonts.display,
              fontSize: "clamp(16px, 2.5cqmin, 28px)",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              color: themeTokens.colors.ink,
            }}
          >
            {node.name}
          </div>
          {node.role && (
            <div
              style={{
                marginTop: "3px",
                fontFamily: themeTokens.fonts.mono,
                fontSize: "clamp(10px, 1.35cqmin, 14px)",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: themeTokens.colors.muted,
              }}
            >
              {node.role}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
