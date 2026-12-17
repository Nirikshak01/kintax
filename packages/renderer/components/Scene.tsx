import React from "react";
import type { CSSProperties } from "react";
import type { CompiledScene, TransitionType } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  getVelocityBlur,
  lerp,
} from "../core/physics";
import { BackdropRenderer } from "./Backdrop";
import { CameraRig } from "./Camera";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext } from "./context";
import { SubtitleTrackView } from "./SubtitleTrack";
import { VideoClipView } from "./VideoClip";

export type SceneRole = "sole" | "incoming" | "outgoing";

export interface TransitionStyleResult {
  opacity: number;
  transform: string;
  filter: string;
  clipPath: string;
  maskImage: string;
  WebkitMaskImage: string;
}

function buildBlindsMask(p: number): string {
  const stops: string[] = [];
  for (let i = 0; i < 4; i++) {
    const stripP = easeOutCubic(clamp((p - i * 0.08) / 0.76, 0, 1));
    const startPct = i * 25;
    const fillPct = startPct + stripP * 25;
    const endPct = (i + 1) * 25;
    stops.push(`#000 ${startPct}%`);
    stops.push(`#000 ${fillPct.toFixed(2)}%`);
    stops.push(`transparent ${fillPct.toFixed(2)}%`);
    stops.push(`transparent ${endPct}%`);
  }
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

function buildShutterSliceMask(p: number): string {
  const stops: string[] = [];
  for (let i = 0; i < 5; i++) {
    const stripP = easeOutExpo(clamp((p - i * 0.06) / 0.76, 0, 1));
    const startPct = i * 20;
    const fillPct = startPct + stripP * 20;
    const endPct = (i + 1) * 20;
    stops.push(`#000 ${startPct}%`);
    stops.push(`#000 ${fillPct.toFixed(2)}%`);
    stops.push(`transparent ${fillPct.toFixed(2)}%`);
    stops.push(`transparent ${endPct}%`);
  }
  return `linear-gradient(112deg, ${stops.join(", ")})`;
}

/**
 * Pure mathematical transition style calculator f(transition, p, role).
 * Guarantees zero ghost opacity / clip / blur once p >= 1 or role === "sole".
 */
export function getTransitionStyles(
  transition: TransitionType,
  p: number,
  role: SceneRole
): TransitionStyleResult {
  const clampedP = clamp(p, 0, 1);

  if (role === "sole" || clampedP >= 1 || transition === "cut") {
    return {
      opacity: 1,
      transform: "none",
      filter: "none",
      clipPath: "none",
      maskImage: "none",
      WebkitMaskImage: "none",
    };
  }

  if (role === "outgoing") {
    switch (transition) {
      case "fade":
        return {
          opacity: Number(lerp(1, 0.35, easeOutCubic(clampedP)).toFixed(4)),
          transform: "none",
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      case "zoom-punch": {
        const e = easeOutCubic(clampedP);
        const blur = lerp(0, 12, clampedP);
        return {
          opacity: Number((1 - e).toFixed(4)),
          transform: `scale(${lerp(1, 1.18, e).toFixed(4)})`,
          filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "morph-blur": {
        const e = easeInOutQuint(clampedP);
        const blur = lerp(0, 22, e);
        return {
          opacity: Number((1 - e).toFixed(4)),
          transform: `scale(${lerp(1, 1.05, e).toFixed(4)})`,
          filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "whip-left": {
        const e = easeInOutQuint(clampedP);
        const blur = getVelocityBlur(clampedP);
        return {
          opacity: 1,
          transform: `translate3d(${lerp(0, -100, e).toFixed(2)}%, 0, 0)`,
          filter: blur > 0.05 ? "url(#kx-blur-x)" : "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "whip-right": {
        const e = easeInOutQuint(clampedP);
        const blur = getVelocityBlur(clampedP);
        return {
          opacity: 1,
          transform: `translate3d(${lerp(0, 100, e).toFixed(2)}%, 0, 0)`,
          filter: blur > 0.05 ? "url(#kx-blur-x)" : "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "whip-up": {
        const e = easeInOutQuint(clampedP);
        const blur = getVelocityBlur(clampedP);
        return {
          opacity: 1,
          transform: `translate3d(0, ${lerp(0, -100, e).toFixed(2)}%, 0)`,
          filter: blur > 0.05 ? "url(#kx-blur-y)" : "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "flash-slam": {
        const e = easeOutExpo(clampedP);
        return {
          opacity: Number((1 - e).toFixed(4)),
          transform: `scale(${lerp(1, 0.94, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "split-curtain":
      case "shutter-slice":
      case "wipe-up":
      case "wipe-left":
      case "iris":
      case "blinds":
      default: {
        const e = easeOutCubic(clampedP);
        return {
          opacity: Number(lerp(1, 0.88, e).toFixed(4)),
          transform: `scale(${lerp(1, 0.97, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
    }
  }

  // role === "incoming"
  switch (transition) {
    case "fade": {
      const e = easeOutCubic(clampedP);
      return {
        opacity: Number(e.toFixed(4)),
        transform: "none",
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "wipe-up": {
      const e = easeInOutQuint(clampedP);
      const topInset = lerp(100, 0, e);
      const slideY = lerp(2.5, 0, easeOutCubic(clampedP));
      return {
        opacity: 1,
        transform: `translate3d(0, ${slideY.toFixed(3)}cqh, 0)`,
        filter: "none",
        clipPath: `inset(${topInset.toFixed(3)}% 0 0 0)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "wipe-left": {
      const e = easeInOutQuint(clampedP);
      const leftInset = lerp(100, 0, e);
      const slideX = lerp(2.5, 0, easeOutCubic(clampedP));
      return {
        opacity: 1,
        transform: `translate3d(${slideX.toFixed(3)}cqw, 0, 0)`,
        filter: "none",
        clipPath: `inset(0 0 0 ${leftInset.toFixed(3)}%)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "iris": {
      const r = lerp(0, 145, easeOutExpo(clampedP));
      return {
        opacity: 1,
        transform: "none",
        filter: "none",
        clipPath: `circle(${r.toFixed(2)}% at 50% 50%)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "blinds": {
      const mask = buildBlindsMask(clampedP);
      return {
        opacity: 1,
        transform: "none",
        filter: "none",
        clipPath: "none",
        maskImage: mask,
        WebkitMaskImage: mask,
      };
    }

    case "zoom-punch": {
      const e = easeOutExpo(clampedP);
      const blur = lerp(10, 0, e);
      return {
        opacity: Number(clamp(clampedP * 2.4, 0, 1).toFixed(4)),
        transform: `scale(${lerp(1.22, 1, e).toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "morph-blur": {
      const e = easeInOutQuint(clampedP);
      const blur = lerp(22, 0, e);
      return {
        opacity: Number(e.toFixed(4)),
        transform: `scale(${lerp(0.96, 1, e).toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "whip-left": {
      const e = easeInOutQuint(clampedP);
      const blur = getVelocityBlur(clampedP);
      return {
        opacity: 1,
        transform: `translate3d(${lerp(100, 0, e).toFixed(2)}%, 0, 0)`,
        filter: blur > 0.05 ? "url(#kx-blur-x)" : "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "whip-right": {
      const e = easeInOutQuint(clampedP);
      const blur = getVelocityBlur(clampedP);
      return {
        opacity: 1,
        transform: `translate3d(${lerp(-100, 0, e).toFixed(2)}%, 0, 0)`,
        filter: blur > 0.05 ? "url(#kx-blur-x)" : "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "whip-up": {
      const e = easeInOutQuint(clampedP);
      const blur = getVelocityBlur(clampedP);
      return {
        opacity: 1,
        transform: `translate3d(0, ${lerp(100, 0, e).toFixed(2)}%, 0)`,
        filter: blur > 0.05 ? "url(#kx-blur-y)" : "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "flash-slam": {
      const e = easeOutExpo(clampedP);
      return {
        opacity: Number(clamp(clampedP * 3.2, 0, 1).toFixed(4)),
        transform: `scale(${lerp(1.18, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "split-curtain": {
      const e = easeInOutQuint(clampedP);
      const insetX = lerp(50, 0, e);
      return {
        opacity: 1,
        transform: "none",
        filter: "none",
        clipPath:
          insetX <= 0.1
            ? "none"
            : `inset(0 ${insetX.toFixed(2)}% 0 ${insetX.toFixed(2)}%)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "shutter-slice": {
      const mask = buildShutterSliceMask(clampedP);
      return {
        opacity: 1,
        transform: "none",
        filter: "none",
        clipPath: "none",
        maskImage: mask,
        WebkitMaskImage: mask,
      };
    }
  }
}

export interface SceneViewProps {
  scene: CompiledScene;
  role: SceneRole;
  transitionProgress: number;
  transitionType: TransitionType;
  hasGlobalSubtitles?: boolean;
  zIndex?: number;
}

export const SceneView: React.FC<SceneViewProps> = ({
  scene,
  role,
  transitionProgress,
  transitionType,
  hasGlobalSubtitles = false,
  zIndex = 1,
}) => {
  const hasSubtitles =
    hasGlobalSubtitles || Boolean(scene.subtitles && scene.subtitles.cues.length > 0);

  const transStyle = getTransitionStyles(
    transitionType,
    transitionProgress,
    role
  );

  const showFlashSlamOverlay =
    transitionType === "flash-slam" &&
    role === "incoming" &&
    transitionProgress >= 0.35 &&
    transitionProgress <= 0.65;
  const flashOverlayAlpha = showFlashSlamOverlay
    ? Number(
        (Math.sin(((transitionProgress - 0.35) / 0.3) * Math.PI) * 0.85).toFixed(4)
      )
    : 0;

  const layerStyle: CSSProperties = {
    zIndex,
    backgroundColor: "var(--kx-bg)",
    opacity: transStyle.opacity,
    transform: transStyle.transform,
    filter: transStyle.filter,
    clipPath: transStyle.clipPath,
    maskImage: transStyle.maskImage,
    WebkitMaskImage: transStyle.WebkitMaskImage,
  };

  const padVar = `var(--kx-pad-${scene.padding})`;
  const contentStyle: CSSProperties = {
    paddingTop: padVar,
    paddingLeft: padVar,
    paddingRight: padVar,
    paddingBottom: hasSubtitles
      ? "max(clamp(6px, 10cqh, 124px), var(--kx-pad-md))"
      : padVar,
  };

  const backgroundClips = scene.children.filter((c) => c.kind === "VideoClip");
  const foregroundChildren = scene.children.filter((c) => c.kind !== "VideoClip");
  const hasOverlayContent = foregroundChildren.length > 0;

  const innerContent = (
    <>
      {backgroundClips.map((clip) => (
        <VideoClipView
          key={clip.id}
          node={clip}
          fullBleed={true}
        />
      ))}
      {hasOverlayContent && (
        <div className="kx-scene-content" style={contentStyle}>
          <ComponentListRenderer nodes={foregroundChildren} />
        </div>
      )}
    </>
  );

  return (
    <SceneContext.Provider
      value={{
        sceneId: scene.id,
        sceneStartTime: scene.startTime,
        sceneDuration: scene.duration,
        hasSubtitles,
        parentDelay: 0,
      }}
    >
      <div
        className="kx-scene-layer"
        data-scene-id={scene.id}
        data-scene-role={role}
        style={layerStyle}
      >
        <BackdropRenderer node={scene.backdrop} />
        {scene.camera ? (
          <CameraRig node={scene.camera}>{innerContent}</CameraRig>
        ) : (
          innerContent
        )}
        {scene.subtitles && (
          <SubtitleTrackView node={scene.subtitles} useGlobalClock={false} />
        )}
        {showFlashSlamOverlay && (
          <div
            data-flash-overlay="true"
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 36,
              pointerEvents: "none",
              backgroundColor: scene.flashColor ?? "var(--kx-accent)",
              opacity: flashOverlayAlpha,
              mixBlendMode: "screen",
            }}
          />
        )}
      </div>
    </SceneContext.Provider>
  );
};
