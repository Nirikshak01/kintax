import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { MediaBgNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";

export function computeMediaBgTransform(
  kenBurns: MediaBgNode["kenBurns"],
  localT: number,
  effectiveDelay: number,
  sceneDuration: number
): string {
  if (kenBurns === "none") return "none";
  const span = Math.max(0.2, sceneDuration - effectiveDelay);
  const p = clamp((localT - effectiveDelay) / span, 0, 1);

  switch (kenBurns) {
    case "zoom-in":
      return `scale(${lerp(1.0, 1.12, p).toFixed(4)})`;
    case "zoom-out":
      return `scale(${lerp(1.12, 1.0, p).toFixed(4)})`;
    case "pan":
      return `scale(1.1) translate3d(${lerp(-2.5, 2.5, p).toFixed(3)}%, 0, 0)`;
    default:
      return "none";
  }
}

function isOpaqueHexColor(color: string): boolean {
  const c = color.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c);
}

export const MediaBgView: React.FC<{ node: MediaBgNode }> = ({ node }) => {
  const { localT, parentDelay, sceneDuration, assets } = useSceneTime();
  const effectiveDelay = parentDelay + node.delay;
  const enterStyle = getEnterStyle(node.enter, localT, effectiveDelay, node.duration);
  const enterCss = enterStyleToCss(enterStyle);

  const resolvedSrc = resolveAssetSrc(assets, {
    src: node.src,
    assetId: node.assetId,
  });

  const [mediaFailed, setMediaFailed] = useState(false);
  useEffect(() => {
    setMediaFailed(false);
  }, [resolvedSrc]);

  const isVideo =
    node.isVideo ||
    Boolean(
      resolvedSrc &&
        (/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(resolvedSrc) ||
          resolvedSrc.startsWith("data:video/"))
    );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const targetVideoTime = Math.max(0, node.trimStart + Math.max(0, localT));

  useLayoutEffect(() => {
    if (!isVideo) return;
    const vid = videoRef.current;
    if (!vid || !resolvedSrc || mediaFailed) return;
    const bounded =
      Number.isFinite(vid.duration) && vid.duration > 0
        ? Math.min(targetVideoTime, Math.max(0, vid.duration - 0.01))
        : targetVideoTime;
    if (Math.abs(vid.currentTime - bounded) > 0.008) {
      try {
        vid.currentTime = bounded;
      } catch {
        // Ignore pre-metadata seek errors
      }
    }
  }, [isVideo, targetVideoTime, resolvedSrc, mediaFailed]);

  const kbTransform = computeMediaBgTransform(
    node.kenBurns,
    localT,
    effectiveDelay,
    sceneDuration
  );

  const combinedFilter = [
    enterCss.filter && enterCss.filter !== "none" ? enterCss.filter : "",
    node.blur > 0 ? `blur(${node.blur}px)` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const outerStyle: CSSProperties = {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    overflow: "hidden",
    pointerEvents: "none",
    zIndex: 1,
    opacity: Number((node.opacity * enterStyle.opacity).toFixed(4)),
    transform: enterCss.transform !== "none" ? enterCss.transform : undefined,
    clipPath: enterCss.clipPath,
  };

  const mediaStyle: CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: node.fit,
    display: "block",
    transform: kbTransform !== "none" ? kbTransform : undefined,
    filter: combinedFilter || undefined,
  };

  const showFallback = !resolvedSrc || mediaFailed;

  return (
    <div
      data-component="MediaBg"
      data-fit={node.fit}
      data-ken-burns={node.kenBurns}
      data-audit-ignore="true"
      style={outerStyle}
    >
      {showFallback ? (
        <div
          data-mediabg-fallback="true"
          style={{
            width: "100%",
            height: "100%",
            background:
              "radial-gradient(circle at 25% 25%, var(--kx-highlight) 0%, var(--kx-bg) 55%, var(--kx-surface) 100%)",
            transform: kbTransform !== "none" ? kbTransform : undefined,
            filter: combinedFilter || undefined,
          }}
        />
      ) : isVideo ? (
        <video
          ref={videoRef}
          src={resolvedSrc}
          muted={node.muted}
          playsInline
          preload="auto"
          onError={() => setMediaFailed(true)}
          style={mediaStyle}
        />
      ) : (
        <img
          src={resolvedSrc}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setMediaFailed(true)}
          style={mediaStyle}
        />
      )}

      {node.tint && (
        <div
          aria-hidden="true"
          data-mediabg-tint="true"
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: node.tint,
            opacity: isOpaqueHexColor(node.tint) ? 0.45 : 1,
            pointerEvents: "none",
          }}
        />
      )}
    </div>
  );
};
