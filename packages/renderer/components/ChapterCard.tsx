import React from "react";
import type { ChapterCardNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const ChapterCardView: React.FC<{ node: ChapterCardNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid, motionPreset } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration, 120, motionPreset)
  );
  const style = node.cardStyle ?? "bold";
  const accent = themeTokens.colors.accent;
  const isTerminal = style === "terminal";

  return (
    <div
      data-component="ChapterCard"
      data-style={style}
      style={{
        width: "100%",
        maxWidth: "min(86cqw, 920px)",
        margin: "0 auto",
        padding:
          style === "minimal"
            ? "clamp(8px, 1.4cqmin, 16px) 0 clamp(8px, 1.4cqmin, 16px) clamp(18px, 2.6cqmin, 28px)"
            : "clamp(20px, 3.4cqmin, 44px)",
        borderRadius: isTerminal ? "10px" : style === "minimal" ? "0px" : "var(--kx-radius, clamp(14px, 2.4cqmin, 24px))",
        backgroundColor: isTerminal
          ? "var(--kx-code-bg)"
          : style === "minimal"
            ? "transparent"
            : themeTokens.colors.surface,
        borderWidth: style === "minimal" ? "0px 0px 0px 3px" : "1px",
        borderStyle: "solid",
        borderColor: isTerminal
          ? "color-mix(in srgb, var(--kx-accent) 36%, var(--kx-surface-border))"
          : style === "minimal"
            ? accent
            : themeTokens.colors.surfaceBorder,
        display: "flex",
        flexDirection: "column",
        gap: "clamp(8px, 1.3cqmin, 16px)",
        textAlign: "left",
        ...enterCss,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <span
          style={{
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(11px, 1.6cqmin, 16px)",
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: accent,
          }}
        >
          {isTerminal ? `// CH_${node.number}` : `CHAPTER ${node.number}`}
        </span>
        {node.durationLabel && (
          <span
            style={{
              fontFamily: themeTokens.fonts.mono,
              fontSize: "clamp(10px, 1.35cqmin, 13px)",
              fontVariantNumeric: "tabular-nums",
              padding: "3px 10px",
              borderRadius: "999px",
              backgroundColor: isTerminal
                ? "color-mix(in srgb, var(--kx-code-ink) 10%, transparent)"
                : "color-mix(in srgb, var(--kx-ink) 8%, transparent)",
              color: isTerminal
                ? "color-mix(in srgb, var(--kx-code-ink) 78%, transparent)"
                : themeTokens.colors.muted,
            }}
          >
            {node.durationLabel}
          </span>
        )}
      </div>

      <div
        style={{
          fontFamily: isTerminal ? themeTokens.fonts.mono : themeTokens.fonts.display,
          fontSize: "clamp(26px, 5.4cqmin, 66px)",
          fontWeight: 800,
          lineHeight: 1.06,
          letterSpacing: "-0.03em",
          color: isTerminal ? "var(--kx-code-ink)" : themeTokens.colors.ink,
          overflowWrap: "break-word",
        }}
      >
        {node.title}
      </div>

      {node.subtitle && (
        <div
          style={{
            fontFamily: themeTokens.fonts.body,
            fontSize: "clamp(13px, 2cqmin, 22px)",
            lineHeight: 1.4,
            color: isTerminal
              ? "color-mix(in srgb, var(--kx-code-ink) 66%, transparent)"
              : themeTokens.colors.muted,
          }}
        >
          {node.subtitle}
        </div>
      )}
    </div>
  );
};
