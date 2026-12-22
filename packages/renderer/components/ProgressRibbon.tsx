import React from "react";
import type { ProgressRibbonNode } from "../../lang/types";
import { clamp } from "../core/physics";
import { useSceneTime } from "./context";

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export const ProgressRibbonView: React.FC<{ node: ProgressRibbonNode }> = ({
  node,
}) => {
  const { t, duration, timeline, themeTokens } = useSceneTime();
  const totalDur = Math.max(0.1, timeline?.duration || duration || 1);
  const pct = clamp((t / totalDur) * 100, 0, 100);
  const isTop = node.position === "top";
  const height = Math.max(3, Math.min(18, node.thickness ?? 6));
  const activeChapter = node.chapters?.find(
    (c) => t >= c.start && t < c.end
  );

  return (
    <div
      data-component="ProgressRibbon"
      data-position={node.position}
      data-progress={pct.toFixed(1)}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: isTop ? 0 : undefined,
        bottom: isTop ? undefined : 0,
        zIndex: 45,
        pointerEvents: "none",
      }}
    >
      {(node.showTimestamp || activeChapter) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 14px",
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(9px, 1.15cqmin, 12px)",
            fontVariantNumeric: "tabular-nums",
            color: themeTokens.colors.ink,
            opacity: 0.86,
          }}
        >
          <span>{activeChapter ? activeChapter.label : ""}</span>
          {node.showTimestamp && (
            <span>
              {fmtTime(t)} / {fmtTime(totalDur)}
            </span>
          )}
        </div>
      )}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: `${height}px`,
          backgroundColor: "color-mix(in srgb, var(--kx-ink) 14%, transparent)",
        }}
      >
        <div
          style={{
            width: `${pct.toFixed(2)}%`,
            height: "100%",
            backgroundColor: themeTokens.colors.accent,
            boxShadow:
              (themeTokens.glow ?? 1) > 0
                ? `0 0 ${Math.round(12 * (themeTokens.glow ?? 1))}px color-mix(in srgb, var(--kx-accent) ${Math.round(60 * (themeTokens.glow ?? 1))}%, transparent)`
                : "none",
          }}
        />
        {node.chapters?.map((ch, idx) => {
          const leftPct = clamp((ch.start / totalDur) * 100, 0, 100);
          if (leftPct <= 0.5 || leftPct >= 99.5) return null;
          return (
            <div
              key={`${node.id}-ch-${idx}`}
              style={{
                position: "absolute",
                left: `${leftPct.toFixed(2)}%`,
                top: 0,
                bottom: 0,
                width: "2px",
                backgroundColor: themeTokens.colors.bg,
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
