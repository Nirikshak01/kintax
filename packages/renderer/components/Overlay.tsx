import React from "react";
import type { CSSProperties } from "react";
import type { OverlayAnchor, OverlayNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";

export interface OverlayPlacement {
  left: string;
  top: string;
  translateX: number;
  translateY: number;
  width?: string;
  height?: string;
}

const ANCHOR_DEFAULTS: Record<
  OverlayAnchor,
  { x: number; y: number; tx: number; ty: number }
> = {
  "top-left": { x: 6, y: 6, tx: 0, ty: 0 },
  "top-center": { x: 50, y: 6, tx: -50, ty: 0 },
  "top-right": { x: 94, y: 6, tx: -100, ty: 0 },
  "center-left": { x: 6, y: 50, tx: 0, ty: -50 },
  center: { x: 50, y: 50, tx: -50, ty: -50 },
  "center-right": { x: 94, y: 50, tx: -100, ty: -50 },
  "bottom-left": { x: 6, y: 94, tx: 0, ty: -100 },
  "bottom-center": { x: 50, y: 94, tx: -50, ty: -100 },
  "bottom-right": { x: 94, y: 94, tx: -100, ty: -100 },
};

function formatDim(val: number | string | undefined, fallbackPct: number): string {
  if (val === undefined) return `${fallbackPct}%`;
  if (typeof val === "number") return `${val}%`;
  return val;
}

function formatOptionalSize(val: number | string | undefined): string | undefined {
  if (val === undefined) return undefined;
  if (typeof val === "number") return `${val}%`;
  return val;
}

/**
 * Pure placement helper computing CSS left/top/translate from Overlay anchor and x/y/size opts.
 */
export function computeOverlayPlacement(opts: {
  anchor: OverlayAnchor;
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
}): OverlayPlacement {
  const def = ANCHOR_DEFAULTS[opts.anchor] ?? ANCHOR_DEFAULTS.center;
  return {
    left: formatDim(opts.x, def.x),
    top: formatDim(opts.y, def.y),
    translateX: def.tx,
    translateY: def.ty,
    width: formatOptionalSize(opts.width),
    height: formatOptionalSize(opts.height),
  };
}

export const OverlayView: React.FC<{ node: OverlayNode }> = ({ node }) => {
  const {
    sceneId,
    sceneStartTime,
    sceneDuration,
    hasSubtitles,
    scenePadding,
    localT,
    parentDelay,
  } = useSceneTime();

  const effectiveDelay = parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(node.enter, localT, effectiveDelay, node.duration)
  );
  const placement = computeOverlayPlacement({
    anchor: node.anchor,
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
  });

  const baseTranslate = `translate(${placement.translateX}%, ${placement.translateY}%)`;
  const enterTransform =
    enterCss.transform && enterCss.transform !== "none"
      ? `${baseTranslate} ${enterCss.transform}`
      : baseTranslate;

  const boxStyle: CSSProperties = {
    position: "absolute",
    left: placement.left,
    top: placement.top,
    width: placement.width,
    height: placement.height,
    transform: enterTransform,
    opacity: enterCss.opacity,
    filter: enterCss.filter,
    clipPath: enterCss.clipPath,
    pointerEvents: "none",
  };

  return (
    <div
      data-component="Overlay"
      data-space={node.space}
      data-anchor={node.anchor}
      data-audit-ignore={node.space === "screen" ? "true" : undefined}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: node.zIndex,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      <div style={boxStyle}>
        <SceneContext.Provider
          value={{
            sceneId,
            sceneStartTime,
            sceneDuration,
            hasSubtitles,
            scenePadding,
            parentDelay: effectiveDelay,
            hideTreeCursor: true,
          }}
        >
          <ComponentListRenderer nodes={node.children} />
        </SceneContext.Provider>
      </div>
    </div>
  );
};
