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
      ? { top: "4cqh" }
      : node.position === "center"
        ? { top: "50%", transform: "translate(-50%, -50%)" }
        : { bottom: "4cqh" };

  const isDarkTheme = globalClock.themeTokens.isDark;
  const pillBg =
    node.style === "minimal"
      ? "transparent"
      : isDarkTheme
        ? "rgba(10, 12, 18, 0.78)"
        : "rgba(20, 20, 19, 0.84)";

  const containerStyle: CSSProperties = {
    position: "absolute",
    left: "50%",
    transform:
      node.position === "center"
        ? "translate(-50%, -50%)"
        : "translateX(-50%)",
    zIndex: 30,
    maxWidth: "88cqw",
    width: "fit-content",
    pointerEvents: "none",
    opacity: Number(opacity.toFixed(3)),
    ...posStyle,
  };

  const pillStyle: CSSProperties = {
    display: "inline-flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "0.28em",
    padding:
      node.style === "minimal"
        ? "0.2em 0.4em"
        : "clamp(1.5px, 0.85cqmin, 14px) clamp(4px, 1.8cqmin, 28px)",
    borderRadius:
      node.style === "editorial"
        ? "var(--kx-radius-card)"
        : "var(--kx-radius-pill)",
    backgroundColor: pillBg,
    backdropFilter: node.style === "minimal" ? undefined : "blur(12px)",
    border:
      node.style === "minimal"
        ? "none"
        : "1px solid rgba(255, 255, 255, 0.14)",
    boxShadow:
      node.style === "minimal" ? "none" : "0 1.0cqmin 2.6cqmin rgba(0, 0, 0, 0.25)",
    fontFamily:
      node.style === "editorial" ? "var(--kx-font-display)" : "var(--kx-font-body)",
    fontSize: "clamp(2.5px, min(3.1cqw, 2.5cqh), 34px)",
    fontWeight: 600,
    lineHeight: 1.3,
    textAlign: "center",
    color: "#F8FAFC",
    textShadow:
      node.style === "minimal" ? "0 2px 10px rgba(0,0,0,0.65)" : undefined,
  };

  return (
    <div data-component="SubtitleTrack" style={containerStyle}>
      <div style={pillStyle}>
        {words.map((word, idx) => {
          const isExplicitHighlight =
            activeCue.highlight &&
            word.toLowerCase().includes(activeCue.highlight.toLowerCase());
          const isKaraokeActive =
            node.style === "karaoke" && idx === activeWordIdx;
          const isKaraokePast =
            node.style === "karaoke" && idx < activeWordIdx;

          return (
            <span
              key={`${idx}-${word}`}
              style={{
                color: isExplicitHighlight || isKaraokeActive
                  ? "var(--kx-accent)"
                  : isKaraokePast
                    ? "#FFFFFF"
                    : "rgba(255, 255, 255, 0.72)",
                transform: isKaraokeActive ? "scale(1.06)" : "scale(1)",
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
