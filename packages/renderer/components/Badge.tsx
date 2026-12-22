import React from "react";
import type { CSSProperties } from "react";
import type { BadgeNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useClickTargets, useSceneTime } from "./context";

export const BadgeView: React.FC<{ node: BadgeNode }> = ({ node }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const clickTargets = useClickTargets();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const clickedTarget = clickTargets.find(
    (t) => t.targetId === node.id && localT >= t.clickAt
  );
  const isCopyClicked =
    Boolean(clickedTarget) && node.text.trim().toLowerCase() === "copy";
  const displayText = isCopyClicked
    ? clickedTarget?.label?.trim() || "Copied!"
    : node.text;
  const activeTone: BadgeNode["tone"] = isCopyClicked ? "success" : node.tone;

  const toneStyles: Record<
    BadgeNode["tone"],
    { bg: string; color: string; border: string; dot: string }
  > = {
    accent: {
      bg: "var(--kx-accent)",
      color: "var(--kx-accent-ink)",
      border: "transparent",
      dot: "var(--kx-accent-ink)",
    },
    neutral: {
      bg: "var(--kx-surface)",
      color: "var(--kx-ink)",
      border: "var(--kx-surface-border)",
      dot: "var(--kx-accent)",
    },
    success: {
      bg: "var(--kx-success)",
      color: "var(--kx-success-ink)",
      border: "transparent",
      dot: "var(--kx-success-ink)",
    },
    warning: {
      bg: "color-mix(in srgb, var(--kx-warning) 16%, transparent)",
      color: "var(--kx-warning)",
      border: "color-mix(in srgb, var(--kx-warning) 36%, transparent)",
      dot: "var(--kx-warning)",
    },
    danger: {
      bg: "color-mix(in srgb, var(--kx-danger) 15%, transparent)",
      color: "var(--kx-danger)",
      border: "color-mix(in srgb, var(--kx-danger) 36%, transparent)",
      dot: "var(--kx-danger)",
    },
    outline: {
      bg: "transparent",
      color: "var(--kx-ink)",
      border: "var(--kx-ink)",
      dot: "var(--kx-accent)",
    },
  };

  const tStyle = toneStyles[activeTone];

  // Pure deterministic pulse driven by Math.sin(t * 6)
  const pulseWave = 0.5 + 0.5 * Math.sin(localT * 6);
  const dotScale = 0.8 + 0.35 * pulseWave;
  const dotOpacity = 0.55 + 0.45 * pulseWave;

  const badgeCss: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: "clamp(1.5px, 0.8cqmin, 12px)",
    padding: "clamp(1.5px, 0.65cqmin, 10px) clamp(3px, 1.5cqmin, 24px)",
    borderRadius: "var(--kx-radius-pill)",
    backgroundColor: tStyle.bg,
    color: tStyle.color,
    border: `1px solid ${tStyle.border}`,
    fontFamily: "var(--kx-font-mono)",
    fontSize: "var(--kx-text-caption)",
    fontWeight: 600,
    letterSpacing: "0.06em",
    lineHeight: 1.2,
    whiteSpace: "nowrap",
    width: "fit-content",
    maxWidth: "min(80cqw, 100%)",
    ...enterCss,
  };

  return (
    <span
      data-component="Badge"
      data-tone={activeTone}
      data-clicked={isCopyClicked ? "true" : undefined}
      style={badgeCss}
    >
      {node.pulse && (
        <span
          aria-hidden="true"
          style={{
            width: "0.52em",
            height: "0.52em",
            borderRadius: "999px",
            backgroundColor: tStyle.dot,
            transform: `scale(${dotScale.toFixed(3)})`,
            opacity: Number(dotOpacity.toFixed(3)),
            flexShrink: 0,
          }}
        />
      )}
      <span>{displayText}</span>
    </span>
  );
};
