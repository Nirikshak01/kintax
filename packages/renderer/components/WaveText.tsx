import React from "react";
import type { WaveTextNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) SVG sine-wave path generator for WaveText.
 */
export function buildWavePath(
  width: number,
  centerY: number,
  amplitude: number,
  frequency: number,
  phaseRad: number,
  steps = 40
): string {
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = u * width;
    const y = centerY + Math.sin(u * Math.PI * 2 * frequency + phaseRad) * amplitude;
    parts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return parts.join(" ");
}

export const WaveTextView: React.FC<{ node: WaveTextNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const amplitude = Math.max(4, Math.min(72, node.amplitude ?? 26));
  const frequency = Math.max(0.5, Math.min(5, node.frequency ?? 1.6));
  const speed = node.speed ?? 1.8;
  const fontSize = Math.max(18, Math.min(84, node.fontSize ?? 44));
  const pathId = `kintax-wave-${node.id}`;
  const pathD = buildWavePath(1000, 100, amplitude, frequency, elapsed * speed * Math.PI * 0.65);

  return (
    <div
      data-component="WaveText"
      style={{
        width: "100%",
        maxWidth: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        ...enterCss,
      }}
    >
      <svg
        viewBox="0 0 1000 200"
        style={{ width: "100%", height: "auto", maxHeight: "28cqh", overflow: "visible" }}
        role="img"
        aria-label={node.text}
      >
        <defs>
          <path id={pathId} d={pathD} fill="none" />
        </defs>
        <text
          fill={node.color ?? themeTokens.colors.ink}
          fontFamily={themeTokens.fonts.display}
          fontSize={fontSize}
          fontWeight={800}
          letterSpacing="-0.02em"
        >
          <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
            {node.text}
          </textPath>
        </text>
      </svg>
    </div>
  );
};
