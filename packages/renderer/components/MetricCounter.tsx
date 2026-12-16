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

export const MetricCounterView: React.FC<{ node: MetricCounterNode }> = ({
  node,
}) => {
  const { localT, parentDelay } = useSceneTime();
  const effectiveDelay = parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(node.enter, localT, effectiveDelay, Math.min(node.duration, 0.5))
  );

  const countProgress = easeOutExpo(
    clamp((localT - effectiveDelay) / Math.max(0.15, node.duration), 0, 1)
  );
  const currentValue = lerp(node.from, node.value, countProgress);

  const formatted = currentValue.toLocaleString("en-US", {
    minimumFractionDigits: node.decimals,
    maximumFractionDigits: node.decimals,
  });

  const trendColors: Record<MetricCounterNode["trendTone"], string> = {
    up: "#10B981",
    down: "#EF4444",
    neutral: "var(--kx-muted)",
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
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.25em" }}>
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
                  ? "rgba(16, 185, 129, 0.14)"
                  : node.trendTone === "down"
                    ? "rgba(239, 68, 68, 0.14)"
                    : "var(--kx-surface)",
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
          fontWeight: 500,
          lineHeight: 1.25,
          maxWidth: "85cqw",
        }}
      >
        {node.label}
      </div>
    </div>
  );
};
