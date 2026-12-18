import React from "react";
import type { CSSProperties } from "react";
import type { NodeFlowNode } from "../../lang/types";
import {
  clamp,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
} from "../core/physics";
import { useSceneTime } from "./context";
import { partId } from "./targets";

export interface NodeFlowState {
  activeIdx: number;
  pulseOffset: number;
  beamProgress: number;
}

export function computeNodeFlowState(
  node: NodeFlowNode,
  localT: number,
  parentDelay = 0
): NodeFlowState {
  const effectiveDelay = parentDelay + node.delay;
  const elapsed = Math.max(0, localT - effectiveDelay);
  const count = Math.max(1, node.nodes.length);

  const activeIdx =
    node.activeIndex >= 0
      ? Math.min(count - 1, node.activeIndex)
      : Math.floor(elapsed / 0.85) % count;

  const pulseOffset = Number(((elapsed * 56) % 100).toFixed(2));
  const beamProgress = Number(((elapsed * 0.85) % 1).toFixed(4));

  return {
    activeIdx,
    pulseOffset,
    beamProgress,
  };
}

function renderNodeIcon(icon: string | undefined, idx: number, isActive: boolean): React.ReactNode {
  const stroke = isActive ? "var(--kx-accent-ink)" : "var(--kx-accent)";
  switch (icon) {
    case "code":
      return (
        <svg viewBox="0 0 20 20" style={{ width: "1.6cqmin", height: "1.6cqmin" }}>
          <path
            d="M7 5L2.5 10L7 15M13 5L17.5 10L13 15"
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "zap":
    case "spark":
      return (
        <svg viewBox="0 0 20 20" style={{ width: "1.6cqmin", height: "1.6cqmin" }}>
          <path
            d="M11 2L4 11H10L9 18L16 9H10L11 2Z"
            fill="none"
            stroke={stroke}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "layers":
      return (
        <svg viewBox="0 0 20 20" style={{ width: "1.6cqmin", height: "1.6cqmin" }}>
          <path
            d="M10 3L17 7L10 11L3 7L10 3ZM3 10.5L10 14.5L17 10.5M3 14L10 18L17 14"
            fill="none"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <span
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontWeight: 700,
            color: stroke,
          }}
        >
          {String(idx + 1).padStart(2, "0")}
        </span>
      );
  }
}

