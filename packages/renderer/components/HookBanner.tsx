import React from "react";
import type { HookBannerNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const HookBannerView: React.FC<{ node: HookBannerNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const emphasis = node.emphasis ?? "urgent";
  const accent =
    emphasis === "urgent"
      ? "#EF4444"
      : emphasis === "neon"
        ? "#00F5FF"
        : themeTokens.colors.accent;
  const bg =
    emphasis === "urgent"
      ? "rgba(239, 68, 68, 0.14)"
      : emphasis === "neon"
        ? "rgba(0, 245, 255, 0.12)"
        : themeTokens.colors.surface;

  return (
    <div
      data-component="HookBanner"
      data-emphasis={emphasis}
      style={{
        width: "100%",
        maxWidth: "min(90cqw, 920px)",
        margin: "0 auto",
        padding: "clamp(12px, 2.2cqmin, 24px) clamp(16px, 2.8cqmin, 32px)",
        borderRadius: "clamp(12px, 2cqmin, 20px)",
        backgroundColor: bg,
        borderWidth: emphasis === "neon" ? "1.5px" : "1px",
        borderStyle: "solid",
        borderColor: `${accent}88`,
        boxShadow:
          emphasis === "neon"
            ? `0 0 32px ${accent}44`
            : "0 14px 36px rgba(0, 0, 0, 0.22)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: "clamp(4px, 0.8cqmin, 10px)",
        ...enterCss,
      }}
    >
      {node.badge && (
        <span
          style={{
            padding: "3px 10px",
            borderRadius: "999px",
            backgroundColor: accent,
            color: emphasis === "neon" ? "#05070B" : "#FFFFFF",
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(9px, 1.2cqmin, 12px)",
            fontWeight: 800,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
          }}
        >
          {node.badge}
        </span>
      )}
      <div
        style={{
          fontFamily: themeTokens.fonts.display,
          fontSize: "clamp(20px, 4.1cqmin, 48px)",
          fontWeight: 900,
          lineHeight: 1.06,
          letterSpacing: "-0.03em",
          color: themeTokens.colors.ink,
        }}
      >
        {node.text}
      </div>
      {node.subtext && (
        <div
          style={{
            fontFamily: themeTokens.fonts.body,
            fontSize: "clamp(12px, 1.7cqmin, 18px)",
            color: themeTokens.colors.muted,
          }}
        >
          {node.subtext}
        </div>
      )}
    </div>
  );
};
