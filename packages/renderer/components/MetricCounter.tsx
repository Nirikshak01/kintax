import React from "react";
import type { CSSProperties } from "react";
import type { MetricCounterNode } from "../../lang/types";
import {
  clamp,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
  lerp,
} from "../core/physics";
import { useSceneTime } from "./context";

export function computeMetricCounterValue(
  from: number,
  value: number,
  duration: number,
  localT: number,
  delay = 0
): number {
  const countDuration = clamp(Math.min(duration, 0.8), 0.15, 0.8);
  const progress = easeOutExpo(
    clamp((localT - delay) / countDuration, 0, 1)
  );
  return lerp(from, value, progress);
}

export const MetricCounterView: React.FC<{ node: MetricCounterNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );

  const currentValue = computeMetricCounterValue(
    node.from,
    node.value,
    node.duration,
    localT,
    effectiveDelay
  );

  const formatted = currentValue.toLocaleString("en-US", {
    minimumFractionDigits: node.decimals,
    maximumFractionDigits: node.decimals,
  });

  const trendColors: Record<MetricCounterNode["trendTone"], string> = {
    up: "var(--kx-success)",
    down: "var(--kx-danger)",
    neutral: "var(--kx-ink)",
  };

  const containerStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "var(--kx-gap-xs)",
    textAlign: "center",
    ...enterCss,
  };

  const valueStyle: CSSProperties = {
    fontFamily: "var(--kx-font-display)",
    fontSize: "var(--kx-text-metric)",
    fontWeight: "var(--kx-display-weight)",
    lineHeight: 0.96,
    letterSpacing: "-0.03em",
    color: "var(--kx-ink)",
    fontVariantNumeric: "tabular-nums",
    fontFeatureSettings: '"tnum" 1',
    whiteSpace: "nowrap",
  };

  return (
    <div data-component="MetricCounter" style={containerStyle}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.25em", flexWrap: "wrap", justifyContent: "center" }}>
        <span style={valueStyle}>
          {node.prefix}
          {formatted}
          {node.suffix}
        </span>

        {node.trend && (
          <span
            style={{
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              fontWeight: 700,
              color: trendColors[node.trendTone],
              backgroundColor:
                node.trendTone === "up"
                  ? "color-mix(in srgb, var(--kx-success) 16%, transparent)"
                  : node.trendTone === "down"
                    ? "color-mix(in srgb, var(--kx-danger) 16%, transparent)"
                    : "var(--kx-surface)",
              border:
                node.trendTone === "up"
                  ? "1px solid color-mix(in srgb, var(--kx-success) 38%, transparent)"
                  : node.trendTone === "down"
                    ? "1px solid color-mix(in srgb, var(--kx-danger) 38%, transparent)"
                    : "1px solid var(--kx-surface-border)",
              padding: "0.2em 0.6em",
              borderRadius: "var(--kx-radius-pill)",
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {node.trend}
          </span>
        )}
      </div>

      <div
        style={{
          fontFamily: "var(--kx-font-body)",
          fontSize: "var(--kx-text-body)",
          color: "var(--kx-muted)",
          fontWeight: 600,
          lineHeight: 1.25,
          maxWidth: "78cqw",
        }}
      >
        {node.label}
      </div>
    </div>
  );
};
