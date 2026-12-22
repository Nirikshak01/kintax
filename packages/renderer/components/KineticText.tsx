import React, { useRef } from "react";
import type { CSSProperties } from "react";
import type { KineticTextNode, KineticTextVariant } from "../../lang/types";
import {
  clamp,
  computeBeatPulse,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
  getScrambleText,
  getTypewriterText,
  resolveMotionPreset,
} from "../core/physics";
import { useAutoFitText, useSceneTime } from "./context";

interface VariantTypography {
  fontSize: string;
  fontFamily: string;
  fontWeight: number | string;
  lineHeight: number;
  letterSpacing: string;
  textTransform?: CSSProperties["textTransform"];
  fontStyle?: CSSProperties["fontStyle"];
}

export function getVariantTypography(
  variant: KineticTextVariant,
  isPortrait: boolean,
  customSize?: number
): VariantTypography {
  const customFontSize =
    typeof customSize === "number" && Number.isFinite(customSize) && customSize > 0
      ? (() => {
          const cq = clamp(customSize > 16 ? customSize / 10.8 : customSize, 2.6, 24);
          return `clamp(var(--kx-floor-body, 18px), ${cq.toFixed(4)}cqmin, 260px)`;
        })()
      : undefined;

  switch (variant) {
    case "poster-slam":
      return {
        fontSize:
          customFontSize ??
          (isPortrait
            ? "clamp(var(--kx-floor-hero, 48px), max(10.5cqmin, min(11.4cqw, 8.2cqh)), 210px)"
            : "clamp(var(--kx-floor-hero, 48px), max(10.5cqmin, min(11.0cqw, 14.2cqh)), 210px)"),
        fontFamily: "var(--kx-font-display)",
        fontWeight: 900,
        lineHeight: 0.9,
        letterSpacing: "-0.045em",
        textTransform: "uppercase",
      };
    case "outline-stroke":
      return {
        fontSize:
          customFontSize ??
          (isPortrait
            ? "clamp(var(--kx-floor-outline, 44px), max(9.2cqmin, min(9.8cqw, 7.0cqh)), 184px)"
            : "clamp(var(--kx-floor-outline, 44px), max(9.2cqmin, min(9.2cqw, 12.2cqh)), 184px)"),
        fontFamily: "var(--kx-font-display)",
        fontWeight: 900,
        lineHeight: 0.94,
        letterSpacing: "-0.035em",
        textTransform: "uppercase",
      };
    case "hero":
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-hero, 48px), 8.6cqmin, 160px)",
        fontFamily: "var(--kx-font-display)",
        fontWeight: "var(--kx-display-weight)",
        lineHeight: 1.0,
        letterSpacing: "var(--kx-display-tracking)",
      };
    case "title":
    case "headline":
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-title, 32px), 5.85cqmin, 112px)",
        fontFamily: "var(--kx-font-display)",
        fontWeight: "var(--kx-display-weight)",
        lineHeight: 1.06,
        letterSpacing: "var(--kx-display-tracking)",
      };
    case "subtitle":
    case "subhead":
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-sub, 22px), 3.45cqmin, 64px)",
        fontFamily: "var(--kx-font-body)",
        fontWeight: 500,
        lineHeight: 1.28,
        letterSpacing: "var(--kx-body-tracking)",
      };
    case "quote":
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-quote, 24px), 4.0cqmin, 76px)",
        fontFamily: "var(--kx-font-display)",
        fontWeight: 500,
        lineHeight: 1.15,
        letterSpacing: "-0.015em",
        fontStyle: "italic",
      };
    case "kicker":
    case "eyebrow":
    case "caption":
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-body, 18px), 2.6cqmin, 44px)",
        fontFamily: "var(--kx-font-mono)",
        fontWeight: 600,
        lineHeight: 1.3,
        letterSpacing: "0.08em",
        textTransform:
          variant === "eyebrow" || variant === "kicker" ? "uppercase" : undefined,
      };
    case "mono":
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-body, 18px), 2.8cqmin, 46px)",
        fontFamily: "var(--kx-font-mono)",
        fontWeight: 500,
        lineHeight: 1.38,
        letterSpacing: "-0.01em",
      };
    case "body":
    default:
      return {
        fontSize: customFontSize ?? "clamp(var(--kx-floor-body, 18px), 3.0cqmin, 52px)",
        fontFamily: "var(--kx-font-body)",
        fontWeight: "var(--kx-body-weight)",
        lineHeight: 1.4,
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
  sweepProgress: number,
  isOutlineStroke = false
): React.ReactNode {
  const sweepPct = (clamp(sweepProgress, 0, 1) * 100).toFixed(1);
  const outlineFillOverride: CSSProperties = isOutlineStroke
    ? {
        color: "var(--kx-accent)",
        WebkitTextFillColor: "var(--kx-accent)",
        WebkitTextStroke: "0px transparent",
      }
    : {};

  switch (highlightStyle) {
    case "pill":
      return (
        <span
          style={{
            display: "inline-block",
            backgroundColor: "var(--kx-accent)",
            color: "var(--kx-accent-ink)",
            WebkitTextFillColor: "var(--kx-accent-ink)",
            WebkitTextStroke: "0px transparent",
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
          <span style={{ position: "relative", zIndex: 1, ...outlineFillOverride }}>
            {content}
          </span>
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
            WebkitTextFillColor: "var(--kx-accent)",
            WebkitTextStroke: "0px transparent",
            textShadow: "0 0 1.4cqmin var(--kx-highlight)",
          }}
        >
          {content}
        </span>
      );
    case "accent":
      return (
        <span
          style={{
            color: "var(--kx-accent)",
            WebkitTextFillColor: "var(--kx-accent)",
            WebkitTextStroke: "0px transparent",
          }}
        >
          {content}
        </span>
      );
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
          <span style={{ position: "relative", zIndex: 1, ...outlineFillOverride }}>
            {content}
          </span>
        </span>
      );
  }
}

