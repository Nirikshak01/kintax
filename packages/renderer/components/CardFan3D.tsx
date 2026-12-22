import React from "react";
import type { CSSProperties } from "react";
import type { CardFan3DNode } from "../../lang/types";
import { clamp, easeOutCubic, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

const DEFAULT_FAN_COLORS = [
  "var(--kx-surface)",
  "color-mix(in srgb, var(--kx-surface) 82%, var(--kx-accent))",
  "color-mix(in srgb, var(--kx-surface) 74%, var(--kx-highlight))",
  "color-mix(in srgb, var(--kx-surface) 88%, var(--kx-ink))",
  "color-mix(in srgb, var(--kx-surface) 68%, var(--kx-accent))",
  "color-mix(in srgb, var(--kx-surface) 86%, var(--kx-muted))",
];

/**
 * Pure f(t) active index solver for fanned 3D card decks.
 */
export function computeCardFanActiveIndex(
  baseIndex: number,
  cardCount: number,
  switchAt: number[] | undefined,
  elapsed: number
): number {
  const safeCount = Math.max(1, cardCount);
  if (!switchAt || switchAt.length === 0) {
    return clamp(baseIndex, 0, safeCount - 1);
  }
  let active = clamp(baseIndex, 0, safeCount - 1);
  const sorted = [...switchAt].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    if (elapsed >= start) {
      const p = easeOutCubic(clamp((elapsed - start) / 0.45, 0, 1));
      const next = (baseIndex + i + 1) % safeCount;
      active = lerp(active, next, p);
    }
  }
  return active;
}

export const CardFan3DView: React.FC<{ node: CardFan3DNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, assets, inGrid, motionPreset } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration, 120, motionPreset)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const cards =
    node.cards.length > 0
      ? node.cards
      : [
          { title: "Identity", subtitle: "Typography System" },
          { title: "Motion", subtitle: "Spring Physics" },
          { title: "Export", subtitle: "4K Deterministic" },
        ];
  const spreadDeg = clamp(node.spreadDeg ?? 11, 2, 28);
  const activeFloat = computeCardFanActiveIndex(
    node.activeIndex ?? Math.floor(cards.length / 2),
    cards.length,
    node.switchAt,
    elapsed
  );

  const stageStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    height: "clamp(240px, 50cqmin, 480px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    perspective: "1100px",
    overflow: "visible",
    ...enterCss,
  };

  return (
    <div
      data-component="CardFan3D"
      data-active-float={activeFloat.toFixed(2)}
      style={stageStyle}
    >
      {cards.map((card, idx) => {
        const offset = idx - activeFloat;
        const absDist = Math.abs(offset);
        const rotateZ = offset * spreadDeg;
        const rotateY = -offset * 8;
        const translateX = offset * 28;
        const translateY = Math.pow(absDist, 1.35) * 14 - (absDist < 0.35 ? 14 : 0);
        const scale = clamp(1 - absDist * 0.08, 0.72, 1.04);
        const zIndex = Math.round(100 - absDist * 20);
        const resolvedImg = resolveAssetSrc(assets, { src: card.src ?? card.image });
        const bgColor = card.color ?? DEFAULT_FAN_COLORS[idx % DEFAULT_FAN_COLORS.length];
        const hasCustomBg = Boolean(card.color || resolvedImg);

        const cardStyle: CSSProperties = {
          position: "absolute",
          width: "clamp(155px, 28cqmin, 290px)",
          height: "clamp(205px, 37cqmin, 380px)",
          borderRadius: "var(--kx-radius, clamp(14px, 2.2cqmin, 24px))",
          backgroundColor: bgColor,
          color: hasCustomBg ? "#FFFFFF" : "var(--kx-ink)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: "clamp(14px, 2.4cqmin, 26px)",
          borderWidth: "1px",
          borderStyle: "solid",
          borderColor:
            absDist < 0.35
              ? "color-mix(in srgb, var(--kx-accent) 55%, var(--kx-surface-border))"
              : "var(--kx-surface-border)",
          boxShadow:
            absDist < 0.35
              ? "0 28px 64px rgba(0, 0, 0, 0.3), 0 8px 20px rgba(0, 0, 0, 0.14)"
              : "0 14px 30px rgba(0, 0, 0, 0.18)",
          transformOrigin: "50% 92%",
          backfaceVisibility: "hidden",
          WebkitBackfaceVisibility: "hidden",
          transform: `translate3d(${translateX.toFixed(1)}%, ${translateY.toFixed(
            1
          )}px, ${(-absDist * 45).toFixed(1)}px) rotateY(${rotateY.toFixed(
            2
          )}deg) rotateZ(${rotateZ.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
          zIndex,
          boxSizing: "border-box",
        };

        return (
          <div
            key={`${node.id}-fan-${idx}`}
            data-fan-index={idx}
            style={cardStyle}
          >
            {resolvedImg && (
              <img
                src={resolvedImg}
                alt={card.title}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            )}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: hasCustomBg
                  ? "linear-gradient(180deg, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.7) 100%)"
                  : "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--kx-bg) 32%, transparent) 100%)",
                pointerEvents: "none",
              }}
            />
            <div style={{ position: "relative", zIndex: 2 }}>
              {card.label && (
                <div
                  style={{
                    fontFamily: themeTokens.fonts.mono,
                    fontSize: "clamp(9px, 1.15cqmin, 12px)",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    opacity: 0.78,
                    marginBottom: "4px",
                  }}
                >
                  {card.label}
                </div>
              )}
              <div
                style={{
                  fontFamily: themeTokens.fonts.display,
                  fontSize: "clamp(16px, 2.5cqmin, 28px)",
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: "-0.025em",
                  overflowWrap: "break-word",
                }}
              >
                {card.title}
              </div>
              {card.subtitle && (
                <div
                  style={{
                    marginTop: "6px",
                    fontFamily: themeTokens.fonts.body,
                    fontSize: "clamp(11px, 1.4cqmin, 14px)",
                    opacity: 0.82,
                  }}
                >
                  {card.subtitle}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
