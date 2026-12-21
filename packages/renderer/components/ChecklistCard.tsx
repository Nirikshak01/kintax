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

  const isDark =
    node.cardTheme === "dark"
      ? true
      : node.cardTheme === "light"
        ? false
        : themeTokens.isDark;

  const cardStyle: CSSProperties = {
    width: "min(62cqw, 100%)",
    margin: "0 auto",
    borderRadius: "clamp(18px, 2.8cqmin, 32px)",
    backgroundColor: isDark ? "rgba(18, 19, 24, 0.94)" : "#FFFFFF",
    border: isDark
      ? "1px solid rgba(255, 255, 255, 0.1)"
      : "1px solid rgba(15, 23, 42, 0.08)",
    boxShadow: isDark
      ? "0 24px 64px rgba(0, 0, 0, 0.52)"
      : "0 20px 54px rgba(15, 23, 42, 0.08)",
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
            fontFamily: "var(--kx-font-sans)",
            fontWeight: 700,
            fontSize: "clamp(14px, 2cqmin, 24px)",
            color: isDark ? "#F8FAFC" : "#0F172A",
            paddingBottom: "clamp(6px, 1cqmin, 12px)",
            borderBottom: isDark
              ? "1px solid rgba(255, 255, 255, 0.08)"
              : "1px solid rgba(15, 23, 42, 0.08)",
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
                borderRadius: "clamp(10px, 1.6cqmin, 18px)",
                backgroundColor: isChecked
                  ? isDark
                    ? "rgba(255, 255, 255, 0.05)"
                    : "rgba(15, 23, 42, 0.04)"
                  : "transparent",
                borderBottom:
                  idx < node.items.length - 1
                    ? isDark
                      ? "1px dashed rgba(255, 255, 255, 0.1)"
                      : "1px dashed rgba(15, 23, 42, 0.1)"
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
                    : isDark
                      ? "2px dashed rgba(255, 255, 255, 0.34)"
                      : "2px dashed rgba(15, 23, 42, 0.28)",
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
                      stroke="#FFFFFF"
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
                  fontFamily: "var(--kx-font-sans)",
                  fontWeight: 600,
                  fontSize: "clamp(15px, 2.4cqmin, 30px)",
                  color: isDark ? "#F8FAFC" : "#111827",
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
                      backgroundColor: isDark ? "#F8FAFC" : "#111827",
                      borderRadius: "999px",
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
