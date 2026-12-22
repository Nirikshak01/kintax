import React from "react";
import type { CSSProperties } from "react";
import type { AIGlowPromptNode } from "../../lang/types";
import { Link2, ChevronDown, Plus, ArrowUp } from "lucide-react";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export function computeAIGlowPromptState(
  node: Pick<AIGlowPromptNode, "prompt" | "typingStart" | "cps" | "delay">,
  localT: number,
  parentDelay = 0
): {
  typed: string;
  charCount: number;
  progress: number;
  caretOpacity: number;
  isTyping: boolean;
} {
  const start = parentDelay + node.delay + Math.max(0, node.typingStart ?? 0.25);
  const cps = Math.max(2, node.cps ?? 18);
  const elapsed = Math.max(0, localT - start);
  const total = node.prompt.length;
  const charCount = Math.min(total, Math.floor(elapsed * cps));
  const typed = node.prompt.slice(0, charCount);
  const progress = total > 0 ? clamp(charCount / total, 0, 1) : 1;
  const isTyping = localT >= start && charCount < total;
  const caretOpacity =
    localT < start
      ? 0
      : isTyping
        ? 1
        : Number((0.45 + 0.55 * Math.sin(localT * 6.2)).toFixed(3));
  return { typed, charCount, progress: Number(progress.toFixed(4)), caretOpacity, isTyping };
}

export const AIGlowPromptView: React.FC<{ node: AIGlowPromptNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const glowScale = themeTokens.glow ?? 1;
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const state = computeAIGlowPromptState(node, localT, inGrid ? parentDelay : 0);
  const glowColor = node.glowColor ?? "var(--kx-accent)";
  const lastChar = state.typed.slice(-1);
  const prefixText = state.typed.slice(0, -1);

  const cardStyle: CSSProperties = {
    position: "relative",
    width: "min(76cqw, 100%)",
    margin: "0 auto",
    borderRadius: "var(--kx-radius-card)",
    background: "var(--kx-surface)",
    backdropFilter: "blur(20px) saturate(140%)",
    WebkitBackdropFilter: "blur(20px) saturate(140%)",
    border: "1px solid var(--kx-surface-border)",
    boxShadow:
      glowScale > 0
        ? `var(--kx-shadow-elevated), 0 0 ${Math.round(28 * glowScale)}px color-mix(in srgb, ${glowColor} ${Math.round(22 * glowScale)}%, transparent)`
        : "var(--kx-shadow-elevated)",
    padding: "clamp(16px, 2.8cqmin, 34px)",
    display: "flex",
    flexDirection: "column",
    gap: "clamp(14px, 2.2cqmin, 26px)",
    overflow: "hidden",
    ...enterCss,
  };

  return (
    <div
      data-component="AIGlowPrompt"
      data-typed-count={state.charCount}
      data-typing={state.isTyping ? "true" : "false"}
      style={cardStyle}
    >
      {/* Subtle top-edge optical reflection scaled by brand glow */}
      {glowScale > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "-28%",
            left: `${20 + state.progress * 45}%`,
            width: "48%",
            height: "75%",
            background: `radial-gradient(circle, color-mix(in srgb, ${glowColor} ${Math.round(24 * glowScale)}%, transparent) 0%, transparent 72%)`,
            filter: "blur(26px)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Active typed line with soft focus halo */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "clamp(28px, 4.4cqmin, 56px)",
          display: "flex",
          alignItems: "center",
          fontFamily: "var(--kx-font-body)",
          fontSize: "clamp(18px, 3.2cqmin, 40px)",
          fontWeight: 500,
          lineHeight: 1.25,
          letterSpacing: "-0.025em",
          color: "var(--kx-ink)",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        <span>
          {prefixText}
          {lastChar && (
            <span
              style={{
                color: "var(--kx-ink)",
                textShadow:
                  glowScale > 0
                    ? `0 0 ${Math.round(12 * glowScale)}px color-mix(in srgb, ${glowColor} ${Math.round(45 * glowScale)}%, transparent)`
                    : "none",
              }}
            >
              {lastChar}
            </span>
          )}
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: "clamp(2px, 0.26cqmin, 3px)",
              height: "1.05em",
              marginLeft: "0.1em",
              verticalAlign: "-0.14em",
              borderRadius: "2px",
              backgroundColor: glowColor,
              boxShadow:
                glowScale > 0
                  ? `0 0 ${Math.round(8 * glowScale)}px color-mix(in srgb, ${glowColor} ${Math.round(55 * glowScale)}%, transparent)`
                  : "none",
              opacity: state.caretOpacity,
            }}
          />
        </span>
      </div>

      {node.showToolbar && (
        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "clamp(8px, 1.4cqmin, 16px)",
            paddingTop: "clamp(8px, 1.2cqmin, 14px)",
            borderTop: "1px solid var(--kx-surface-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "clamp(6px, 1cqmin, 12px)", flexWrap: "wrap" }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.45em",
                padding: "0.38em 0.72em",
                borderRadius: "var(--kx-radius-pill)",
                backgroundColor: "color-mix(in srgb, var(--kx-ink) 6%, transparent)",
                border: "1px solid var(--kx-surface-border)",
                color: "var(--kx-muted)",
                fontFamily: "var(--kx-font-body)",
                fontSize: "max(12px, 1.55cqmin)",
              }}
            >
              <Link2 size={14} strokeWidth={2} />
            </div>
            {(node.pills.length > 0 ? node.pills : ["Model", "Style"]).map((pill, idx) => (
              <div
                key={`${pill}-${idx}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35em",
                  padding: "0.35em 0.78em",
                  borderRadius: "var(--kx-radius-pill)",
                  backgroundColor: "color-mix(in srgb, var(--kx-ink) 6%, transparent)",
                  border: "1px solid var(--kx-surface-border)",
                  color: "var(--kx-ink)",
                  fontFamily: "var(--kx-font-body)",
                  fontSize: "max(12px, 1.55cqmin)",
                  fontWeight: 500,
                }}
              >
                <span>{pill}</span>
                <ChevronDown size={13} strokeWidth={2} opacity={0.7} />
              </div>
            ))}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "clamp(24px, 3cqmin, 34px)",
                height: "clamp(24px, 3cqmin, 34px)",
                borderRadius: "var(--kx-radius-pill)",
                backgroundColor: "color-mix(in srgb, var(--kx-ink) 6%, transparent)",
                border: "1px solid var(--kx-surface-border)",
                color: "var(--kx-muted)",
              }}
            >
              <Plus size={14} strokeWidth={2} />
            </div>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "clamp(28px, 3.6cqmin, 42px)",
              height: "clamp(28px, 3.6cqmin, 42px)",
              borderRadius: "var(--kx-radius-pill)",
              background:
                state.progress >= 1
                  ? glowColor
                  : "color-mix(in srgb, var(--kx-ink) 14%, transparent)",
              color: state.progress >= 1 ? "var(--kx-accent-ink)" : "var(--kx-ink)",
              boxShadow:
                state.progress >= 1 && glowScale > 0
                  ? `0 6px 18px color-mix(in srgb, ${glowColor} ${Math.round(35 * glowScale)}%, transparent)`
                  : "none",
              flexShrink: 0,
            }}
          >
            <ArrowUp size={16} strokeWidth={2.5} />
          </div>
        </div>
      )}
    </div>
  );
};
