import React from "react";
import type { CSSProperties } from "react";
import type { KineticTextNode, KineticTextVariant } from "../../lang/types";
import {
  clamp,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
  getScrambleText,
  getTypewriterText,
} from "../core/physics";
import { useSceneTime } from "./context";

interface VariantTypography {
  fontSize: string;
  fontFamily: string;
  fontWeight: number | string;
  lineHeight: number;
  letterSpacing: string;
  textTransform?: CSSProperties["textTransform"];
  fontStyle?: CSSProperties["fontStyle"];
}

function getVariantTypography(
  variant: KineticTextVariant,
  isPortrait: boolean
): VariantTypography {
  switch (variant) {
    case "hero":
      return {
        fontSize: isPortrait
          ? "clamp(4px, min(8.2cqw, 5.6cqh), 120px)"
          : "clamp(4px, min(6.8cqw, 10.5cqh), 136px)",
        fontFamily: "var(--kx-font-display)",
        fontWeight: "var(--kx-display-weight)",
        lineHeight: 1.0,
        letterSpacing: "var(--kx-display-tracking)",
      };
    case "title":
    case "headline":
      return {
        fontSize: isPortrait
          ? "clamp(3.5px, min(5.8cqw, 4.3cqh), 92px)"
          : "clamp(3.5px, min(4.9cqw, 7.6cqh), 96px)",
        fontFamily: "var(--kx-font-display)",
        fontWeight: "var(--kx-display-weight)",
        lineHeight: 1.06,
        letterSpacing: "var(--kx-display-tracking)",
      };
    case "subtitle":
    case "subhead":
      return {
        fontSize: isPortrait
          ? "clamp(3px, min(3.8cqw, 2.7cqh), 52px)"
          : "clamp(3px, min(2.7cqw, 4.2cqh), 52px)",
        fontFamily: "var(--kx-font-body)",
        fontWeight: 500,
        lineHeight: 1.28,
        letterSpacing: "var(--kx-body-tracking)",
      };
    case "quote":
      return {
        fontSize: isPortrait
          ? "clamp(3px, min(4.8cqw, 3.4cqh), 68px)"
          : "clamp(3px, min(3.8cqw, 5.8cqh), 72px)",
        fontFamily: "var(--kx-font-display)",
        fontWeight: 500,
        lineHeight: 1.15,
        letterSpacing: "-0.015em",
        fontStyle: "italic",
      };
    case "eyebrow":
    case "caption":
      return {
        fontSize: isPortrait
          ? "clamp(2px, min(2.6cqw, 1.8cqh), 26px)"
          : "clamp(2px, min(1.45cqw, 2.2cqh), 26px)",
        fontFamily: "var(--kx-font-mono)",
        fontWeight: 600,
        lineHeight: 1.3,
        letterSpacing: "0.09em",
        textTransform: variant === "eyebrow" ? "uppercase" : undefined,
      };
    case "mono":
      return {
        fontSize: isPortrait
          ? "clamp(2px, min(3.0cqw, 2.0cqh), 34px)"
          : "clamp(2px, min(1.85cqw, 2.8cqh), 34px)",
        fontFamily: "var(--kx-font-mono)",
        fontWeight: 500,
        lineHeight: 1.38,
        letterSpacing: "-0.01em",
      };
    case "body":
    default:
      return {
        fontSize: isPortrait
          ? "clamp(2.5px, min(3.2cqw, 2.2cqh), 38px)"
          : "clamp(2.5px, min(2.05cqw, 3.2cqh), 38px)",
        fontFamily: "var(--kx-font-body)",
        fontWeight: "var(--kx-body-weight)",
        lineHeight: 1.42,
        letterSpacing: "var(--kx-body-tracking)",
      };
  }
}

interface TextSegment {
  text: string;
  highlighted: boolean;
}

function splitTextByHighlight(text: string, highlight?: string): TextSegment[] {
  if (!highlight || !highlight.trim()) {
    return [{ text, highlighted: false }];
  }

  let idx = text.indexOf(highlight);
  if (idx === -1) {
    idx = text.toLowerCase().indexOf(highlight.toLowerCase());
  }
  if (idx === -1) {
    return [{ text, highlighted: false }];
  }

  const segments: TextSegment[] = [];
  if (idx > 0) {
    segments.push({ text: text.slice(0, idx), highlighted: false });
  }
  segments.push({
    text: text.slice(idx, idx + highlight.length),
    highlighted: true,
  });
  if (idx + highlight.length < text.length) {
    segments.push({
      text: text.slice(idx + highlight.length),
      highlighted: false,
    });
  }
  return segments;
}

