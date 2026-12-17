import React from "react";
import type { CSSProperties } from "react";
import type { CursorClickNode, SemanticPoint } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  lerp,
} from "../core/physics";
import { useSceneTime } from "./context";

const SEMANTIC_POINT_COORDS: Record<SemanticPoint, { x: number; y: number }> = {
  "top-left": { x: 18, y: 22 },
  "top-center": { x: 50, y: 20 },
  "top-right": { x: 82, y: 22 },
  "center-left": { x: 20, y: 50 },
  center: { x: 50, y: 50 },
  "center-right": { x: 80, y: 50 },
  "bottom-left": { x: 18, y: 78 },
  "bottom-center": { x: 50, y: 80 },
  "bottom-right": { x: 82, y: 78 },
};

export interface CursorClickState {
  visible: boolean;
  opacity: number;
  xPct: number;
  yPct: number;
  scale: number;
  ripple1Scale: number;
  ripple1Opacity: number;
  ripple2Scale: number;
  ripple2Opacity: number;
  clicked: boolean;
}

export function computeCursorClickState(
  node: CursorClickNode,
  localT: number,
  parentDelay = 0
): CursorClickState {
  const effectiveDelay = parentDelay + node.delay;
  const elapsed = localT - effectiveDelay;

  if (elapsed < 0) {
    const start = SEMANTIC_POINT_COORDS[node.from] ?? SEMANTIC_POINT_COORDS["bottom-right"];
    return {
      visible: false,
      opacity: 0,
      xPct: start.x,
      yPct: start.y,
      scale: 1,
      ripple1Scale: 0.2,
      ripple1Opacity: 0,
      ripple2Scale: 0.2,
      ripple2Opacity: 0,
      clicked: false,
    };
  }

  const start = SEMANTIC_POINT_COORDS[node.from] ?? SEMANTIC_POINT_COORDS["bottom-right"];
  const end = SEMANTIC_POINT_COORDS[node.to] ?? SEMANTIC_POINT_COORDS.center;
  const travelDur = Math.max(0.25, node.clickAt > 0.05 ? node.clickAt : Math.max(0.35, node.duration * 0.7));

  const u = easeInOutQuint(clamp(elapsed / travelDur, 0, 1));
  // Smooth curved quadratic Bezier arc above midpoint
  const ctrlX = (start.x + end.x) * 0.5;
  const ctrlY = Math.min(start.y, end.y) - 14;
  const inv = 1 - u;

  const xPct = inv * inv * start.x + 2 * inv * u * ctrlX + u * u * end.x;
  const yPct = inv * inv * start.y + 2 * inv * u * ctrlY + u * u * end.y;

  const opacity = clamp(easeOutCubic(clamp(elapsed / 0.14, 0, 1)), 0, 1);

  const clickElapsed = elapsed - travelDur;
  const clicked = clickElapsed >= 0;

  let scale = 1;
  let ripple1Scale = 0.25;
  let ripple1Opacity = 0;
  let ripple2Scale = 0.25;
  let ripple2Opacity = 0;

  if (clicked) {
    const dipP = clamp(clickElapsed / 0.22, 0, 1);
    scale = 1 - 0.18 * Math.sin(dipP * Math.PI);

    const r1 = easeOutExpo(clamp(clickElapsed / 0.65, 0, 1));
    ripple1Scale = lerp(0.35, 2.5, r1);
    ripple1Opacity = clamp(1 - r1, 0, 1);

    const r2 = easeOutExpo(clamp((clickElapsed - 0.08) / 0.7, 0, 1));
    ripple2Scale = lerp(0.25, 3.2, r2);
    ripple2Opacity = clickElapsed > 0.08 ? clamp((1 - r2) * 0.85, 0, 1) : 0;
  }

  return {
    visible: true,
    opacity: Number(opacity.toFixed(4)),
    xPct: Number(xPct.toFixed(3)),
    yPct: Number(yPct.toFixed(3)),
    scale: Number(scale.toFixed(4)),
    ripple1Scale: Number(ripple1Scale.toFixed(4)),
    ripple1Opacity: Number(ripple1Opacity.toFixed(4)),
    ripple2Scale: Number(ripple2Scale.toFixed(4)),
    ripple2Opacity: Number(ripple2Opacity.toFixed(4)),
    clicked,
  };
}

