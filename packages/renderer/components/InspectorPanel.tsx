import React from "react";
import type { CSSProperties } from "react";
import type { InspectorControl, InspectorPanelNode } from "../../lang/types";
import { clamp, easeOutCubic, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) evaluator for animated InspectorPanel control values.
 */
export function computeInspectorControlProgress(
  control: Pick<InspectorControl, "at" | "animateTo">,
  elapsed: number
): number {
  if (control.animateTo === undefined || control.at === undefined) return 0;
  return easeOutCubic(clamp((elapsed - control.at) / 0.45, 0, 1));
}

export const InspectorPanelView: React.FC<{ node: InspectorPanelNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const isDark =
    node.cardTheme === "dark"
      ? true
      : node.cardTheme === "light"
        ? false
        : themeTokens.isDark;

  const panelBg = isDark ? "rgba(17, 19, 24, 0.96)" : "rgba(255, 255, 255, 0.97)";
  const panelBorder = isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(15, 23, 42, 0.1)";
  const textPrimary = isDark ? "#F3F4F6" : "#0F172A";
  const textMuted = isDark ? "rgba(203, 213, 225, 0.62)" : "rgba(51, 65, 85, 0.65)";
  const trackBg = isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(15, 23, 42, 0.1)";
  const accent = themeTokens.colors.accent;

  const containerStyle: CSSProperties = {
    width: "100%",
    maxWidth: "clamp(260px, 38cqmin, 420px)",
    margin: "0 auto",
    borderRadius: "clamp(12px, 2cqmin, 20px)",
    backgroundColor: panelBg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: panelBorder,
    boxShadow: isDark
      ? "0 24px 60px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255,255,255,0.08)"
      : "0 20px 44px rgba(15, 23, 42, 0.12)",
    overflow: "hidden",
    fontFamily: themeTokens.fonts.body,
    color: textPrimary,
    ...enterCss,
  };

  return (
    <div data-component="InspectorPanel" style={containerStyle}>
      {/* Header bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "clamp(10px, 1.8cqmin, 16px) clamp(12px, 2cqmin, 18px)",
          borderBottomWidth: "1px",
          borderBottomStyle: "solid",
          borderBottomColor: panelBorder,
        }}
      >
        <span
          style={{
            fontSize: "clamp(11px, 1.45cqmin, 14px)",
            fontWeight: 700,
            letterSpacing: "0.02em",
          }}
        >
          {node.title}
        </span>
        <div style={{ display: "flex", gap: "5px" }}>
          <span
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "999px",
              backgroundColor: isDark ? "rgba(255,255,255,0.2)" : "rgba(15,23,42,0.18)",
            }}
          />
          <span
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "999px",
              backgroundColor: isDark ? "rgba(255,255,255,0.2)" : "rgba(15,23,42,0.18)",
            }}
          />
        </div>
      </div>

      {/* Sections */}
      <div>
        {node.sections.map((section, sIdx) => (
          <div
            key={`${node.id}-sec-${sIdx}`}
            style={{
              padding: "clamp(10px, 1.7cqmin, 15px) clamp(12px, 2cqmin, 18px)",
              borderTopWidth: sIdx > 0 ? "1px" : "0px",
              borderTopStyle: "solid",
              borderTopColor: panelBorder,
              display: "flex",
              flexDirection: "column",
              gap: "clamp(8px, 1.3cqmin, 12px)",
            }}
          >
            <div
              style={{
                fontFamily: themeTokens.fonts.mono,
                fontSize: "clamp(9px, 1.1cqmin, 11px)",
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: textMuted,
              }}
            >
              {section.label}
            </div>

            {section.controls.map((ctrl, cIdx) => {
              const prog = computeInspectorControlProgress(ctrl, elapsed);
              const rowStyle: CSSProperties = {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                fontSize: "clamp(11px, 1.4cqmin, 13px)",
              };

              if (ctrl.type === "slider") {
                const startNum = typeof ctrl.value === "number" ? ctrl.value : Number(ctrl.value) || 0;
                const targetNum =
                  typeof ctrl.animateTo === "number"
                    ? ctrl.animateTo
                    : ctrl.animateTo !== undefined
                      ? Number(ctrl.animateTo) || startNum
                      : startNum;
                const min = ctrl.min ?? 0;
                const max = ctrl.max ?? 100;
                const current = lerp(startNum, targetNum, prog);
                const pct = clamp(((current - min) / Math.max(0.0001, max - min)) * 100, 0, 100);

                return (
                  <div key={`${node.id}-c-${sIdx}-${cIdx}`} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={rowStyle}>
                      <span style={{ color: textMuted }}>{ctrl.label}</span>
                      <span
                        style={{
                          fontFamily: themeTokens.fonts.mono,
                          fontVariantNumeric: "tabular-nums",
                          fontWeight: 600,
                          color: textPrimary,
                        }}
                      >
                        {Math.round(current * 10) / 10}
                        {ctrl.unit ?? ""}
                      </span>
                    </div>
                    <div
                      style={{
                        position: "relative",
                        height: "6px",
                        borderRadius: "999px",
                        backgroundColor: trackBg,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: `${pct.toFixed(2)}%`,
                          borderRadius: "999px",
                          backgroundColor: accent,
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: `${pct.toFixed(2)}%`,
                          width: "12px",
                          height: "12px",
                          borderRadius: "999px",
                          backgroundColor: "#FFFFFF",
                          boxShadow: "0 1px 4px rgba(0,0,0,0.45)",
                          transform: "translate(-50%, -50%)",
                        }}
                      />
                    </div>
                  </div>
                );
              }

              if (ctrl.type === "toggle") {
                const startOn = Boolean(ctrl.value);
                const endOn = ctrl.animateTo !== undefined ? Boolean(ctrl.animateTo) : startOn;
                const activeRatio = lerp(startOn ? 1 : 0, endOn ? 1 : 0, prog);
                const isActive = activeRatio > 0.5;

                return (
                  <div key={`${node.id}-c-${sIdx}-${cIdx}`} style={rowStyle}>
                    <span style={{ color: textMuted }}>{ctrl.label}</span>
                    <div
                      style={{
                        position: "relative",
                        width: "34px",
                        height: "18px",
                        borderRadius: "999px",
                        backgroundColor: isActive ? accent : trackBg,
                        flexShrink: 0,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: "2px",
                          left: `${(2 + activeRatio * 16).toFixed(2)}px`,
                          width: "14px",
                          height: "14px",
                          borderRadius: "999px",
                          backgroundColor: "#FFFFFF",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.35)",
                        }}
                      />
                    </div>
                  </div>
                );
              }

              if (ctrl.type === "color") {
                const colorVal =
                  prog >= 0.5 && ctrl.animateTo !== undefined
                    ? String(ctrl.animateTo)
                    : String(ctrl.value);

                return (
                  <div key={`${node.id}-c-${sIdx}-${cIdx}`} style={rowStyle}>
                    <span style={{ color: textMuted }}>{ctrl.label}</span>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        fontFamily: themeTokens.fonts.mono,
                        fontSize: "clamp(10px, 1.2cqmin, 12px)",
                      }}
                    >
                      <span
                        style={{
                          width: "14px",
                          height: "14px",
                          borderRadius: "4px",
                          backgroundColor: colorVal,
                          borderWidth: "1px",
                          borderStyle: "solid",
                          borderColor: panelBorder,
                        }}
                      />
                      <span>{colorVal.toUpperCase()}</span>
                    </div>
                  </div>
                );
              }

              // "select" or "number"
              const displayValue =
                ctrl.type === "number" && typeof ctrl.value === "number"
                  ? `${Math.round(
                      lerp(
                        ctrl.value,
                        typeof ctrl.animateTo === "number" ? ctrl.animateTo : ctrl.value,
                        prog
                      ) * 10
                    ) / 10}${ctrl.unit ?? ""}`
                  : prog >= 0.5 && ctrl.animateTo !== undefined
                    ? String(ctrl.animateTo)
                    : String(ctrl.value);

              return (
                <div key={`${node.id}-c-${sIdx}-${cIdx}`} style={rowStyle}>
                  <span style={{ color: textMuted }}>{ctrl.label}</span>
                  <span
                    style={{
                      padding: "3px 8px",
                      borderRadius: "6px",
                      backgroundColor: trackBg,
                      fontFamily: themeTokens.fonts.mono,
                      fontVariantNumeric: "tabular-nums",
                      fontSize: "clamp(10px, 1.2cqmin, 12px)",
                      fontWeight: 600,
                      color: textPrimary,
                    }}
                  >
                    {displayValue}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
