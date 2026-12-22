import React from "react";
import type { CSSProperties } from "react";
import type { WordHighlightCaptionsNode } from "../../lang/types";
import { clamp, easeOutBack, enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) lookup returning the active spoken word index at time t.
 */
export function computeActiveWordIndex(
  words: WordHighlightCaptionsNode["words"],
  t: number
): number {
  for (let i = 0; i < words.length; i++) {
    if (t >= words[i].start && t < words[i].end) return i;
  }
  return -1;
}

export const WordHighlightCaptionsView: React.FC<{
  node: WordHighlightCaptionsNode;
}> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const t = Math.max(0, localT - effectiveDelay);
  const words = node.words;
  const maxWords = Math.max(2, Math.min(10, Math.round(node.maxWordsPerLine ?? 5)));
  const capStyle = node.capStyle ?? "hormozi";
  const activeIdx = computeActiveWordIndex(words, t);

  if (words.length === 0) return null;

  // Determine which phrase window to show around the active word
  const fallbackIdx = activeIdx >= 0 ? activeIdx : Math.max(0, words.findIndex((w) => w.start >= t));
  const anchor = fallbackIdx >= 0 ? fallbackIdx : words.length - 1;
  const chunkIndex = Math.floor(anchor / maxWords);
  const start = chunkIndex * maxWords;
  const visible = words.slice(start, start + maxWords);

  const isBottom = (node.position ?? "bottom") === "bottom";
  const accent = themeTokens.colors.accent;
  const glow = themeTokens.glow ?? 1;

  const wrapperStyle: CSSProperties = {
    width: "100%",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "clamp(6px, 1.2cqmin, 14px)",
    padding:
      capStyle === "clean-pill"
        ? "clamp(8px, 1.5cqmin, 16px) clamp(14px, 2.5cqmin, 28px)"
        : "clamp(6px, 1.2cqmin, 14px)",
    borderRadius: capStyle === "clean-pill" ? "999px" : undefined,
    backgroundColor:
      capStyle === "clean-pill"
        ? "color-mix(in srgb, var(--kx-surface) 88%, transparent)"
        : undefined,
    border:
      capStyle === "clean-pill" ? "1px solid var(--kx-surface-border)" : undefined,
    marginTop: isBottom ? "auto" : undefined,
    marginBottom: isBottom ? "clamp(10px, 3cqh, 32px)" : undefined,
    ...enterCss,
  };

  return (
    <div
      data-component="WordHighlightCaptions"
      data-style={capStyle}
      data-active-index={activeIdx}
      style={wrapperStyle}
    >
      {visible.map((w, localIdx) => {
        const globalIdx = start + localIdx;
        const isActive = globalIdx === activeIdx;
        const isPast = activeIdx >= 0 ? globalIdx < activeIdx : t >= w.end;
        const popP = isActive
          ? easeOutBack(clamp((t - w.start) / 0.16, 0, 1))
          : 0;
        const scale = isActive
          ? capStyle === "hormozi" || capStyle === "neon-pop"
            ? 1 + popP * 0.16
            : 1 + popP * 0.06
          : 1;

        const baseColor =
          capStyle === "karaoke-bar"
            ? isActive
              ? "var(--kx-accent-ink)"
              : isPast
                ? "var(--kx-ink)"
                : "var(--kx-muted)"
            : capStyle === "hormozi"
              ? isActive
                ? w.emphasis
                  ? "var(--kx-highlight)"
                  : accent
                : "var(--kx-ink)"
              : capStyle === "neon-pop"
                ? isActive
                  ? accent
                  : "var(--kx-ink)"
                : capStyle === "editorial"
                  ? isActive
                    ? accent
                    : "var(--kx-ink)"
                  : isActive
                    ? "var(--kx-ink)"
                    : isPast
                      ? "color-mix(in srgb, var(--kx-ink) 88%, transparent)"
                      : "var(--kx-muted)";

        return (
          <span
            key={`${node.id}-w-${globalIdx}`}
            data-word-active={isActive ? "true" : "false"}
            style={{
              display: "inline-block",
              fontFamily:
                capStyle === "editorial"
                  ? themeTokens.fonts.body
                  : themeTokens.fonts.display,
              fontSize:
                capStyle === "hormozi"
                  ? "clamp(22px, 4.8cqmin, 56px)"
                  : "clamp(18px, 3.4cqmin, 38px)",
              fontWeight: capStyle === "editorial" ? (isActive ? 800 : 500) : 900,
              fontStyle: capStyle === "editorial" && isActive ? "italic" : "normal",
              textTransform:
                capStyle === "hormozi" || capStyle === "neon-pop"
                  ? "uppercase"
                  : "none",
              letterSpacing: capStyle === "hormozi" ? "-0.02em" : "-0.01em",
              lineHeight: 1.05,
              color: baseColor,
              padding:
                capStyle === "karaoke-bar" && isActive
                  ? "2px 10px"
                  : "0px 2px",
              borderRadius: capStyle === "karaoke-bar" ? "8px" : undefined,
              backgroundColor:
                capStyle === "karaoke-bar" && isActive ? accent : undefined,
              textShadow:
                capStyle === "neon-pop" && isActive && glow > 0
                  ? `0 0 18px color-mix(in srgb, var(--kx-accent) ${Math.round(78 * glow)}%, transparent)`
                  : capStyle === "hormozi"
                    ? themeTokens.isDark
                      ? "0 4px 0 rgba(0,0,0,0.72), 0 8px 20px rgba(0,0,0,0.42)"
                      : "0 2px 0 color-mix(in srgb, var(--kx-ink) 14%, transparent)"
                    : undefined,
              transform: `scale(${scale.toFixed(3)})`,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
};