function renderHighlightWrapper(
  content: React.ReactNode,
  highlightStyle: KineticTextNode["highlightStyle"],
  sweepProgress: number
): React.ReactNode {
  const sweepPct = (clamp(sweepProgress, 0, 1) * 100).toFixed(1);

  switch (highlightStyle) {
    case "pill":
      return (
        <span
          style={{
            display: "inline-block",
            backgroundColor: "var(--kx-accent)",
            color: "var(--kx-accent-ink)",
            padding: "0.06em 0.34em",
            borderRadius: "var(--kx-radius-pill)",
            lineHeight: 1.05,
            transform: `scale(${0.92 + 0.08 * sweepProgress})`,
          }}
        >
          {content}
        </span>
      );
    case "underline":
      return (
        <span style={{ position: "relative", display: "inline-block" }}>
          <span style={{ position: "relative", zIndex: 1 }}>{content}</span>
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              bottom: "0.04em",
              height: "0.14em",
              width: `${sweepPct}%`,
              backgroundColor: "var(--kx-accent)",
              borderRadius: "999px",
              zIndex: 0,
            }}
          />
        </span>
      );
    case "glow":
      return (
        <span
          style={{
            color: "var(--kx-accent)",
            textShadow: `0 0 1.4cqmin var(--kx-highlight)`,
          }}
        >
          {content}
        </span>
      );
    case "accent":
      return <span style={{ color: "var(--kx-accent)" }}>{content}</span>;
    case "marker":
    default:
      return (
        <span
          style={{
            position: "relative",
            display: "inline-block",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-0.06em",
              bottom: "0.05em",
              top: "0.14em",
              width: "calc(100% + 0.12em)",
              transform: `scaleX(${clamp(sweepProgress, 0, 1).toFixed(4)})`,
              transformOrigin: "left center",
              backgroundColor: "var(--kx-highlight)",
              borderRadius: "0.18em",
              zIndex: 0,
            }}
          />
          <span style={{ position: "relative", zIndex: 1 }}>{content}</span>
        </span>
      );
  }
}

