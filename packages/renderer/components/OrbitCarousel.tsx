import React from "react";
import type { CSSProperties } from "react";
import type { OrbitCarouselNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

const DEFAULT_ORBIT_PALETTE = [
  "#E11D48",
  "#111827",
  "#2563EB",
  "#D9F99D",
  "#0F172A",
  "#F97316",
  "#64748B",
  "#14B8A6",
  "#9333EA",
  "#F43F5E",
  "#1E293B",
  "#FACC15",
];

export interface OrbitItemState {
  angleDeg: number;
  xPct: number;
  yPct: number;
  proximity: number;
  scale: number;
  opacity: number;
  zIndex: number;
}

/**
 * Pure f(t) solver for circular orbital carousel cards.
 * Cards scale dramatically near focalAngle (default 0° = 3 o'clock)
 * and shrink cleanly toward the opposite side with deterministic z-order.
 */
export function computeOrbitCarouselItem(
  index: number,
  total: number,
  t: number,
  rpm = 8,
  focalAngle = 0,
  minScale = 0.18,
  maxScale = 1.28,
  radiusPct = 34
): OrbitItemState {
  const safeTotal = Math.max(1, total);
  const step = 360 / safeTotal;
  const safeRpm = Number.isFinite(rpm) ? rpm : 8;
  const angleDeg = (((index * step + t * safeRpm * 6) % 360) + 360) % 360;
  const rad = (angleDeg * Math.PI) / 180;

  const rawDelta = ((angleDeg - focalAngle + 540) % 360) - 180;
  const proximity = clamp((1 + Math.cos((rawDelta * Math.PI) / 180)) / 2, 0, 1);
  const eased = Math.pow(proximity, 1.45);

  const safeMin = Math.max(0.05, minScale);
  const safeMax = Math.max(safeMin, maxScale);
  const scale = Number(lerp(safeMin, safeMax, eased).toFixed(4));
  const opacity = Number(lerp(0.55, 1, Math.pow(proximity, 0.75)).toFixed(4));
  const zIndex = Math.round(eased * 1000) + index;

  const xPct = Number((Math.cos(rad) * radiusPct).toFixed(3));
  const yPct = Number((Math.sin(rad) * radiusPct).toFixed(3));

  return {
    angleDeg: Number(angleDeg.toFixed(2)),
    xPct,
    yPct,
    proximity: Number(proximity.toFixed(4)),
    scale,
    opacity,
    zIndex,
  };
}

export const OrbitCarouselView: React.FC<{ node: OrbitCarouselNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, assets, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);
  const items = node.items.length > 0 ? node.items : [{ title: "01" }, { title: "02" }, { title: "03" }];
  const rpm = node.rpm ?? 8;
  const focalAngle = node.focalAngle ?? 0;
  const minScale = node.minScale ?? 0.2;
  const maxScale = node.maxScale ?? 1.24;

  const containerStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    height: "clamp(260px, 68cqmin, 720px)",
    maxWidth: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
    ...enterCss,
  };

  return (
    <div
      data-component="OrbitCarousel"
      data-item-count={items.length}
      data-rpm={rpm}
      style={containerStyle}
    >
      {/* Orbital cards ring */}
      {items.map((item, idx) => {
        const state = computeOrbitCarouselItem(
          idx,
          items.length,
          elapsed,
          rpm,
          focalAngle,
          minScale,
          maxScale,
          36
        );
        const bgColor = item.color ?? DEFAULT_ORBIT_PALETTE[idx % DEFAULT_ORBIT_PALETTE.length];
        const resolvedImg = resolveAssetSrc(assets, { src: item.src ?? item.image });
        const isLightBg =
          bgColor.toUpperCase() === "#D9F99D" ||
          bgColor.toUpperCase() === "#FACC15" ||
          bgColor.toUpperCase() === "#FFFFFF" ||
          bgColor.toUpperCase() === "#F8FAFC" ||
          bgColor.toUpperCase() === "#E2E8F0";

        const cardStyle: CSSProperties = {
          position: "absolute",
          left: `${50 + state.xPct}%`,
          top: `${50 + state.yPct}%`,
          width: "clamp(58px, 16cqmin, 180px)",
          height: "clamp(58px, 16cqmin, 180px)",
          marginLeft: "calc(clamp(58px, 16cqmin, 180px) / -2)",
          marginTop: "calc(clamp(58px, 16cqmin, 180px) / -2)",
          borderRadius: "clamp(8px, 1.4cqmin, 16px)",
          overflow: "hidden",
          backgroundColor: bgColor,
          color: isLightBg ? "#0F172A" : "#FFFFFF",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "clamp(6px, 1cqmin, 14px)",
          boxShadow:
            state.proximity > 0.65
              ? "0 20px 44px rgba(0, 0, 0, 0.28), 0 4px 12px rgba(0, 0, 0, 0.14)"
              : "0 6px 16px rgba(0, 0, 0, 0.12)",
          transform: `scale(${state.scale})`,
          transformOrigin: "center center",
          opacity: state.opacity,
          zIndex: state.zIndex,
          boxSizing: "border-box",
        };

        return (
          <div
            key={`${node.id}-orbit-${idx}`}
            data-orbit-index={idx}
            data-orbit-scale={state.scale}
            data-orbit-z={state.zIndex}
            style={cardStyle}
          >
            {resolvedImg ? (
              <img
                src={resolvedImg}
                alt={item.title ?? item.label ?? `Item ${idx + 1}`}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            ) : null}
            {(item.title || item.label) && !resolvedImg && (
              <span
                style={{
                  fontFamily: themeTokens.fonts.display,
                  fontSize: "clamp(14px, 3.2cqmin, 36px)",
                  fontWeight: 800,
                  lineHeight: 1.02,
                  letterSpacing: "-0.03em",
                  textAlign: "center",
                  wordBreak: "break-word",
                }}
              >
                {item.title ?? item.label}
              </span>
            )}
            {item.label && item.title && !resolvedImg && (
              <span
                style={{
                  marginTop: "0.35em",
                  fontFamily: themeTokens.fonts.mono,
                  fontSize: "clamp(8px, 1.05cqmin, 11px)",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  opacity: 0.78,
                }}
              >
                {item.label}
              </span>
            )}
            {resolvedImg && item.label && (
              <span
                style={{
                  position: "absolute",
                  left: "6%",
                  right: "6%",
                  bottom: "6%",
                  padding: "2px 6px",
                  borderRadius: "6px",
                  backgroundColor: "rgba(9, 10, 15, 0.72)",
                  color: "#FFFFFF",
                  fontFamily: themeTokens.fonts.mono,
                  fontSize: "clamp(8px, 1cqmin, 11px)",
                  fontWeight: 600,
                  textAlign: "center",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {item.label}
              </span>
            )}
          </div>
        );
      })}

      {/* Center anchor word */}
      {node.centerTitle && (
        <div
          style={{
            position: "relative",
            zIndex: 500,
            pointerEvents: "none",
            textAlign: "center",
            padding: "0 12px",
          }}
        >
          <span
            style={{
              fontFamily: themeTokens.fonts.display,
              fontSize: "clamp(24px, 5.2cqmin, 60px)",
              fontWeight: 600,
              letterSpacing: "-0.035em",
              color: themeTokens.colors.ink,
              textShadow: themeTokens.isDark
                ? "0 4px 24px rgba(0,0,0,0.65)"
                : "0 2px 18px rgba(255,255,255,0.85)",
            }}
          >
            {node.centerTitle}
          </span>
        </div>
      )}
    </div>
  );
};
