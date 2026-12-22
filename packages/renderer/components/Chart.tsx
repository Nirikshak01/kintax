import React, { useRef } from "react";
import type { CSSProperties } from "react";
import type { ChartDatum, ChartNode } from "../../lang/types";
import {
  clamp,
  easeOutCubic,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
  lerp,
  spring,
} from "../core/physics";
import { useAutoFitText, useSceneTime } from "./context";

interface Point2D {
  x: number;
  y: number;
}

/**
 * Generates a smooth cubic Bezier SVG path through ordered points
 * and provides exact (x, y) evaluation along the segments for the lead dot.
 */
function buildCubicSegments(points: Point2D[]): Array<{
  p0: Point2D;
  cp1: Point2D;
  cp2: Point2D;
  p3: Point2D;
}> {
  if (points.length < 2) return [];
  const segs: Array<{ p0: Point2D; cp1: Point2D; cp2: Point2D; p3: Point2D }> = [];

  for (let i = 0; i < points.length - 1; i++) {
    const pPrev = points[Math.max(0, i - 1)];
    const p0 = points[i];
    const p3 = points[i + 1];
    const pNext = points[Math.min(points.length - 1, i + 2)];

    const tension = 0.2;
    const cp1: Point2D = {
      x: p0.x + (p3.x - pPrev.x) * tension,
      y: p0.y + (p3.y - pPrev.y) * tension,
    };
    const cp2: Point2D = {
      x: p3.x - (pNext.x - p0.x) * tension,
      y: p3.y - (pNext.y - p0.y) * tension,
    };
    segs.push({ p0, cp1, cp2, p3 });
  }
  return segs;
}

function segmentsToSvgPath(
  segs: Array<{ p0: Point2D; cp1: Point2D; cp2: Point2D; p3: Point2D }>
): string {
  if (segs.length === 0) return "";
  let d = `M ${segs[0].p0.x.toFixed(2)} ${segs[0].p0.y.toFixed(2)}`;
  for (const s of segs) {
    d += ` C ${s.cp1.x.toFixed(2)} ${s.cp1.y.toFixed(2)}, ${s.cp2.x.toFixed(2)} ${s.cp2.y.toFixed(2)}, ${s.p3.x.toFixed(2)} ${s.p3.y.toFixed(2)}`;
  }
  return d;
}

function evalCubicPoint(
  segs: Array<{ p0: Point2D; cp1: Point2D; cp2: Point2D; p3: Point2D }>,
  progress: number
): Point2D | null {
  if (segs.length === 0) return null;
  const clamped = clamp(progress, 0, 1);
  const scaled = clamped * segs.length;
  const idx = Math.min(segs.length - 1, Math.floor(scaled));
  const u = clamp(scaled - idx, 0, 1);
  const { p0, cp1, cp2, p3 } = segs[idx];
  const inv = 1 - u;

  const x =
    inv * inv * inv * p0.x +
    3 * inv * inv * u * cp1.x +
    3 * inv * u * u * cp2.x +
    u * u * u * p3.x;
  const y =
    inv * inv * inv * p0.y +
    3 * inv * inv * u * cp1.y +
    3 * inv * u * u * cp2.y +
    u * u * u * p3.y;

  return { x, y };
}

