import React from "react";
import type { CSSProperties } from "react";
import type { ChecklistCardNode } from "../../lang/types";
import { clamp, easeOutCubic, enterStyleToCss, getEnterStyle, spring } from "../core/physics";
import { useSceneTime } from "./context";

export const ChecklistCardView: React.FC<{ node: ChecklistCardNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  // Explicit cardTheme prop overrides theme polarity while staying aligned to brand tokens
  const invertCard =
    node.cardTheme === "dark"
      ? !themeTokens.isDark
      : node.cardTheme === "light"
        ? themeTokens.isDark
        : false;
  const cardBg = invertCard ? "var(--kx-ink)" : "var(--kx-surface)";
  const cardInk = invertCard ? "var(--kx-bg)" : "var(--kx-ink)";
  const cardBorder = invertCard
    ? "1px solid color-mix(in srgb, var(--kx-bg) 16%, transparent)"
    : "1px solid var(--kx-surface-border)";

  const cardStyle: CSSProperties = {
    width: "min(62cqw, 100%)",
    margin: "0 auto",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: cardBg,
    border: cardBorder,
    boxShadow: "var(--kx-shadow-elevated)",
    backdropFilter: "blur(18px)",
    WebkitBackdropFilter: "blur(18px)",
    padding: "clamp(14px, 2.6cqmin, 32px)",
    display: "flex",
    flexDirection: "column",
    gap: "clamp(8px, 1.4cqmin, 16px)",
    ...enterCss,
  };

  return (
    <div data-component="ChecklistCard" style={cardStyle}>
      {node.title && (
        <div
          style={{
            fontFamily: "var(--kx-font-body)",
            fontWeight: 700,
            fontSize: "clamp(14px, 2cqmin, 24px)",
            color: cardInk,
            paddingBottom: "clamp(6px, 1cqmin, 12px)",
            borderBottom: cardBorder,
          }}
        >
          {node.title}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "clamp(6px, 1.1cqmin, 12px)" }}>
        {node.items.map((item, idx) => {
          const checkP =
            item.checkAt !== undefined
              ? spring(localT, { preset: "bouncy", delay: parentDelay + item.checkAt })
              : 0;
          const isChecked = item.checkAt !== undefined && localT >= parentDelay + item.checkAt;
          const strikeP =
            item.strikeAt !== undefined
              ? easeOutCubic(clamp((localT - (parentDelay + item.strikeAt)) / 0.28, 0, 1))
              : isChecked
                ? easeOutCubic(clamp((localT - (parentDelay + (item.checkAt ?? 0) + 0.08)) / 0.28, 0, 1))
                : 0;

          return (
            <div
              key={`${item.label}-${idx}`}
              data-checked={isChecked ? "true" : "false"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "clamp(10px, 1.8cqmin, 20px)",
                padding: "clamp(8px, 1.5cqmin, 18px) clamp(10px, 1.8cqmin, 20px)",
                borderRadius: "calc(var(--kx-radius-card) * 0.65)",
                backgroundColor: isChecked
                  ? invertCard
                    ? "color-mix(in srgb, var(--kx-bg) 8%, transparent)"
                    : "color-mix(in srgb, var(--kx-ink) 5%, transparent)"
                  : "transparent",
                borderBottom:
                  idx < node.items.length - 1
                    ? invertCard
                      ? "1px dashed color-mix(in srgb, var(--kx-bg) 18%, transparent)"
                      : "1px dashed var(--kx-surface-border)"
                    : "none",
              }}
            >
              {/* Animated checkbox */}
              <div
                style={{
                  position: "relative",
                  width: "clamp(18px, 2.8cqmin, 30px)",
                  height: "clamp(18px, 2.8cqmin, 30px)",
                  borderRadius: "clamp(5px, 0.8cqmin, 9px)",
                  border: isChecked
                    ? "2px solid var(--kx-accent)"
                    : `2px dashed color-mix(in srgb, ${cardInk} 34%, transparent)`,
                  backgroundColor: isChecked ? "var(--kx-accent)" : "transparent",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  transform: `scale(${(isChecked ? 0.85 + 0.15 * checkP : 1).toFixed(3)})`,
                }}
              >
                {isChecked && (
                  <svg viewBox="0 0 24 24" width="72%" height="72%" aria-hidden="true">
                    <path
                      d="M5 13l4 4L19 7"
                      fill="none"
                      stroke="var(--kx-accent-ink)"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pathLength="100"
                      strokeDasharray="100"
                      strokeDashoffset={(100 - clamp(checkP, 0, 1) * 100).toFixed(1)}
                    />
                  </svg>
                )}
              </div>

              {/* Label with crisp animated strikethrough wipe */}
              <div
                style={{
                  position: "relative",
                  display: "inline-flex",
                  alignItems: "center",
                  fontFamily: "var(--kx-font-body)",
                  fontWeight: 600,
                  fontSize: "clamp(15px, 2.4cqmin, 30px)",
                  color: cardInk,
                  opacity: Number((1 - strikeP * 0.42).toFixed(3)),
                }}
              >
                <span>{item.label}</span>
                {strikeP > 0.01 && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: "52%",
                      height: "clamp(2px, 0.26cqmin, 3px)",
                      width: `${(strikeP * 100).toFixed(1)}%`,
                      backgroundColor: cardInk,
                      borderRadius: "var(--kx-radius-pill)",
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