export const KineticTextView: React.FC<{ node: KineticTextNode }> = ({
  node,
}) => {
  const { localT, parentDelay, aspect } = useSceneTime();
  const effectiveDelay = parentDelay + node.delay;
  const isPortrait = aspect === "9:16";
  const typo = getVariantTypography(node.variant, isPortrait);

  const containerStyle: CSSProperties = {
    fontSize: typo.fontSize,
    fontFamily: typo.fontFamily,
    fontWeight:
      node.emphasis === "bold"
        ? 800
        : typo.fontWeight,
    fontStyle: node.emphasis === "italic" ? "italic" : typo.fontStyle,
    textTransform:
      node.emphasis === "uppercase" ? "uppercase" : typo.textTransform,
    lineHeight: typo.lineHeight,
    letterSpacing: typo.letterSpacing,
    textAlign: node.align,
    color: node.color ?? "var(--kx-ink)",
    maxWidth: "90cqw",
    width: "fit-content",
    margin:
      node.align === "center"
        ? "0 auto"
        : node.align === "right"
          ? "0 0 0 auto"
          : 0,
    textWrap: "balance",
    overflowWrap: "break-word",
    wordBreak: "normal",
  };

  // Sweep progress for highlight markers/underlines
  const sweepProgress = easeOutExpo(
    clamp((localT - (effectiveDelay + 0.18)) / 0.45, 0, 1)
  );

  // Special text-content animations: typewriter & scramble
  if (node.enter === "typewriter") {
    const enterCss = enterStyleToCss(
      getEnterStyle("typewriter", localT, effectiveDelay, node.duration)
    );
    const revealed = getTypewriterText(
      node.text,
      localT,
      effectiveDelay,
      node.duration
    );
    const isDone = revealed.length >= node.text.length;
    const cursorOn = localT >= effectiveDelay && (!isDone || Math.sin(localT * 8) > 0);
    const segments = splitTextByHighlight(revealed, node.highlight);

    return (
      <div
        data-component="KineticText"
        data-variant={node.variant}
        style={{ ...containerStyle, ...enterCss }}
      >
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <React.Fragment key={idx}>
              {renderHighlightWrapper(seg.text, node.highlightStyle, sweepProgress)}
            </React.Fragment>
          ) : (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          )
        )}
        {cursorOn && (
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: "0.08em",
              height: "0.9em",
              marginLeft: "0.08em",
              verticalAlign: "-0.08em",
              backgroundColor: "var(--kx-accent)",
            }}
          />
        )}
      </div>
    );
  }

  if (node.enter === "scramble") {
    const enterCss = enterStyleToCss(
      getEnterStyle("scramble", localT, effectiveDelay, node.duration)
    );
    const scrambled = getScrambleText(
      node.text,
      localT,
      effectiveDelay,
      node.duration,
      node.id
    );
    const resolvedDone = scrambled === node.text;
    const segments = resolvedDone
      ? splitTextByHighlight(scrambled, node.highlight)
      : [{ text: scrambled, highlighted: false }];

    return (
      <div
        data-component="KineticText"
        data-variant={node.variant}
        style={{ ...containerStyle, ...enterCss }}
      >
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <React.Fragment key={idx}>
              {renderHighlightWrapper(seg.text, node.highlightStyle, sweepProgress)}
            </React.Fragment>
          ) : (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          )
        )}
      </div>
    );
  }

  // Block-level entrance (no stagger)
  if (node.stagger === "none" || node.enter === "none") {
    const enterCss = enterStyleToCss(
      getEnterStyle(node.enter, localT, effectiveDelay, node.duration)
    );
    const segments = splitTextByHighlight(node.text, node.highlight);
    return (
      <div
        data-component="KineticText"
        data-variant={node.variant}
        style={{ ...containerStyle, ...enterCss }}
      >
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <React.Fragment key={idx}>
              {renderHighlightWrapper(seg.text, node.highlightStyle, sweepProgress)}
            </React.Fragment>
          ) : (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          )
        )}
      </div>
    );
  }

  // Word-by-word or char-by-char staggered reveal
  const segments = splitTextByHighlight(node.text, node.highlight);
  const unitStep = node.stagger === "char" ? 0.018 : 0.048;
  let tokenCounter = 0;

  return (
    <div
      data-component="KineticText"
      data-variant={node.variant}
      style={containerStyle}
    >
      {segments.map((seg, segIdx) => {
        const tokens =
          node.stagger === "char"
            ? Array.from(seg.text)
            : seg.text.split(/(\s+)/);

        const renderedTokens = tokens.map((tok, tokIdx) => {
          if (/^\s+$/.test(tok)) {
            return <React.Fragment key={`${segIdx}-${tokIdx}`}>{tok}</React.Fragment>;
          }

          const myDelay = effectiveDelay + tokenCounter * unitStep;
          tokenCounter += 1;
          const unitCss = enterStyleToCss(
            getEnterStyle(node.enter, localT, myDelay, Math.min(node.duration, 0.5))
          );

          if (node.enter === "mask-rise") {
            return (
              <span
                key={`${segIdx}-${tokIdx}`}
                style={{
                  display: "inline-block",
                  overflow: "hidden",
                  verticalAlign: "bottom",
                  paddingBottom: "0.08em",
                  marginBottom: "-0.08em",
                }}
              >
                <span style={{ display: "inline-block", ...unitCss }}>{tok}</span>
              </span>
            );
          }

          return (
            <span
              key={`${segIdx}-${tokIdx}`}
              style={{ display: "inline-block", ...unitCss }}
            >
              {tok}
            </span>
          );
        });

        if (seg.highlighted) {
          return (
            <React.Fragment key={segIdx}>
              {renderHighlightWrapper(
                renderedTokens,
                node.highlightStyle,
                sweepProgress
              )}
            </React.Fragment>
          );
        }

        return <React.Fragment key={segIdx}>{renderedTokens}</React.Fragment>;
      })}
    </div>
  );
};
