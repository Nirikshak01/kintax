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
  const isDark = themeTokens.isDark;
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const state = computeAIGlowPromptState(node, localT, inGrid ? parentDelay : 0);
  const glowColor = node.glowColor ?? "#3B82F6";
  const lastChar = state.typed.slice(-1);
  const prefixText = state.typed.slice(0, -1);

  const cardStyle: CSSProperties = {
    position: "relative",
    width: "min(76cqw, 100%)",
    margin: "0 auto",
    borderRadius: "clamp(16px, 2.4cqmin, 28px)",
    background: isDark
      ? "linear-gradient(160deg, rgba(20, 22, 29, 0.9) 0%, rgba(12, 13, 18, 0.94) 100%)"
      : "linear-gradient(160deg, rgba(255, 255, 255, 0.94) 0%, rgba(248, 250, 252, 0.98) 100%)",
    backdropFilter: "blur(20px) saturate(150%)",
    WebkitBackdropFilter: "blur(20px) saturate(150%)",
    border: isDark
      ? "1px solid rgba(255, 255, 255, 0.12)"
      : "1px solid rgba(15, 23, 42, 0.09)",
    boxShadow: isDark
      ? `0 22px 54px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255,255,255,0.12), 0 0 28px ${glowColor}16`
      : `0 20px 46px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255,255,255,0.95)`,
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
      {/* Subtle top-edge optical reflection */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "-28%",
          left: `${20 + state.progress * 45}%`,
          width: "48%",
          height: "75%",
          background: `radial-gradient(circle, ${glowColor}${isDark ? "22" : "14"} 0%, transparent 72%)`,
          filter: "blur(26px)",
          pointerEvents: "none",
        }}
      />

      {/* Active typed line with soft focus halo */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "clamp(28px, 4.4cqmin, 56px)",
          display: "flex",
          alignItems: "center",
          fontFamily: "var(--kx-font-sans)",
          fontSize: "clamp(18px, 3.2cqmin, 40px)",
          fontWeight: 500,
          lineHeight: 1.25,
          letterSpacing: "-0.025em",
          color: isDark ? "#F8FAFC" : "#0F172A",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        <span>
          {prefixText}
          {lastChar && (
            <span
              style={{
                color: isDark ? "#FFFFFF" : "#0F172A",
                textShadow: isDark ? `0 0 12px ${glowColor}66` : "none",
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
              boxShadow: isDark ? `0 0 8px ${glowColor}88` : "none",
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
            borderTop: isDark
              ? "1px solid rgba(255, 255, 255, 0.08)"
              : "1px solid rgba(15, 23, 42, 0.07)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "clamp(6px, 1cqmin, 12px)", flexWrap: "wrap" }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.45em",
                padding: "0.38em 0.72em",
                borderRadius: "999px",
                backgroundColor: isDark ? "rgba(255, 255, 255, 0.07)" : "rgba(15, 23, 42, 0.04)",
                border: isDark ? "1px solid rgba(255, 255, 255, 0.12)" : "1px solid rgba(15, 23, 42, 0.08)",
                color: isDark ? "#CBD5E1" : "#475569",
                fontFamily: "var(--kx-font-sans)",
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
                  borderRadius: "999px",
                  backgroundColor: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(15, 23, 42, 0.04)",
                  border: isDark ? "1px solid rgba(255, 255, 255, 0.11)" : "1px solid rgba(15, 23, 42, 0.08)",
                  color: isDark ? "#E2E8F0" : "#1E293B",
                  fontFamily: "var(--kx-font-sans)",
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
                borderRadius: "999px",
                backgroundColor: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(15, 23, 42, 0.04)",
                border: isDark ? "1px solid rgba(255, 255, 255, 0.11)" : "1px solid rgba(15, 23, 42, 0.08)",
                color: isDark ? "#CBD5E1" : "#475569",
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
              borderRadius: "999px",
              background: state.progress >= 1
                ? glowColor
                : isDark
                  ? "rgba(255, 255, 255, 0.14)"
                  : "rgba(15, 23, 42, 0.12)",
              color: "#FFFFFF",
              boxShadow: state.progress >= 1 ? `0 6px 18px ${glowColor}44` : "none",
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
