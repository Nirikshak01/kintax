import React from "react";
import type { CSSProperties } from "react";
import { ArrowUp, Check, Send, Sparkles } from "lucide-react";
import type { PromptBoxNode } from "../../lang/types";
import { isPartVisible, mergePartStyle, partOverrideToCss } from "../../lang/parts";
import {
  clamp,
  enterStyleToCss,
  getEnterStyle,
  getTypewriterText,
  spring,
} from "../core/physics";
import { computeTargetClickPressScale } from "./CursorClick";
import { useClickTargets, useSceneTime } from "./context";
import { getSurfaceStyle } from "./surface";
import { partId } from "./targets";

export interface PromptBoxState {
  visibleText: string;
  typingDone: boolean;
  caretVisible: boolean;
  isSubmitted: boolean;
  submitAt?: number;
  submitScale: number;
}

export function computePromptBoxState(
  node: PromptBoxNode,
  localT: number,
  effectiveDelay: number,
  cursorClickAt?: number
): PromptBoxState {
  const submitAt =
    node.submitAt !== undefined && cursorClickAt !== undefined
      ? Math.min(node.submitAt, cursorClickAt)
      : node.submitAt ?? cursorClickAt;

  const baseCharDur = Math.max(
    0.35,
    (node.text.length * 0.028) / Math.max(0.2, node.typingSpeed)
  );
  const maxBeforeSubmit =
    submitAt !== undefined
      ? Math.max(0.25, submitAt - effectiveDelay - 0.18)
      : Math.max(0.45, node.duration);
  const typingDur = clamp(baseCharDur, 0.25, Math.max(0.45, maxBeforeSubmit));

  const visibleText = getTypewriterText(
    node.text,
    localT,
    effectiveDelay,
    typingDur
  );
  const typingDone = visibleText.length >= node.text.length;
  const isSubmitted = submitAt !== undefined && localT >= submitAt;
  const caretVisible =
    localT >= effectiveDelay && !isSubmitted && (!typingDone || Math.sin(localT * 10) > 0);

  let submitScale = 1;
  if (submitAt !== undefined && localT >= submitAt) {
    const pressScale = computeTargetClickPressScale(localT, submitAt, 0.2);
    const elapsed = localT - submitAt;
    const bounce =
      elapsed > 0.18 && elapsed < 0.45
        ? 1 + 0.05 * Math.sin(clamp(spring(elapsed - 0.18, { preset: "bouncy" }), 0, 1.2) * Math.PI)
        : 1;
    submitScale = Number((pressScale < 1 ? pressScale : bounce).toFixed(4));
  }

  return {
    visibleText,
    typingDone,
    caretVisible,
    isSubmitted,
    submitAt,
    submitScale,
  };
}