export const KineticTextView: React.FC<{ node: KineticTextNode }> = ({
  node,
}) => {
  const { localT, parentDelay, aspect, inGrid, bpm, motionPreset } = useSceneTime();
  const mCfg = resolveMotionPreset(motionPreset);
  const textRef = useRef<HTMLDivElement>(null);
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const effectiveEnter = inGrid ? "none" : node.enter;
  const isPortrait = aspect === "9:16";
  const typo = getVariantTypography(node.variant, isPortrait, node.size);
  useAutoFitText(textRef, [node.text, node.variant, node.size, aspect, inGrid], typo.fontSize);
  const isOutlineStroke = node.variant === "outline-stroke";
  const isPosterSlam = node.variant === "poster-slam";

  const outlineCss: CSSProperties = isOutlineStroke
    ? {
        color: "transparent",
        WebkitTextFillColor: "transparent",
        WebkitTextStroke: `max(1.2px, 0.16cqmin) ${node.color ?? "var(--kx-ink)"}`,
      }
    : {};

  const beatPulse =
    effectiveEnter === "beat-pulse" && localT >= effectiveDelay
      ? computeBeatPulse(localT, bpm)
      : null;

  const bloomCss: CSSProperties =
    node.bloom || (beatPulse && beatPulse.pulseStrength > 0.25)
      ? {
          textShadow:
            "0 0 1.2cqmin var(--kx-bloom, var(--kx-highlight)), 0 0 3.2cqmin var(--kx-bloom, var(--kx-highlight))",
        }
      : {};

  const containerStyle: CSSProperties = {
    fontSize: typo.fontSize,
    fontFamily: typo.fontFamily,
    fontWeight: node.emphasis === "bold" ? 800 : typo.fontWeight,
    fontStyle: node.emphasis === "italic" ? "italic" : typo.fontStyle,
    textTransform:
      node.emphasis === "uppercase" ? "uppercase" : typo.textTransform,
    lineHeight: typo.lineHeight,
    letterSpacing: typo.letterSpacing,
    wordSpacing: "0.05em",
    textAlign: node.align,
    color: node.color ?? "var(--kx-ink)",
    maxWidth: isPosterSlam || isOutlineStroke ? "min(80cqw, 100%)" : "min(78cqw, 100%)",
    width: "100%",
    minWidth: 0,
    margin:
      node.align === "center"
        ? "0 auto"
        : node.align === "right"
          ? "0 0 0 auto"
          : 0,
    textWrap: "balance",
    overflowWrap: "break-word",
    wordBreak: "normal",
    ...outlineCss,
    ...bloomCss,
  };

  // Sweep progress for highlight markers/underlines
  const sweepProgress = easeOutExpo(
    clamp((localT - (effectiveDelay + 0.18)) / 0.45, 0, 1)
  );

  const wrapWithViewfinder = (el: React.ReactNode): React.ReactNode => {
    if (!node.viewfinder) return el;
    const vfProgress = easeOutExpo(
      clamp((localT - effectiveDelay) / 0.32, 0, 1)
    );
    return (
      <div
        className="kx-viewfinder"
        data-viewfinder="true"
        style={{
          display: "inline-block",
          position: "relative",
          maxWidth: "min(80cqw, 100%)",
          margin:
            node.align === "center"
              ? "0 auto"
              : node.align === "right"
                ? "0 0 0 auto"
                : 0,
          opacity: vfProgress,
          transform: `scale(${lerpScale(1.06, 1, vfProgress).toFixed(4)})`,
        }}
      >
        {el}
      </div>
    );
  };

  // Special text-content animations: typewriter & scramble
  if (effectiveEnter === "typewriter") {
    const enterCss = enterStyleToCss(
      getEnterStyle("typewriter", localT, effectiveDelay, node.duration, bpm, motionPreset)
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

    return wrapWithViewfinder(
      <div
        ref={textRef}
        data-component="KineticText"
        data-variant={node.variant}
        data-bloom={node.bloom ? "true" : undefined}
        data-base-font-size={typo.fontSize}
        style={{ ...containerStyle, ...enterCss }}
      >
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <React.Fragment key={idx}>
              {renderHighlightWrapper(
                seg.text,
                node.highlightStyle,
                sweepProgress,
                isOutlineStroke
              )}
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

  if (effectiveEnter === "scramble") {
    const enterCss = enterStyleToCss(
      getEnterStyle("scramble", localT, effectiveDelay, node.duration, bpm, motionPreset)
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

    return wrapWithViewfinder(
      <div
        ref={textRef}
        data-component="KineticText"
        data-variant={node.variant}
        data-bloom={node.bloom ? "true" : undefined}
        data-base-font-size={typo.fontSize}
        style={{ ...containerStyle, ...enterCss }}
      >
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <React.Fragment key={idx}>
              {renderHighlightWrapper(
                seg.text,
                node.highlightStyle,
                sweepProgress,
                isOutlineStroke
              )}
            </React.Fragment>
          ) : (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          )
        )}
      </div>
    );
  }

  // Block-level entrance (no stagger, or continuous beat-pulse)
  if (
    node.stagger === "none" ||
    effectiveEnter === "none" ||
    effectiveEnter === "beat-pulse"
  ) {
    const enterCss = enterStyleToCss(
      getEnterStyle(effectiveEnter, localT, effectiveDelay, node.duration, bpm, motionPreset)
    );
    const segments = splitTextByHighlight(node.text, node.highlight);
    return wrapWithViewfinder(
      <div
        ref={textRef}
        data-component="KineticText"
        data-variant={node.variant}
        data-bloom={node.bloom ? "true" : undefined}
        data-base-font-size={typo.fontSize}
        style={{ ...containerStyle, ...enterCss }}
      >
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <React.Fragment key={idx}>
              {renderHighlightWrapper(
                seg.text,
                node.highlightStyle,
                sweepProgress,
                isOutlineStroke
              )}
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
  const unitStep = (node.stagger === "char" ? 0.018 : 0.048) * (mCfg?.staggerScale ?? 1);
  let tokenCounter = 0;

  return wrapWithViewfinder(
    <div
      ref={textRef}
      data-component="KineticText"
      data-variant={node.variant}
      data-bloom={node.bloom ? "true" : undefined}
      data-base-font-size={typo.fontSize}
      style={containerStyle}
    >
      {segments.map((seg, segIdx) => {
        const tokens =
          node.stagger === "char"
            ? Array.from(seg.text)
            : seg.text.split(/(\s+)/);

        const renderedTokens = tokens.map((tok, tokIdx) => {
          if (/^\s+$/.test(tok)) {
            return (
              <span
                key={`${segIdx}-${tokIdx}`}
                style={{ letterSpacing: "0.05em", whiteSpace: "normal" }}
              >
                {" "}
              </span>
            );
          }

          const myDelay = effectiveDelay + tokenCounter * unitStep;
          tokenCounter += 1;
          const unitCss = enterStyleToCss(
            getEnterStyle(
              node.enter,
              localT,
              myDelay,
              Math.min(node.duration, 0.5),
              bpm,
              motionPreset
            )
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
                sweepProgress,
                isOutlineStroke
              )}
            </React.Fragment>
          );
        }

        return <React.Fragment key={segIdx}>{renderedTokens}</React.Fragment>;
      })}
    </div>
  );
};

function lerpScale(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}