export const CursorClickView: React.FC<{ node: CursorClickNode }> = ({
  node,
}) => {
  const { localT, parentDelay } = useSceneTime();
  const state = computeCursorClickState(node, localT, parentDelay);
  const rippleColor = node.rippleColor ?? "var(--kx-accent)";

  const wrapStyle: CSSProperties = {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    zIndex: 28,
    overflow: "hidden",
  };

  if (!state.visible) {
    return <div data-component="CursorClick" style={wrapStyle} />;
  }

  return (
    <div
      data-component="CursorClick"
      data-cursor-style={node.style}
      data-clicked={state.clicked ? "true" : "false"}
      style={wrapStyle}
    >
      <div
        style={{
          position: "absolute",
          left: `${state.xPct}%`,
          top: `${state.yPct}%`,
          opacity: state.opacity,
          transform: `translate3d(-12%, -10%, 0) scale(${state.scale})`,
          transformOrigin: "12% 10%",
        }}
      >
        {/* Dual Concentric Click Ripples */}
        {state.clicked && (
          <svg
            width="6cqmin"
            height="6cqmin"
            viewBox="0 0 60 60"
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-2.6cqmin",
              top: "-2.6cqmin",
              width: "6cqmin",
              height: "6cqmin",
              overflow: "visible",
              pointerEvents: "none",
            }}
          >
            {state.ripple1Opacity > 0.01 && (
              <circle
                cx="30"
                cy="30"
                r={12 * state.ripple1Scale}
                fill="none"
                stroke={rippleColor}
                strokeWidth="2.2"
                strokeOpacity={state.ripple1Opacity}
              />
            )}
            {state.ripple2Opacity > 0.01 && (
              <circle
                cx="30"
                cy="30"
                r={12 * state.ripple2Scale}
                fill="none"
                stroke={rippleColor}
                strokeWidth="1.4"
                strokeOpacity={state.ripple2Opacity}
              />
            )}
          </svg>
        )}

        {/* Cursor Glyph */}
        {node.style === "crosshair" ? (
          <svg
            viewBox="0 0 36 36"
            style={{
              width: "3.4cqmin",
              height: "3.4cqmin",
              display: "block",
              filter: "drop-shadow(0 0.4cqmin 0.8cqmin rgba(0,0,0,0.45))",
            }}
          >
            <circle
              cx="18"
              cy="18"
              r="11"
              fill="none"
              stroke="var(--kx-ink)"
              strokeWidth="2"
            />
            <line x1="18" y1="2" x2="18" y2="10" stroke="var(--kx-accent)" strokeWidth="2.2" />
            <line x1="18" y1="26" x2="18" y2="34" stroke="var(--kx-accent)" strokeWidth="2.2" />
            <line x1="2" y1="18" x2="10" y2="18" stroke="var(--kx-accent)" strokeWidth="2.2" />
            <line x1="26" y1="18" x2="34" y2="18" stroke="var(--kx-accent)" strokeWidth="2.2" />
            <circle cx="18" cy="18" r="2.6" fill="var(--kx-accent)" />
          </svg>
        ) : node.style === "dot" ? (
          <div
            style={{
              width: "2.4cqmin",
              height: "2.4cqmin",
              borderRadius: "999px",
              backgroundColor: "var(--kx-accent)",
              border: "max(1.5px, 0.25cqmin) solid #FFFFFF",
              boxShadow: "0 0 1.4cqmin var(--kx-bloom, var(--kx-highlight)), 0 0.4cqmin 1cqmin rgba(0,0,0,0.35)",
            }}
          />
        ) : (
          <svg
            viewBox="0 0 28 32"
            style={{
              width: "3.2cqmin",
              height: "3.6cqmin",
              display: "block",
              filter: "drop-shadow(0 0.45cqmin 0.9cqmin rgba(0,0,0,0.42))",
            }}
          >
            <path
              d="M3 2 L24 14.5 L14.5 17.2 L10.2 27.5 Z"
              fill="#FFFFFF"
              stroke="#0A0A0A"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </svg>
        )}

        {/* Optional Tooltip Badge */}
        {node.label && (
          <div
            style={{
              position: "absolute",
              left: "2.6cqmin",
              top: "2.4cqmin",
              whiteSpace: "nowrap",
              padding: "0.45cqmin 1.1cqmin",
              borderRadius: "var(--kx-radius-pill)",
              backgroundColor: "var(--kx-bg-elevated)",
              color: "var(--kx-ink)",
              border: "1px solid var(--kx-surface-border)",
              boxShadow: "var(--kx-shadow-card)",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              fontWeight: 600,
              lineHeight: 1.2,
            }}
          >
            {node.label}
          </div>
        )}
      </div>
    </div>
  );
};
