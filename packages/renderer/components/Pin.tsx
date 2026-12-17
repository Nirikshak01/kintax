import React, { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { PinEdge, PinNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";
import type { RectLike } from "./CursorClick";

export interface PinBoxSize {
  width: number;
  height: number;
}

export interface PinCoordsPct {
  xPct: number;
  yPct: number;
  xPx: number;
  yPx: number;
}

/**
 * Pure deterministic geometry helper: computes the top-left position of a pinned
 * overlay box relative to stageRect from targetRect, pinBoxSize, edge, align, gap, and offsets.
 */
export function computePinPosition(
  targetRect: RectLike,
  pinBox: PinBoxSize,
  stageRect: RectLike,
  opts: {
    edge: PinEdge;
    align?: "start" | "center" | "end";
    gap?: number;
    offsetX?: number;
    offsetY?: number;
  }
): PinCoordsPct {
  if (
    !Number.isFinite(stageRect.width) ||
    !Number.isFinite(stageRect.height) ||
    stageRect.width <= 0 ||
    stageRect.height <= 0
  ) {
    return { xPct: 50, yPct: 50, xPx: 0, yPx: 0 };
  }

  const gap = opts.gap ?? 12;
  const align = opts.align ?? "center";
  const offsetX = opts.offsetX ?? 0;
  const offsetY = opts.offsetY ?? 0;

  const relLeft = targetRect.left - stageRect.left;
  const relTop = targetRect.top - stageRect.top;
  const relRight = relLeft + targetRect.width;
  const relBottom = relTop + targetRect.height;

  const alignX =
    align === "start"
      ? relLeft
      : align === "end"
        ? relRight - pinBox.width
        : relLeft + (targetRect.width - pinBox.width) / 2;

  const alignY =
    align === "start"
      ? relTop
      : align === "end"
        ? relBottom - pinBox.height
        : relTop + (targetRect.height - pinBox.height) / 2;

  let xPx = alignX;
  let yPx = alignY;

  switch (opts.edge) {
    case "top":
      xPx = alignX;
      yPx = relTop - gap - pinBox.height;
      break;
    case "bottom":
      xPx = alignX;
      yPx = relBottom + gap;
      break;
    case "left":
      xPx = relLeft - gap - pinBox.width;
      yPx = alignY;
      break;
    case "right":
      xPx = relRight + gap;
      yPx = alignY;
      break;
    case "top-left":
      xPx = relLeft - gap - pinBox.width;
      yPx = relTop - gap - pinBox.height;
      break;
    case "top-right":
      xPx = relRight + gap;
      yPx = relTop - gap - pinBox.height;
      break;
    case "bottom-left":
      xPx = relLeft - gap - pinBox.width;
      yPx = relBottom + gap;
      break;
    case "bottom-right":
      xPx = relRight + gap;
      yPx = relBottom + gap;
      break;
    case "center":
    default:
      xPx = relLeft + (targetRect.width - pinBox.width) / 2;
      yPx = relTop + (targetRect.height - pinBox.height) / 2;
      break;
  }

  xPx += offsetX;
  yPx += offsetY;

  return {
    xPct: Number(((xPx / stageRect.width) * 100).toFixed(3)),
    yPct: Number(((yPx / stageRect.height) * 100).toFixed(3)),
    xPx: Number(xPx.toFixed(2)),
    yPx: Number(yPx.toFixed(2)),
  };
}

export const PinView: React.FC<{ node: PinNode }> = ({ node }) => {
  const {
    sceneId,
    sceneStartTime,
    sceneDuration,
    hasSubtitles,
    scenePadding,
    localT,
    parentDelay,
    aspect,
    width: stageLogicalW,
  } = useSceneTime();

  const layerRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ xPct: number; yPct: number } | null>(
    null
  );
  const warnedRef = useRef<string | null>(null);

  const effectiveDelay = parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(node.enter, localT, effectiveDelay, node.duration)
  );

  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const layerEl = layerRef.current;
    const boxEl = boxRef.current;
    if (!layerEl || !boxEl) return;

    const sceneEl = layerEl.closest("[data-scene-id]") as HTMLElement | null;
    if (!sceneEl) return;

    const rigEl = layerEl.closest(".kx-camera-rig") as HTMLElement | null;
    const prevTransform = rigEl ? rigEl.style.transform : "";
    if (rigEl) {
      rigEl.style.transform = "none";
    }

    try {
      const safeId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(node.target)
          : node.target.replace(/"/g, '\\"');
      const targetEl = sceneEl.querySelector(
        `[data-kintax-id="${safeId}"]`
      ) as HTMLElement | null;

      if (!targetEl) {
        if (warnedRef.current !== `${sceneId}:${node.target}`) {
          warnedRef.current = `${sceneId}:${node.target}`;
          console.warn(
            `[Kintax Pin] Target statementId "${node.target}" not found in scene "${sceneId}".`
          );
        }
        setCoords((prev) => (prev === null ? prev : null));
        return;
      }

      const stageRect = layerEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const pinRect = boxEl.getBoundingClientRect();
      const scaleRatio =
        stageLogicalW > 0 && stageRect.width > 0
          ? stageRect.width / stageLogicalW
          : 1;

      const computed = computePinPosition(
        targetRect,
        { width: pinRect.width, height: pinRect.height },
        stageRect,
        {
          edge: node.edge,
          align: node.align,
          gap: node.gap * scaleRatio,
          offsetX: node.offsetX * scaleRatio,
          offsetY: node.offsetY * scaleRatio,
        }
      );

      setCoords((prev) => {
        if (
          prev &&
          Math.abs(prev.xPct - computed.xPct) < 0.01 &&
          Math.abs(prev.yPct - computed.yPct) < 0.01
        ) {
          return prev;
        }
        return { xPct: computed.xPct, yPct: computed.yPct };
      });
    } finally {
      if (rigEl) {
        rigEl.style.transform = prevTransform;
      }
    }
  }, [
    node.target,
    node.edge,
    node.align,
    node.gap,
    node.offsetX,
    node.offsetY,
    sceneId,
    aspect,
    stageLogicalW,
    localT,
  ]);

  const boxStyle: CSSProperties = {
    position: "absolute",
    left: coords ? `${coords.xPct}%` : "50%",
    top: coords ? `${coords.yPct}%` : "50%",
    opacity: coords ? enterCss.opacity : 0,
    transform: enterCss.transform,
    filter: enterCss.filter,
    clipPath: enterCss.clipPath,
    pointerEvents: "none",
    width: "max-content",
  };

  return (
    <div
      ref={layerRef}
      data-component="Pin"
      data-target={node.target}
      data-edge={node.edge}
      data-pinned={coords ? "true" : "false"}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: node.zIndex,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      <div ref={boxRef} style={boxStyle}>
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
