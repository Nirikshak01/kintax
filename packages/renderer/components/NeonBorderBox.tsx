import React from "react";
import type { CSSProperties } from "react";
import type { NeonBorderBoxNode } from "../../lang/types";
import { clamp, easeOutCubic, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

const DEFAULT_NEON_COLORS = [
  "#60A5FA",
  "#3B82F6",
  "#93C5FD",
  "#64748B",
  "#3B82F6",
];

/**
 * Pure f(t) helper computing NeonBorderBox perimeter trace progress and conic rotation.
 */
export function computeNeonBorderState(
  node: Pick<NeonBorderBoxNode, "delay" | "speed" | "traceDuration" | "glowIntensity">,
  localT: number,
  parentDelay = 0
): {
  traceProgress: number;
  isTracing: boolean;
  angleDeg: number;
  glowOpacity: number;
  dashOffset: number;
} {
  const elapsed = Math.max(0, localT - (parentDelay + node.delay));
  const traceDur = Math.max(0, node.traceDuration ?? 0.65);
  const traceRaw = traceDur > 0 ? clamp(elapsed / traceDur, 0, 1) : 1;
  const traceProgress = easeOutExpo(traceRaw);
  const isTracing = traceDur > 0 && traceRaw < 1;
  const speed = Number.isFinite(node.speed) ? node.speed : 1;
  const angleDeg = Number((((elapsed * 95 * speed) % 360) + 360) % 360);
  const glow = clamp(node.glowIntensity ?? 0.78, 0, 1);
  const glowOpacity = Number(
    (glow * lerp(0.45, 1, easeOutCubic(clamp(elapsed / 0.4, 0, 1)))).toFixed(4)
  );
  const dashOffset = Number(((1 - traceProgress) * 1000).toFixed(2));
  return { traceProgress, isTracing, angleDeg: Number(angleDeg.toFixed(2)), glowOpacity, dashOffset };
}

export const NeonBorderBoxView: React.FC<{ node: NeonBorderBoxNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const colors = node.colors.length >= 2 ? node.colors : DEFAULT_NEON_COLORS;
  const colorStops = [...colors, colors[0]].join(", ");
  const radius = Math.max(4, node.radius ?? 22);
  const state = computeNeonBorderState(node, localT, inGrid ? parentDelay : 0);

  const outerStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    maxWidth: "100%",
    borderRadius: `${radius}px`,
    padding: "1.5px",
    ...enterCss,
  };

  const conicBg = `conic-gradient(from ${state.angleDeg}deg, ${colorStops})`;

  const innerStyle: CSSProperties = {
    position: "relative",
    zIndex: 2,
    borderRadius: `${Math.max(2, radius - 1.5)}px`,
    background: themeTokens.isDark
      ? "linear-gradient(160deg, rgba(20, 22, 29, 0.9) 0%, rgba(12, 13, 18, 0.94) 100%)"
      : "linear-gradient(160deg, rgba(255, 255, 255, 0.92) 0%, rgba(248, 250, 252, 0.96) 100%)",
    backdropFilter: "blur(20px) saturate(150%)",
    WebkitBackdropFilter: "blur(20px) saturate(150%)",
    boxShadow: themeTokens.isDark
      ? "inset 0 1px 0 rgba(255,255,255,0.14), 0 20px 48px rgba(0,0,0,0.42)"
      : "inset 0 1px 0 rgba(255,255,255,0.92), 0 18px 42px rgba(15,23,42,0.08)",
    padding: "clamp(16px, 2.8cqmin, 36px)",
    display: "flex",
    flexDirection: "column",
    gap: "clamp(10px, 1.8cqmin, 20px)",
    overflow: "hidden",
  };

  return (
    <div
      data-component="NeonBorderBox"
      data-tracing={state.isTracing ? "true" : "false"}
      data-angle={state.angleDeg}
      style={outerStyle}
    >
      {/* Dual-layer soft outer optical rim sheen */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: "-4px",
          borderRadius: `${radius + 4}px`,
          background: conicBg,
          filter: "blur(18px)",
          opacity: Number((state.glowOpacity * (themeTokens.isDark ? 0.22 : 0.14)).toFixed(3)),
          pointerEvents: "none",
          zIndex: 0,
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: "-1px",
          borderRadius: `${radius + 1}px`,
          background: conicBg,
          filter: "blur(6px)",
          opacity: Number((state.glowOpacity * (themeTokens.isDark ? 0.34 : 0.2)).toFixed(3)),
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      {/* Crisp traveling conic perimeter stroke */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: `${radius}px`,
          background: conicBg,
          opacity: Number(lerp(0.25, 1, state.traceProgress).toFixed(3)),
          pointerEvents: "none",
          zIndex: 1,
        }}
      />

      {/* Optional SVG stroke-dashoffset draw-on trace overlay at entrance */}
      {state.isTracing && (
        <svg
          viewBox="0 0 400 200"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            zIndex: 3,
            overflow: "visible",
          }}
        >
          <defs>
            <linearGradient id={`neon-trace-${node.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={colors[0]} />
              <stop offset="50%" stopColor={colors[Math.floor(colors.length / 2)]} />
              <stop offset="100%" stopColor={colors[colors.length - 1]} />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="398"
            height="198"
            rx={Math.min(radius, 36)}
            ry={Math.min(radius, 36)}
            fill="none"
            stroke={`url(#neon-trace-${node.id})`}
            strokeWidth="3.2"
            pathLength="1000"
            strokeDasharray="1000"
            strokeDashoffset={state.dashOffset}
          />
        </svg>
      )}

      <div style={innerStyle}>
        <ComponentListRenderer nodes={node.children} />
      </div>
    </div>
  );
};
