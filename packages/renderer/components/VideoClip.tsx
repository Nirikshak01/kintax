import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { VideoClipNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import {
  computeClipCropStyle,
  computeClipMaskStyle,
  computeClipPipStyle,
  computeClipTime,
} from "../core/video";
import { resolveAssetSrc, useSceneTime } from "./context";

export interface VideoClipViewProps {
  node: VideoClipNode;
  fullBleed?: boolean;
}

const OfflineVideoPoster: React.FC<{
  mappedTime: number;
  freezeActive: boolean;
  dim: number;
}> = ({ mappedTime, freezeActive, dim }) => {
  const playhead = Math.max(0, mappedTime);
  const progressPhase = (playhead * 0.28) % 1;

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background:
          "linear-gradient(145deg, var(--kx-code-bg) 0%, color-mix(in srgb, var(--kx-code-bg) 86%, var(--kx-accent)) 100%)",
        color: "var(--kx-code-ink)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "clamp(4px, 2.2cqmin, 28px)",
        overflow: "hidden",
      }}
    >
      {/* Subtle geometric aperture bars driven deterministically by t */}
      <svg
        viewBox="0 0 400 225"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0.35,
          pointerEvents: "none",
        }}
      >
        <circle
          cx={120 + Math.sin(playhead * 0.9) * 35}
          cy={90 + Math.cos(playhead * 0.7) * 20}
          r="72"
          fill="var(--kx-accent)"
          fillOpacity="0.24"
        />
        <line
          x1="28"
          y1="186"
          x2="372"
          y2="186"
          stroke="var(--kx-code-ink)"
          strokeOpacity="0.22"
          strokeWidth="2"
        />
        <line
          x1="28"
          y1="186"
          x2={28 + 344 * progressPhase}
          y2="186"
          stroke="var(--kx-accent)"
          strokeWidth="3"
        />
      </svg>

      {dim > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: `rgba(0, 0, 0, ${dim})`,
            pointerEvents: "none",
          }}
        />
      )}

      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: "var(--kx-font-mono)",
          fontSize: "var(--kx-text-caption)",
          opacity: 0.78,
        }}
      >
        <span>{freezeActive ? "FREEZE FRAME" : "VIDEO CLIP"}</span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {playhead.toFixed(2)}s
        </span>
      </div>
    </div>
  );
};

export const VideoClipView: React.FC<VideoClipViewProps> = ({
  node,
  fullBleed = false,
}) => {
  const { localT, parentDelay, assets, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const resolvedSrc = resolveAssetSrc(assets, { src: node.src }) ?? "";

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [resolvedSrc]);

  const { time: targetVideoTime, freezeActive } = computeClipTime(
    Math.max(0, localT),
    {
      trimStart: node.trimStart,
      trimEnd: node.trimEnd,
      speed: node.speed,
      speedRamp: node.speedRamp,
      freezeAt: node.freezeAt,
      freezeDuration: node.freezeDuration,
    }
  );

  // Synchronous layout seek so flushSync + waitForStageMediaReady awaits seeked
  useLayoutEffect(() => {
    const vid = videoRef.current;
    if (!vid || !resolvedSrc || videoFailed) return;
    if (node.volume !== undefined) {
      vid.volume = Math.max(0, Math.min(1, node.volume));
    }
    const boundedTime =
      Number.isFinite(vid.duration) && vid.duration > 0
        ? Math.min(targetVideoTime, Math.max(0, vid.duration - 0.01))
        : targetVideoTime;

    if (Math.abs(vid.currentTime - boundedTime) > 0.008) {
      try {
        vid.currentTime = boundedTime;
      } catch {
        // Ignore seek errors prior to metadata availability
      }
    }
  }, [targetVideoTime, resolvedSrc, videoFailed, node.volume]);

  const isPortrait = aspect === "9:16";
  const showFallback = !resolvedSrc || videoFailed;
  const maskStyle = computeClipMaskStyle(node.maskShape, node.rounded);
  const pipStyle = computeClipPipStyle(node.pip, node.pipScale, isPortrait);
  const cropStyle = computeClipCropStyle(node.crop);
  const isFullBg = fullBleed && !pipStyle;

  const containerStyle: CSSProperties = isFullBg
    ? {
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden",
        borderRadius: maskStyle.borderRadius,
        ...(maskStyle.border ? { border: maskStyle.border } : {}),
        ...enterCss,
      }
    : {
        position: pipStyle ? "absolute" : "relative",
        width: isPortrait ? "min(78cqw, 100%)" : "min(64cqw, 100%)",
        aspectRatio: maskStyle.aspectRatio ?? "16 / 9",
        maxHeight: pipStyle ? undefined : isPortrait ? "38cqh" : "60cqh",
        margin: pipStyle ? undefined : "0 auto",
        overflow: "hidden",
        borderRadius: maskStyle.borderRadius,
        border: maskStyle.border ?? "1px solid var(--kx-surface-border)",
        boxShadow: "var(--kx-shadow-card)",
        ...enterCss,
        ...(pipStyle ?? {}),
      };

  const mediaFilter =
    node.blur > 0
      ? enterCss.filter && enterCss.filter !== "none"
        ? `${enterCss.filter} blur(${node.blur}px)`
        : `blur(${node.blur}px)`
      : undefined;

  return (
    <div
      data-component="VideoClip"
      data-trim-start={node.trimStart}
      data-trim-end={node.trimEnd}
      data-speed={node.speed ?? 1}
      data-kintax-video-time={targetVideoTime.toFixed(4)}
      data-freeze-active={freezeActive ? "true" : "false"}
      data-mask-shape={node.maskShape ?? (node.rounded ? "rounded" : "none")}
      data-pip={node.pip && node.pip !== "none" ? node.pip : undefined}
      data-volume={node.volume}
      data-audit-ignore={isFullBg ? "true" : undefined}
      style={containerStyle}
    >
      {showFallback ? (
        <OfflineVideoPoster
          mappedTime={targetVideoTime}
          freezeActive={freezeActive}
          dim={node.dim}
        />
      ) : (
        <>
          <video
            ref={videoRef}
            src={resolvedSrc}
            muted={node.muted}
            playsInline
            preload="auto"
            onError={() => setVideoFailed(true)}
            onLoadedMetadata={() => {
              const vid = videoRef.current;
              if (vid && Math.abs(vid.currentTime - targetVideoTime) > 0.01) {
                try {
                  vid.currentTime = targetVideoTime;
                } catch {
                  // Ignore pre-seek guards
                }
              }
            }}
            style={{
              width: "100%",
              height: "100%",
              objectFit: node.fit,
              display: "block",
              filter: mediaFilter,
              ...cropStyle,
            }}
          />
          {node.dim > 0 && (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: `rgba(0, 0, 0, ${node.dim})`,
                pointerEvents: "none",
              }}
            />
          )}
        </>
      )}
    </div>
  );
};