const RingChartSvg: React.FC<{
  data: ChartDatum[];
  localT: number;
  delay: number;
  duration: number;
  showValues: boolean;
}> = ({ data, localT, delay, duration, showValues }) => {
  const sweep = spring(localT, { preset: "editorial", delay });
  const total = Math.max(
    1,
    data.reduce((acc, d) => acc + Math.max(0, d.value), 0)
  );
  const isSingleProgress = data.length === 1 && data[0].value <= 100;
  const radius = 84;
  const cx = 140;
  const cy = 120;

  const palette = [
    "var(--kx-accent)",
    "var(--kx-secondary)",
    "var(--kx-warning)",
    "color-mix(in srgb, var(--kx-accent) 60%, var(--kx-ink))",
  ];

  const primaryVal = data[0]?.value ?? 0;
  const displayVal = isSingleProgress
    ? `${Math.round(lerp(0, primaryVal, clamp(sweep, 0, 1)))}%`
    : `${Math.round(lerp(0, total, clamp(sweep, 0, 1)))}`;

  let runningOffset = 0;

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg
        viewBox="0 0 280 240"
        style={{ width: "100%", height: "auto", maxHeight: "36cqh", overflow: "visible" }}
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="var(--kx-surface-border)"
          strokeWidth="18"
        />

        {isSingleProgress ? (
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={data[0].color ?? "var(--kx-accent)"}
            strokeWidth="18"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${clamp((primaryVal / 100) * sweep, 0, 1).toFixed(4)} 1`}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        ) : (
          data.map((d, idx) => {
            const frac = Math.max(0, d.value) / total;
            const gap = data.length > 1 ? 0.015 : 0;
            const arcLen = Math.max(0, (frac - gap) * clamp(sweep, 0, 1.05));
            const offset = -runningOffset;
            runningOffset += frac;

            return (
              <circle
                key={`${d.label}-${idx}`}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={d.color ?? palette[idx % palette.length]}
                strokeWidth="18"
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={`${arcLen.toFixed(4)} 1`}
                strokeDashoffset={offset.toFixed(4)}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            );
          })
        )}
      </svg>

      {showValues && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
            gap: "0.2cqmin",
          }}
        >
          <span
            style={{
              fontFamily: "var(--kx-font-display)",
              fontSize: "var(--kx-text-headline)",
              fontWeight: 700,
              lineHeight: 1,
              color: "var(--kx-ink)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {displayVal}
          </span>
          {data[0]?.label && (
            <span
              style={{
                fontFamily: "var(--kx-font-mono)",
                fontSize: "var(--kx-text-caption)",
                fontWeight: 600,
                color: "var(--kx-muted)",
              }}
            >
              {isSingleProgress ? data[0].label : "TOTAL"}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export const ChartView: React.FC<{ node: ChartNode }> = ({ node }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const titleRef = useRef<HTMLDivElement>(null);
  useAutoFitText(titleRef, [node.title, inGrid], "var(--kx-text-caption)");
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );

  const isRing = node.chartType === "ring" || node.chartType === "donut";
  const isBar = node.chartType === "bar";
  const isLineLike =
    node.chartType === "line" ||
    node.chartType === "area" ||
    node.chartType === "spark";

  const width = 560;
  const height = 220;
  const padLeft = 24;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 16;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    1,
    ...node.data.map((d) => Math.abs(d.value))
  );

  const cardStyle: CSSProperties = {
    width: "100%",
    maxWidth: "min(72cqw, 100%)",
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: "var(--kx-gap-sm)",
    backgroundColor: "var(--kx-surface)",
    border: "1px solid var(--kx-surface-border)",
    borderRadius: "var(--kx-radius-card)",
    padding: "var(--kx-pad-sm)",
    boxShadow: "var(--kx-shadow-card)",
    ...enterCss,
  };

  // Line / Area / Spark computation
  const linePoints: Point2D[] = node.data.map((d, idx) => {
    const x =
      node.data.length === 1
        ? padLeft + plotW * 0.5
        : padLeft + (idx / (node.data.length - 1)) * plotW;
    const y = padTop + plotH - (Math.max(0, d.value) / maxVal) * plotH;
    return { x, y };
  });

  const lineSegs = buildCubicSegments(linePoints);
  const linePath = segmentsToSvgPath(lineSegs);
  const areaPath =
    linePoints.length >= 2
      ? `${linePath} L ${linePoints[linePoints.length - 1].x.toFixed(2)} ${(padTop + plotH).toFixed(2)} L ${linePoints[0].x.toFixed(2)} ${(padTop + plotH).toFixed(2)} Z`
      : "";

  const drawProgress = easeOutExpo(
    clamp((localT - effectiveDelay) / Math.max(0.2, Math.min(node.duration, 0.9)), 0, 1)
  );
  const leadDot = evalCubicPoint(lineSegs, drawProgress);
  const clipId = `kx-chart-clip-${node.id}`;
  const gradId = `kx-chart-grad-${node.id}`;

  return (
    <div
      data-component="Chart"
      data-chart-type={node.chartType}
      style={cardStyle}
    >
      {node.title && (
        <div
          ref={titleRef}
          data-base-font-size="var(--kx-text-caption)"
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontWeight: 600,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--kx-muted)",
            textWrap: "balance",
          }}
        >
          {node.title}
        </div>
      )}

      {isRing ? (
        <RingChartSvg
          data={node.data}
          localT={localT}
          delay={effectiveDelay}
          duration={node.duration}
          showValues={node.showValues}
        />
      ) : (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "0.7cqmin" }}>
          {node.showValues && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${Math.max(1, node.data.length)}, minmax(0, 1fr))`,
                gap: "0.4cqmin",
                width: "100%",
              }}
            >
              {node.data.map((d, idx) => {
                const pointThreshold =
                  node.data.length <= 1 ? 0 : idx / (node.data.length - 1);
                const valVisible = isBar
                  ? easeOutCubic(clamp((localT - (effectiveDelay + idx * 0.06)) / 0.25, 0, 1))
                  : drawProgress >= pointThreshold * 0.85
                    ? 1
                    : 0;
                return (
                  <div
                    key={`val-${d.label}-${idx}`}
                    style={{
                      textAlign: "center",
                      fontFamily: "var(--kx-font-mono)",
                      fontSize: "var(--kx-text-caption)",
                      fontWeight: 700,
                      color: "var(--kx-ink)",
                      fontVariantNumeric: "tabular-nums",
                      opacity: valVisible,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {d.value}
                  </div>
                );
              })}
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{
              width: "100%",
              height: "auto",
              maxHeight: "34cqh",
              display: "block",
              overflow: "visible",
            }}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--kx-accent)" stopOpacity="0.38" />
                <stop offset="100%" stopColor="var(--kx-accent)" stopOpacity="0.0" />
              </linearGradient>
              <clipPath id={clipId}>
                <rect
                  x={padLeft - 4}
                  y={0}
                  width={(plotW + 8) * drawProgress}
                  height={height}
                />
              </clipPath>
            </defs>

            {/* Subtle horizontal grid */}
            {node.showGrid &&
              [0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const gy = padTop + plotH * (1 - frac);
                return (
                  <line
                    key={frac}
                    x1={padLeft}
                    y1={gy}
                    x2={padLeft + plotW}
                    y2={gy}
                    stroke="var(--kx-surface-border)"
                    strokeWidth="1"
                    strokeDasharray={frac === 0 ? undefined : "4 4"}
                  />
                );
              })}

            {/* Bar Chart */}
            {isBar &&
              node.data.map((d, idx) => {
                const stepW = plotW / Math.max(1, node.data.length);
                const barW = Math.min(64, stepW * 0.56);
                const bx = padLeft + idx * stepW + (stepW - barW) / 2;
                const barDelay = effectiveDelay + idx * 0.06;
                const s = clamp(spring(localT, { preset: "snappy", delay: barDelay }), 0, 1.06);
                const fullH = (Math.max(0, d.value) / maxVal) * plotH;
                const currH = Math.max(2, fullH * s);
                const by = padTop + plotH - currH;
                const fill = d.color ?? "var(--kx-accent)";

                return (
                  <g key={`${d.label}-${idx}`}>
                    <rect
                      x={bx}
                      y={by}
                      width={barW}
                      height={currH}
                      rx="7"
                      fill={fill}
                      fillOpacity="0.9"
                    />
                    <rect
                      x={bx + 2}
                      y={by}
                      width={Math.max(4, barW - 4)}
                      height="4"
                      rx="2"
                      fill="#FFFFFF"
                      fillOpacity="0.55"
                    />
                  </g>
                );
              })}

            {/* Line / Area / Spark Chart */}
            {isLineLike && linePath && (
              <>
                {(node.chartType === "area" || node.chartType === "line") && areaPath && (
                  <path
                    d={areaPath}
                    fill={`url(#${gradId})`}
                    clipPath={`url(#${clipId})`}
                  />
                )}

                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--kx-accent)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  strokeDasharray="1"
                  strokeDashoffset={(1 - drawProgress).toFixed(4)}
                />

                {/* Moving glowing lead dot */}
                {leadDot && drawProgress > 0.01 && (
                  <g>
                    <circle
                      cx={leadDot.x}
                      cy={leadDot.y}
                      r="11"
                      fill="var(--kx-accent)"
                      fillOpacity="0.26"
                    />
                    <circle
                      cx={leadDot.x}
                      cy={leadDot.y}
                      r="5"
                      fill="var(--kx-accent)"
                      stroke="var(--kx-bg-elevated)"
                      strokeWidth="2.5"
                    />
                  </g>
                )}
              </>
            )}
          </svg>

          {node.chartType !== "spark" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${Math.max(1, node.data.length)}, minmax(0, 1fr))`,
                gap: "0.4cqmin",
                width: "100%",
              }}
            >
              {node.data.map((d, idx) => (
                <div
                  key={`lbl-${d.label}-${idx}`}
                  style={{
                    textAlign: "center",
                    fontFamily: "var(--kx-font-mono)",
                    fontSize: "var(--kx-text-caption)",
                    fontWeight: 500,
                    color: "var(--kx-muted)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {d.label}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
