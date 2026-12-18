import React, { useRef } from "react";
import type { CSSProperties } from "react";
import type { RichTextNode } from "../../lang/types";
import {
  clamp,
  computeBeatPulse,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
} from "../core/physics";
import { useAutoFitText, useSceneTime } from "./context";

export type RichTokenKind =
  | "text"
  | "bold"
  | "italic-serif"
  | "highlight"
  | "strike"
  | "box";

export interface RichTextToken {
  kind: RichTokenKind;
  text: string;
}

const TOKEN_RE = /(\*\*[^*]+\*\*|\*[^*]+\*|\{\{[^}]+\}\}|~~[^~]+~~|\[[^\]]+\])/g;

/**
 * Pure parser for inline kinetic RichText markdown-like tokens:
 * **bold**, *italic-serif*, {{highlight}}, ~~strike~~, [box].
 */
export function parseRichTextTokens(input: string): RichTextToken[] {
  if (!input) return [];
  const tokens: RichTextToken[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ kind: "text", text: input.slice(lastIndex, idx) });
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ kind: "bold", text: raw.slice(2, -2) });
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push({ kind: "italic-serif", text: raw.slice(1, -1) });
    } else if (raw.startsWith("{{") && raw.endsWith("}}")) {
      tokens.push({ kind: "highlight", text: raw.slice(2, -2) });
    } else if (raw.startsWith("~~") && raw.endsWith("~~")) {
      tokens.push({ kind: "strike", text: raw.slice(2, -2) });
    } else if (raw.startsWith("[") && raw.endsWith("]")) {
      tokens.push({ kind: "box", text: raw.slice(1, -1) });
    } else {
      tokens.push({ kind: "text", text: raw });
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < input.length) {
    tokens.push({ kind: "text", text: input.slice(lastIndex) });
  }
  return tokens;
}

function getRichTextFontSize(
  size: RichTextNode["size"],
  isPortrait: boolean
): string {
  if (typeof size === "number" && Number.isFinite(size) && size > 0) {
    const cq = size > 16 ? size / 10.8 : size;
    const clamped = clamp(cq, 2.6, 16);
    return `clamp(12px, ${clamped.toFixed(3)}cqmin, 200px)`;
  }
  switch (size) {
    case "sm":
      return "clamp(12px, 3.1cqmin, 46px)";
    case "lg":
      return isPortrait
        ? "clamp(16px, min(6.2cqw, 4.4cqh), 92px)"
        : "clamp(16px, min(5.2cqw, 7.6cqh), 96px)";
    case "xl":
      return isPortrait
        ? "clamp(20px, min(7.8cqw, 5.6cqh), 120px)"
        : "clamp(20px, min(6.6cqw, 9.8cqh), 132px)";
    case "md":
    default:
      return isPortrait
        ? "clamp(14px, min(4.6cqw, 3.4cqh), 68px)"
        : "clamp(14px, min(3.8cqw, 5.8cqh), 72px)";
  }
}

