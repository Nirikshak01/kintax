import React from "react";
import type { CSSProperties } from "react";
import type { CylinderCarouselNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

const DEFAULT_CYLINDER_PALETTE = [
  "var(--kx-surface)",
  "color-mix(in srgb, var(--kx-surface) 84%, var(--kx-accent))",
  "color-mix(in srgb, var(--kx-surface) 72%, var(--kx-highlight))",
  "color-mix(in srgb, var(--kx-surface) 80%, var(--kx-ink))",
  "color-mix(in srgb, var(--kx-surface) 64%, var(--kx-accent))",
  "color-mix(in srgb, var(--kx-surface) 88%, var(--kx-muted))",
];

export interface CylinderCardState {
  angleDeg: number;
  facing: number;
  opacity: number;
  shadeOpacity: number;
  zIndex: number;
}

/**
 * Pure f(t) state for each card mounted around a 3D cylindrical carousel drum.
 */
export function computeCylinderCardState(
  index: number,
  total: number,
  t: number,
  rpm = 6
): CylinderCardState {
  const safeTotal = Math.max(1, total);
  const safeRpm = Number.isFinite(rpm) ? rpm : 6;
  const drumAngle = (((t * safeRpm * 6) % 360) + 360) % 360;
  const angleDeg = (((index * (360 / safeTotal) + drumAngle) % 360) + 360) % 360;
  const rad = (angleDeg * Math.PI) / 180;
  const facing = Math.cos(rad);
  const frontFactor = clamp((facing + 1) / 2, 0, 1);

  return {
    angleDeg: Number(angleDeg.toFixed(2)),
    facing: Number(facing.toFixed(4)),
    opacity: Number(lerp(0.28, 1, Math.pow(frontFactor, 0.9)).toFixed(4)),
    shadeOpacity: Number(lerp(0.52, 0, frontFactor).toFixed(4)),
    zIndex: Math.round(frontFactor * 1000) + index,
  };
}

export const CylinderCarouselView: React.FC<{ node: CylinderCarouselNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, assets, inGrid, motionPreset } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration, 120, motionPreset)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const items =
    node.items.length > 0
      ? node.items
      : [
          { title: "FRAME 01" },
          { title: "FRAME 02" },
          { title: "FRAME 03" },
          { title: "FRAME 04" },
          { title: "FRAME 05" },
          { title: "FRAME 06" },
        ];
  const radius = Math.max(120, Math.min(620, node.radius ?? 260));
  const tiltX = clamp(node.tiltX ?? -6, -45, 45);
  const rpm = node.rpm ?? 6;
  const perspective = Math.max(400, node.perspective ?? 1100);
  const specularLight = node.specularLight ?? true;
  const showBackface = node.showBackface ?? false;
  const drumRotY = Number((((elapsed * rpm * 6) % 360) + 360) % 360);

  const stageStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    height: "clamp(240px, 52cqmin, 520px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    perspective: `${perspective}px`,
    overflow: "hidden",
    ...enterCss,
  };

  const ringStyle: CSSProperties = {
    position: "relative",
    width: "clamp(130px, 24cqmin, 240px)",
    height: "clamp(160px, 30cqmin, 300px)",
    transformStyle: "preserve-3d",
    transform: `rotateX(${tiltX}deg) rotateY(${drumRotY.toFixed(2)}deg)`,
  };

  return (
    <div
      data-component="CylinderCarousel"
      data-drum-angle={drumRotY.toFixed(2)}
      data-radius={radius}
      style={stageStyle}
    >
      <div style={ringStyle}>
        {items.map((item, idx) => {
          const itemAngle = (idx * 360) / Math.max(1, items.length);
          const state = computeCylinderCardState(idx, items.length, elapsed, rpm);
          const resolvedImg = resolveAssetSrc(assets, { src: item.src ?? item.image });
          const bgColor =
            item.color ?? DEFAULT_CYLINDER_PALETTE[idx % DEFAULT_CYLINDER_PALETTE.length];
          const textColor = item.color || resolvedImg ? "#FFFFFF" : "var(--kx-ink)";

          const faceStyle: CSSProperties = {
            position: "absolute",
            inset: 0,
            borderRadius: "var(--kx-radius, clamp(12px, 2cqmin, 22px))",
            backgroundColor: bgColor,
            color: textColor,
            overflow: "hidden",
            transform: `rotateY(${itemAngle.toFixed(2)}deg) translateZ(${radius}px)`,
            backfaceVisibility: showBackface ? "visible" : "hidden",
            WebkitBackfaceVisibility: showBackface ? "visible" : "hidden",
            opacity: state.opacity,
            zIndex: state.zIndex,
            borderWidth: "1px",
            borderStyle: "solid",
            borderColor: "var(--kx-surface-border)",
            boxShadow: "0 18px 42px rgba(0, 0, 0, 0.28)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            padding: "clamp(12px, 2cqmin, 22px)",
            boxSizing: "border-box",
          };

          return (
            <div
              key={`${node.id}-cyl-${idx}`}
              data-cylinder-index={idx}
              style={faceStyle}
            >
              {resolvedImg && (
                <img
                  src={resolvedImg}
                  alt={item.title ?? item.label ?? `Slide ${idx + 1}`}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />
              )}

              {/* Subtle scrim for photo legibility */}
              {resolvedImg && (
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundImage:
                      "linear-gradient(180deg, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.68) 100%)",
                    pointerEvents: "none",
                  }}
                />
              )}

              {/* Subtle depth shading so rear cards recede naturally */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundColor: "var(--kx-bg)",
                  opacity: state.shadeOpacity,
                  pointerEvents: "none",
                }}
              />

              {/* Optional specular sweep light */}
              {specularLight && (
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundImage: `linear-gradient(135deg, rgba(255,255,255,${(
                      0.2 * Math.max(0, state.facing)
                    ).toFixed(3)}) 0%, rgba(255,255,255,0) 46%)`,
                    pointerEvents: "none",
                  }}
                />
              )}

              <div style={{ position: "relative", zIndex: 2 }}>
                {item.label && (
                  <div
                    style={{
                      fontFamily: themeTokens.fonts.mono,
                      fontSize: "clamp(9px, 1.15cqmin, 12px)",
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      opacity: 0.76,
                      marginBottom: "4px",
                    }}
                  >
                    {item.label}
                  </div>
                )}
                {item.title && (
                  <div
                    style={{
                      fontFamily: themeTokens.fonts.display,
                      fontSize: "clamp(15px, 2.3cqmin, 24px)",
                      fontWeight: 700,
                      lineHeight: 1.1,
                      letterSpacing: "-0.02em",
                    }}
                  >
                    {item.title}
                  </div>
                )}
                {item.subtitle && (
                  <div
                    style={{
                      marginTop: "4px",
                      fontFamily: themeTokens.fonts.body,
                      fontSize: "clamp(11px, 1.4cqmin, 14px)",
                      opacity: 0.82,
                    }}
                  >
                    {item.subtitle}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
