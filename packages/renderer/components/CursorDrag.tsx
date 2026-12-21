import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { CursorDragNode } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  lerp,
} from "../core/physics";
import { useSceneTime, useTargetBoundsRegistry } from "./context";
import {
  SEMANTIC_POINT_COORDS,
  computeTargetAnchorPct,
  renderCursorGlyph,
  renderCursorNameTag,
  shouldFlipCursorTagLeft,
  type StagePointPct,
} from "./CursorClick";
import { resolveTarget } from "./targets";

export type CursorDragPhase = "hidden" | "approach" | "drag" | "exit" | "done";

export interface CursorDragState {
  visible: boolean;
  opacity: number;
  xPct: number;
  yPct: number;
  scale: number;
  phase: CursorDragPhase;
  grabbing: boolean;
  rippleScale: number;
  rippleOpacity: number;
}

/**
 * Pure deterministic drag cursor trajectory:
 * - `[startTime, grabAt)`: quadratic Bezier approach from `node.from` to `liveTarget`
 * - `[grabAt, releaseAt]`: locks directly onto `liveTarget` (if target animates, e.g.
 *   SelectionBox `:handle-br` during `resize`) plus optional eased `dx`/`dy` offset
 * - `(releaseAt, releaseAt + 0.55]`: exits smoothly toward `node.exitTo` and fades out
 */
export function computeCursorDragState(
  node: CursorDragNode,
  localT: number,
  parentDelay = 0,
  liveTarget?: StagePointPct
): CursorDragState {
  const start =
    SEMANTIC_POINT_COORDS[node.from] ?? SEMANTIC_POINT_COORDS["bottom-right"];
  const exitPt =
    SEMANTIC_POINT_COORDS[node.exitTo] ?? SEMANTIC_POINT_COORDS["top-right"];
  const target = liveTarget ?? SEMANTIC_POINT_COORDS.center;

  const effGrab = parentDelay + node.grabAt;
  const effRelease = Math.max(effGrab + 0.05, parentDelay + node.releaseAt);
  const minDelay = parentDelay + node.delay;
  const defaultStart = Math.max(0, effGrab - 0.65);
  const startTime =
    node.delay > 0 && minDelay < effGrab
      ? Math.max(minDelay, defaultStart)
      : defaultStart;

  if (localT < startTime) {
    return {
      visible: false,
      opacity: 0,
      xPct: start.x,
      yPct: start.y,
      scale: 1,
      phase: "hidden",
      grabbing: false,
      rippleScale: 0.3,
      rippleOpacity: 0,
    };
  }

  // Approach phase
  if (localT < effGrab) {
    const elapsed = localT - startTime;
    const travelDur = Math.max(0.05, effGrab - startTime);
    const u = easeInOutQuint(clamp(elapsed / travelDur, 0, 1));
    const ctrlX = (start.x + target.x) * 0.5;
    const ctrlY = Math.min(start.y, target.y) - 12;
    const inv = 1 - u;
    const xPct = inv * inv * start.x + 2 * inv * u * ctrlX + u * u * target.x;
    const yPct = inv * inv * start.y + 2 * inv * u * ctrlY + u * u * target.y;
    const opacity = clamp(easeOutCubic(clamp(elapsed / 0.14, 0, 1)), 0, 1);
    return {
      visible: true,
      opacity: Number(opacity.toFixed(4)),
      xPct: Number(xPct.toFixed(3)),
      yPct: Number(yPct.toFixed(3)),
      scale: 1,
      phase: "approach",
      grabbing: false,
      rippleScale: 0.3,
      rippleOpacity: 0,
    };
  }

  // Drag phase — tracks liveTarget directly (plus optional dx/dy percentage offset)
  if (localT <= effRelease) {
    const dragElapsed = localT - effGrab;
    const dragDur = Math.max(0.05, effRelease - effGrab);
    const dragU = easeInOutQuint(clamp(dragElapsed / dragDur, 0, 1));
    const xPct = target.x + node.dx * dragU;
    const yPct = target.y + node.dy * dragU;
    const grabPulse = clamp(dragElapsed / 0.16, 0, 1);
    const scale = 0.88 + 0.04 * easeOutCubic(grabPulse);
    const r = easeOutExpo(clamp(dragElapsed / 0.48, 0, 1));
    const rippleScale = lerp(0.35, 2.1, r);
    const rippleOpacity = clamp(1 - r, 0, 1);
    return {
      visible: true,
      opacity: 1,
      xPct: Number(xPct.toFixed(3)),
      yPct: Number(yPct.toFixed(3)),
      scale: Number(scale.toFixed(4)),
      phase: "drag",
      grabbing: true,
      rippleScale: Number(rippleScale.toFixed(4)),
      rippleOpacity: Number(rippleOpacity.toFixed(4)),
    };
  }

  // Exit phase
  const exitElapsed = localT - effRelease;
  const exitDur = 0.55;
  const releaseX = target.x + node.dx;
  const releaseY = target.y + node.dy;

  if (exitElapsed >= exitDur) {
    return {
      visible: false,
      opacity: 0,
      xPct: exitPt.x,
      yPct: exitPt.y,
      scale: 1,
      phase: "done",
      grabbing: false,
      rippleScale: 0.3,
      rippleOpacity: 0,
    };
  }

  const u = easeInOutQuint(clamp(exitElapsed / exitDur, 0, 1));
  const xPct = lerp(releaseX, exitPt.x, u);
  const yPct = lerp(releaseY, exitPt.y, u);
  const opacity = clamp(1 - easeOutCubic(clamp((exitElapsed - 0.18) / 0.37, 0, 1)), 0, 1);
  const scale = lerp(0.92, 1, clamp(exitElapsed / 0.15, 0, 1));

  return {
    visible: opacity > 0.01,
    opacity: Number(opacity.toFixed(4)),
    xPct: Number(xPct.toFixed(3)),
    yPct: Number(yPct.toFixed(3)),
    scale: Number(scale.toFixed(4)),
    phase: "exit",
    grabbing: false,
    rippleScale: 0.3,
    rippleOpacity: 0,
  };
}

