import React from "react";
import type { CSSProperties } from "react";
import type { BackdropNode } from "../../lang/types";
import { clamp, deterministicUnit, lerp } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

export interface BackdropRendererProps {
  node?: BackdropNode;
}

function resolvePatternClass(variant: BackdropNode["variant"]): string {
  switch (variant) {
    case "grid":
    case "swiss-grid":
      return "kx-pattern-grid";
    case "dots":
    case "dot-grid":
      return "kx-pattern-dots";
    case "halftone":
      return "kx-pattern-halftone";
    case "scanlines":
      return "kx-pattern-scanlines";
    case "paper":
    case "paper-grain":
      return "kx-pattern-paper";
    case "aurora":
    case "mesh-glow":
      return "kx-pattern-aurora";
    default:
      return "";
  }
}

interface BokehParticleSpec {
  leftPct: number;
  topPct: number;
  sizeCqmin: number;
  blurPx: number;
  opacity: number;
  speedX: number;
  speedY: number;
  phase: number;
  tintRole: "accent" | "secondary" | "light";
}

const BOKEH_PARTICLES: BokehParticleSpec[] = Array.from({ length: 18 }, (_, i) => {
  const u1 = deterministicUnit("bokeh-x", i);
  const u2 = deterministicUnit("bokeh-y", i);
  const u3 = deterministicUnit("bokeh-size", i);
  const u4 = deterministicUnit("bokeh-depth", i);
  const u5 = deterministicUnit("bokeh-tint", i);
  return {
    leftPct: lerp(6, 94, u1),
    topPct: lerp(8, 92, u2),
    sizeCqmin: lerp(1.8, 5.6, u3),
    blurPx: Number(lerp(2, 12, u4).toFixed(1)),
    opacity: Number(lerp(0.14, 0.44, 1 - u4 * 0.6).toFixed(3)),
    speedX: lerp(0.35, 1.1, u4) * (i % 2 === 0 ? 1 : -1),
    speedY: lerp(0.4, 1.25, 1 - u4 * 0.5),
    phase: u1 * Math.PI * 2 + u2 * Math.PI,
    tintRole: u5 < 0.55 ? "accent" : u5 < 0.85 ? "secondary" : "light",
  };
});

