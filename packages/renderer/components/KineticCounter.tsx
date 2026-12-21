import React from "react";
import type { KineticCounterNode } from "../../lang/types";
import { clamp, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) odometer digit roller calculation.
 */
export function computeOdometerValue(
  from: number,
  to: number,
  elapsed: number,
  rollDuration = 1.2,
  decimals = 0
): string {
  const p = easeOutExpo(clamp(elapsed / Math.max(0.15, rollDuration), 0, 1));
  const current = lerp(from, to, p);
  return current.toFixed(Math.max(0, Math.min(4, decimals)));
}

export const KineticCounterView: React.FC<{ node: KineticCounterNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const from = node.from ?? 0;
  const to = node.to ?? 100;
  const decimals = Math.max(0, Math.min(4, Math.round(node.decimals ?? 0)));
  const rollDuration = Math.max(0.2, node.rollDuration ?? 1.2);
  const staggerDigits = Math.max(0, node.staggerDigits ?? 0.06);

  const targetFormatted = to.toFixed(decimals);
  const displayVal = computeOdometerValue(from, to, elapsed, rollDuration, decimals);

  return (
    <div
      data-component="KineticCounter"
      data-value={displayVal}
      style={{
        display: "inline-flex",
        alignItems: "baseline",
        justifyContent: "center",
        fontFamily: themeTokens.fonts.display,
        fontSize: "clamp(38px, 10cqmin, 118px)",
        fontWeight: 900,
        lineHeight: 1,
        letterSpacing: "-0.04em",
        fontVariantNumeric: "tabular-nums",
        color: node.color ?? themeTokens.colors.ink,
        ...enterCss,
      }}
    >
      {node.prefix && (
        <span style={{ opacity: 0.72, marginRight: "0.06em" }}>{node.prefix}</span>
      )}
      {Array.from(targetFormatted).map((ch, idx) => {
        if (!/[0-9]/.test(ch)) {
          return (
            <span key={`${node.id}-sep-${idx}`} style={{ display: "inline-block" }}>
              {ch}
            </span>
          );
        }
        const digitTarget = Number(ch);
        const dp = easeOutExpo(
          clamp((elapsed - idx * staggerDigits) / rollDuration, 0, 1)
        );
        const startDigit = Number(
          (from.toFixed(decimals).padStart(targetFormatted.length, "0")[idx] ?? "0")
        );
        const resolvedStart = Number.isFinite(startDigit) ? startDigit : 0;
        const spinValue = lerp(resolvedStart, digitTarget + 10, dp);
        const offsetPct = -((spinValue % 10) * 10);

        return (
          <span
            key={`${node.id}-dig-${idx}`}
            style={{
              display: "inline-block",
              height: "1em",
              overflow: "hidden",
              position: "relative",
              width: "0.62em",
              textAlign: "center",
            }}
          >
            <span
              style={{
                display: "flex",
                flexDirection: "column",
                transform: `translateY(${offsetPct.toFixed(2)}%)`,
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <span
                  key={n}
                  style={{
                    height: "1em",
                    lineHeight: "1em",
                    display: "block",
                  }}
                >
                  {n}
                </span>
              ))}
            </span>
          </span>
        );
      })}
      {node.suffix && (
        <span style={{ opacity: 0.72, marginLeft: "0.06em" }}>{node.suffix}</span>
      )}
    </div>
  );
};
