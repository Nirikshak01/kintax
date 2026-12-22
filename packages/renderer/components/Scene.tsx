import React, { useLayoutEffect, useRef } from "react";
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
import { getTheme, resolveBrandTheme } from "../core/themes";
import {
  computeMorphTransform,
  computeOutgoingMorphTransform,
} from "../core/morph";
import { BackdropRenderer } from "./Backdrop";
import { CalloutView } from "./Callout";
import { CameraRig } from "./Camera";
import { ComponentListRenderer } from "./ComponentRenderer";
import {
  ClickTargetsContext,
  DragTargetsContext,
  SceneContext,
  type ClickTargetTiming,
  type DragTargetTiming,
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

export type SceneRole = "sole" | "incoming" | "outgoing" | "preload";

export interface TransitionStyleOptions {
  /**
   * Studio preview fast path: replaces heavy full-scene CSS blur, SVG feGaussianBlur,
   * and per-frame color filters with GPU-composited transform/opacity animation.
   * Final MP4/still render passes preview: false (default).
   */
  preview?: boolean;
}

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
 * Pure mathematical transition style calculator f(transition, p, role, options).
 * Guarantees zero ghost opacity / clip / blur once p >= 1 or role === "sole".
 */
export function getTransitionStyles(
  transition: TransitionType,
  p: number,
  role: SceneRole,
  options?: TransitionStyleOptions
): TransitionStyleResult {
  const preview = options?.preview === true;
  const clampedP = clamp(p, 0, 1);

  if (role === "preload") {
    return {
      opacity: 0,
      transform: "translate3d(0, 0, 0)",
      filter: "none",
      clipPath: "none",
      maskImage: "none",
      WebkitMaskImage: "none",
    };
  }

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

  const blurCss = (px: number): string =>
    preview || px < 0.05 ? "none" : `blur(${px.toFixed(2)}px)`;
  const blurSvg = (px: number, id: string): string =>
    preview || px <= 0.05 ? "none" : `url(#${id})`;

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
          filter: blurCss(blur),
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
          filter: blurCss(blur),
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
          transform: `translate3d(${lerp(0, -100, e).toFixed(2)}%, 0, 0) scale(1.004)`,
          filter: blurSvg(blur, "kx-blur-x"),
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
          transform: `translate3d(${lerp(0, 100, e).toFixed(2)}%, 0, 0) scale(1.004)`,
          filter: blurSvg(blur, "kx-blur-x"),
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
          transform: `translate3d(0, ${lerp(0, -100, e).toFixed(2)}%, 0) scale(1.004)`,
          filter: blurSvg(blur, "kx-blur-y"),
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
          transform: `translate3d(0, ${lerp(0, 100, e).toFixed(2)}%, 0) scale(1.004)`,
          filter: blurSvg(blur, "kx-blur-y"),
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "card-push": {
        const e = easeInOutQuint(clampedP);
        return {
          opacity: 1,
          transform: `translate3d(${lerp(0, -32, e).toFixed(2)}%, 0, 0) scale(${lerp(1, 0.96, e).toFixed(4)})`,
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
          filter: blurCss(blur),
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
          filter: blurCss(blur),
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
          filter: blurCss(blur),
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "page-flip-3d": {
        const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
        return {
          opacity: Number(clamp(1 - Math.pow(clampedP, 1.35) * 1.15, 0, 1).toFixed(4)),
          transform: `perspective(1400px) translate3d(${lerp(0, -14, e).toFixed(2)}%, 0, ${lerp(0, -90, e).toFixed(1)}px) rotateY(${lerp(0, -56, e).toFixed(2)}deg) scale(${lerp(1, 0.94, e).toFixed(4)})`,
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
          transform: `translate3d(${dx.toFixed(2)}%, 0, 0) scale(1.05)`,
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
      case "shared-morph": {
        const e = easeInOutQuint(clampedP);
        return {
          opacity: Number(lerp(1, 0.86, e).toFixed(4)),
          transform: `scale(${lerp(1, 0.97, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "cube-spin-3d": {
        const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
        return {
          opacity: Number(lerp(1, 0.12, e).toFixed(4)),
          transform: `perspective(1400px) translate3d(${lerp(0, -52, e).toFixed(2)}%, 0, ${lerp(0, -80, e).toFixed(1)}px) rotateY(${lerp(0, -48, e).toFixed(2)}deg) scale(${lerp(1, 0.9, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "tile-flip": {
        const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
        return {
          opacity: Number(clamp(1 - Math.pow(clampedP, 1.25) * 1.15, 0, 1).toFixed(4)),
          transform: `perspective(1200px) rotateX(${lerp(0, 44, e).toFixed(2)}deg) scale(${lerp(1, 0.93, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "accordion-fold": {
        const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
        return {
          opacity: Number(lerp(1, 0.15, e).toFixed(4)),
          transform: `translate3d(${lerp(0, -6, e).toFixed(2)}%, 0, 0) scale(${lerp(1, 0.95, e).toFixed(4)})`,
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "portal-zoom": {
        const e = easeOutCubic(clampedP);
        const blur = lerp(0, 10, e);
        return {
          opacity: Number(lerp(1, 0.55, e).toFixed(4)),
          transform: `scale(${lerp(1, 1.28, e).toFixed(4)})`,
          filter: blurCss(blur),
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "film-burn": {
        const e = easeOutCubic(clampedP);
        return {
          opacity: Number(lerp(1, 0.35, e).toFixed(4)),
          transform: "none",
          filter:
            preview || e < 0.01
              ? "none"
              : `brightness(${lerp(1, 1.55, e).toFixed(2)}) sepia(${(0.32 * e).toFixed(2)})`,
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "swiss-grid-wipe": {
        const e = easeOutCubic(clampedP);
        return {
          opacity: Number(lerp(1, 0.88, e).toFixed(4)),
          transform: "none",
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      case "liquid-blob-wipe":
      case "clock-wipe":
      case "glitch-slices":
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
          transform: "none",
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
      const mask = clampedP >= 0.995 ? "none" : buildBlindsMask(clampedP);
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
        filter: blurCss(blur),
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
        filter: blurCss(blur),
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
        filter: blurSvg(blur, "kx-blur-x"),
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
        filter: blurSvg(blur, "kx-blur-x"),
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
        filter: blurSvg(blur, "kx-blur-y"),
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
      const mask = clampedP >= 0.995 ? "none" : buildShutterSliceMask(clampedP);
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
        filter: blurSvg(blur, "kx-blur-y"),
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
        filter: blurCss(blur),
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
        filter: blurCss(blur),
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
        filter: blurCss(blur),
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
      if (clampedP >= 0.88) {
        return {
          opacity: 1,
          transform: "none",
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      const step = Math.floor(clampedP * 18);
      const decay = clamp(1 - clampedP / 0.88, 0, 1);
      const dx = (deterministicUnit("rgb-in-x", step) - 0.5) * 6 * decay;
      const sliceTop = Math.round(deterministicUnit("rgb-in-t", step) * 14 * decay);
      const sliceBot = Math.round(deterministicUnit("rgb-in-b", step) * 12 * decay);
      return {
        opacity: Number(clamp(0.45 + clampedP * 2.2, 0, 1).toFixed(4)),
        transform: `translate3d(${dx.toFixed(2)}%, 0, 0) scale(1.06)`,
        filter:
          !preview && decay > 0.15
            ? `contrast(${(1 + 0.18 * decay).toFixed(2)}) saturate(${(1 + 0.25 * decay).toFixed(2)})`
            : "none",
        clipPath:
          sliceTop > 0 || sliceBot > 0
            ? `inset(${sliceTop}% 0 ${sliceBot}% 0)`
            : "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "page-flip-3d": {
      const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
      return {
        opacity: Number(easeOutCubic(clamp((clampedP - 0.06) / 0.84, 0, 1)).toFixed(4)),
        transform: `perspective(1400px) translate3d(${lerp(14, 0, e).toFixed(2)}%, 0, ${lerp(-90, 0, e).toFixed(1)}px) rotateY(${lerp(56, 0, e).toFixed(2)}deg) scale(${lerp(0.94, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "shared-morph": {
      const e = easeInOutQuint(clampedP);
      return {
        opacity: Number(e.toFixed(4)),
        transform: `scale(${lerp(1.02, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "swiss-grid-wipe": {
      const e = easeInOutQuint(clampedP);
      const stops: string[] = [];
      for (let i = 0; i < 4; i++) {
        const cellP = easeOutExpo(clamp((e - i * 0.1) / 0.7, 0, 1));
        const a = i * 25;
        const fill = a + cellP * 25;
        stops.push(`#000 ${a}%`, `#000 ${fill.toFixed(2)}%`, `transparent ${fill.toFixed(2)}%`, `transparent ${(i + 1) * 25}%`);
      }
      const mask = `linear-gradient(90deg, ${stops.join(", ")})`;
      return {
        opacity: 1,
        transform: "none",
        filter: "none",
        clipPath: "none",
        maskImage: e >= 0.995 ? "none" : mask,
        WebkitMaskImage: e >= 0.995 ? "none" : mask,
      };
    }

    case "liquid-blob-wipe": {
      const e = easeOutExpo(clampedP);
      const r = lerp(2, 145, e);
      const rx = (50 + Math.sin(clampedP * Math.PI * 3) * 8).toFixed(1);
      const ry = (50 + Math.cos(clampedP * Math.PI * 3) * 6).toFixed(1);
      return {
        opacity: 1,
        transform: `scale(${lerp(1.06, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: e >= 0.995 ? "none" : `ellipse(${r.toFixed(2)}% ${(r * 1.15).toFixed(2)}% at ${rx}% ${ry}%)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "clock-wipe": {
      const deg = (easeInOutQuint(clampedP) * 360).toFixed(1);
      const mask = `conic-gradient(from 0deg at 50% 50%, #000 0deg ${deg}deg, transparent ${deg}deg 360deg)`;
      return {
        opacity: 1,
        transform: "none",
        filter: "none",
        clipPath: "none",
        maskImage: clampedP >= 0.995 ? "none" : mask,
        WebkitMaskImage: clampedP >= 0.995 ? "none" : mask,
      };
    }

    case "cube-spin-3d": {
      const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
      return {
        opacity: Number(clamp(e * 1.35, 0, 1).toFixed(4)),
        transform: `perspective(1400px) translate3d(${lerp(52, 0, e).toFixed(2)}%, 0, ${lerp(-80, 0, e).toFixed(1)}px) rotateY(${lerp(48, 0, e).toFixed(2)}deg) scale(${lerp(0.9, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "film-burn": {
      const e = easeOutCubic(clampedP);
      const flare = Math.sin(clampedP * Math.PI);
      return {
        opacity: Number(clamp(e * 1.2, 0, 1).toFixed(4)),
        transform: "none",
        filter:
          preview || flare < 0.02
            ? "none"
            : `brightness(${(1 + flare * 0.55).toFixed(2)}) saturate(${(1 + flare * 0.25).toFixed(2)})`,
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "portal-zoom": {
      const e = easeOutExpo(clampedP);
      const r = lerp(10, 150, e);
      return {
        opacity: Number(clamp(0.15 + clampedP * 2.2, 0, 1).toFixed(4)),
        transform: `scale(${lerp(0.84, 1, e).toFixed(4)})`,
        filter: e >= 0.98 ? "none" : blurCss(lerp(8, 0, e)),
        clipPath: e >= 0.995 ? "none" : `circle(${r.toFixed(2)}% at 50% 50%)`,
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "tile-flip": {
      const e = clampedP < 0.5 ? 4 * clampedP * clampedP * clampedP : 1 - Math.pow(-2 * clampedP + 2, 3) / 2;
      return {
        opacity: Number(easeOutCubic(clamp(clampedP * 1.25, 0, 1)).toFixed(4)),
        transform: `perspective(1200px) rotateX(${lerp(-44, 0, e).toFixed(2)}deg) scale(${lerp(0.93, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "accordion-fold": {
      const e = easeOutExpo(clampedP);
      return {
        opacity: Number(easeOutCubic(clamp(clampedP * 1.35, 0, 1)).toFixed(4)),
        transform: `perspective(1200px) translate3d(${lerp(8, 0, e).toFixed(2)}%, 0, 0) scaleX(${lerp(0.72, 1, e).toFixed(4)})`,
        filter: "none",
        clipPath: "none",
        maskImage: "none",
        WebkitMaskImage: "none",
      };
    }

    case "glitch-slices": {
      if (clampedP >= 0.88) {
        return {
          opacity: 1,
          transform: "none",
          filter: "none",
          clipPath: "none",
          maskImage: "none",
          WebkitMaskImage: "none",
        };
      }
      const step = Math.floor(clampedP * 16);
      const decay = clamp(1 - clampedP / 0.88, 0, 1);
      const dx = (deterministicUnit("gslice-x", step) - 0.5) * 9 * decay;
      const bandTop = Math.round(deterministicUnit("gslice-t", step) * 20 * decay);
      const bandBot = Math.round(deterministicUnit("gslice-b", step) * 18 * decay);
      return {
        opacity: Number(clamp(0.5 + clampedP * 2.0, 0, 1).toFixed(4)),
        transform: `translate3d(${dx.toFixed(2)}%, 0, 0) scale(1.06)`,
        filter:
          !preview && decay > 0.15
            ? `contrast(${(1 + 0.22 * decay).toFixed(2)}) saturate(${(1 + 0.3 * decay).toFixed(2)})`
            : "none",
        clipPath: bandTop > 0 || bandBot > 0 ? `inset(${bandTop}% 0 ${bandBot}% 0)` : "none",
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
  sharedMorphIds?: readonly string[];
}

export const SceneView: React.FC<SceneViewProps> = ({
  scene,
  role,
  transitionProgress,
  transitionType,
  hasGlobalSubtitles = false,
  hasLetterbox = false,
  zIndex = 1,
  sharedMorphIds,
}) => {
  const { t, theme, themeTokens, timeline, previewMode } = useClock();
  const isPreload = role === "preload";
  const layerRef = useRef<HTMLDivElement>(null);
  const localT = t - scene.startTime;
  const hasBottomWordCaptions = scene.children.some(
    (c) => c.kind === "WordHighlightCaptions" && c.position !== "center"
  );
  const hasSubtitles =
    hasGlobalSubtitles ||
    hasBottomWordCaptions ||
    Boolean(scene.subtitles && scene.subtitles.cues.length > 0);

  // Deterministic cross-scene FLIP interpolation for matching `morphId` nodes
  useLayoutEffect(() => {
    const layerEl = layerRef.current;
    if (!layerEl || typeof document === "undefined") return;
    if (
      role === "sole" ||
      role === "preload" ||
      transitionProgress >= 1 ||
      !sharedMorphIds ||
      sharedMorphIds.length === 0
    ) {
      return;
    }
    const stageEl = layerEl.closest("[data-kintax-stage]") as HTMLElement | null;
    if (!stageEl) return;

    const outgoingLayer = stageEl.querySelector(
      '[data-scene-role="outgoing"]'
    ) as HTMLElement | null;
    const incomingLayer = stageEl.querySelector(
      '[data-scene-role="incoming"]'
    ) as HTMLElement | null;
    if (!outgoingLayer || !incomingLayer) return;

    const cleanups: Array<() => void> = [];
    for (const morphId of sharedMorphIds) {
      const fromEl = outgoingLayer.querySelector(
        `[data-morph-id="${morphId}"]`
      ) as HTMLElement | null;
      const toEl = incomingLayer.querySelector(
        `[data-morph-id="${morphId}"]`
      ) as HTMLElement | null;
      if (!fromEl || !toEl) continue;

      const prevFromT = fromEl.style.transform;
      const prevToT = toEl.style.transform;
      const prevFromOp = fromEl.style.opacity;
      const prevToOp = toEl.style.opacity;
      const prevFromBr = fromEl.style.borderRadius;
      const prevToBr = toEl.style.borderRadius;
      const prevFromOrigin = fromEl.style.transformOrigin;
      const prevToOrigin = toEl.style.transformOrigin;

      fromEl.style.transform = "none";
      toEl.style.transform = "none";
      const fRect = fromEl.getBoundingClientRect();
      const tRect = toEl.getBoundingClientRect();
      const fBr = parseFloat(window.getComputedStyle(fromEl).borderRadius || "0") || 0;
      const tBr = parseFloat(window.getComputedStyle(toEl).borderRadius || "0") || 0;

      const fromMorph = {
        x: fRect.left,
        y: fRect.top,
        width: fRect.width,
        height: fRect.height,
        borderRadius: fBr,
      };
      const toMorph = {
        x: tRect.left,
        y: tRect.top,
        width: tRect.width,
        height: tRect.height,
        borderRadius: tBr,
      };

      const fromAspect = Math.max(1, fromMorph.width) / Math.max(1, fromMorph.height);
      const toAspect = Math.max(1, toMorph.width) / Math.max(1, toMorph.height);
      const aspectRatioDiff = Math.max(fromAspect / toAspect, toAspect / fromAspect);
      const preserveUniform = aspectRatioDiff > 1.15;

      if (role === "outgoing") {
        const res = computeOutgoingMorphTransform(
          fromMorph,
          toMorph,
          transitionProgress
        );
        const effScale = preserveUniform
          ? Math.sqrt(Math.max(0.01, res.scaleX * res.scaleY))
          : Math.max(0.01, Math.min(res.scaleX, res.scaleY));
        fromEl.style.transform =
          transitionProgress <= 0.0001
            ? "none"
            : preserveUniform
              ? `translate3d(${res.translateX}px, ${res.translateY}px, 0) scale(${effScale.toFixed(4)})`
              : res.transform;
        fromEl.style.transformOrigin = "center center";
        fromEl.style.opacity = String(res.outgoingOpacity);
        fromEl.style.borderRadius = `${Number((res.borderRadius / Math.max(0.25, effScale)).toFixed(2))}px`;
        toEl.style.transform = prevToT;
        toEl.style.opacity = prevToOp;
        cleanups.push(() => {
          fromEl.style.transform = prevFromT;
          fromEl.style.opacity = prevFromOp;
          fromEl.style.borderRadius = prevFromBr;
          fromEl.style.transformOrigin = prevFromOrigin;
        });
      } else {
        const res = computeMorphTransform(
          fromMorph,
          toMorph,
          transitionProgress
        );
        const effScale = preserveUniform
          ? Math.sqrt(Math.max(0.01, res.scaleX * res.scaleY))
          : Math.max(0.01, Math.min(res.scaleX, res.scaleY));
        toEl.style.transform =
          transitionProgress >= 0.9999
            ? "none"
            : preserveUniform
              ? `translate3d(${res.translateX}px, ${res.translateY}px, 0) scale(${effScale.toFixed(4)})`
              : res.transform;
        toEl.style.transformOrigin = "center center";
        toEl.style.opacity = String(res.incomingOpacity);
        toEl.style.borderRadius = `${Number((res.borderRadius / Math.max(0.25, effScale)).toFixed(2))}px`;
        fromEl.style.transform = prevFromT;
        fromEl.style.opacity = prevFromOp;
        cleanups.push(() => {
          toEl.style.transform = prevToT;
          toEl.style.opacity = prevToOp;
          toEl.style.borderRadius = prevToBr;
          toEl.style.transformOrigin = prevToOrigin;
        });
      }
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, [role, transitionProgress, sharedMorphIds]);

  const transStyle = getTransitionStyles(
    transitionType,
    transitionProgress,
    role,
    { preview: previewMode }
  );

  const showFlashSlamOverlay =
    !isPreload &&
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

  const sceneTokens =
    scene.brand || scene.accent
      ? resolveBrandTheme(
          getTheme(theme),
          timeline?.brand,
          scene.brand,
          scene.accent
        )
      : themeTokens;
  const accentOverrideVars: CSSProperties =
    scene.brand || scene.accent ? sceneTokens.cssVars : {};

  const combinedLayerFilter = [
    transStyle.filter !== "none" ? transStyle.filter : "",
    effectWrapStyle.filter ? String(effectWrapStyle.filter) : "",
  ]
    .filter(Boolean)
    .join(" ");

  const is3DTransition =
    role !== "sole" &&
    transitionProgress < 1 &&
    (transitionType === "page-flip-3d" ||
      transitionType === "cube-spin-3d" ||
      transitionType === "tile-flip" ||
      transitionType === "accordion-fold");

  const layerStyle: CSSProperties = {
    zIndex,
    backgroundColor: "var(--kx-bg)",
    opacity: transStyle.opacity,
    transform: transStyle.transform,
    transformOrigin: "center center",
    visibility: isPreload ? "hidden" : undefined,
    pointerEvents: isPreload ? "none" : undefined,
    backfaceVisibility: is3DTransition || isPreload ? "hidden" : undefined,
    WebkitBackfaceVisibility: is3DTransition || isPreload ? "hidden" : undefined,
    willChange:
      role !== "sole" && (isPreload || transitionProgress < 1)
        ? "transform, opacity"
        : undefined,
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
        n.kind === "SafeZone" ||
        n.kind === "NeonBorderBox" ||
        n.kind === "GlassCard" ||
        n.kind === "ParallaxLayer" ||
        n.kind === "TiltStage3D" ||
        n.kind === "SwissGridFrame" ||
        n.kind === "StaggeredGridMask" ||
        n.kind === "SplitScreenClip"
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
  const dragTargets: DragTargetTiming[] = sceneCursors
    .filter(
      (c): c is { node: CursorDragNode; parentDelay: number } =>
        c.node.kind === "CursorDrag" && Boolean(c.node.target)
    )
    .map((c) => ({
      targetId: c.node.target!,
      grabAt: c.parentDelay + c.node.grabAt,
      releaseAt: Math.max(
        c.parentDelay + c.node.grabAt + 0.05,
        c.parentDelay + c.node.releaseAt
      ),
      dx: c.node.dx,
      dy: c.node.dy,
    }));

  // Guarantee at most one visible cursor per `name` at any instant (sequential handoff).
  const activeSceneCursors = (() => {
    if (sceneCursors.length <= 1) return sceneCursors;
    const byName = new Map<string, Array<{ idx: number; start: number; end: number }>>();
    sceneCursors.forEach(({ node: cn, parentDelay }, idx) => {
      const nameKey = (cn.name ?? "__default__").trim().toLowerCase();
      const start =
        cn.kind === "CursorDrag"
          ? Math.max(0, parentDelay + cn.grabAt - 0.65)
          : Math.max(0, parentDelay + cn.clickAt - 0.8);
      const end =
        cn.kind === "CursorDrag"
          ? parentDelay + Math.max(cn.grabAt + 0.05, cn.releaseAt) + 0.55
          : parentDelay + cn.clickAt + 0.85;
      const arr = byName.get(nameKey) ?? [];
      arr.push({ idx, start, end });
      byName.set(nameKey, arr);
    });
    const hiddenIndices = new Set<number>();
    byName.forEach((entries) => {
      if (entries.length <= 1) return;
      entries.sort((a, b) => a.start - b.start);
      // Among cursors of the same name whose window covers localT, keep only the latest started one.
      const covering = entries.filter((e) => localT >= e.start && localT <= e.end);
      if (covering.length > 1) {
        for (let k = 0; k < covering.length - 1; k++) {
          hiddenIndices.add(covering[k].idx);
        }
      }
    });
    return sceneCursors.filter((_, idx) => !hiddenIndices.has(idx));
  })();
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
      <DragTargetsContext.Provider value={dragTargets}>
      <SceneContext.Provider
        value={{
          sceneId: scene.id,
          sceneStartTime: scene.startTime,
          sceneDuration: scene.duration,
          hasSubtitles,
          scenePadding: scene.padding,
          parentDelay: 0,
          hideTreeCursor: true,
          motionPreset: timeline?.motion,
        }}
      >
        <div
          ref={layerRef}
          className="kx-scene-layer"
          data-scene-id={scene.id}
          data-scene-role={role}
          data-scene-has-captions={hasSubtitles ? "true" : "false"}
          data-audit-ignore={role !== "sole" ? "true" : undefined}
          aria-hidden={isPreload ? "true" : undefined}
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
            <CameraRig node={scene.camera} sceneCursors={sceneCursors}>
              {innerContent}
            </CameraRig>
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
          {activeSceneCursors.length > 0 && (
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
              {activeSceneCursors.map(({ node: curNode, parentDelay }) => (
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
                opacity: sceneTokens.isDark ? flashOverlayAlpha : Number((flashOverlayAlpha * 0.55).toFixed(4)),
                mixBlendMode: sceneTokens.isDark ? "screen" : "multiply",
              }}
            />
          )}
        </div>
      </SceneContext.Provider>
      </DragTargetsContext.Provider>
    </ClickTargetsContext.Provider>
  );
};
