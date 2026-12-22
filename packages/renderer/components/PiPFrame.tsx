import React from "react";
import type { PiPFrameNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { computeClipTime } from "../core/video";
import { resolveAssetSrc, useSceneTime } from "./context";

export const PiPFrameView: React.FC<{ node: PiPFrameNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, assets, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);
  const resolvedSrc = resolveAssetSrc(assets, { src: node.src });
  const clipTime = computeClipTime(elapsed, node.trimStart ?? 0, 1);

  const corner = node.corner ?? "bottom-right";
  const isLeft = corner.includes("left");
  const isTop = corner.includes("top");
  const radius =
    node.shape === "circle"
      ? "999px"
      : node.shape === "squircle"
        ? "28%"
        : "18px";
  const waveScale = node.speakingWave
    ? 1 + (0.5 + 0.5 * Math.sin(elapsed * 8.5)) * 0.14
    : 1;
  const accent = themeTokens.colors.accent;
  const glow = themeTokens.glow ?? 1;
  const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(node.src);

  return (
    <div
      data-component="PiPFrame"
      data-corner={corner}
      data-shape={node.shape}
      style={{
        position: "absolute",
        top: isTop ? "clamp(14px, 4cqh, 42px)" : undefined,
        bottom: isTop ? undefined : "clamp(14px, 5cqh, 48px)",
        left: isLeft ? "clamp(14px, 4cqw, 42px)" : undefined,
        right: isLeft ? undefined : "clamp(14px, 4cqw, 42px)",
        width: "clamp(84px, 18cqmin, 210px)",
        height: "clamp(84px, 18cqmin, 210px)",
        zIndex: 40,
        pointerEvents: "none",
        ...enterCss,
      }}
    >
      {node.speakingWave && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: "-6px",
            borderRadius: radius,
            borderWidth: "2.5px",
            borderStyle: "solid",
            borderColor: accent,
            opacity: 0.65,
            transform: `scale(${waveScale.toFixed(3)})`,
          }}
        />
      )}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          borderRadius: radius,
          overflow: "hidden",
          backgroundColor: "var(--kx-code-bg)",
          borderWidth: "2.5px",
          borderStyle: "solid",
          borderColor: node.borderGlow ? accent : "var(--kx-surface-border)",
          boxShadow:
            node.borderGlow && glow > 0
              ? `0 0 ${Math.round(28 * glow)}px color-mix(in srgb, var(--kx-accent) ${Math.round(47 * glow)}%, transparent), 0 18px 40px rgba(0,0,0,0.32)`
              : "0 18px 40px rgba(0,0,0,0.28)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {resolvedSrc && isVideo ? (
          <video
            src={resolvedSrc}
            muted
            playsInline
            data-kintax-video-time={clipTime.time.toFixed(3)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : resolvedSrc ? (
          <img
            src={resolvedSrc}
            alt="Speaker PiP"
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <span
            style={{
              fontFamily: themeTokens.fonts.mono,
              fontSize: "clamp(10px, 1.3cqmin, 13px)",
              fontWeight: 700,
              color: "color-mix(in srgb, var(--kx-code-ink) 74%, transparent)",
              letterSpacing: "0.08em",
            }}
          >
            CAM
          </span>
        )}
      </div>
    </div>
  );
};
