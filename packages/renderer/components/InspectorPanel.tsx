import React from "react";
import type { CSSProperties } from "react";
import type { InspectorControl, InspectorPanelNode } from "../../lang/types";
import { clamp, easeInOutQuint, easeOutCubic, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useDragTargets, useSceneTime } from "./context";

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
  const dragTargets = useDragTargets();
  const activeDrag = dragTargets.find(
    (d) => d.targetId === node.id || d.targetId.startsWith(`${node.id}:slider`)
  );
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const invertCard =
    node.cardTheme === "dark"
      ? !themeTokens.isDark
      : node.cardTheme === "light"
        ? themeTokens.isDark
        : false;

  const panelBg = invertCard ? "var(--kx-ink)" : "var(--kx-surface)";
  const panelBorder = invertCard
    ? "color-mix(in srgb, var(--kx-bg) 16%, transparent)"
    : "var(--kx-surface-border)";
  const textPrimary = invertCard ? "var(--kx-bg)" : "var(--kx-ink)";
  const textMuted = invertCard
    ? "color-mix(in srgb, var(--kx-bg) 68%, transparent)"
    : "var(--kx-muted)";
  const trackBg = invertCard
    ? "color-mix(in srgb, var(--kx-bg) 16%, transparent)"
    : "color-mix(in srgb, var(--kx-ink) 10%, transparent)";
  const accent = "var(--kx-accent)";

  const containerStyle: CSSProperties = {
    width: "100%",
    maxWidth: "clamp(260px, 38cqmin, 420px)",
    margin: "0 auto",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: panelBg,
    backdropFilter: "blur(18px)",
    WebkitBackdropFilter: "blur(18px)",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: panelBorder,
    boxShadow: "var(--kx-shadow-elevated)",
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
              borderRadius: "var(--kx-radius-pill)",
              backgroundColor: trackBg,
            }}
          />
          <span
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "var(--kx-radius-pill)",
              backgroundColor: trackBg,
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
                const sliderProg = activeDrag
                  ? easeInOutQuint(
                      clamp(
                        (localT - activeDrag.grabAt) /
                          Math.max(0.05, activeDrag.releaseAt - activeDrag.grabAt),
                        0,
                        1
                      )
                    )
                  : prog;
                const startNum = typeof ctrl.value === "number" ? ctrl.value : Number(ctrl.value) || 0;
                const targetNum =
                  typeof ctrl.animateTo === "number"
                    ? ctrl.animateTo
                    : ctrl.animateTo !== undefined
                      ? Number(ctrl.animateTo) || startNum
                      : startNum;
                const min = ctrl.min ?? 0;
                const max = ctrl.max ?? 100;
                const current = lerp(startNum, targetNum, sliderProg);
                const pct = clamp(((current - min) / Math.max(0.0001, max - min)) * 100, 0, 100);
                const displayVal = `${Math.round(current * 10) / 10}${ctrl.unit ?? ""}`;

                return (
                  <div
                    key={`${node.id}-c-${sIdx}-${cIdx}`}
                    data-part="slider"
                    data-slider-progress={sliderProg.toFixed(4)}
                    data-slider-value={displayVal}
                    data-drag-synced={activeDrag ? "true" : undefined}
                    style={{ display: "flex", flexDirection: "column", gap: "6px" }}
                  >
                    <div style={rowStyle}>
                      <span style={{ color: textMuted }}>{ctrl.label}</span>
                      <span
                        data-part="value"
                        style={{
                          fontFamily: themeTokens.fonts.mono,
                          fontVariantNumeric: "tabular-nums",
                          fontWeight: 600,
                          color: textPrimary,
                        }}
                      >
                        {displayVal}
                      </span>
                    </div>
                    <div
                      style={{
                        position: "relative",
                        height: "6px",
                        borderRadius: "var(--kx-radius-pill)",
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
                          borderRadius: "var(--kx-radius-pill)",
                          backgroundColor: accent,
                        }}
                      />
                      <div
                        data-part="knob"
                        data-knob-pct={pct.toFixed(2)}
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: `${pct.toFixed(2)}%`,
                          width: "12px",
                          height: "12px",
                          borderRadius: "var(--kx-radius-pill)",
                          backgroundColor: "var(--kx-accent-ink)",
                          border: "2px solid var(--kx-accent)",
                          boxShadow: "var(--kx-shadow-card)",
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
                        borderRadius: "var(--kx-radius-pill)",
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
                          borderRadius: "var(--kx-radius-pill)",
                          backgroundColor: "var(--kx-accent-ink)",
                          boxShadow: "var(--kx-shadow-card)",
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
