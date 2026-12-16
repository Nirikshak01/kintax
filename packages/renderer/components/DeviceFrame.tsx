import React, { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { DeviceFrameNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";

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
    assets,
    aspect,
  } = useSceneTime();

  const effectiveDelay = parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(node.enter, localT, effectiveDelay, node.duration)
  );

  const resolvedSrc =
    node.src ||
    (node.assetId ? assets[node.assetId] : undefined) ||
    (node.query ? assets[node.query] : undefined);

  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const isPortrait = aspect === "9:16";
  const isPhone = node.device === "phone" || node.device === "watch";
  const isTerminal = node.device === "terminal";
  const isDarkDevice = isTerminal || node.deviceTheme === "dark";

  // Subtle deterministic 3D tilt driven by localT
  const rotY = Math.sin(localT * 1.1) * 4.5;
  const rotX = Math.cos(localT * 0.85) * 2.5;
  const baseTransform =
    enterCss.transform && enterCss.transform !== "none"
      ? enterCss.transform
      : "";

  const perspectiveTransform = `${baseTransform} perspective(1200px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`.trim();

  const bgScreen = isDarkDevice ? "#0B0E14" : "#FFFFFF";
  const chromeBg = isDarkDevice ? "#141923" : "#F1F5F9";
  const chromeBorder = isDarkDevice
    ? "rgba(255, 255, 255, 0.14)"
    : "rgba(15, 23, 42, 0.14)";
  const textColor = isDarkDevice ? "#F8FAFC" : "#0F172A";

  const frameStyle: CSSProperties = {
    width: isPhone
      ? isPortrait
        ? "min(52cqw, 100%)"
        : "min(25cqw, 100%)"
      : isPortrait
        ? "min(88cqw, 100%)"
        : "min(62cqw, 100%)",
    aspectRatio: isPhone ? "9 / 17" : "16 / 10",
    maxHeight: isPortrait ? "42cqh" : "64cqh",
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
      ? `clamp(1.5px, 0.7cqmin, 10px) solid ${isDarkDevice ? "#1E293B" : "#CBD5E1"}`
      : `1px solid ${chromeBorder}`,
    boxShadow:
      "0 2.6cqmin 6cqmin rgba(0, 0, 0, 0.28), 0 0.6cqmin 1.4cqmin rgba(0, 0, 0, 0.16)",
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
            padding: "clamp(1.5px, 0.9cqmin, 12px) 0 clamp(1px, 0.5cqmin, 8px)",
            backgroundColor: bgScreen,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: "26%",
              height: "clamp(1.5px, 0.9cqmin, 14px)",
              borderRadius: "999px",
              backgroundColor: isDarkDevice ? "#020617" : "#0F172A",
            }}
          />
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "clamp(2px, 1.2cqmin, 14px)",
            padding: "clamp(2px, 1cqmin, 14px) clamp(3px, 1.6cqmin, 20px)",
            backgroundColor: chromeBg,
            borderBottom: `1px solid ${chromeBorder}`,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", gap: "clamp(1px, 0.5cqmin, 7px)" }}>
            <span
              style={{
                width: "clamp(1.5px, 0.8cqmin, 11px)",
                height: "clamp(1.5px, 0.8cqmin, 11px)",
                borderRadius: "999px",
                backgroundColor: "#FF5F56",
              }}
            />
            <span
              style={{
                width: "clamp(1.5px, 0.8cqmin, 11px)",
                height: "clamp(1.5px, 0.8cqmin, 11px)",
                borderRadius: "999px",
                backgroundColor: "#FFBD2E",
              }}
            />
            <span
              style={{
                width: "clamp(1.5px, 0.8cqmin, 11px)",
                height: "clamp(1.5px, 0.8cqmin, 11px)",
                borderRadius: "999px",
                backgroundColor: "#27C93F",
              }}
            />
          </div>

          <div
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "clamp(2px, 1.1cqmin, 15px)",
              color: textColor,
              opacity: 0.72,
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
          flex: 1,
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          padding: resolvedSrc ? 0 : "var(--kx-pad-sm)",
          color: textColor,
        }}
      >
        {resolvedSrc && !imgFailed ? (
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
              opacity: 0.7,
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
