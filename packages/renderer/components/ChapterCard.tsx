import React from "react";
import type { ChapterCardNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const ChapterCardView: React.FC<{ node: ChapterCardNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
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
        padding: "clamp(18px, 3.2cqmin, 42px)",
        borderRadius: isTerminal ? "10px" : "clamp(14px, 2.4cqmin, 24px)",
        backgroundColor: isTerminal
          ? "#070B12"
          : style === "minimal"
            ? "transparent"
            : themeTokens.colors.surface,
        borderWidth: style === "minimal" ? "0px" : "1px",
        borderStyle: "solid",
        borderColor: isTerminal ? `${accent}55` : themeTokens.colors.surfaceBorder,
        display: "flex",
        flexDirection: "column",
        gap: "clamp(6px, 1.2cqmin, 14px)",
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
              backgroundColor: themeTokens.isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(15,23,42,0.08)",
              color: isTerminal ? "#CBD5E1" : themeTokens.colors.muted,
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
          lineHeight: 1.04,
          letterSpacing: "-0.03em",
          color: isTerminal ? "#F8FAFC" : themeTokens.colors.ink,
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
            color: isTerminal ? "#94A3B8" : themeTokens.colors.muted,
          }}
        >
          {node.subtitle}
        </div>
      )}
    </div>
  );
};
