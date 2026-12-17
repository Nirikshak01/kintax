import React from "react";
import type { CSSProperties } from "react";
import type { VectorStageNode } from "../../lang/types";
import {
  clamp,
  deterministicUnit,
  easeInOutQuint,
  enterStyleToCss,
  getEnterStyle,
  spring,
} from "../core/physics";
import { useSceneTime } from "./context";

export interface VectorStageMetrics {
  elapsed: number;
  burstScale: number;
  spinDeg: number;
  radarAngleDeg: number;
  bezierDot: { x: number; y: number };
  bezierDrawRatio: number;
  cubeRotate: { x: number; y: number; z: number };
}

export function computeVectorStageMetrics(
  node: VectorStageNode,
  localT: number,
  parentDelay = 0
): VectorStageMetrics {
  const effectiveDelay = parentDelay + node.delay;
  const elapsed = Math.max(0, localT - effectiveDelay);
  const spd = Math.max(0.1, node.speed);

  const burstScale = Number(
    clamp(spring(localT, { preset: "snappy", delay: effectiveDelay }), 0, 1.15).toFixed(4)
  );
  const spinDeg = Number(((elapsed * 26 * spd) % 360).toFixed(2));
  const radarAngleDeg = Number(((elapsed * 125 * spd) % 360).toFixed(2));

  // Cubic Bezier S-curve preview dot in 0..200 viewBox space:
  // P0=(28, 168), P1=(82, 168), P2=(118, 32), P3=(172, 32)
  const rawU = (elapsed * 0.55 * spd) % 1;
  const u = easeInOutQuint(rawU);
  const inv = 1 - u;
  const p0 = { x: 28, y: 168 };
  const p1 = { x: 82 + Math.sin(elapsed * 2.1 * spd) * 14, y: 168 };
  const p2 = { x: 118 - Math.sin(elapsed * 2.1 * spd) * 14, y: 32 };
  const p3 = { x: 172, y: 32 };

  const bezX =
    inv * inv * inv * p0.x +
    3 * inv * inv * u * p1.x +
    3 * inv * u * u * p2.x +
    u * u * u * p3.x;
  const bezY =
    inv * inv * inv * p0.y +
    3 * inv * inv * u * p1.y +
    3 * inv * u * u * p2.y +
    u * u * u * p3.y;

  const bezierDrawRatio = Number(clamp(elapsed / 0.7, 0, 1).toFixed(4));

  const cubeRotate = {
    x: Number((22 + elapsed * 38 * spd).toFixed(2)),
    y: Number((-28 + elapsed * 54 * spd).toFixed(2)),
    z: Number((Math.sin(elapsed * 0.9 * spd) * 14).toFixed(2)),
  };

  return {
    elapsed,
    burstScale,
    spinDeg,
    radarAngleDeg,
    bezierDot: { x: Number(bezX.toFixed(2)), y: Number(bezY.toFixed(2)) },
    bezierDrawRatio,
    cubeRotate,
  };
}

const RADAR_BLIPS = Array.from({ length: 5 }, (_, i) => {
  const angle = deterministicUnit("radar-a", i) * 360;
  const radius = 26 + deterministicUnit("radar-r", i) * 52;
  const rad = (angle * Math.PI) / 180;
  return {
    angle,
    cx: 100 + Math.cos(rad) * radius,
    cy: 100 + Math.sin(rad) * radius,
  };
});