export const RichTextView: React.FC<{ node: RichTextNode }> = ({ node }) => {
  const { localT, parentDelay, aspect, inGrid, bpm } = useSceneTime();
  const textRef = useRef<HTMLDivElement>(null);
  useAutoFitText(textRef, [node.text, node.size, aspect, inGrid]);

  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const effectiveEnter = inGrid ? "none" : node.enter;
  const isPortrait = aspect === "9:16";
  const tokens = parseRichTextTokens(node.text);
  const beatPulse =
    effectiveEnter === "beat-pulse" && localT >= effectiveDelay
      ? computeBeatPulse(localT, bpm)
      : null;

  const containerStyle: CSSProperties = {
    fontFamily: "var(--kx-font-body)",
    fontSize: getRichTextFontSize(node.size, isPortrait),
    fontWeight: 500,
    lineHeight: 1.24,
    letterSpacing: "var(--kx-body-tracking)",
    color: node.color ?? "var(--kx-ink)",
    textAlign: node.align,
    maxWidth: "min(80cqw, 100%)",
    width: "fit-content",
    margin:
      node.align === "center"
        ? "0 auto"
        : node.align === "right"
          ? "0 0 0 auto"
          : 0,
    textWrap: "balance",
    overflowWrap: "break-word",
    ...(beatPulse
      ? {
          transform: `scale(${beatPulse.scale})`,
          textShadow:
            beatPulse.pulseStrength > 0.25
              ? "0 0 1.2cqmin var(--kx-bloom, var(--kx-highlight))"
              : undefined,
        }
      : {}),
  };

  let wordIdx = 0;

  const renderAnimatedWords = (text: string, tokenKey: string) => {
    const parts = text.split(/(\s+)/);
    return parts.map((part, pIdx) => {
      if (/^\s+$/.test(part)) {
        return (
          <span key={`${tokenKey}-sp-${pIdx}`} style={{ whiteSpace: "normal" }}>
            {" "}
          </span>
        );
      }
      const myDelay = effectiveDelay + wordIdx * node.wordStagger;
      wordIdx += 1;
      const unitAnim =
        effectiveEnter === "beat-pulse" ? "spring-up" : effectiveEnter;
      const unitCss = enterStyleToCss(
        getEnterStyle(
          unitAnim,
          localT,
          myDelay,
          Math.min(node.duration, 0.48),
          bpm
        )
      );

      if (effectiveEnter === "mask-rise") {
        return (
          <span
            key={`${tokenKey}-w-${pIdx}`}
            style={{
              display: "inline-block",
              overflow: "hidden",
              verticalAlign: "bottom",
              paddingBottom: "0.08em",
              marginBottom: "-0.08em",
            }}
          >
            <span style={{ display: "inline-block", ...unitCss }}>{part}</span>
          </span>
        );
      }

      return (
        <span
          key={`${tokenKey}-w-${pIdx}`}
          style={{ display: "inline-block", ...unitCss }}
        >
          {part}
        </span>
      );
    });
  };

  return (
    <div
      ref={textRef}
      data-component="RichText"
      data-align={node.align}
      style={containerStyle}
    >
      {tokens.map((tok, idx) => {
        const key = `rt-${idx}`;
        const tokenStartDelay = effectiveDelay + wordIdx * node.wordStagger;
        const fxProgress = easeOutExpo(
          clamp((localT - (tokenStartDelay + 0.12)) / 0.4, 0, 1)
        );
        const content = renderAnimatedWords(tok.text, key);

        switch (tok.kind) {
          case "bold":
            return (
              <strong
                key={key}
                data-rich-token="bold"
                style={{ fontWeight: 800, color: node.color ?? "var(--kx-ink)" }}
              >
                {content}
              </strong>
            );
          case "italic-serif":
            return (
              <em
                key={key}
                data-rich-token="italic-serif"
                style={{
                  fontFamily:
                    "'Instrument Serif', 'Playfair Display', Georgia, serif",
                  fontStyle: "italic",
                  fontWeight: 500,
                  letterSpacing: "-0.015em",
                }}
              >
                {content}
              </em>
            );
          case "highlight":
            return (
              <span
                key={key}
                data-rich-token="highlight"
                style={{
                  display: "inline-block",
                  backgroundColor: "var(--kx-accent)",
                  color: "var(--kx-accent-ink)",
                  padding: "0.04em 0.34em",
                  borderRadius: "var(--kx-radius-pill)",
                  lineHeight: 1.08,
                  transform: `scale(${(0.92 + 0.08 * fxProgress).toFixed(4)})`,
                }}
              >
                {content}
              </span>
            );
          case "strike":
            return (
              <span
                key={key}
                data-rich-token="strike"
                style={{
                  position: "relative",
                  display: "inline-block",
                  opacity: 0.72,
                }}
              >
                <span>{content}</span>
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "-0.04em",
                    right: "-0.04em",
                    top: "52%",
                    height: "max(2px, 0.09em)",
                    backgroundColor: "var(--kx-accent)",
                    borderRadius: "999px",
                    transform: `scaleX(${fxProgress.toFixed(4)})`,
                    transformOrigin: "left center",
                  }}
                />
              </span>
            );
          case "box":
            return (
              <span
                key={key}
                data-rich-token="box"
                style={{
                  display: "inline-block",
                  border: "max(1.5px, 0.075em) solid var(--kx-accent)",
                  borderRadius: "0.26em",
                  padding: "0.02em 0.28em",
                  lineHeight: 1.08,
                }}
              >
                {content}
              </span>
            );
          case "text":
          default:
            return <React.Fragment key={key}>{content}</React.Fragment>;
        }
      })}
    </div>
  );
};