export const BackdropRenderer: React.FC<BackdropRendererProps> = ({ node }) => {
  const { localT, assets, themeTokens } = useSceneTime();

  const variant = node?.variant ?? "solid";
  const baseBg = node?.color ?? "var(--kx-bg)";
  const accent = node?.accent ?? "var(--kx-accent)";
  const patternOpacity = node?.patternOpacity ?? 0.25;

  // Deterministic gentle parallax drift driven purely by localT
  const driftX = Math.sin(localT * 0.45) * 1.1;
  const driftY = Math.cos(localT * 0.35) * 1.1;

  const patternClass = resolvePatternClass(variant);
  const resolvedSrc = resolveAssetSrc(assets, {
    src: node?.src,
    assetId: node?.assetId,
  });

  const isStaticLayer =
    variant === "solid" ||
    variant === "perspective-grid" ||
    variant === "spotlight-sweep" ||
    variant === "flash-strobe";

  const driftTransform = `translate3d(${driftX.toFixed(3)}cqw, ${driftY.toFixed(3)}cqh, 0) scale(1.05)`;

  const layerStyle: CSSProperties = {
    backgroundColor: baseBg,
    transform: isStaticLayer ? "none" : driftTransform,
  };

  const glow = themeTokens.glow ?? 1;

  if (variant === "gradient") {
    layerStyle.backgroundImage = `linear-gradient(135deg, ${baseBg} 0%, ${themeTokens.colors.bgElevated} 55%, color-mix(in srgb, ${accent} 14%, transparent) 100%)`;
  } else if (variant === "radial-spot") {
    layerStyle.backgroundImage = `radial-gradient(circle 58cqmax at 50% 42%, color-mix(in srgb, ${accent} 22%, transparent) 0%, transparent 72%)`;
  } else if (variant === "noise") {
    layerStyle.backgroundImage = `radial-gradient(at 30% 25%, color-mix(in srgb, ${accent} 12%, transparent) 0%, transparent 55%), radial-gradient(at 75% 75%, color-mix(in srgb, ${themeTokens.colors.secondary} 10%, transparent) 0%, transparent 60%)`;
  }

  // Flash-strobe rhythmic contrast pulse synced purely to localT
  const strobeBeat =
    variant === "flash-strobe"
      ? Math.pow(Math.max(0, Math.sin(localT * Math.PI * 3.5)), 6)
      : 0;

  const isAuroraVariant = variant === "aurora" || variant === "mesh-glow";
  const outerPatternClass = isAuroraVariant ? "" : patternClass;

  return (
    <>
      <div
        className={`kx-backdrop-layer ${outerPatternClass}`.trim()}
        data-backdrop-variant={variant}
        data-audit-ignore="true"
        style={layerStyle}
      >
        {isAuroraVariant && (
          <div
            className="kx-pattern-aurora"
            style={{
              position: "absolute",
              inset: "-8%",
              width: "116%",
              height: "116%",
              opacity: clamp(Math.max(0.25, patternOpacity * 1.4), 0.25, 0.9),
              filter: "blur(40px)",
            }}
          />
        )}

        {variant === "perspective-grid" && (
          <div
            data-backdrop-effect="perspective-grid"
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            {/* Horizon accent haze */}
            <div
              style={{
                position: "absolute",
                left: "-10%",
                right: "-10%",
                top: "26%",
                height: "34%",
                background: `radial-gradient(ellipse 68% 55% at 50% 60%, color-mix(in srgb, ${accent} ${Math.round(22 * Math.max(0.25, glow))}%, transparent) 0%, transparent 75%)`,
                filter: "blur(24px)",
              }}
            />
            {/* 3D receding wireframe floor */}
            <div
              style={{
                position: "absolute",
                left: "-35%",
                right: "-35%",
                top: "38%",
                bottom: "-30%",
                transform: "perspective(700px) rotateX(68deg)",
                transformOrigin: "center top",
                backgroundImage: `
                  linear-gradient(to right, var(--kx-pattern) 1.5px, transparent 1.5px),
                  linear-gradient(to bottom, var(--kx-pattern) 1.5px, transparent 1.5px)
                `,
                backgroundSize: "48px 48px",
                backgroundPosition: `0px ${((localT * 112) % 48).toFixed(2)}px`,
                opacity: clamp(patternOpacity * 2.2, 0.35, 0.95),
              }}
            />
            {/* Horizon fog fade */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `linear-gradient(to bottom, ${baseBg} 28%, transparent 56%, transparent 88%, ${baseBg} 100%)`,
              }}
            />
          </div>
        )}

        {variant === "bokeh-particles" && (
          <div
            data-backdrop-effect="bokeh-particles"
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            {BOKEH_PARTICLES.map((p, idx) => {
              const dx = Math.sin(localT * p.speedX + p.phase) * 3.8;
              const dy =
                Math.cos(localT * p.speedY + p.phase) * 3.2 -
                ((localT * p.speedY * 2.2) % 18);
              const color =
                p.tintRole === "accent"
                  ? accent
                  : p.tintRole === "secondary"
                    ? themeTokens.colors.secondary
                    : "#FFFFFF";
              return (
                <div
                  key={idx}
                  style={{
                    position: "absolute",
                    left: `${p.leftPct.toFixed(2)}%`,
                    top: `${p.topPct.toFixed(2)}%`,
                    width: `${p.sizeCqmin.toFixed(2)}cqmin`,
                    height: `${p.sizeCqmin.toFixed(2)}cqmin`,
                    borderRadius: "999px",
                    background: `radial-gradient(circle, ${color} 0%, transparent 72%)`,
                    opacity: p.opacity,
                    filter: `blur(${p.blurPx}px)`,
                    transform: `translate3d(${dx.toFixed(2)}cqw, ${dy.toFixed(2)}cqh, 0)`,
                  }}
                />
              );
            })}
          </div>
        )}

        {variant === "spotlight-sweep" && (
          <div
            data-backdrop-effect="spotlight-sweep"
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "-22%",
                width: "160%",
                height: "160%",
                transformOrigin: "50% 0%",
                transform: `translate3d(-50%, 0, 0) rotate(${(Math.sin(localT * 0.95) * 30).toFixed(2)}deg)`,
                background: `conic-gradient(from 162deg at 50% 0%, transparent 0deg, color-mix(in srgb, ${accent} 20%, transparent) 14deg, rgba(255,255,255,0.16) 18deg, color-mix(in srgb, ${accent} 20%, transparent) 22deg, transparent 36deg)`,
                filter: "blur(18px)",
                mixBlendMode: themeTokens.isDark ? "screen" : "multiply",
                opacity: clamp(0.35 + glow * 0.65, 0, 1),
              }}
            />
          </div>
        )}

        {variant === "flash-strobe" && (
          <div
            data-backdrop-effect="flash-strobe"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background: `radial-gradient(circle 75cqmax at 50% 50%, ${accent} 0%, transparent 80%)`,
              opacity: Number(((0.05 + strobeBeat * 0.28) * Math.max(0.25, glow)).toFixed(3)),
              mixBlendMode: themeTokens.isDark ? "screen" : "multiply",
            }}
          />
        )}

        {resolvedSrc && (
          <img
            src={resolvedSrc}
            alt={node?.query ?? "Scene backdrop"}
            referrerPolicy="no-referrer"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter:
                node?.blur && node.blur > 0
                  ? `blur(${node.blur}px)`
                  : undefined,
              opacity: variant === "image" ? 1 : 0.32,
            }}
          />
        )}
      </div>

      {node?.vignette && (
        <div className="kx-vignette" data-audit-ignore="true" aria-hidden="true" />
      )}
    </>
  );
};