function renderInlineChips(text: string): React.ReactNode {
  const parts = text.split(/(\{\{[^}]+\}\}|@[a-zA-Z0-9_-]+|\/[a-zA-Z0-9_-]+)/g);
  return parts.map((part, idx) => {
    if (
      (part.startsWith("{{") && part.endsWith("}}")) ||
      part.startsWith("@") ||
      part.startsWith("/")
    ) {
      const label =
        part.startsWith("{{") && part.endsWith("}}") ? part.slice(2, -2) : part;
      return (
        <span
          key={idx}
          data-prompt-inline-chip="true"
          style={{
            display: "inline-block",
            padding: "0.05em 0.42em",
            margin: "0 0.1em",
            borderRadius: "var(--kx-radius-pill)",
            backgroundColor: "var(--kx-highlight)",
            color: "var(--kx-accent)",
            fontFamily: "var(--kx-font-mono)",
            fontSize: "0.9em",
            fontWeight: 600,
          }}
        >
          {label}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const PromptBoxView: React.FC<{ node: PromptBoxNode }> = ({ node }) => {
  const { localT, parentDelay, aspect, themeTokens, inGrid } = useSceneTime();
  const clickTargets = useClickTargets();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const matchingClick = clickTargets.find(
    (t) => t.targetId === node.id || t.targetId === partId(node.id, "submit")
  );
  const state = computePromptBoxState(
    node,
    localT,
    effectiveDelay,
    matchingClick?.clickAt
  );

  const isPortrait = aspect === "9:16";
  const isDark =
    node.boxTheme === "dark" ||
    (node.boxTheme === "auto" && themeTokens.isDark);

  const bg = isDark
    ? "color-mix(in srgb, var(--kx-code-bg) 92%, transparent)"
    : "color-mix(in srgb, var(--kx-bg-elevated) 96%, transparent)";
  const fg = isDark ? "var(--kx-code-ink)" : "var(--kx-ink)";
  const border = state.isSubmitted
    ? "var(--kx-accent)"
    : isDark
      ? "color-mix(in srgb, var(--kx-code-ink) 16%, transparent)"
      : "var(--kx-surface-border)";

  const surfaceCss = getSurfaceStyle(node.surface, isDark);
  const boxHidden = !isPartVisible(node.parts, "box");
  const bgHidden = !isPartVisible(node.parts, "background");
  const borderHidden = !isPartVisible(node.parts, "border");
  const shadowHidden = !isPartVisible(node.parts, "shadow");
  const showInput = isPartVisible(node.parts, "input");
  const showChips = isPartVisible(node.parts, "chips");
  const showSubmit = isPartVisible(node.parts, "submit", "button");
  const submitOv = mergePartStyle(node.parts, "button", "submit");
  const showSubmitIcon = isPartVisible(node.parts, "icon") && submitOv?.icon !== false;
  const submitVariant = submitOv?.variant ?? (submitOv?.icon && !submitOv?.label ? "icon" : undefined);
  const showSubmitLabel =
    isPartVisible(node.parts, "label") &&
    submitVariant !== "icon" &&
    submitOv?.label !== false;
  const effectiveSubmitLabel =
    typeof submitOv?.label === "string"
      ? submitOv.label
      : typeof submitOv?.text === "string"
        ? submitOv.text
        : node.buttonLabel;
  const submitIconName = typeof submitOv?.icon === "string" ? submitOv.icon.toLowerCase() : "arrow-up";

  const frameStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: "1.5cqmin",
    width: "100%",
    maxWidth: isPortrait ? "min(82cqw, 100%)" : "min(74cqw, 100%)",
    margin: "0 auto",
    padding: boxHidden ? 0 : "clamp(10px, 2.1cqmin, 28px)",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: boxHidden || bgHidden ? "transparent" : bg,
    color: fg,
    border: boxHidden || borderHidden ? "none" : `1.5px solid ${border}`,
    boxShadow:
      boxHidden || shadowHidden
        ? "none"
        : state.isSubmitted
          ? "0 0 0 3px var(--kx-highlight), var(--kx-shadow-elevated)"
          : "var(--kx-shadow-elevated)",
    ...surfaceCss,
    ...(boxHidden || bgHidden ? { background: "transparent", backgroundColor: "transparent", backdropFilter: "none", WebkitBackdropFilter: "none" } : {}),
    ...(boxHidden || borderHidden ? { border: "none" } : {}),
    ...(boxHidden || shadowHidden ? { boxShadow: "none" } : {}),
    ...(state.isSubmitted && node.surface === "glass" && !boxHidden && !borderHidden
      ? { border: "1.5px solid var(--kx-accent)" }
      : {}),
    ...enterCss,
  };

  return (
    <div
      data-component="PromptBox"
      data-part="box"
      data-surface={node.surface ?? "solid"}
      data-submitted={state.isSubmitted ? "true" : "false"}
      data-typing-done={state.typingDone ? "true" : "false"}
      style={frameStyle}
    >
      {showInput && (
      <div
        data-kintax-id={partId(node.id, "input")}
        data-part="input"
        data-prompt-input="true"
        style={{
          fontFamily: "var(--kx-font-body)",
          fontSize: "clamp(13px, 2.9cqmin, 38px)",
          fontWeight: 500,
          lineHeight: 1.4,
          textAlign: "left",
          minHeight: "4.2cqmin",
          color: state.visibleText ? fg : "var(--kx-muted)",
        }}
      >
        {state.visibleText ? (
          renderInlineChips(state.visibleText)
        ) : (
          <span>{node.placeholder ?? "Describe what to create..."}</span>
        )}
        {state.caretVisible && isPartVisible(node.parts, "caret") && (
          <span
            aria-hidden="true"
            data-part="caret"
            data-prompt-caret="true"
            style={{
              display: "inline-block",
              width: "0.1em",
              height: "0.95em",
              marginLeft: "0.1em",
              verticalAlign: "-0.12em",
              backgroundColor: "var(--kx-accent)",
            }}
          />
        )}
      </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1.2cqmin",
          flexWrap: "wrap",
        }}
      >
        {showChips ? (
        <div
          data-kintax-id={partId(node.id, "chips")}
          data-part="chips"
          data-prompt-chips="true"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.8cqmin",
            flexWrap: "wrap",
          }}
        >
          {node.chips.map((chip, idx) => {
            const chipCss = enterStyleToCss(
              getEnterStyle(
                "spring-scale",
                localT,
                effectiveDelay + 0.08 + idx * 0.06,
                0.32
              )
            );
            return (
              <span
                key={`${chip}-${idx}`}
                data-prompt-chip={chip}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5cqmin",
                  padding: "0.45cqmin 1.1cqmin",
                  borderRadius: "var(--kx-radius-pill)",
                  backgroundColor: isDark
                    ? "color-mix(in srgb, var(--kx-code-ink) 9%, transparent)"
                    : "color-mix(in srgb, var(--kx-ink) 6%, transparent)",
                  border: `1px solid ${isDark ? "color-mix(in srgb, var(--kx-code-ink) 14%, transparent)" : "var(--kx-surface-border)"}`,
                  fontFamily: "var(--kx-font-mono)",
                  fontSize: "clamp(10px, 2.6cqmin, 24px)",
                  fontWeight: 600,
                  color: "var(--kx-accent)",
                  ...chipCss,
                }}
              >
                <Sparkles
                  aria-hidden="true"
                  style={{ width: "1.7cqmin", height: "1.7cqmin" }}
                />
                <span>{chip}</span>
              </span>
            );
          })}
        </div>
        ) : <div />}

        {showSubmit && (
        <div
          data-kintax-id={partId(node.id, "submit")}
          data-part="submit"
          data-submit-variant={submitVariant ?? (showSubmitLabel && effectiveSubmitLabel ? "text" : "icon")}
          data-prompt-submit="true"
          data-submitted={state.isSubmitted ? "true" : "false"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.7cqmin",
            padding:
              showSubmitLabel && effectiveSubmitLabel
                ? "0.75cqmin 1.6cqmin"
                : "0.85cqmin",
            minWidth: "4.2cqmin",
            minHeight: "4.2cqmin",
            borderRadius: "var(--kx-radius-pill)",
            backgroundColor: state.isSubmitted ? "var(--kx-success)" : "var(--kx-accent)",
            color: state.isSubmitted ? "var(--kx-success-ink)" : "var(--kx-accent-ink)",
            fontFamily: "var(--kx-font-mono)",
            fontSize: "clamp(11px, 2.6cqmin, 26px)",
            fontWeight: 700,
            transform: `scale(${state.submitScale})`,
            transformOrigin: "center center",
            marginLeft: "auto",
            flexShrink: 0,
            ...(partOverrideToCss(submitOv) as CSSProperties),
          }}
        >
          {showSubmitIcon && (
            state.isSubmitted ? (
              <Check
                data-part="icon"
                aria-hidden="true"
                style={{ width: "2.2cqmin", height: "2.2cqmin" }}
              />
            ) : submitIconName === "send" ? (
              <Send
                data-part="icon"
                aria-hidden="true"
                style={{ width: "2.1cqmin", height: "2.1cqmin" }}
              />
            ) : submitIconName === "sparkles" ? (
              <Sparkles
                data-part="icon"
                aria-hidden="true"
                style={{ width: "2.1cqmin", height: "2.1cqmin" }}
              />
            ) : (
              <ArrowUp
                data-part="icon"
                aria-hidden="true"
                style={{ width: "2.2cqmin", height: "2.2cqmin" }}
              />
            )
          )}
          {showSubmitLabel && effectiveSubmitLabel && (
            <span data-part="label">{effectiveSubmitLabel}</span>
          )}
        </div>
        )}
      </div>
    </div>
  );
};