export const VectorStageView: React.FC<{ node: VectorStageNode }> = ({
  node,
}) => {
  const { localT, parentDelay, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const isPortrait = aspect === "9:16";
  const primary = node.color ?? "var(--kx-accent)";
  const secondary = node.secondaryColor ?? "var(--kx-secondary)";
  const metrics = computeVectorStageMetrics(node, localT, inGrid ? parentDelay : parentDelay);
  const stageSize = inGrid
    ? isPortrait
      ? "min(34cqw, 28cqh)"
      : "min(30cqw, 40cqh)"
    : isPortrait
      ? "min(68cqw, 34cqh)"
      : "min(52cqw, 48cqh)";

  const labelPosition = node.labelPosition ?? "inside";
  const labelGap = node.labelGap ?? 1.4;

  const wrapStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: `${labelGap}cqmin`,
    width: "100%",
    maxWidth: isPortrait ? "min(80cqw, 100%)" : "min(76cqw, 100%)",
    margin: "0 auto",
    position: "relative",
    ...enterCss,
  };

  const renderPreset = (): React.ReactNode => {
    switch (node.preset) {
      case "starburst": {
        const rays = 20;
        const pulse = 1 + Math.sin(metrics.elapsed * 3.5 * node.speed) * 0.06 * node.intensity;
        return (
          <svg
            viewBox="0 0 200 200"
            style={{ width: stageSize, height: stageSize, overflow: "visible" }}
          >
            <g
              transform={`translate(100 100) rotate(${metrics.spinDeg}) scale(${(metrics.burstScale * pulse).toFixed(4)})`}
            >
              {Array.from({ length: rays }, (_, i) => {
                const angle = (i / rays) * 360;
                const len = i % 2 === 0 ? 84 : 58;
                const w = i % 2 === 0 ? 5.5 : 3;
                return (
                  <polygon
                    key={i}
                    points={`0,-${len} ${w},0 -${w},0`}
                    fill={i % 2 === 0 ? primary : secondary}
                    fillOpacity={i % 2 === 0 ? 0.92 : 0.68}
                    transform={`rotate(${angle})`}
                  />
                );
              })}
              <circle
                cx="0"
                cy="0"
                r="20"
                fill="var(--kx-bg-elevated)"
                stroke={primary}
                strokeWidth="3"
              />
              <circle cx="0" cy="0" r="8" fill={primary} />
            </g>
          </svg>
        );
      }

      case "radar": {
        return (
          <svg
            viewBox="0 0 200 200"
            style={{ width: stageSize, height: stageSize, overflow: "visible" }}
          >
            <defs>
              <linearGradient id={`${node.id}-sweep`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={primary} stopOpacity="0" />
                <stop offset="100%" stopColor={primary} stopOpacity="0.55" />
              </linearGradient>
            </defs>
            {[28, 54, 80].map((r) => (
              <circle
                key={r}
                cx="100"
                cy="100"
                r={r}
                fill="none"
                stroke="var(--kx-surface-border)"
                strokeWidth="1.4"
              />
            ))}
            <line x1="12" y1="100" x2="188" y2="100" stroke="var(--kx-surface-border)" strokeWidth="1" />
            <line x1="100" y1="12" x2="100" y2="188" stroke="var(--kx-surface-border)" strokeWidth="1" />

            {/* 60-deg sweeping radar wedge */}
            <g transform={`rotate(${metrics.radarAngleDeg} 100 100)`}>
              <path
                d="M 100 100 L 100 20 A 80 80 0 0 1 169.28 60 Z"
                fill={`url(#${node.id}-sweep)`}
              />
              <line
                x1="100"
                y1="100"
                x2="169.28"
                y2="60"
                stroke={primary}
                strokeWidth="2.2"
              />
            </g>

            {RADAR_BLIPS.map((b, i) => {
              const delta = ((metrics.radarAngleDeg - b.angle) + 360) % 360;
              const glow = clamp(1 - delta / 140, 0.18, 1);
              return (
                <g key={i}>
                  <circle
                    cx={b.cx}
                    cy={b.cy}
                    r={3.2 + glow * 2.5}
                    fill={primary}
                    fillOpacity={glow}
                  />
                  <circle
                    cx={b.cx}
                    cy={b.cy}
                    r={7 * glow}
                    fill="none"
                    stroke={primary}
                    strokeOpacity={glow * 0.6}
                    strokeWidth="1.2"
                  />
                </g>
              );
            })}
            <circle cx="100" cy="100" r="4" fill={primary} />
          </svg>
        );
      }

      case "bezier-editor": {
        const osc = Math.sin(metrics.elapsed * 2.1 * node.speed) * 14;
        const p1x = 82 + osc;
        const p2x = 118 - osc;
        const pathD = `M 28 168 C ${p1x.toFixed(1)} 168, ${p2x.toFixed(1)} 32, 172 32`;
        const pathLen = 240;
        const dashOffset = pathLen * (1 - metrics.bezierDrawRatio);

        return (
          <svg
            viewBox="0 0 200 200"
            style={{
              width: stageSize,
              height: stageSize,
              backgroundColor: "var(--kx-bg-elevated)",
              borderRadius: "var(--kx-radius-card)",
              border: "1px solid var(--kx-surface-border)",
              boxShadow: "var(--kx-shadow-card)",
            }}
          >
            {[40, 80, 120, 160].map((v) => (
              <React.Fragment key={v}>
                <line x1={v} y1="16" x2={v} y2="184" stroke="var(--kx-surface-border)" strokeWidth="1" />
                <line x1="16" y1={v} x2="184" y2={v} stroke="var(--kx-surface-border)" strokeWidth="1" />
              </React.Fragment>
            ))}

            {/* Tangent Handles */}
            <line x1="28" y1="168" x2={p1x} y2="168" stroke={secondary} strokeWidth="1.6" strokeDasharray="3 3" />
            <line x1="172" y1="32" x2={p2x} y2="32" stroke={secondary} strokeWidth="1.6" strokeDasharray="3 3" />

            {/* Animated Cubic Bezier Curve */}
            <path
              d={pathD}
              fill="none"
              stroke={primary}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={pathLen}
              strokeDashoffset={dashOffset}
            />

            {/* Anchors & Control Points */}
            <rect x="23" y="163" width="10" height="10" rx="2" fill="var(--kx-ink)" />
            <rect x="167" y="27" width="10" height="10" rx="2" fill="var(--kx-ink)" />
            <circle cx={p1x} cy="168" r="5.5" fill="var(--kx-bg-elevated)" stroke={secondary} strokeWidth="2.4" />
            <circle cx={p2x} cy="32" r="5.5" fill="var(--kx-bg-elevated)" stroke={secondary} strokeWidth="2.4" />

            {/* Sliding Preview Dot */}
            <circle
              cx={metrics.bezierDot.x}
              cy={metrics.bezierDot.y}
              r="7.5"
              fill={primary}
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </svg>
        );
      }

      case "wireframe-cube": {
        const half = isPortrait ? "13cqw" : "10cqw";
        const faceSize = isPortrait ? "26cqw" : "20cqw";
        const faceBase: CSSProperties = {
          position: "absolute",
          inset: 0,
          border: `max(1.5px, 0.22cqmin) solid ${primary}`,
          backgroundColor: "var(--kx-highlight)",
          boxShadow: "inset 0 0 1.8cqmin var(--kx-bloom, var(--kx-highlight))",
          backfaceVisibility: "visible",
        };
        const faceTransforms = [
          `translateZ(${half})`,
          `rotateY(180deg) translateZ(${half})`,
          `rotateY(90deg) translateZ(${half})`,
          `rotateY(-90deg) translateZ(${half})`,
          `rotateX(90deg) translateZ(${half})`,
          `rotateX(-90deg) translateZ(${half})`,
        ];

        return (
          <div
            style={{
              width: faceSize,
              height: faceSize,
              perspective: "700px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "3cqmin 0",
            }}
          >
            <div
              style={{
                position: "relative",
                width: "100%",
                height: "100%",
                transformStyle: "preserve-3d",
                transform: `rotateX(${metrics.cubeRotate.x}deg) rotateY(${metrics.cubeRotate.y}deg) rotateZ(${metrics.cubeRotate.z}deg)`,
              }}
            >
              {faceTransforms.map((tf, i) => (
                <div key={i} style={{ ...faceBase, transform: tf }} />
              ))}
            </div>
          </div>
        );
      }

      case "orbit-rings": {
        const angles = [0, 60, -60];
        return (
          <svg
            viewBox="0 0 200 200"
            style={{ width: stageSize, height: stageSize, overflow: "visible" }}
          >
            {angles.map((rot, idx) => {
              const satAngle = ((metrics.elapsed * (1.8 + idx * 0.55) * node.speed) + idx * 2.1);
              const localX = Math.cos(satAngle) * 82;
              const localY = Math.sin(satAngle) * 32;
              const rad = (rot * Math.PI) / 180;
              const rx = 100 + localX * Math.cos(rad) - localY * Math.sin(rad);
              const ry = 100 + localX * Math.sin(rad) + localY * Math.cos(rad);
              return (
                <g key={idx}>
                  <ellipse
                    cx="100"
                    cy="100"
                    rx="82"
                    ry="32"
                    fill="none"
                    stroke={idx === 0 ? primary : secondary}
                    strokeOpacity={0.72}
                    strokeWidth="2"
                    transform={`rotate(${rot} 100 100)`}
                  />
                  <circle
                    cx={rx}
                    cy={ry}
                    r="5.5"
                    fill={idx === 0 ? primary : secondary}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
            <circle cx="100" cy="100" r="14" fill={primary} fillOpacity="0.22" stroke={primary} strokeWidth="2.4" />
            <circle cx="100" cy="100" r="6" fill={primary} />
          </svg>
        );
      }

      case "wave-ribbon":
      default: {
        const strands = 5;
        return (
          <svg
            viewBox="0 0 240 140"
            style={{
              width: isPortrait ? "min(80cqw, 100%)" : "min(68cqw, 100%)",
              height: isPortrait ? "26cqh" : "36cqh",
              overflow: "visible",
            }}
          >
            {Array.from({ length: strands }, (_, sIdx) => {
              const pts: string[] = [];
              const phaseShift = sIdx * 0.65;
              const amp = (22 + sIdx * 4.5) * clamp(node.intensity, 0.25, 1.2);
              for (let x = 0; x <= 240; x += 12) {
                const y =
                  70 +
                  Math.sin((x / 240) * Math.PI * 3.2 + metrics.elapsed * 3.2 * node.speed + phaseShift) *
                    amp;
                pts.push(`${x === 0 ? "M" : "L"} ${x} ${y.toFixed(1)}`);
              }
              return (
                <path
                  key={sIdx}
                  d={pts.join(" ")}
                  fill="none"
                  stroke={sIdx % 2 === 0 ? primary : secondary}
                  strokeWidth={sIdx === 2 ? "3" : "1.8"}
                  strokeOpacity={0.38 + sIdx * 0.14}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        );
      }
    }
  };

  const labelEl =
    node.label && labelPosition !== "none" ? (
      <div
        data-vector-label={labelPosition}
        style={{
          fontFamily: "var(--kx-font-mono)",
          fontSize: "var(--kx-text-caption)",
          fontWeight: 600,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--kx-muted)",
          padding: "0.45cqmin 1.2cqmin",
          borderRadius: "var(--kx-radius-pill)",
          backgroundColor: "var(--kx-surface)",
          border: "1px solid var(--kx-surface-border)",
          whiteSpace: "nowrap",
          ...(labelPosition === "inside"
            ? {
                position: "relative",
              }
            : {}),
        }}
      >
        {node.label}
      </div>
    ) : null;

  return (
    <div
      data-component="VectorStage"
      data-preset={node.preset}
      data-label-position={labelPosition}
      style={wrapStyle}
    >
      {labelPosition === "outside-top" && labelEl}
      <div
        data-vector-frame="true"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        {renderPreset()}
      </div>
      {(labelPosition === "inside" || labelPosition === "outside-bottom") &&
        labelEl}
    </div>
  );
};
