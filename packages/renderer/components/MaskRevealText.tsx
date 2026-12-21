import React from "react";
import type { CSSProperties } from "react";
import type { MaskRevealTextNode } from "../../lang/types";
import { clamp, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) line reveal progress solver for MaskRevealText.
 */
export function computeMaskRevealProgress(
  elapsed: number,
  lineIdx: number,
  lineStagger: number,
  revealDuration = 0.55
): number {
  return Number(
    easeOutExpo(clamp((elapsed - lineIdx * lineStagger) / Math.max(0.1, revealDuration), 0, 1)).toFixed(4)
  );
}

export const MaskRevealTextView: React.FC<{ node: MaskRevealTextNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const maskStyle = node.maskStyle ?? "line-up";
  const lineStagger = Math.max(0, node.lineStagger ?? 0.12);
  const lines = node.text.split("\n").filter((l) => l.length > 0);
  const highlightLower = node.highlightWord?.toLowerCase();

  const renderHighlightedLine = (line: string) => {
    if (!highlightLower) return line;
    const words = line.split(/(\s+)/);
    return words.map((w, i) => {
      const clean = w.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase();
      if (clean && clean === highlightLower) {
        return (
          <span
            key={i}
            style={{
              color: themeTokens.colors.accent,
              fontStyle: "italic",
            }}
          >
            {w}
          </span>
        );
      }
      return <React.Fragment key={i}>{w}</React.Fragment>;
    });
  };

  return (
    <div
      data-component="MaskRevealText"
      data-mask-style={maskStyle}
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "0.08em",
        fontFamily: themeTokens.fonts.display,
        fontSize: "clamp(26px, 6.2cqmin, 76px)",
        fontWeight: 800,
        lineHeight: 1.08,
        letterSpacing: "-0.03em",
        color: node.color ?? themeTokens.colors.ink,
        textAlign: "center",
        ...enterCss,
      }}
    >
      {lines.map((line, idx) => {
        const p = computeMaskRevealProgress(elapsed, idx, lineStagger, node.duration || 0.55);
        let innerStyle: CSSProperties = { display: "inline-block" };
        if (maskStyle === "line-up") {
          innerStyle = {
            display: "inline-block",
            transform: `translate3d(0, ${lerp(110, 0, p).toFixed(2)}%, 0)`,
            opacity: p > 0.02 ? 1 : 0,
          };
        } else if (maskStyle === "box-wipe") {
          innerStyle = {
            display: "inline-block",
            clipPath: `inset(0 ${(100 - p * 100).toFixed(2)}% 0 0)`,
          };
        } else if (maskStyle === "split-center") {
          const half = ((1 - p) * 50).toFixed(2);
          innerStyle = {
            display: "inline-block",
            clipPath: `inset(0 ${half}% 0 ${half}%)`,
          };
        } else {
          // curtain
          const halfY = ((1 - p) * 50).toFixed(2);
          innerStyle = {
            display: "inline-block",
            clipPath: `inset(${halfY}% 0 ${halfY}% 0)`,
            transform: `scale(${lerp(1.06, 1, p).toFixed(3)})`,
          };
        }

        return (
          <div
            key={`${node.id}-mr-${idx}`}
            style={{
              overflow: "hidden",
              position: "relative",
              paddingBottom: "0.06em",
            }}
          >
            <span style={innerStyle}>{renderHighlightedLine(line)}</span>
          </div>
        );
      })}
    </div>
  );
};
