import React from "react";
import type { CSSProperties } from "react";
import { computeGridItemTiming } from "../../lang/targets";
import type {
  CalloutNode,
  CompiledScene,
  ComponentNode,
  CursorClickNode,
  CursorDragNode,
  MediaBgNode,
  MediaCutoutNode,
  OverlayNode,
  PinNode,
  TransitionType,
} from "../../lang/types";
import {
  clamp,
  deterministicUnit,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  getVelocityBlur,
  lerp,
} from "../core/physics";
import { useClock } from "../core/clock";
import { BackdropRenderer } from "./Backdrop";
import { CalloutView } from "./Callout";
import { CameraRig } from "./Camera";
import { ComponentListRenderer } from "./ComponentRenderer";
import {
  ClickTargetsContext,
  SceneContext,
  type ClickTargetTiming,
} from "./context";
import { CursorClickView } from "./CursorClick";
import { CursorDragView } from "./CursorDrag";
import { MediaBgView } from "./MediaBg";
import { MediaCutoutView } from "./MediaCutout";
import { OverlayView } from "./Overlay";
import { PinView } from "./Pin";
import {
  ProEffectsLayer,
  computeProEffectWrapperStyle,
} from "./ProEffectsLayer";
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
          opacity: Number(lerp(1, 0.85, easeOutCubic(clampedP)).toFixed(4)),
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
          opacity: Number(lerp(1, 0.85, e).toFixed(4)),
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
          opacity: Number(lerp(1, 0.85, e).toFixed(4)),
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
      case "whip-down": {
        const e = easeInOutQuint(clampedP);
        const blur = getVelocityBlur(clampedP);
        return {
          opacity: 1,
          transform: `translate3d(0, ${lerp(0, 100, e).toFixed(2)}%, 0)`,
          filter: blur > 0.05 ? "url(#kx-blur-y)" : "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "card-push": {
        const e = easeInOutQuint(clampedP);
        return {
          opacity: 1,
          transform: `translate3d(${lerp(0, -100, e).toFixed(2)}%, 0, 0) scale(${lerp(1, 0.94, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "zoom-punch-in": {
        const e = easeOutCubic(clampedP);
        const blur = lerp(0, 14, clampedP);
        return {
          opacity: Number(lerp(1, 0.85, e).toFixed(4)),
          transform: `scale(${lerp(1, 1.35, e).toFixed(4)})`,
          filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "zoom-punch-out": {
        const e = easeOutCubic(clampedP);
        const blur = lerp(0, 12, clampedP);
        return {
          opacity: Number(lerp(1, 0.85, e).toFixed(4)),
          transform: `scale(${lerp(1, 0.72, e).toFixed(4)})`,
          filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "crash-zoom-blur": {
        const e = easeInOutQuint(clampedP);
        const blur = lerp(0, 24, e);
        return {
          opacity: Number(lerp(1, 0.82, e).toFixed(4)),
          transform: `scale(${lerp(1, 1.55, e).toFixed(4)})`,
          filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "page-flip-3d": {
        const e = easeInOutQuint(clampedP);
        return {
          opacity: Number(lerp(1, 0.85, e).toFixed(4)),
          transform: `perspective(1200px) rotateY(${lerp(0, -88, e).toFixed(2)}deg)`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "rgb-glitch-cut": {
        const step = Math.floor(clampedP * 18);
        const dx = (deterministicUnit("rgb-out-x", step) - 0.5) * 4;
        return {
          opacity: Number(lerp(1, 0.86, clampedP).toFixed(4)),
          transform: `translate3d(${dx.toFixed(2)}%, 0, 0)`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "flash-slam": {
        const e = easeOutExpo(clampedP);
        return {
          opacity: Number(lerp(1, 0.82, e).toFixed(4)),
          transform: `scale(${lerp(1, 0.94, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "diagonal-slash":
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
        opacity: Number(clamp(0.15 + clampedP * 2.8, 0, 1).toFixed(4)),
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
        opacity: Number(clamp(0.2 + clampedP * 3.0, 0, 1).toFixed(4)),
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

    case "whip-down": {
      const e = easeInOutQuint(clampedP);
      const blur = getVelocityBlur(clampedP);
      return {
        opacity: 1,
        transform: `translate3d(0, ${lerp(-100, 0, e).toFixed(2)}%, 0)`,
        filter: blur > 0.05 ? "url(#kx-blur-y)" : "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "card-push": {
      const e = easeInOutQuint(clampedP);
      return {
        opacity: 1,
        transform: `translate3d(${lerp(100, 0, e).toFixed(2)}%, 0, 0)`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "zoom-punch-in": {
      const e = easeOutExpo(clampedP);
      const blur = lerp(10, 0, e);
      return {
        opacity: Number(clamp(0.2 + clampedP * 2.8, 0, 1).toFixed(4)),
        transform: `scale(${lerp(0.78, 1, e).toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "zoom-punch-out": {
      const e = easeOutExpo(clampedP);
      const blur = lerp(10, 0, e);
      return {
        opacity: Number(clamp(0.2 + clampedP * 2.8, 0, 1).toFixed(4)),
        transform: `scale(${lerp(1.35, 1, e).toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "crash-zoom-blur": {
      const e = easeOutExpo(clampedP);
      const blur = lerp(22, 0, e);
      return {
        opacity: Number(clamp(0.25 + clampedP * 2.6, 0, 1).toFixed(4)),
        transform: `scale(${lerp(1.45, 1, e).toFixed(4)})`,
        filter: blur < 0.05 ? "none" : `blur(${blur.toFixed(2)}px)`,
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "diagonal-slash": {
      const e = easeOutExpo(clampedP);
      const topX = lerp(0, 145, e);
      const botX = lerp(-45, 100, e);
      return {
        opacity: 1,
        transform: `scale(${lerp(1.04, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath:
          e >= 0.995
            ? "none"
            : `polygon(0% 0%, ${topX.toFixed(1)}% 0%, ${botX.toFixed(1)}% 100%, 0% 100%)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "rgb-glitch-cut": {
      const step = Math.floor(clampedP * 18);
      const dx = (deterministicUnit("rgb-in-x", step) - 0.5) * 6;
      const sliceTop = Math.round(deterministicUnit("rgb-in-t", step) * 14);
      const sliceBot = Math.round(deterministicUnit("rgb-in-b", step) * 12);
      return {
        opacity: Number(clamp(0.45 + clampedP * 2.2, 0, 1).toFixed(4)),
        transform: `translate3d(${dx.toFixed(2)}%, 0, 0)`,
        filter: "contrast(1.18) saturate(1.25)",
        clipPath:
          sliceTop > 0 || sliceBot > 0
            ? `inset(${sliceTop}% 0 ${sliceBot}% 0)`
            : "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "page-flip-3d": {
      const e = easeInOutQuint(clampedP);
      return {
        opacity: Number(clamp(0.25 + clampedP * 3.0, 0, 1).toFixed(4)),
        transform: `perspective(1200px) rotateY(${lerp(88, 0, e).toFixed(2)}deg)`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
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
  hasLetterbox?: boolean;
  zIndex?: number;
}

export const SceneView: React.FC<SceneViewProps> = ({
  scene,
  role,
  transitionProgress,
  transitionType,
  hasGlobalSubtitles = false,
  hasLetterbox = false,
  zIndex = 1,
}) => {
  const { t } = useClock();
  const localT = t - scene.startTime;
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

  const effectWrapStyle = computeProEffectWrapperStyle(
    scene.effects,
    localT,
    scene.duration
  );

  const accentOverrideVars: Record<string, string> = {};
  if (scene.accent) {
    accentOverrideVars["--kx-accent"] = scene.accent;
    if (/^#([0-9a-fA-F]{6})$/.test(scene.accent.trim())) {
      accentOverrideVars["--kx-highlight"] = `${scene.accent.trim()}33`;
      accentOverrideVars["--kx-bloom"] = `${scene.accent.trim()}66`;
    }
  }

  const combinedLayerFilter = [
    transStyle.filter !== "none" ? transStyle.filter : "",
    effectWrapStyle.filter ? String(effectWrapStyle.filter) : "",
  ]
    .filter(Boolean)
    .join(" ");

  const layerStyle: CSSProperties = {
    zIndex,
    backgroundColor: "var(--kx-bg)",
    opacity: transStyle.opacity,
    transform: transStyle.transform,
    filter: combinedLayerFilter || "none",
    clipPath:
      transStyle.clipPath !== "none"
        ? transStyle.clipPath
        : effectWrapStyle.clipPath ?? "none",
    maskImage: transStyle.maskImage,
    WebkitMaskImage: transStyle.WebkitMaskImage,
    ...(accentOverrideVars as CSSProperties),
  };

  const basePadY =
    scene.padding === "none"
      ? "0px"
      : scene.padding === "lg"
        ? "9cqh"
        : scene.padding === "sm"
          ? "6.2cqh"
          : "6.5cqh";
  const basePadX =
    scene.padding === "none"
      ? "0px"
      : scene.padding === "lg"
        ? "8cqw"
        : scene.padding === "sm"
          ? "6.2cqw"
          : "6.5cqw";
  const safeTop = hasLetterbox ? `max(9.5cqh, ${basePadY})` : basePadY;
  const safeBottomBase = hasLetterbox ? `max(9.5cqh, ${basePadY})` : basePadY;
  const safeBottom = hasSubtitles
    ? `max(14.5cqh, ${safeBottomBase})`
    : safeBottomBase;

  const contentStyle: CSSProperties = {
    paddingTop: safeTop,
    paddingLeft: basePadX,
    paddingRight: basePadX,
    paddingBottom: safeBottom,
  };

  const collectSceneCursors = (
    nodes: ComponentNode[],
    parentDelay = 0
  ): Array<{ node: CursorClickNode | CursorDragNode; parentDelay: number }> => {
    const out: Array<{ node: CursorClickNode | CursorDragNode; parentDelay: number }> = [];
    for (const n of nodes) {
      if (n.kind === "Camera" || n.kind === "Backdrop") continue;
      const effDelay = parentDelay + (n.delay ?? 0);
      if (n.kind === "CursorClick" || n.kind === "CursorDrag") {
        out.push({ node: n, parentDelay });
      } else if (n.kind === "BentoGrid" || n.kind === "PosterGrid") {
        n.children.forEach((child, idx) => {
          const itemTiming = computeGridItemTiming(
            effDelay,
            idx,
            n.stagger,
            n.children.length
          );
          out.push(...collectSceneCursors([child], itemTiming.cardDelay));
        });
      } else if (
        n.kind === "CenterStack" ||
        n.kind === "Split" ||
        n.kind === "CompareSplit" ||
        n.kind === "DeviceFrame" ||
        n.kind === "SketchAnnotate" ||
        n.kind === "SelectionBox" ||
        n.kind === "Overlay" ||
        n.kind === "Pin" ||
        n.kind === "SafeZone"
      ) {
        out.push(...collectSceneCursors(n.children, effDelay));
      }
    }
    return out;
  };

  const backgroundClips = scene.children.filter((c) => c.kind === "VideoClip");
  const backgroundCutouts = scene.children.filter(
    (c): c is MediaCutoutNode =>
      c.kind === "MediaCutout" && c.mode === "background"
  );
  const backgroundMedia = scene.children.filter(
    (c): c is MediaBgNode => c.kind === "MediaBg"
  );
  const worldOverlays = scene.children.filter(
    (c): c is OverlayNode => c.kind === "Overlay" && c.space !== "screen"
  );
  const screenOverlays = scene.children.filter(
    (c): c is OverlayNode => c.kind === "Overlay" && c.space === "screen"
  );
  const scenePins = scene.children.filter((c): c is PinNode => c.kind === "Pin");
  const sceneCallouts = scene.children.filter(
    (c): c is CalloutNode => c.kind === "Callout"
  );
  const foregroundChildren = scene.children.filter(
    (c) =>
      c.kind !== "VideoClip" &&
      c.kind !== "CursorClick" &&
      c.kind !== "CursorDrag" &&
      c.kind !== "Overlay" &&
      c.kind !== "Pin" &&
      c.kind !== "Callout" &&
      c.kind !== "MediaBg" &&
      c.kind !== "AudioCue" &&
      !(c.kind === "MediaCutout" && c.mode === "background")
  );
  const sceneCursors = collectSceneCursors(scene.children, 0);
  const clickTargets: ClickTargetTiming[] = sceneCursors
    .filter(
      (c): c is { node: CursorClickNode; parentDelay: number } =>
        c.node.kind === "CursorClick" && Boolean(c.node.target)
    )
    .map((c) => ({
      targetId: c.node.target!,
      clickAt: c.parentDelay + c.node.clickAt,
      label: c.node.label,
    }));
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
      {backgroundCutouts.map((bgImg) => (
        <MediaCutoutView key={bgImg.id} node={bgImg} />
      ))}
      {backgroundMedia.map((bg) => (
        <div
          key={bg.id}
          data-kintax-id={bg.id}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 1,
          }}
        >
          <MediaBgView node={bg} />
        </div>
      ))}
      {hasOverlayContent && (
        <div className="kx-scene-content" style={contentStyle}>
          <ComponentListRenderer nodes={foregroundChildren} />
        </div>
      )}
      {worldOverlays.map((ov) => (
        <OverlayView key={ov.id} node={ov} />
      ))}
      {scenePins.map((pin) => (
        <PinView key={pin.id} node={pin} />
      ))}
      {sceneCallouts.map((co) => (
        <div
          key={co.id}
          data-kintax-id={co.id}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 28,
          }}
        >
          <CalloutView node={co} />
        </div>
      ))}
    </>
  );

  return (
    <ClickTargetsContext.Provider value={clickTargets}>
      <SceneContext.Provider
        value={{
          sceneId: scene.id,
          sceneStartTime: scene.startTime,
          sceneDuration: scene.duration,
          hasSubtitles,
          scenePadding: scene.padding,
          parentDelay: 0,
          hideTreeCursor: true,
        }}
      >
        <div
          className="kx-scene-layer"
          data-scene-id={scene.id}
          data-scene-role={role}
          data-scene-has-captions={hasSubtitles ? "true" : "false"}
          data-audit-ignore={role !== "sole" ? "true" : undefined}
          style={layerStyle}
        >
          <BackdropRenderer node={scene.backdrop} />
          {scene.bgAsset && (
            <div
              data-scene-bg-asset="true"
              data-audit-ignore="true"
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 1,
              }}
            >
              <MediaBgView
                node={{
                  id: `${scene.id}_bgAsset`,
                  kind: "MediaBg",
                  src: scene.bgAsset,
                  assetId: scene.bgAssetId,
                  opacity: 1,
                  blur: 0,
                  fit: "cover",
                  kenBurns: "none",
                  trimStart: 0,
                  muted: true,
                  isVideo: /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(scene.bgAsset),
                  delay: 0,
                  duration: scene.duration,
                  enter: "none",
                }}
              />
            </div>
          )}
          {scene.camera ? (
            <CameraRig node={scene.camera}>{innerContent}</CameraRig>
          ) : (
            innerContent
          )}
          <ProEffectsLayer
            effects={scene.effects}
            effectRamp={scene.effectRamp}
            t={localT}
            duration={scene.duration}
            zIndexBase={37}
            scope="scene"
          />
          {screenOverlays.map((ov) => (
            <OverlayView key={ov.id} node={ov} />
          ))}
          {sceneCursors.length > 0 && (
            <div
              data-cursor-overlay="true"
              data-audit-ignore="true"
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 35,
                pointerEvents: "none",
              }}
            >
              {sceneCursors.map(({ node: curNode, parentDelay }) => (
                <SceneContext.Provider
                  key={curNode.id}
                  value={{
                    sceneId: scene.id,
                    sceneStartTime: scene.startTime,
                    sceneDuration: scene.duration,
                    hasSubtitles,
                    parentDelay,
                    hideTreeCursor: false,
                  }}
                >
                  {curNode.kind === "CursorDrag" ? (
                    <CursorDragView node={curNode} />
                  ) : (
                    <CursorClickView node={curNode} />
                  )}
                </SceneContext.Provider>
              ))}
            </div>
          )}
          {scene.subtitles && (
            <SubtitleTrackView node={scene.subtitles} useGlobalClock={false} />
          )}
          {showFlashSlamOverlay && (
            <div
              data-flash-overlay="true"
              data-audit-ignore="true"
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
    </ClickTargetsContext.Provider>
  );
};
