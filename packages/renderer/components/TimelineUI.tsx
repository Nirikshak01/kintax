import React, { useRef } from "react";
import type { CSSProperties } from "react";
import type { TimelineUINode } from "../../lang/types";
import {
  clamp,
  enterStyleToCss,
  getEnterStyle,
} from "../core/physics";
import { useAutoFitText, useSceneTime } from "./context";

export function computeTimelinePlayhead(
  localT: number,
  delay: number,
  playheadSpeed: number
): number {
  const elapsed = Math.max(0, localT - delay);
  return Number(clamp((elapsed * 0.24 * Math.max(0.1, playheadSpeed)) % 1, 0, 1).toFixed(4));
}

const TRACK_PALETTE = [
  "var(--kx-accent)",
  "var(--kx-secondary)",
  "color-mix(in srgb, var(--kx-accent) 65%, var(--kx-ink))",
  "var(--kx-warning)",
];

export const TimelineUIView: React.FC<{ node: TimelineUINode }> = ({ node }) => {
  const { localT, parentDelay, aspect, inGrid } = useSceneTime();
  const titleRef = useRef<HTMLSpanElement>(null);
  useAutoFitText(titleRef, [node.title, aspect, inGrid]);
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, Math.min(node.duration, 0.45))
  );

  const isPortrait = aspect === "9:16";
  const playheadRatio = computeTimelinePlayhead(
    localT,
    effectiveDelay,
    node.playheadSpeed
  );
  const playheadPct = (playheadRatio * 100).toFixed(2);
  const timecodeSec = (playheadRatio * 8).toFixed(2).padStart(5, "0");
  const ticks = isPortrait
    ? ["00:00", "00:04", "00:08"]
    : ["00:00", "00:02", "00:04", "00:06", "00:08"];
  const labelColWidth = isPortrait ? "26cqw" : "20cqw";

  const panelStyle: CSSProperties = {
    width: "100%",
    maxWidth: isPortrait ? "80cqw" : "78cqw",
    margin: "0 auto",
    backgroundColor: "var(--kx-bg-elevated)",
    border: "1px solid var(--kx-surface-border)",
    borderRadius: "var(--kx-radius-card)",
    boxShadow: "var(--kx-shadow-elevated)",
    overflow: "hidden",
    ...enterCss,
  };

  return (
    <div
      data-component="TimelineUI"
      data-playhead={playheadRatio}
      style={panelStyle}
    >
      {/* Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "1.2cqmin 1.8cqmin",
          borderBottom: "1px solid var(--kx-surface-border)",
          backgroundColor: "var(--kx-surface)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.9cqmin", minWidth: 0 }}>
          <span
            style={{
              width: "1cqmin",
              height: "1cqmin",
              borderRadius: "999px",
              backgroundColor: "var(--kx-accent)",
              boxShadow: "0 0 calc(0.8cqmin * var(--kx-glow, 1)) var(--kx-accent)",
              flexShrink: 0,
            }}
          />
          <span
            ref={titleRef}
            style={{
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "var(--kx-ink)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {node.title ?? "KEYFRAME TIMELINE"}
          </span>
        </div>

        <span
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontVariantNumeric: "tabular-nums",
            color: "var(--kx-accent)",
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          00:{timecodeSec}
        </span>
      </div>

      {/* Ruler + Tracks Body */}
      <div style={{ position: "relative", padding: "1.4cqmin 1.8cqmin 1.8cqmin" }}>
        {/* Timecode Ruler */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `${labelColWidth} 1fr`,
            alignItems: "center",
            gap: "1cqmin",
            marginBottom: "1.1cqmin",
          }}
        >
          <span
            style={{
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              color: "var(--kx-muted)",
              textTransform: "uppercase",
              textAlign: "left",
            }}
          >
            LAYERS
          </span>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              color: "var(--kx-muted)",
              borderBottom: "1px solid var(--kx-surface-border)",
              paddingBottom: "0.45cqmin",
            }}
          >
            {ticks.map((tk) => (
              <span key={tk}>{tk}</span>
            ))}
          </div>
        </div>

        {/* Tracks List */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            gap: "1.1cqmin",
          }}
        >
          {node.tracks.map((track, idx) => {
            const trackDelay = effectiveDelay + 0.06 + idx * 0.07;
            const slideCss = enterStyleToCss(
              getEnterStyle("slide-right", localT, trackDelay, 0.38)
            );
            const barColor =
              track.color ?? TRACK_PALETTE[idx % TRACK_PALETTE.length];
            const leftPct = (track.start * 100).toFixed(2);
            const widthPct = Math.max(6, (track.end - track.start) * 100).toFixed(2);

            return (
              <div
                key={`${track.label}-${idx}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: `${labelColWidth} 1fr`,
                  alignItems: "center",
                  gap: "1cqmin",
                  ...slideCss,
                }}
              >
                <div
                  style={{
                    fontFamily: "var(--kx-font-mono)",
                    fontSize: "var(--kx-text-caption)",
                    fontWeight: 600,
                    color: "var(--kx-ink)",
                    paddingRight: "0.6cqmin",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    textAlign: "left",
                  }}
                >
                  {track.label}
                </div>

                {/* Track Lane */}
                <div
                  style={{
                    position: "relative",
                    height: "4.0cqmin",
                    borderRadius: "0.65cqmin",
                    backgroundColor: "var(--kx-surface)",
                    border: "1px solid var(--kx-surface-border)",
                    overflow: "hidden",
                  }}
                >
                  {/* Colored Clip Pill */}
                  <div
                    style={{
                      position: "absolute",
                      top: "0.35cqmin",
                      bottom: "0.35cqmin",
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      borderRadius: "0.45cqmin",
                      backgroundColor: barColor,
                      opacity: 0.28,
                      border: `1px solid ${barColor}`,
                    }}
                  />
                  {/* Keyframe Diamonds */}
                  {track.keyframes.map((kf, kIdx) => {
                    const hit = playheadRatio >= kf;
                    return (
                      <div
                        key={kIdx}
                        style={{
                          position: "absolute",
                          left: `${(kf * 100).toFixed(2)}%`,
                          top: "50%",
                          width: "1.15cqmin",
                          height: "1.15cqmin",
                          backgroundColor: hit ? "var(--kx-bg-elevated)" : barColor,
                          border: `1.5px solid ${barColor}`,
                          boxShadow: hit
                            ? `0 0 calc(0.8cqmin * var(--kx-glow, 1)) ${barColor}`
                            : "none",
                          transform: "translate(-50%, -50%) rotate(45deg)",
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Glowing Deterministic Vertical Playhead */}
          <div
            style={{
              position: "absolute",
              left: `calc(${labelColWidth} + 1cqmin)`,
              right: 0,
              top: "-0.7cqmin",
              bottom: "-0.4cqmin",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: `${playheadPct}%`,
                top: 0,
                bottom: 0,
                width: "max(1.5px, 0.22cqmin)",
                backgroundColor: "var(--kx-accent)",
                boxShadow: "0 0 calc(1.1cqmin * var(--kx-glow, 1)) var(--kx-accent)",
                transform: "translateX(-50%)",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: "-0.3cqmin",
                  left: "50%",
                  width: "1.1cqmin",
                  height: "1.1cqmin",
                  borderRadius: "0.2cqmin",
                  backgroundColor: "var(--kx-accent)",
                  transform: "translateX(-50%) rotate(45deg)",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
