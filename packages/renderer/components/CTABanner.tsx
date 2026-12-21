import React from "react";
import type { CTABannerNode } from "../../lang/types";
import { clamp, deterministicUnit, easeOutExpo, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { resolveIconComponent } from "./Icon";
import { useSceneTime } from "./context";

export const CTABannerView: React.FC<{ node: CTABannerNode }> = ({ node }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const flipAt = node.flipInAt !== undefined ? parentDelay + node.flipInAt : effectiveDelay;
  const flipP = easeOutExpo(clamp((localT - flipAt) / 0.55, 0, 1));
  const rotateX = Number(lerp(-78, 0, flipP).toFixed(2));
  const shimmerPos = Number(((((localT - effectiveDelay) * node.shimmerSpeed * 42) % 160) - 30).toFixed(2));
  const gradient =
    node.gradient ?? "linear-gradient(135deg, #2563EB 0%, #3B82F6 52%, #60A5FA 100%)";
  const sparkleCount = Math.max(0, Math.min(20, Math.round(node.sparkleCount ?? 8)));
  const IconComp = node.icon ? resolveIconComponent(node.icon) : null;

  return (
    <div
      data-component="CTABanner"
      style={{
        position: "relative",
        width: "min(76cqw, 100%)",
        margin: "0 auto",
        borderRadius: "999px",
        background: gradient,
        padding: "clamp(16px, 2.8cqmin, 34px) clamp(24px, 4.4cqmin, 56px)",
        boxShadow: "0 20px 60px rgba(37, 99, 235, 0.42), inset 0 1px 0 rgba(255,255,255,0.4)",
        display: "flex",
        alignItems: "center",
        gap: "clamp(14px, 2.6cqmin, 30px)",
        overflow: "hidden",
        ...enterCss,
        transform: `perspective(1000px) rotateX(${rotateX}deg)${enterCss.transform && enterCss.transform !== "none" ? ` ${enterCss.transform}` : ""}`,
      }}
    >
      {/* Sweeping diagonal specular shimmer */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "-40%",
          bottom: "-40%",
          left: `${shimmerPos}%`,
          width: "26%",
          background:
            "linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.34) 50%, transparent 100%)",
          transform: "rotate(18deg)",
          pointerEvents: "none",
        }}
      />

      {/* Deterministic floating micro-sparkles */}
      {Array.from({ length: sparkleCount }).map((_, idx) => {
        const bx = deterministicUnit(`${node.id}:sx`, idx) * 92 + 4;
        const by = deterministicUnit(`${node.id}:sy`, idx) * 76 + 12;
        const phase = deterministicUnit(`${node.id}:sp`, idx) * Math.PI * 2;
        const op = Number((0.28 + 0.62 * (0.5 + 0.5 * Math.sin(localT * 3.1 + phase))).toFixed(3));
        const sz = 4 + deterministicUnit(`${node.id}:ss`, idx) * 6;
        return (
          <span
            key={idx}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: `${bx.toFixed(1)}%`,
              top: `${by.toFixed(1)}%`,
              width: `${sz.toFixed(1)}px`,
              height: `${sz.toFixed(1)}px`,
              borderRadius: "999px",
              backgroundColor: "#FFFFFF",
              opacity: op,
              boxShadow: "0 0 8px rgba(255,255,255,0.9)",
              pointerEvents: "none",
            }}
          />
        );
      })}

      {/* 4-point star or Lucide icon */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "clamp(32px, 5.2cqmin, 60px)",
          height: "clamp(32px, 5.2cqmin, 60px)",
        }}
      >
        {IconComp ? (
          <IconComp size={36} strokeWidth={2.2} color="#FFFFFF" />
        ) : (
          <svg
            viewBox="0 0 64 64"
            width="100%"
            height="100%"
            aria-hidden="true"
            style={{ filter: "drop-shadow(0 0 12px rgba(255,255,255,0.75))" }}
          >
            <path
              d="M32 4 C34 22 42 30 60 32 C42 34 34 42 32 60 C30 42 22 34 4 32 C22 30 30 22 32 4 Z"
              fill="#FFFFFF"
            />
          </svg>
        )}
      </div>

      <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: "0.25em", minWidth: 0 }}>
        <div
          style={{
            fontFamily: "var(--kx-font-sans)",
            fontWeight: 700,
            fontSize: "clamp(18px, 3.3cqmin, 42px)",
            lineHeight: 1.08,
            letterSpacing: "-0.02em",
            color: "#FFFFFF",
          }}
        >
          {node.title}
        </div>
        {node.subtitle && (
          <div
            style={{
              fontFamily: "var(--kx-font-sans)",
              fontWeight: 500,
              fontSize: "clamp(13px, 1.9cqmin, 24px)",
              lineHeight: 1.25,
              color: "rgba(255, 255, 255, 0.86)",
            }}
          >
            {node.subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
