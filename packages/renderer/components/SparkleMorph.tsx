import React from "react";
import type { SparkleMorphNode } from "../../lang/types";
import { clamp, easeInOutQuint, easeOutExpo, lerp } from "../core/physics";
import { SEMANTIC_POINT_COORDS } from "./CursorClick";
import { useSceneTime } from "./context";

export function computeSparkleMorphState(
  node: Pick<SparkleMorphNode, "from" | "to" | "delay" | "duration" | "morphAt">,
  localT: number,
  parentDelay = 0
): {
  xPct: number;
  yPct: number;
  rotDeg: number;
  starScale: number;
  morphProgress: number;
  trail: Array<{ xPct: number; yPct: number; opacity: number; scale: number }>;
} {
  const startPt = SEMANTIC_POINT_COORDS[node.from] ?? SEMANTIC_POINT_COORDS["bottom-left"];
  const endPt = SEMANTIC_POINT_COORDS[node.to] ?? SEMANTIC_POINT_COORDS.center;
  const startT = parentDelay + node.delay;
  const morphAt = parentDelay + Math.max(node.delay + 0.15, node.morphAt ?? node.delay + node.duration);
  const flightDur = Math.max(0.1, morphAt - startT);

  const sampleArc = (uRaw: number) => {
    const u = easeInOutQuint(clamp(uRaw, 0, 1));
    const ctrlX = (startPt.x + endPt.x) * 0.5;
    const ctrlY = Math.min(startPt.y, endPt.y) - 18;
    const inv = 1 - u;
    return {
      x: inv * inv * startPt.x + 2 * inv * u * ctrlX + u * u * endPt.x,
      y: inv * inv * startPt.y + 2 * inv * u * ctrlY + u * u * endPt.y,
    };
  };

  const rawU = clamp((localT - startT) / flightDur, 0, 1);
  const pos = sampleArc(rawU);
  const morphP = easeOutExpo(clamp((localT - morphAt) / 0.36, 0, 1));
  const rotDeg = Number((rawU * 360 + morphP * 90).toFixed(2));
  const starScale = Number((lerp(1.15, 0.9, rawU) * (1 - morphP * 0.55)).toFixed(4));

  const trail: Array<{ xPct: number; yPct: number; opacity: number; scale: number }> = [];
  if (rawU > 0.02 && morphP < 0.85) {
    for (let i = 1; i <= 7; i++) {
      const tu = rawU - i * 0.045;
      if (tu < 0) break;
      const tp = sampleArc(tu);
      trail.push({
        xPct: Number(tp.x.toFixed(2)),
        yPct: Number(tp.y.toFixed(2)),
        opacity: Number(((1 - i / 8) * 0.65 * (1 - morphP)).toFixed(3)),
        scale: Number((1 - i * 0.1).toFixed(3)),
      });
    }
  }

  return {
    xPct: Number(pos.x.toFixed(2)),
    yPct: Number(pos.y.toFixed(2)),
    rotDeg,
    starScale,
    morphProgress: Number(morphP.toFixed(4)),
    trail,
  };
}

export const SparkleMorphView: React.FC<{ node: SparkleMorphNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens } = useSceneTime();
  const glowScale = themeTokens.glow ?? 1;
  const state = computeSparkleMorphState(node, localT, parentDelay);
  const primary = node.color ?? "var(--kx-ink)";
  const trailColor = node.trailColor ?? "var(--kx-accent)";

  if (localT < parentDelay + node.delay) return null;

  return (
    <div
      data-component="SparkleMorph"
      data-morph-progress={state.morphProgress}
      data-audit-ignore="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        zIndex: 22,
      }}
    >
      {/* Soft optical trail dots */}
      {state.trail.map((dot, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          style={{
            position: "absolute",
            left: `${dot.xPct}%`,
            top: `${dot.yPct}%`,
            width: `${(1.5 * dot.scale).toFixed(2)}cqmin`,
            height: `${(1.5 * dot.scale).toFixed(2)}cqmin`,
            transform: "translate(-50%, -50%)",
            borderRadius: "var(--kx-radius-pill)",
            background: `radial-gradient(circle, ${primary} 0%, ${trailColor} 60%, transparent 100%)`,
            opacity: Number((dot.opacity * (glowScale > 0 ? 0.72 : 0.45)).toFixed(3)),
            filter: glowScale > 0 ? "blur(1.5px)" : "none",
          }}
        />
      ))}

      {/* Flying 4-point star morphing into clean glass pill / cursor */}
      <div
        style={{
          position: "absolute",
          left: `${state.xPct}%`,
          top: `${state.yPct}%`,
          transform: "translate(-50%, -50%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {state.morphProgress < 0.98 && (
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            style={{
              width: "5.4cqmin",
              height: "5.4cqmin",
              transform: `rotate(${state.rotDeg}deg) scale(${state.starScale})`,
              opacity: Number((1 - state.morphProgress * 0.95).toFixed(3)),
              filter:
                glowScale > 0
                  ? `drop-shadow(0 4px 10px color-mix(in srgb, ${trailColor} ${Math.round(35 * glowScale)}%, transparent))`
                  : "none",
              overflow: "visible",
            }}
          >
            <path
              d="M32 2 C34 22 42 30 62 32 C42 34 34 42 32 62 C30 42 22 34 2 32 C22 30 30 22 32 2 Z"
              fill={primary}
            />
          </svg>
        )}

        {state.morphProgress > 0.08 && (
          <div
            style={{
              position: "absolute",
              whiteSpace: "nowrap",
              padding:
                node.morphTarget === "cursor"
                  ? "0px"
                  : "clamp(6px, 1cqmin, 12px) clamp(14px, 2.2cqmin, 26px)",
              width: node.morphTarget === "cursor" ? "clamp(3px, 0.45cqmin, 5px)" : "auto",
              height: node.morphTarget === "cursor" ? "clamp(26px, 4.4cqmin, 54px)" : "auto",
              borderRadius: "var(--kx-radius-pill)",
              background:
                node.morphTarget === "cursor"
                  ? trailColor
                  : `linear-gradient(135deg, ${trailColor} 0%, var(--kx-secondary) 100%)`,
              color: "var(--kx-accent-ink)",
              border: node.morphTarget === "cursor" ? "none" : "1px solid var(--kx-surface-border)",
              fontFamily: "var(--kx-font-body)",
              fontWeight: 600,
              fontSize: "max(12px, 1.85cqmin)",
              boxShadow: "var(--kx-shadow-card)",
              opacity: state.morphProgress,
              transform: `scale(${lerp(0.55, 1, state.morphProgress).toFixed(3)})`,
            }}
          >
            {node.morphTarget === "cursor" ? null : node.morphLabel ?? "Generate"}
          </div>
        )}
      </div>
    </div>
  );
};