export const CursorDragView: React.FC<{ node: CursorDragNode }> = ({ node }) => {
  const { localT, parentDelay, sceneId, aspect } = useSceneTime();
  const boundsRegistry = useTargetBoundsRegistry();
  const rootRef = useRef<HTMLDivElement>(null);
  const [measuredTarget, setMeasuredTarget] = useState<StagePointPct | null>(null);

  const measureTarget = () => {
    if (!node.target || typeof document === "undefined") {
      setMeasuredTarget((prev) => (prev === null ? prev : null));
      return;
    }
    const rootEl = rootRef.current;
    if (!rootEl) return;
    const stageEl = rootEl.closest("[data-kintax-stage]") as HTMLElement | null;
    const sceneEl = rootEl.closest("[data-scene-id]") as HTMLElement | null;
    if (!stageEl || !sceneEl) return;

    const targetEl = resolveTarget(sceneEl, node.target);
    if (!targetEl) {
      setMeasuredTarget((prev) => (prev === null ? prev : null));
      return;
    }

    const next = computeTargetAnchorPct(
      targetEl.getBoundingClientRect(),
      stageEl.getBoundingClientRect(),
      0.5,
      0.5
    );
    setMeasuredTarget((prev) =>
      prev &&
      Math.abs(prev.x - next.x) < 0.005 &&
      Math.abs(prev.y - next.y) < 0.005
        ? prev
        : next
    );
  };

  useLayoutEffect(() => {
    measureTarget();
  });

  useEffect(() => {
    if (!node.target || typeof document === "undefined" || !document.fonts?.ready) {
      return;
    }
    let active = true;
    document.fonts.ready.then(() => {
      if (active) measureTarget();
    });
    return () => {
      active = false;
    };
  }, [node.target, sceneId, aspect]);

  const state = computeCursorDragState(
    node,
    localT,
    parentDelay,
    measuredTarget ?? undefined
  );

  useLayoutEffect(() => {
    if (state.visible) {
      boundsRegistry.registerBounds(node.id, {
        cx: state.xPct,
        cy: state.yPct,
        w: 8,
        h: 8,
      });
      boundsRegistry.registerBounds("cursor", {
        cx: state.xPct,
        cy: state.yPct,
        w: 10,
        h: 10,
      });
    }
  }, [boundsRegistry, node.id, state.visible, state.xPct, state.yPct]);

  const rippleColor = node.rippleColor ?? node.color ?? "var(--kx-accent)";
  const flipTagLeft = shouldFlipCursorTagLeft(state.xPct, aspect);

  const wrapStyle: CSSProperties = {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    zIndex: 35,
    overflow: "hidden",
  };

  if (!state.visible) {
    return (
      <div
        ref={rootRef}
        data-component="CursorDrag"
        data-cursor-target={node.target}
        data-cursor-name={node.name ?? undefined}
        data-phase={state.phase}
        data-grabbing="false"
        data-audit-ignore="true"
        style={wrapStyle}
      />
    );
  }

  return (
    <div
      ref={rootRef}
      data-component="CursorDrag"
      data-cursor-target={node.target}
      data-cursor-style={node.style}
      data-cursor-name={node.name ?? undefined}
      data-phase={state.phase}
      data-grabbing={state.grabbing ? "true" : "false"}
      data-audit-ignore="true"
      style={wrapStyle}
    >
      <div
        data-cursor-hotspot="true"
        data-x-pct={state.xPct}
        data-y-pct={state.yPct}
        data-phase={state.phase}
        data-grabbing={state.grabbing ? "true" : "false"}
        style={{
          position: "absolute",
          left: `${state.xPct}%`,
          top: `${state.yPct}%`,
          width: 0,
          height: 0,
          opacity: state.opacity,
          transform: `scale(${state.scale})`,
          transformOrigin: "0 0",
        }}
      >
        {state.grabbing && state.rippleOpacity > 0.01 && (
          <svg
            width="6cqmin"
            height="6cqmin"
            viewBox="0 0 60 60"
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-3cqmin",
              top: "-3cqmin",
              width: "6cqmin",
              height: "6cqmin",
              overflow: "visible",
              pointerEvents: "none",
            }}
          >
            <circle
              cx="30"
              cy="30"
              r={12 * state.rippleScale}
              fill="none"
              stroke={rippleColor}
              strokeWidth="2.2"
              strokeOpacity={state.rippleOpacity}
            />
          </svg>
        )}

        {renderCursorGlyph(node.style, node.color)}
        {node.name && renderCursorNameTag(node.name, node.color, "2.5cqmin", flipTagLeft)}

        {state.grabbing && node.label && (
          <div
            data-cursor-label="true"
            data-flipped={flipTagLeft ? "true" : undefined}
            style={{
              position: "absolute",
              ...(flipTagLeft ? { right: "2.1cqmin" } : { left: "2.1cqmin" }),
              top: node.name ? "5.6cqmin" : "2.0cqmin",
              whiteSpace: "nowrap",
              padding: "0.45cqmin 1.1cqmin",
              borderRadius: "var(--kx-radius-pill)",
              backgroundColor: "var(--kx-bg-elevated)",
              color: "var(--kx-ink)",
              border: "1px solid var(--kx-surface-border)",
              boxShadow: "var(--kx-shadow-card)",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              fontWeight: 600,
              lineHeight: 1.2,
            }}
          >
            {node.label}
          </div>
        )}
      </div>
    </div>
  );
};
