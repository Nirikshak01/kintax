import React from "react";
import type { SocialProofCardNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

const PLATFORM_META: Record<SocialProofCardNode["platform"], { label: string; color: string }> = {
  x: { label: "X / TWITTER", color: "#E2E8F0" },
  youtube: { label: "YOUTUBE", color: "#EF4444" },
  producthunt: { label: "PRODUCT HUNT", color: "#F97316" },
  review: { label: "VERIFIED REVIEW", color: "#FACC15" },
};

export const SocialProofCardView: React.FC<{ node: SocialProofCardNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, assets, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const meta = PLATFORM_META[node.platform] ?? PLATFORM_META.review;
  const resolvedAvatar = resolveAssetSrc(assets, { src: node.avatar });
  const stars = Math.max(0, Math.min(5, Math.round(node.rating ?? 0)));

  return (
    <div
      data-component="SocialProofCard"
      data-platform={node.platform}
      style={{
        width: "100%",
        maxWidth: "min(82cqw, 560px)",
        margin: "0 auto",
        padding: "clamp(16px, 2.6cqmin, 28px)",
        borderRadius: "clamp(14px, 2.2cqmin, 22px)",
        backgroundColor: themeTokens.isDark
          ? "rgba(17, 20, 28, 0.94)"
          : "rgba(255, 255, 255, 0.97)",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: themeTokens.colors.surfaceBorder,
        boxShadow: "0 20px 50px rgba(0, 0, 0, 0.24)",
        display: "flex",
        flexDirection: "column",
        gap: "clamp(10px, 1.6cqmin, 16px)",
        textAlign: "left",
        ...enterCss,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "clamp(34px, 5cqmin, 46px)",
              height: "clamp(34px, 5cqmin, 46px)",
              borderRadius: "999px",
              overflow: "hidden",
              backgroundColor: themeTokens.colors.accent,
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: themeTokens.fonts.display,
              fontWeight: 800,
              fontSize: "clamp(14px, 2cqmin, 18px)",
              flexShrink: 0,
            }}
          >
            {resolvedAvatar ? (
              <img
                src={resolvedAvatar}
                alt={node.author}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              node.author.slice(0, 1).toUpperCase()
            )}
          </div>
          <div>
            <div
              style={{
                fontFamily: themeTokens.fonts.display,
                fontSize: "clamp(14px, 1.9cqmin, 18px)",
                fontWeight: 700,
                color: themeTokens.colors.ink,
              }}
            >
              {node.author}
            </div>
            {node.handle && (
              <div
                style={{
                  fontFamily: themeTokens.fonts.mono,
                  fontSize: "clamp(10px, 1.25cqmin, 13px)",
                  color: themeTokens.colors.muted,
                }}
              >
                {node.handle}
              </div>
            )}
          </div>
        </div>

        <span
          style={{
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(9px, 1.05cqmin, 11px)",
            fontWeight: 700,
            letterSpacing: "0.08em",
            color: node.platform === "x" && !themeTokens.isDark ? "#0F172A" : meta.color,
          }}
        >
          {meta.label}
        </span>
      </div>

      {stars > 0 && (
        <div style={{ color: "#FACC15", fontSize: "clamp(14px, 2cqmin, 18px)", letterSpacing: "2px" }}>
          {"★".repeat(stars)}
          <span style={{ opacity: 0.25 }}>{"★".repeat(5 - stars)}</span>
        </div>
      )}

      <div
        style={{
          fontFamily: themeTokens.fonts.body,
          fontSize: "clamp(14px, 2.2cqmin, 22px)",
          lineHeight: 1.42,
          color: themeTokens.colors.ink,
        }}
      >
        “{node.quote}”
      </div>

      {node.metric && (
        <div
          style={{
            fontFamily: themeTokens.fonts.mono,
            fontSize: "clamp(10px, 1.3cqmin, 13px)",
            color: themeTokens.colors.accent,
            fontWeight: 700,
          }}
        >
          {node.metric}
        </div>
      )}
    </div>
  );
};