export const NodeFlowView: React.FC<{ node: NodeFlowNode }> = ({ node }) => {
  const { localT, parentDelay, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, Math.min(node.duration, 0.45))
  );

  const isVertical = node.direction === "vertical" || aspect === "9:16";
  const state = computeNodeFlowState(node, localT, parentDelay);
  const items = node.nodes.slice(0, 5);
  const isFive = items.length >= 5;

  const containerStyle: CSSProperties = {
    display: "flex",
    flexDirection: isVertical ? "column" : "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    maxWidth: isVertical ? "min(78cqw, 100%)" : isFive ? "min(86cqw, 100%)" : "min(80cqw, 100%)",
    minWidth: 0,
    boxSizing: "border-box",
    margin: "0 auto",
    gap: 0,
    ...enterCss,
  };

  return (
    <div
      data-component="NodeFlow"
      data-direction={isVertical ? "vertical" : "horizontal"}
      data-active-index={state.activeIdx}
      style={containerStyle}
    >
      {items.map((item, idx) => {
        const cardDelay = effectiveDelay + idx * 0.08;
        const cardEnter = enterStyleToCss(
          getEnterStyle("spring-scale", localT, cardDelay, 0.4)
        );
        const isActive = idx === state.activeIdx;
        const dotPos = clamp(state.beamProgress * 100, 0, 100);
        const connDraw =
          node.enter === "svg-draw-on"
            ? easeOutExpo(clamp((localT - (cardDelay + 0.05)) / 0.35, 0, 1))
            : 1;

        return (
          <React.Fragment key={item.id ?? `${item.label}-${idx}`}>
            <div
              data-flow-node={idx}
              data-kintax-id={partId(node.id, `node-${idx}`)}
              data-active={isActive ? "true" : "false"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: isFive && !isVertical ? "0.75cqmin" : "1.2cqmin",
                padding: isVertical
                  ? isFive
                    ? "1.05cqmin 1.7cqmin"
                    : "1.3cqmin 2.0cqmin"
                  : isFive
                    ? "1.05cqmin 1.15cqmin"
                    : "1.4cqmin 1.7cqmin",
                minWidth: 0,
                width: isVertical ? "100%" : undefined,
                maxWidth: isVertical ? "min(76cqw, 100%)" : isFive ? "min(22cqw, 100%)" : "min(24cqw, 100%)",
                boxSizing: "border-box",
                flexShrink: isVertical ? 0 : 1,
                borderRadius: "var(--kx-radius-card)",
                backgroundColor: isActive ? "var(--kx-bg-elevated)" : "var(--kx-surface)",
                border: isActive
                  ? "max(1.5px, 0.2cqmin) solid var(--kx-accent)"
                  : "1px solid var(--kx-surface-border)",
                boxShadow: isActive
                  ? "0 0 2.4cqmin var(--kx-bloom, var(--kx-highlight)), var(--kx-shadow-elevated)"
                  : "var(--kx-shadow-card)",
                ...cardEnter,
              }}
            >
              <div
                style={{
                  width: isFive && !isVertical ? "3.2cqmin" : "4.4cqmin",
                  height: isFive && !isVertical ? "3.2cqmin" : "4.4cqmin",
                  borderRadius: "0.85cqmin",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  backgroundColor: isActive
                    ? "var(--kx-accent)"
                    : "var(--kx-highlight)",
                }}
              >
                {renderNodeIcon(item.icon, idx, isActive)}
              </div>

              <div style={{ minWidth: 0, textAlign: "left" }}>
                <div
                  style={{
                    fontFamily: "var(--kx-font-body)",
                    fontSize: "var(--kx-text-body)",
                    fontWeight: 700,
                    color: "var(--kx-ink)",
                    lineHeight: 1.15,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {item.label}
                </div>
                {item.sublabel && (
                  <div
                    style={{
                      fontFamily: "var(--kx-font-mono)",
                      fontSize: "var(--kx-text-caption)",
                      color: isActive ? "var(--kx-accent)" : "var(--kx-muted)",
                      lineHeight: 1.25,
                      marginTop: "0.2cqmin",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {item.sublabel}
                  </div>
                )}
              </div>
            </div>

            {idx < items.length - 1 && (
              <svg
                aria-hidden="true"
                data-connector-direction={isVertical ? "vertical" : "horizontal"}
                viewBox={isVertical ? "0 0 24 44" : "0 0 64 24"}
                style={{
                  width: isVertical ? "2.4cqmin" : isFive ? "2.1cqw" : "4.4cqw",
                  height: isVertical ? (isFive ? "2.6cqh" : "3.6cqh") : "2.4cqmin",
                  flexShrink: 0,
                  overflow: "visible",
                }}
              >
                {isVertical ? (
                  <>
                    <line
                      x1="12"
                      y1="2"
                      x2="12"
                      y2="32"
                      stroke="var(--kx-surface-border)"
                      strokeWidth="2.2"
                    />
                    <line
                      x1="12"
                      y1="2"
                      x2="12"
                      y2="32"
                      stroke="var(--kx-accent)"
                      strokeWidth="2.4"
                      strokeDasharray={
                        node.enter === "svg-draw-on"
                          ? "30"
                          : node.beamStyle === "solid"
                            ? undefined
                            : "5 5"
                      }
                      strokeDashoffset={
                        node.enter === "svg-draw-on"
                          ? Number(((1 - connDraw) * 30).toFixed(2))
                          : node.beamStyle === "solid"
                            ? undefined
                            : -state.pulseOffset
                      }
                      strokeOpacity={0.9}
                    />
                    <polygon
                      data-connector-arrow="vertical"
                      points="6.5,31 12,42 17.5,31"
                      fill="var(--kx-accent)"
                    />
                    {node.beamStyle === "pulse" && (
                      <circle
                        cx="12"
                        cy={lerpConnector(2, 31, dotPos / 100)}
                        r="3.2"
                        fill="var(--kx-accent)"
                      />
                    )}
                  </>
                ) : (
                  <>
                    <line
                      x1="2"
                      y1="12"
                      x2="51"
                      y2="12"
                      stroke="var(--kx-surface-border)"
                      strokeWidth="2.2"
                    />
                    <line
                      x1="2"
                      y1="12"
                      x2="51"
                      y2="12"
                      stroke="var(--kx-accent)"
                      strokeWidth="2.4"
                      strokeDasharray={
                        node.enter === "svg-draw-on"
                          ? "49"
                          : node.beamStyle === "solid"
                            ? undefined
                            : "6 5"
                      }
                      strokeDashoffset={
                        node.enter === "svg-draw-on"
                          ? Number(((1 - connDraw) * 49).toFixed(2))
                          : node.beamStyle === "solid"
                            ? undefined
                            : -state.pulseOffset
                      }
                      strokeOpacity={0.9}
                    />
                    <polygon
                      data-connector-arrow="horizontal"
                      points="50,6.5 62,12 50,17.5"
                      fill="var(--kx-accent)"
                    />
                    {node.beamStyle === "pulse" && (
                      <circle
                        cx={lerpConnector(2, 50, dotPos / 100)}
                        cy="12"
                        r="3.4"
                        fill="var(--kx-accent)"
                      />
                    )}
                  </>
                )}
              </svg>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

function lerpConnector(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}
