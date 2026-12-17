import React from "react";
import type { CSSProperties } from "react";
import type { AudioWaveNode } from "../../lang/types";
import {
  clamp,
  deterministicUnit,
  enterStyleToCss,
  getEnterStyle,
} from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Computes deterministic multi-frequency harmonic levels in [0.12, 1.0]
 * using seeded per-bar phase offsets (never random flicker).
 */
export function computeAudioWaveLevels(
  bars: number,
  localT: number,
  intensity: number,
  seed: string | number = "wave"
): number[] {
  const count = Math.max(4, Math.min(64, Math.round(bars)));
  const amp = clamp(intensity, 0.1, 1);
  const out: number[] = [];

  for (let i = 0; i < count; i++) {
    const p1 = deterministicUnit(`${seed}-p1`, i) * Math.PI * 2;
    const p2 = deterministicUnit(`${seed}-p2`, i) * Math.PI * 2;
    const weight = 0.55 + deterministicUnit(`${seed}-w`, i) * 0.45;
    const env = Math.sin(((i + 0.5) / count) * Math.PI) * 0.35 + 0.65;

    const h1 = Math.sin(localT * 5.4 + i * 0.48 + p1);
    const h2 = Math.cos(localT * 9.2 - i * 0.31 + p2) * 0.55;
    const h3 = Math.sin(localT * 14.1 + i * 0.72) * 0.3;

    const normalized = clamp(
      0.46 + ((h1 + h2 + h3) / 1.85) * 0.42 * amp * weight,
      0.12,
      1.0
    );
    out.push(Number(clamp(normalized * env + 0.08, 0.12, 1).toFixed(4)));
  }

  return out;
}

export const AudioWaveView: React.FC<{ node: AudioWaveNode }> = ({ node }) => {
  const { localT, parentDelay, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const isPortrait = aspect === "9:16";
  const accent = node.color ?? "var(--kx-accent)";
  const levels = computeAudioWaveLevels(
    node.bars,
    localT,
    node.intensity,
    node.id
  );

  const wrapStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "1.4cqmin",
    width: "100%",
    maxWidth: isPortrait ? "min(80cqw, 100%)" : "min(76cqw, 100%)",
    margin: "0 auto",
    padding: "2cqmin 2.6cqmin",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: "var(--kx-surface)",
    border: "1px solid var(--kx-surface-border)",
    boxShadow: "var(--kx-shadow-card)",
    ...enterCss,
  };

  const renderWave = (): React.ReactNode => {
    if (node.style === "oscilloscope") {
      const w = 320;
      const h = 110;
      const pts: string[] = [];
      for (let i = 0; i < levels.length; i++) {
        const x = (i / Math.max(1, levels.length - 1)) * w;
        const signed = (levels[i] - 0.5) * 2;
        const y = h * 0.5 + signed * (h * 0.42);
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }

      return (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{
            width: "100%",
            height: isPortrait ? "13cqh" : "18cqh",
            overflow: "visible",
          }}
        >
          <line
            x1="0"
            y1={h / 2}
            x2={w}
            y2={h / 2}
            stroke="var(--kx-surface-border)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <path
            d={pts.join(" ")}
            fill="none"
            stroke={accent}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              filter: `drop-shadow(0 0 8px ${accent})`,
            }}
          />
        </svg>
      );
    }

    if (node.style === "radial") {
      const size = 200;
      const cx = 100;
      const cy = 100;
      const innerR = 40;
      const maxBarLen = 46;

      return (
        <svg
          viewBox={`0 0 ${size} ${size}`}
          style={{
            width: isPortrait ? "44cqw" : "26cqw",
            height: isPortrait ? "44cqw" : "26cqw",
            overflow: "visible",
          }}
        >
          <circle
            cx={cx}
            cy={cy}
            r={innerR - 4}
            fill="none"
            stroke="var(--kx-surface-border)"
            strokeWidth="1.5"
          />
          {levels.map((lvl, idx) => {
            const angle = (idx / levels.length) * Math.PI * 2 - Math.PI / 2;
            const r1 = innerR;
            const r2 = innerR + lvl * maxBarLen;
            const x1 = cx + Math.cos(angle) * r1;
            const y1 = cy + Math.sin(angle) * r1;
            const x2 = cx + Math.cos(angle) * r2;
            const y2 = cy + Math.sin(angle) * r2;
            return (
              <line
                key={idx}
                x1={x1.toFixed(1)}
                y1={y1.toFixed(1)}
                x2={x2.toFixed(1)}
                y2={y2.toFixed(1)}
                stroke={accent}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeOpacity={0.6 + lvl * 0.4}
              />
            );
          })}
          <circle cx={cx} cy={cy} r="8" fill={accent} />
        </svg>
      );
    }

    // Default: "bars" symmetrical rounded equalizer
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "0.75cqw",
          width: "100%",
          height: isPortrait ? "13cqh" : "18cqh",
        }}
      >
        {levels.map((lvl, idx) => (
          <div
            key={idx}
            style={{
              flex: 1,
              maxWidth: "1.6cqw",
              minWidth: "3px",
              height: `${(lvl * 100).toFixed(1)}%`,
              borderRadius: "999px",
              backgroundColor: accent,
              opacity: Number((0.48 + lvl * 0.52).toFixed(3)),
              boxShadow: lvl > 0.72 ? `0 0 1cqmin ${accent}` : "none",
            }}
          />
        ))}
      </div>
    );
  };

  return (
    <div
      data-component="AudioWave"
      data-wave-style={node.style}
      style={wrapStyle}
    >
      {renderWave()}
      {node.label && (
        <div
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--kx-muted)",
          }}
        >
          {node.label}
        </div>
      )}
    </div>
  );
};
