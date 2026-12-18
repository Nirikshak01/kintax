import React, { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { CalloutEdge, CalloutNode } from "../../lang/types";
import { clamp, easeOutCubic, easeOutExpo, spring } from "../core/physics";
import { useSceneTime } from "./context";
import type { RectLike } from "./CursorClick";

export interface CalloutGeometry {
  anchorX: number;
  anchorY: number;
  elbowX: number;
  elbowY: number;
  endX: number;
  endY: number;
  pathD: string;
  pathLength: number;
  endXPct: number;
  endYPct: number;
  pillTransform: string;
  pillLeftPct: number;
  pillRightPct: number;
  flippedHorizontal: boolean;
}

/**
 * Pure deterministic geometry helper: maps a DOM target rect and stage rect
 * into logical stage SVG coordinates (stageLogicalW x stageLogicalH) for Callout leader lines,
 * preserving 1:1 dx/dy offsets and clamping the pill strictly inside the 6% safe area.
 */
export function computeCalloutGeometry(
  targetRect: RectLike,
  stageRect: RectLike,
  opts: {
    edge: CalloutEdge;
    dx: number;
    dy: number;
    stageLogicalW: number;
    stageLogicalH: number;
    pillWidth?: number;
    pillHeight?: number;
    label?: string;
  }
): CalloutGeometry {
  const { edge, dx, dy, stageLogicalW, stageLogicalH, pillWidth, pillHeight, label } = opts;
  if (
    !Number.isFinite(stageRect.width) ||
    !Number.isFinite(stageRect.height) ||
    stageRect.width <= 0 ||
    stageRect.height <= 0
  ) {
    return {
      anchorX: stageLogicalW * 0.5,
      anchorY: stageLogicalH * 0.5,
      elbowX: stageLogicalW * 0.5,
      elbowY: stageLogicalH * 0.5,
      endX: stageLogicalW * 0.5,
      endY: stageLogicalH * 0.5,
      pathD: "",
      pathLength: 0,
      endXPct: 50,
      endYPct: 50,
      pillTransform: "translate(0, -50%)",
      pillLeftPct: 40,
      pillRightPct: 60,
      flippedHorizontal: false,
    };
  }

  const normX = (px: number) => ((px - stageRect.left) / stageRect.width) * stageLogicalW;
  const normY = (py: number) => ((py - stageRect.top) / stageRect.height) * stageLogicalH;

  const isRight = edge.endsWith("right");
  const isBottom = edge.startsWith("bottom");

  const anchorX = normX(
    isRight ? targetRect.left + targetRect.width : targetRect.left
  );
  const anchorY = normY(
    isBottom ? targetRect.top + targetRect.height : targetRect.top
  );

  // 1:1 mapping in stage logical coordinates (positive dx = right, negative = left; positive dy = down, negative = up)
  const safeDx = dx === 0 ? (isRight ? 72 : -72) : dx;
  const safeDy = dy === 0 ? (isBottom ? 56 : -56) : dy;

  const safeMinX = stageLogicalW * 0.06;
  const safeMaxX = stageLogicalW * 0.94;
  const safeMinY = stageLogicalH * 0.06;
  const safeMaxY = stageLogicalH * 0.94;
  const maxSafeWidth = Math.max(80, safeMaxX - safeMinX);
  const maxSafeHeight = Math.max(40, safeMaxY - safeMinY);

  const estimatedPillW = label
    ? Math.max(120, Math.round(label.length * 15.5 + 44))
    : Math.round(Math.min(240, stageLogicalW * 0.24));
  const logicalPillW = clamp(
    pillWidth && pillWidth > 0 ? (pillWidth / stageRect.width) * stageLogicalW : estimatedPillW,
    40,
    maxSafeWidth
  );
  const logicalPillH = clamp(
    pillHeight && pillHeight > 0 ? (pillHeight / stageRect.height) * stageLogicalH : 44,
    20,
    maxSafeHeight
  );

  const rawEndX = anchorX + safeDx;
  const rawEndY = anchorY + safeDy;

  let extendRight = isRight;
  let flippedHorizontal = false;
  let endX = rawEndX;

  if (!extendRight) {
    // Pill extends leftward: [endX - logicalPillW, endX]
    if (rawEndX - logicalPillW < safeMinX) {
      // Auto-flip horizontal placement rightward so top-left / bottom-left never clips offscreen x < 6%
      extendRight = true;
      flippedHorizontal = true;
      const flippedEnd = Math.max(safeMinX, rawEndX);
      endX = clamp(flippedEnd, safeMinX, Math.max(safeMinX, safeMaxX - logicalPillW));
    } else {
      endX = clamp(rawEndX, Math.min(safeMaxX, safeMinX + logicalPillW), safeMaxX);
    }
  } else {
    // Pill extends rightward: [endX, endX + logicalPillW]
    if (rawEndX + logicalPillW > safeMaxX) {
      if (rawEndX - logicalPillW >= safeMinX) {
        extendRight = false;
        flippedHorizontal = true;
        endX = clamp(rawEndX, Math.min(safeMaxX, safeMinX + logicalPillW), safeMaxX);
      } else {
        endX = clamp(rawEndX, safeMinX, Math.max(safeMinX, safeMaxX - logicalPillW));
      }
    } else {
      endX = clamp(rawEndX, safeMinX, Math.max(safeMinX, safeMaxX - logicalPillW));
    }
  }

  const endY = clamp(
    rawEndY,
    safeMinY + logicalPillH * 0.5,
    safeMaxY - logicalPillH * 0.5
  );
  const elbowX = anchorX + (endX - anchorX) * 0.45;
  const elbowY = endY;

  const seg1 = Math.hypot(elbowX - anchorX, elbowY - anchorY);
  const seg2 = Math.hypot(endX - elbowX, endY - elbowY);
  const pathLength = Math.max(1, Number((seg1 + seg2).toFixed(2)));
  const pathD = `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} L ${elbowX.toFixed(1)} ${elbowY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`;

  const pillLeft = extendRight ? endX : endX - logicalPillW;
  const pillRight = extendRight ? endX + logicalPillW : endX;

  const endXPct = Number(((endX / stageLogicalW) * 100).toFixed(3));
  const endYPct = Number(((endY / stageLogicalH) * 100).toFixed(3));
  const pillLeftPct = Number(((pillLeft / stageLogicalW) * 100).toFixed(3));
  const pillRightPct = Number(((pillRight / stageLogicalW) * 100).toFixed(3));
  const pillTransform = extendRight
    ? "translate(0%, -50%)"
    : "translate(-100%, -50%)";

  return {
    anchorX: Number(anchorX.toFixed(1)),
    anchorY: Number(anchorY.toFixed(1)),
    elbowX: Number(elbowX.toFixed(1)),
    elbowY: Number(elbowY.toFixed(1)),
    endX: Number(endX.toFixed(1)),
    endY: Number(endY.toFixed(1)),
    pathD,
    pathLength,
    endXPct,
    endYPct,
    pillTransform,
    pillLeftPct,
    pillRightPct,
    flippedHorizontal,
  };
}

export interface CalloutProgress {
  dotScale: number;
  lineDraw: number;
  pillOpacity: number;
  pillScale: number;
}

export function computeCalloutProgress(
  localT: number,
  effectiveDelay: number,
  duration: number
): CalloutProgress {
  const elapsed = localT - effectiveDelay;
  if (elapsed < 0) {
    return { dotScale: 0, lineDraw: 0, pillOpacity: 0, pillScale: 0.9 };
  }
  const dotScale = clamp(spring(elapsed, { preset: "bouncy" }), 0, 1.15);
  const lineDraw = easeOutExpo(
    clamp((elapsed - 0.06) / Math.max(0.2, duration * 0.65), 0, 1)
  );
  const pillP = easeOutCubic(
    clamp((elapsed - 0.22) / Math.max(0.18, duration * 0.5), 0, 1)
  );
  return {
    dotScale: Number(dotScale.toFixed(4)),
    lineDraw: Number(lineDraw.toFixed(4)),
    pillOpacity: Number(pillP.toFixed(4)),
    pillScale: Number((0.92 + 0.08 * pillP).toFixed(4)),
  };
}

export const CalloutView: React.FC<{ node: CalloutNode }> = ({ node }) => {
  const {
    sceneId,
    localT,
    parentDelay,
    aspect,
    width: stageLogicalW,
    height: stageLogicalH,
  } = useSceneTime();

  const layerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const [geom, setGeom] = useState<CalloutGeometry | null>(null);
  const warnedRef = useRef<string | null>(null);

  const effectiveDelay = parentDelay + node.delay;
  const progress = computeCalloutProgress(localT, effectiveDelay, node.duration);
  const color = node.color ?? "var(--kx-accent)";

  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const layerEl = layerRef.current;
    if (!layerEl) return;

    const sceneEl = layerEl.closest("[data-scene-id]") as HTMLElement | null;
    if (!sceneEl) return;

    const rigEl = layerEl.closest(".kx-camera-rig") as HTMLElement | null;
    const prevTransform = rigEl ? rigEl.style.transform : "";
    if (rigEl) rigEl.style.transform = "none";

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
            `[Kintax Callout] Target statementId "${node.target}" not found in scene "${sceneId}".`
          );
        }
        setGeom((prev) => (prev === null ? prev : null));
        return;
      }

      const stageRect = layerEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const pillRect = pillRef.current?.getBoundingClientRect();
      const scaleCompensation = Math.max(0.5, progress.pillScale);

      const next = computeCalloutGeometry(targetRect, stageRect, {
        edge: node.edge,
        dx: node.dx,
        dy: node.dy,
        stageLogicalW,
        stageLogicalH,
        pillWidth:
          pillRect && pillRect.width > 0 ? pillRect.width / scaleCompensation : undefined,
        pillHeight:
          pillRect && pillRect.height > 0 ? pillRect.height / scaleCompensation : undefined,
        label: node.label,
      });

      setGeom((prev) =>
        prev &&
        Math.abs(prev.anchorX - next.anchorX) < 0.2 &&
        Math.abs(prev.anchorY - next.anchorY) < 0.2 &&
        Math.abs(prev.endX - next.endX) < 0.2 &&
        Math.abs(prev.endY - next.endY) < 0.2 &&
        prev.pillTransform === next.pillTransform
          ? prev
          : next
      );
    } finally {
      if (rigEl) rigEl.style.transform = prevTransform;
    }
  }, [
    node.target,
    node.edge,
    node.dx,
    node.dy,
    node.label,
    sceneId,
    aspect,
    stageLogicalW,
    stageLogicalH,
    localT,
    progress.pillScale,
  ]);

  const dashOffset = geom ? geom.pathLength * (1 - progress.lineDraw) : 0;

  const pillStyle: CSSProperties = {
    position: "absolute",
    left: geom ? `${geom.endXPct}%` : "50%",
    top: geom ? `${geom.endYPct}%` : "50%",
    transform: `${geom?.pillTransform ?? "translate(-50%, -50%)"} scale(${progress.pillScale})`,
    opacity: geom ? progress.pillOpacity : 0,
    padding: "clamp(4px, 0.7cqmin, 10px) clamp(8px, 1.4cqmin, 18px)",
    borderRadius: "var(--kx-radius-pill)",
    backgroundColor: "var(--kx-bg-elevated)",
    color: "var(--kx-ink)",
    border: `1.5px solid ${color}`,
    boxShadow: "var(--kx-shadow-card)",
    fontFamily: "var(--kx-font-mono)",
    fontSize: "clamp(var(--kx-floor-body, 18px), 2.6cqmin, 30px)",
    fontWeight: 600,
    lineHeight: 1.2,
    maxWidth: "min(84cqw, 100%)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    pointerEvents: "none",
  };

  return (
    <div
      ref={layerRef}
      data-component="Callout"
      data-target={node.target}
      data-edge={node.edge}
      data-anchored={geom ? "true" : "false"}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 28,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      {geom && (
        <svg
          viewBox={`0 0 ${stageLogicalW} ${stageLogicalH}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            overflow: "visible",
            pointerEvents: "none",
          }}
        >
          <path
            d={geom.pathD}
            fill="none"
            stroke={color}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={geom.pathLength}
            strokeDashoffset={dashOffset.toFixed(2)}
          />
          <circle
            cx={geom.anchorX}
            cy={geom.anchorY}
            r={(11 * progress.dotScale).toFixed(2)}
            fill={color}
            fillOpacity="0.22"
          />
          <circle
            cx={geom.anchorX}
            cy={geom.anchorY}
            r={(5.5 * progress.dotScale).toFixed(2)}
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        </svg>
      )}
      <div
        ref={pillRef}
        data-callout-pill="true"
        data-flipped-horizontal={geom?.flippedHorizontal ? "true" : "false"}
        style={pillStyle}
      >
        {node.label}
      </div>
    </div>
  );
};
