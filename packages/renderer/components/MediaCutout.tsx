import React, { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { MediaCutoutNode } from "../../lang/types";
import {
  clamp,
  deterministicUnit,
  easeOutExpo,
  enterStyleToCss,
  getEnterStyle,
  lerp,
} from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

const EditorialFallbackArtwork: React.FC<{
  seed: string;
  label: string;
  aspectSquare?: boolean;
}> = ({ seed, label, aspectSquare = false }) => {
  const shiftA = deterministicUnit(seed, 1) * 28;
  const shiftB = deterministicUnit(seed, 2) * 24;

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: aspectSquare ? "18cqmin" : "22cqmin",
        background:
          "linear-gradient(145deg, var(--kx-bg-elevated) 0%, var(--kx-surface) 55%, var(--kx-highlight) 100%)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        padding: "clamp(3px, 2.2cqmin, 28px)",
        overflow: "hidden",
      }}
    >
      <svg
        viewBox="0 0 400 260"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      >
        <defs>
          <linearGradient id={`kx-grad-${seed}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--kx-accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--kx-secondary)" stopOpacity="0.16" />
          </linearGradient>
        </defs>
        <circle
          cx={285 + shiftA}
          cy={68 + shiftB * 0.5}
          r="64"
          fill={`url(#kx-grad-${seed})`}
        />
        <path
          d={`M 0 195 Q ${110 + shiftA} ${125 - shiftB * 0.4} 220 175 T 400 155 L 400 260 L 0 260 Z`}
          fill="var(--kx-accent)"
          fillOpacity="0.18"
        />
        <path
          d={`M 0 220 Q ${150 - shiftB * 0.4} 170 270 205 T 400 190 L 400 260 L 0 260 Z`}
          fill="var(--kx-ink)"
          fillOpacity="0.08"
        />
        <line
          x1="28"
          y1="36"
          x2="132"
          y2="36"
          stroke="var(--kx-ink)"
          strokeOpacity="0.22"
          strokeWidth="2"
        />
        <circle
          cx="34"
          cy="56"
          r="5"
          fill="var(--kx-accent)"
          fillOpacity="0.7"
        />
      </svg>

      <div
        style={{
          position: "relative",
          zIndex: 1,
          fontFamily: "var(--kx-font-mono)",
          fontSize: "var(--kx-text-caption)",
          color: "var(--kx-ink)",
          opacity: 0.78,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
    </div>
  );
};

export const MediaCutoutView: React.FC<{ node: MediaCutoutNode }> = ({
  node,
}) => {
  const { localT, parentDelay, sceneDuration, assets, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterStyle = getEnterStyle(
    inGrid ? "none" : node.enter,
    localT,
    effectiveDelay,
    node.duration
  );
  const enterCss = enterStyleToCss(enterStyle);

  const resolvedSrc = resolveAssetSrc(assets, {
    src: node.src,
    assetId: node.assetId,
    query: node.query,
  });

  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const isPortrait = aspect === "9:16";
  const mode = node.mode ?? "card";
  const isBackground = mode === "background";
  const isRaw = mode === "raw";
  const isCutout = node.shape === "cutout";
  const isPolaroid = !isBackground && !isRaw && node.shape === "polaroid";
  const isFullBleed = isBackground || node.shape === "full-bleed";

  // Floating bob purely from Math.sin(localT)
  const floatOffsetY =
    node.float || isCutout ? Math.sin(localT * 2.4) * 1.1 : 0;

  // Optional subtle Ken Burns inside image frame
  const kbProgress = clamp(
    (localT - effectiveDelay) / Math.max(0.2, sceneDuration - effectiveDelay),
    0,
    1
  );
  const kbScale = node.kenBurns ? lerp(1.0, 1.1, kbProgress) : 1;

  // Optional depth rack-blur transition
  let depthFilter = enterCss.filter === "none" ? "" : String(enterCss.filter);
  if (node.blurFrom !== undefined || node.blurTo !== undefined) {
    const blurP = easeOutExpo(clamp((localT - effectiveDelay) / 0.7, 0, 1));
    const blurVal = lerp(node.blurFrom ?? 0, node.blurTo ?? 0, blurP);
    if (blurVal > 0.05) {
      depthFilter = `${depthFilter} blur(${blurVal.toFixed(2)}px)`.trim();
    }
  }

  const cutoutDropShadow =
    "drop-shadow(0 1.4cqmin 2.4cqmin rgba(0, 0, 0, 0.24)) drop-shadow(0 0.4cqmin 0.8cqmin rgba(0, 0, 0, 0.14))";

  const combinedFilter = isCutout
    ? `${depthFilter} ${cutoutDropShadow}`.trim()
    : depthFilter || "none";

  const borderRadiusMap: Record<MediaCutoutNode["shape"], string> = {
    rounded: "var(--kx-radius-media)",
    card: "var(--kx-radius-card)",
    circle: "9999px",
    pill: "9999px",
    arch: "999px 999px var(--kx-radius-media) var(--kx-radius-media)",
    polaroid: "0.6cqmin",
    cutout: "0px",
    "full-bleed": "0px",
    none: "0px",
  };

  const baseTransform =
    enterCss.transform && enterCss.transform !== "none"
      ? enterCss.transform
      : "";
  const composedTransform = [
    baseTransform,
    floatOffsetY !== 0 ? `translate3d(0, ${floatOffsetY.toFixed(3)}cqh, 0)` : "",
    node.tilt !== 0 ? `rotate(${node.tilt}deg)` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const outerStyle: CSSProperties = isBackground
    ? {
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: 1,
        opacity: enterCss.opacity,
        transform: composedTransform || "none",
        filter: combinedFilter,
        clipPath: enterCss.clipPath,
      }
    : isFullBleed
      ? {
          width: "100%",
          height: "100%",
          overflow: "hidden",
          position: "relative",
          opacity: enterCss.opacity,
          transform: composedTransform || "none",
          filter: combinedFilter,
          clipPath: enterCss.clipPath,
        }
      : {
          width: isCutout
            ? isPortrait
              ? "min(64cqw, 100%)"
              : "min(36cqw, 100%)"
            : isPortrait
              ? "min(78cqw, 100%)"
              : "min(44cqw, 100%)",
          aspectRatio:
            node.shape === "circle"
              ? "1 / 1"
              : isPolaroid
                ? "4 / 4.4"
                : "16 / 10",
          maxHeight: isPortrait ? "34cqh" : "58cqh",
          margin: "0 auto",
          position: "relative",
          overflow: "hidden",
          borderRadius: isRaw ? "0px" : borderRadiusMap[node.shape],
          backgroundColor:
            isCutout || isRaw
              ? "transparent"
              : isPolaroid
                ? "var(--kx-bg-elevated)"
                : "var(--kx-bg-elevated)",
          border:
            isCutout || isRaw
              ? "none"
              : isPolaroid
                ? "1px solid var(--kx-surface-border)"
                : node.frame === "border" || node.frame === "sticker"
                  ? "max(2px, 0.25cqmin) solid var(--kx-surface-border)"
                  : "1px solid var(--kx-surface-border)",
          padding: isPolaroid
            ? "clamp(2px, 1.4cqmin, 18px) clamp(2px, 1.4cqmin, 18px) clamp(6px, 4.2cqmin, 52px)"
            : 0,
          boxShadow:
            isCutout || isRaw
              ? "none"
              : node.frame === "none"
                ? "none"
                : "var(--kx-shadow-cutout)",
          opacity: enterCss.opacity,
          transform: composedTransform || "none",
          filter: combinedFilter,
          clipPath: enterCss.clipPath,
        };

  const innerFrameStyle: CSSProperties = {
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: isPolaroid ? "0.3cqmin" : borderRadiusMap[node.shape],
    position: "relative",
  };

  const showFallback = !resolvedSrc || imgFailed;

  return (
    <div
      data-component="MediaCutout"
      data-shape={node.shape}
      data-mode={mode}
      data-asset-id={node.assetId}
      data-audit-ignore={isFullBleed ? "true" : undefined}
      style={outerStyle}
    >
      <div style={innerFrameStyle}>
        {showFallback ? (
          <EditorialFallbackArtwork
            seed={node.assetId}
            label={node.alt}
            aspectSquare={node.shape === "circle"}
          />
        ) : (
          <img
            src={resolvedSrc}
            alt={node.alt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: node.fit,
              display: "block",
              transform:
                kbScale !== 1 ? `scale(${kbScale.toFixed(4)})` : undefined,
            }}
          />
        )}
      </div>

      {isPolaroid && (node.caption || node.alt) && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: "clamp(1.5px, 0.9cqmin, 12px)",
            textAlign: "center",
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            color: "var(--kx-ink)",
            padding: "0 1.5cqmin",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {node.caption ?? node.alt}
        </div>
      )}
    </div>
  );
};
