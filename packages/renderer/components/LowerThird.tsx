import React from "react";
import type { LowerThirdNode } from "../../lang/types";
import { clamp, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

export const LowerThirdView: React.FC<{ node: LowerThirdNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);
  const slideP = easeOutExpo(clamp(elapsed / 0.48, 0, 1));
  const style = node.ltStyle ?? "broadcast";
  const accent = node.accentColor ?? themeTokens.colors.accent;
  const isRight = node.align === "right";

  const bg =
    style === "glass"
      ? themeTokens.isDark
        ? "rgba(15, 23, 42, 0.65)"
        : "rgba(255, 255, 255, 0.72)"
      : style === "minimal"
        ? "transparent"
        : style === "editorial"
          ? themeTokens.isDark
            ? "#0B0E14"
            : "#FAF9F6"
          : themeTokens.isDark
            ? "rgba(15, 17, 23, 0.94)"
            : "rgba(255, 255, 255, 0.96)";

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
          gap: "clamp(10px, 1.5cqmin, 16px)",
          padding:
            style === "minimal"
              ? "4px 0"
              : "clamp(10px, 1.6cqmin, 16px) clamp(14px, 2.2cqmin, 24px)",
          backgroundColor: bg,
          backdropFilter: style === "glass" ? "blur(16px)" : undefined,
          WebkitBackdropFilter: style === "glass" ? "blur(16px)" : undefined,
          borderRadius: style === "editorial" ? "0px" : "clamp(8px, 1.3cqmin, 14px)",
          boxShadow:
            style === "minimal"
              ? "none"
              : "0 16px 38px rgba(0, 0, 0, 0.28)",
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
