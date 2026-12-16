import React from "react";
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
import { useSceneTime } from "./context";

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
    "#F59E0B",
    "#8B5CF6",
  ];

  const primaryVal = data[0]?.value ?? 0;
  const displayVal = isSingleProgress
    ? `${Math.round(lerp(0, primaryVal, clamp(sweep, 0, 1)))}%`
    : `${Math.round(lerp(0, total, clamp(sweep, 0, 1)))}`;

  let runningOffset = 0;

  return (
    <svg
      viewBox="0 0 280 240"
      style={{ width: "100%", height: "auto", maxHeight: "38cqh", overflow: "visible" }}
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

      {showValues && (
        <>
          <text
            x={cx}
            y={cy + 4}
            textAnchor="middle"
            fill="var(--kx-ink)"
            style={{
              fontFamily: "var(--kx-font-display)",
              fontSize: "34px",
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {displayVal}
          </text>
          {data[0]?.label && (
            <text
              x={cx}
              y={cy + 26}
              textAnchor="middle"
              fill="var(--kx-muted)"
              style={{
                fontFamily: "var(--kx-font-mono)",
                fontSize: "12px",
                fontWeight: 500,
              }}
            >
              {isSingleProgress ? data[0].label : "TOTAL"}
            </text>
          )}
        </>
      )}
    </svg>
  );
};

export const ChartView: React.FC<{ node: ChartNode }> = ({ node }) => {
  const { localT, parentDelay } = useSceneTime();
  const effectiveDelay = parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(node.enter, localT, effectiveDelay, Math.min(node.duration, 0.5))
  );

  const isRing = node.chartType === "ring" || node.chartType === "donut";
  const isBar = node.chartType === "bar";
  const isLineLike =
    node.chartType === "line" ||
    node.chartType === "area" ||
    node.chartType === "spark";

  const width = 560;
  const height = 280;
  const padLeft = 36;
  const padRight = 36;
  const padTop = 36;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    1,
    ...node.data.map((d) => Math.abs(d.value))
  );

  const cardStyle: CSSProperties = {
    width: "100%",
    maxWidth: "min(64cqw, 92cqw)",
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
    clamp((localT - effectiveDelay) / Math.max(0.2, node.duration), 0, 1)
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
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontWeight: 600,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--kx-muted)",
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
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{
            width: "100%",
            height: "auto",
            maxHeight: "42cqh",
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
              const barDelay = effectiveDelay + idx * 0.08;
              const s = clamp(spring(localT, { preset: "snappy", delay: barDelay }), 0, 1.06);
              const fullH = (Math.max(0, d.value) / maxVal) * plotH;
              const currH = Math.max(2, fullH * s);
              const by = padTop + plotH - currH;
              const fill = d.color ?? "var(--kx-accent)";
              const labelOpacity = easeOutCubic(clamp((localT - barDelay - 0.15) / 0.25, 0, 1));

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
                  {/* Glowing top cap */}
                  <rect
                    x={bx + 2}
                    y={by}
                    width={Math.max(4, barW - 4)}
                    height="4"
                    rx="2"
                    fill="#FFFFFF"
                    fillOpacity="0.55"
                  />
                  {node.showValues && (
                    <text
                      x={bx + barW / 2}
                      y={by - 8}
                      textAnchor="middle"
                      fill="var(--kx-ink)"
                      opacity={labelOpacity}
                      style={{
                        fontFamily: "var(--kx-font-mono)",
                        fontSize: "13px",
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {d.value}
                    </text>
                  )}
                  <text
                    x={bx + barW / 2}
                    y={padTop + plotH + 22}
                    textAnchor="middle"
                    fill="var(--kx-muted)"
                    style={{
                      fontFamily: "var(--kx-font-mono)",
                      fontSize: "12px",
                      fontWeight: 500,
                    }}
                  >
                    {d.label}
                  </text>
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
                strokeWidth="4"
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

              {/* Axis labels */}
              {node.chartType !== "spark" &&
                node.data.map((d, idx) => {
                  const pt = linePoints[idx];
                  const pointThreshold =
                    node.data.length <= 1 ? 0 : idx / (node.data.length - 1);
                  const ptVisible = drawProgress >= pointThreshold;
                  return (
                    <g key={`${d.label}-${idx}`}>
                      <text
                        x={pt.x}
                        y={padTop + plotH + 24}
                        textAnchor="middle"
                        fill="var(--kx-muted)"
                        style={{
                          fontFamily: "var(--kx-font-mono)",
                          fontSize: "12px",
                        }}
                      >
                        {d.label}
                      </text>
                      {node.showValues && ptVisible && (
                        <text
                          x={pt.x}
                          y={pt.y - 12}
                          textAnchor="middle"
                          fill="var(--kx-ink)"
                          style={{
                            fontFamily: "var(--kx-font-mono)",
                            fontSize: "12px",
                            fontWeight: 700,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {d.value}
                        </text>
                      )}
                    </g>
                  );
                })}
            </>
          )}
        </svg>
      )}
    </div>
  );
};
