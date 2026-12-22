import React, { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { DeviceFrameNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { resolveAssetSrc, SceneContext, useAutoFitText, useSceneTime } from "./context";
import { getSurfaceStyle } from "./surface";

export const DeviceFrameView: React.FC<{ node: DeviceFrameNode }> = ({
  node,
}) => {
  const {
    localT,
    parentDelay,
    sceneId,
    sceneStartTime,
    sceneDuration,
    hasSubtitles,
    inGrid,
    assets,
    aspect,
  } = useSceneTime();

  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );

  const resolvedSrc = resolveAssetSrc(assets, {
    src: node.src,
    assetId: node.assetId,
    query: node.query,
  });

  const titleBarRef = useRef<HTMLDivElement>(null);
  useAutoFitText(titleBarRef, [node.url, node.title, node.device], "var(--kx-text-caption)");
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const isPortrait = aspect === "9:16";
  const isPhone = node.device === "phone" || node.device === "watch";
  const isTerminal = node.device === "terminal";
  const isDarkDevice = isTerminal || node.deviceTheme === "dark";
  const hasImage = Boolean(resolvedSrc && !imgFailed);
  const hasChildren = !hasImage && node.children.length > 0;

  // Subtle deterministic 3D tilt driven by localT
  const rotY = Math.sin(localT * 1.1) * 4.5;
  const rotX = Math.cos(localT * 0.85) * 2.5;
  const baseTransform =
    enterCss.transform && enterCss.transform !== "none"
      ? enterCss.transform
      : "";

  const perspectiveTransform = `${baseTransform} perspective(1200px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`.trim();

  const bgScreen = isDarkDevice
    ? "var(--kx-code-bg)"
    : "var(--kx-bg-elevated)";
  const chromeBg = isDarkDevice
    ? "color-mix(in srgb, var(--kx-code-bg) 88%, var(--kx-code-ink))"
    : "var(--kx-surface)";
  const chromeBorder = isDarkDevice
    ? "color-mix(in srgb, var(--kx-code-ink) 14%, transparent)"
    : "var(--kx-surface-border)";
  const textColor = isDarkDevice ? "var(--kx-code-ink)" : "var(--kx-ink)";

  const frameStyle: CSSProperties = {
    width: isPhone
      ? isPortrait
        ? "min(64cqw, 100%)"
        : "min(34cqw, 100%)"
      : isPortrait
        ? "min(84cqw, 100%)"
        : "min(86cqw, 100%)",
    maxWidth: "100%",
    aspectRatio: hasChildren ? undefined : isPhone ? "9 / 17" : "16 / 10",
    maxHeight: isPortrait ? "64cqh" : "74cqh",
    margin: "0 auto",
    position: "relative",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: isPhone
      ? "clamp(4px, 3.6cqmin, 44px)"
      : "clamp(3px, 1.8cqmin, 24px)",
    backgroundColor: bgScreen,
    border: isPhone
      ? `clamp(1.5px, 0.7cqmin, 10px) solid ${isDarkDevice ? "color-mix(in srgb, var(--kx-code-ink) 20%, var(--kx-code-bg))" : "color-mix(in srgb, var(--kx-ink) 20%, var(--kx-bg-elevated))"}`
      : `1px solid ${chromeBorder}`,
    boxShadow:
      "0 2.6cqmin 6cqmin rgba(0, 0, 0, 0.28), 0 0.6cqmin 1.4cqmin rgba(0, 0, 0, 0.16)",
    ...getSurfaceStyle(node.surface, isDarkDevice),
    opacity: enterCss.opacity,
    transform: perspectiveTransform,
    filter: enterCss.filter,
    clipPath: enterCss.clipPath,
  };

  const scrollOffset =
    node.scrollSpeed !== 0 ? -(localT * node.scrollSpeed * 12) : 0;

  return (
    <div
      data-component="DeviceFrame"
      data-device={node.device}
      data-surface={node.surface ?? "solid"}
      data-sized-to-content={hasChildren ? "true" : "false"}
      style={frameStyle}
    >
      {/* Specular top glass highlight */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 10,
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.02) 32%, transparent 60%)",
        }}
      />

      {/* Device Header Chrome */}
      {isPhone ? (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "clamp(1.5px, 1.1cqmin, 14px) 0 clamp(1px, 0.7cqmin, 10px)",
            backgroundColor: bgScreen,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: "26%",
              height: "clamp(1.5px, 0.9cqmin, 14px)",
              borderRadius: "999px",
              backgroundColor: isDarkDevice ? "rgba(0, 0, 0, 0.65)" : "var(--kx-ink)",
            }}
          />
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "clamp(2px, 1.4cqmin, 18px)",
            padding: "clamp(2px, 1.2cqmin, 16px) clamp(3px, 1.8cqmin, 24px)",
            backgroundColor: chromeBg,
            borderBottom: `1px solid ${chromeBorder}`,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", gap: "clamp(1.5px, 0.65cqmin, 9px)" }}>
            <span
              style={{
                width: "clamp(2px, 1.1cqmin, 14px)",
                height: "clamp(2px, 1.1cqmin, 14px)",
                borderRadius: "999px",
                backgroundColor: "#FF5F56",
              }}
            />
            <span
              style={{
                width: "clamp(2px, 1.1cqmin, 14px)",
                height: "clamp(2px, 1.1cqmin, 14px)",
                borderRadius: "999px",
                backgroundColor: "#FFBD2E",
              }}
            />
            <span
              style={{
                width: "clamp(2px, 1.1cqmin, 14px)",
                height: "clamp(2px, 1.1cqmin, 14px)",
                borderRadius: "999px",
                backgroundColor: "#27C93F",
              }}
            />
          </div>

          <div
            ref={titleBarRef}
            data-base-font-size="var(--kx-text-caption)"
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              color: textColor,
              opacity: 0.8,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {node.url ?? node.title ?? (isTerminal ? "zsh — kintax" : "kintax.app")}
          </div>
        </div>
      )}

      {/* Viewport */}
      <div
        style={{
          flex: hasChildren ? undefined : 1,
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          padding: hasImage ? 0 : "var(--kx-gap-sm)",
          color: textColor,
        }}
      >
        {hasImage ? (
          <img
            src={resolvedSrc}
            alt={node.title ?? node.query ?? "Device preview"}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform:
                scrollOffset !== 0
                  ? `translate3d(0, ${scrollOffset.toFixed(2)}px, 0)`
                  : undefined,
            }}
          />
        ) : node.children.length > 0 ? (
          <SceneContext.Provider
            value={{
              sceneId,
              sceneStartTime,
              sceneDuration,
              hasSubtitles,
              parentDelay: effectiveDelay,
              inGrid: false,
            }}
          >
            <div
              style={{
                width: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "var(--kx-gap-sm)",
              }}
            >
              <ComponentListRenderer nodes={node.children} />
            </div>
          </SceneContext.Provider>
        ) : (
          <div
            style={{
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              opacity: 0.8,
              textAlign: "center",
            }}
          >
            {node.title ?? node.url ?? "Interactive Preview"}
          </div>
        )}
      </div>
    </div>
  );
};
