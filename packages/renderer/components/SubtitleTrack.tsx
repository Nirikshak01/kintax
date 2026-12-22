import React from "react";
import type { CSSProperties } from "react";
import type { SubtitleTrackNode } from "../../lang/types";
import { clamp, easeOutCubic } from "../core/physics";
import { useClock } from "../core/clock";
import { useSceneTime } from "./context";

export interface SubtitleTrackViewProps {
  node: SubtitleTrackNode;
  useGlobalClock?: boolean;
}

export const SubtitleTrackView: React.FC<SubtitleTrackViewProps> = ({
  node,
  useGlobalClock = true,
}) => {
  const globalClock = useClock();
  const sceneClock = useSceneTime();
  const currentTime = useGlobalClock ? globalClock.t : sceneClock.localT;

  const activeCue = node.cues.find(
    (c) => currentTime >= c.start && currentTime <= c.end
  );

  if (!activeCue) return null;

  const cueDuration = Math.max(0.1, activeCue.end - activeCue.start);
  const progress = clamp((currentTime - activeCue.start) / cueDuration, 0, 1);
  const fadeIn = easeOutCubic(clamp((currentTime - activeCue.start) / 0.14, 0, 1));
  const fadeOut = easeOutCubic(clamp((activeCue.end - currentTime) / 0.14, 0, 1));
  const opacity = Math.min(fadeIn, fadeOut);

  const words = activeCue.text.split(/\s+/).filter(Boolean);
  const activeWordIdx = Math.min(
    words.length - 1,
    Math.floor(progress * words.length)
  );

  const posStyle: CSSProperties =
    node.position === "top"
      ? { top: "3.5cqh" }
      : node.position === "center"
        ? { top: "50%", transform: "translate(-50%, -50%)" }
        : { bottom: "3.0cqh" };

  const pillBg =
    node.style === "minimal"
      ? "transparent"
      : "color-mix(in srgb, var(--kx-code-bg) 84%, transparent)";

  const containerStyle: CSSProperties = {
    position: "absolute",
    left: "50%",
    transform:
      node.position === "center"
        ? "translate(-50%, -50%)"
        : "translateX(-50%)",
    zIndex: 30,
    maxWidth: "80cqw",
    width: "fit-content",
    pointerEvents: "none",
    opacity: Number(opacity.toFixed(3)),
    ...posStyle,
  };

  const pillStyle: CSSProperties = {
    display: "inline-flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "0.34em",
    padding:
      node.style === "minimal"
        ? "0.2em 0.4em"
        : "clamp(1.5px, 0.7cqmin, 12px) clamp(4px, 1.8cqmin, 28px)",
    borderRadius:
      node.style === "editorial"
        ? "var(--kx-radius-card)"
        : "var(--kx-radius-pill)",
    backgroundColor: pillBg,
    backdropFilter: node.style === "minimal" ? undefined : "blur(12px)",
    border:
      node.style === "minimal"
        ? "none"
        : "1px solid color-mix(in srgb, var(--kx-code-ink) 14%, transparent)",
    boxShadow:
      node.style === "minimal" ? "none" : "0 1.0cqmin 2.6cqmin rgba(0, 0, 0, 0.25)",
    fontFamily:
      node.style === "editorial" ? "var(--kx-font-display)" : "var(--kx-font-body)",
    fontSize: "clamp(2.9px, 2.9cqmin, 46px)",
    fontWeight: 600,
    lineHeight: 1.25,
    textAlign: "center",
    color: node.style === "minimal" ? "var(--kx-ink)" : "var(--kx-code-ink)",
    textShadow:
      node.style === "minimal" ? "0 2px 10px rgba(0,0,0,0.45)" : undefined,
  };

  return (
    <div
      data-component="SubtitleTrack"
      data-position={node.position}
      style={containerStyle}
    >
      <div style={pillStyle}>
        {words.map((word, idx) => {
          const isExplicitHighlight =
            activeCue.highlight &&
            word.toLowerCase().includes(activeCue.highlight.toLowerCase());
          const isKaraokeActive =
            node.style === "karaoke" && idx === activeWordIdx;
          const isKaraokePast =
            node.style === "karaoke" && idx < activeWordIdx;
          const baseInk =
            node.style === "minimal" ? "var(--kx-ink)" : "var(--kx-code-ink)";

          return (
            <span
              key={`${idx}-${word}`}
              style={{
                color: isExplicitHighlight || isKaraokeActive
                  ? "var(--kx-accent)"
                  : isKaraokePast
                    ? baseInk
                    : `color-mix(in srgb, ${baseInk} 72%, transparent)`,
                transform: isKaraokeActive ? "scale(1.06)" : "scale(1)",
                margin: isKaraokeActive ? "0 0.04em" : undefined,
                display: "inline-block",
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
    </div>
  );
};
