import React from "react";
import type { HookBannerNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const HookBannerView: React.FC<{ node: HookBannerNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid, motionPreset } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration, 120, motionPreset)
  );
  const emphasis = node.emphasis ?? "urgent";
  const glow = themeTokens.glow ?? 1;
  const accent =
    emphasis === "urgent"
      ? themeTokens.colors.accent
      : emphasis === "neon"
        ? themeTokens.colors.highlight
        : themeTokens.colors.accent;
  const bg =
    emphasis === "urgent"
      ? "color-mix(in srgb, var(--kx-accent) 12%, var(--kx-surface))"
      : emphasis === "neon"
        ? "color-mix(in srgb, var(--kx-highlight) 12%, var(--kx-surface))"
        : themeTokens.colors.surface;

  return (
    <div
      data-component="HookBanner"
      data-emphasis={emphasis}
      style={{
        width: "100%",
        maxWidth: "min(90cqw, 920px)",
        margin: "0 auto",
        padding: "clamp(14px, 2.4cqmin, 28px) clamp(18px, 3.2cqmin, 36px)",
        borderRadius: "var(--kx-radius, clamp(12px, 2cqmin, 20px))",
        backgroundColor: bg,
        borderWidth: emphasis === "neon" ? "1.5px" : "1px",
        borderStyle: "solid",
        borderColor:
          emphasis === "neon"
            ? "color-mix(in srgb, var(--kx-highlight) 58%, transparent)"
            : "color-mix(in srgb, var(--kx-accent) 48%, var(--kx-surface-border))",
        boxShadow:
          emphasis === "neon" && glow > 0
            ? `0 0 ${Math.round(32 * glow)}px color-mix(in srgb, var(--kx-highlight) ${Math.round(34 * glow)}%, transparent)`
            : "0 14px 36px rgba(0, 0, 0, 0.14)",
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
            color: themeTokens.colors.accentInk,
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
          lineHeight: 1.08,
          letterSpacing: "-0.03em",
          color: themeTokens.colors.ink,
          overflowWrap: "break-word",
          maxWidth: "100%",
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
