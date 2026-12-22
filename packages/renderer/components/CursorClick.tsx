import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { CursorClickNode, SemanticPoint } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  easeOutCubic,
  easeOutExpo,
  lerp,
} from "../core/physics";
import { useSceneTime, useTargetBoundsRegistry } from "./context";
import { resolveTarget } from "./targets";

export const SEMANTIC_POINT_COORDS: Record<SemanticPoint, { x: number; y: number }> = {
  "top-left": { x: 18, y: 22 },
  "top-center": { x: 50, y: 20 },
  "top-right": { x: 82, y: 22 },
  "center-left": { x: 20, y: 50 },
  center: { x: 50, y: 50 },
  "center-right": { x: 80, y: 50 },
  "bottom-left": { x: 18, y: 78 },
  "bottom-center": { x: 50, y: 80 },
  "bottom-right": { x: 82, y: 78 },
};

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface StagePointPct {
  x: number;
  y: number;
}

export interface CursorClickState {
  visible: boolean;
  opacity: number;
  xPct: number;
  yPct: number;
  scale: number;
  ripple1Scale: number;
  ripple1Opacity: number;
  ripple2Scale: number;
  ripple2Opacity: number;
  clicked: boolean;
  labelVisible: boolean;
}

/**
 * Pure geometry helper: converts a target bounding rect and stage bounding rect
 * into stage percentage coordinates (0..100) for a normalized anchor (default center 0.5, 0.5).
 */
export function computeTargetAnchorPct(
  targetRect: RectLike,
  stageRect: RectLike,
  anchorX = 0.5,
  anchorY = 0.5
): StagePointPct {
  if (
    !Number.isFinite(stageRect.width) ||
    !Number.isFinite(stageRect.height) ||
    stageRect.width <= 0 ||
    stageRect.height <= 0
  ) {
    return { x: 50, y: 50 };
  }
  const targetX = targetRect.left + targetRect.width * anchorX;
  const targetY = targetRect.top + targetRect.height * anchorY;
  const x = ((targetX - stageRect.left) / stageRect.width) * 100;
  const y = ((targetY - stageRect.top) / stageRect.height) * 100;
  return {
    x: Number(x.toFixed(3)),
    y: Number(y.toFixed(3)),
  };
}

/**
 * Pure deterministic target press scale: dips smoothly to 0.96 and back in 0.22s at clickAt.
 */
export function computeTargetClickPressScale(
  localT: number,
  clickAt: number,
  pressDuration = 0.22
): number {
  const elapsed = localT - clickAt;
  if (elapsed < 0 || elapsed > pressDuration) return 1;
  const p = clamp(elapsed / pressDuration, 0, 1);
  return Number((1 - 0.04 * Math.sin(p * Math.PI)).toFixed(4));
}

export function computeCursorClickState(
  node: CursorClickNode,
  localT: number,
  parentDelay = 0,
  resolvedEnd?: StagePointPct
): CursorClickState {
  const start =
    SEMANTIC_POINT_COORDS[node.from] ?? SEMANTIC_POINT_COORDS["bottom-right"];
  const end =
    resolvedEnd ??
    SEMANTIC_POINT_COORDS[node.to] ??
    SEMANTIC_POINT_COORDS.center;

  const effectiveClickAt = parentDelay + node.clickAt;
  const minDelay = parentDelay + node.delay;
  // Cursor travel starts 0.8s before clickAt (clamped to >= 0)
  const defaultStart = Math.max(0, effectiveClickAt - 0.8);
  const startTime =
    node.delay > 0 && minDelay < effectiveClickAt
      ? Math.max(minDelay, defaultStart)
      : defaultStart;

  if (localT < startTime) {
    return {
      visible: false,
      opacity: 0,
      xPct: start.x,
      yPct: start.y,
      scale: 1,
      ripple1Scale: 0.25,
      ripple1Opacity: 0,
      ripple2Scale: 0.25,
      ripple2Opacity: 0,
      clicked: false,
      labelVisible: false,
    };
  }

  const elapsed = localT - startTime;
  const travelDur = Math.max(0.05, effectiveClickAt - startTime);
  const u = easeInOutQuint(clamp(elapsed / travelDur, 0, 1));
  // Smooth curved quadratic Bezier arc above midpoint
  const ctrlX = (start.x + end.x) * 0.5;
  const ctrlY = Math.min(start.y, end.y) - 14;
  const inv = 1 - u;

  const xPct = inv * inv * start.x + 2 * inv * u * ctrlX + u * u * end.x;
  const yPct = inv * inv * start.y + 2 * inv * u * ctrlY + u * u * end.y;

  const opacity = clamp(easeOutCubic(clamp(elapsed / 0.14, 0, 1)), 0, 1);

  const clickElapsed = localT - effectiveClickAt;
  const clicked = clickElapsed >= 0;
  const labelVisible = clicked;

  let scale = 1;
  let ripple1Scale = 0.25;
  let ripple1Opacity = 0;
  let ripple2Scale = 0.25;
  let ripple2Opacity = 0;

  if (clicked) {
    const dipP = clamp(clickElapsed / 0.22, 0, 1);
    scale = 1 - 0.18 * Math.sin(dipP * Math.PI);

    const r1 = easeOutExpo(clamp(clickElapsed / 0.65, 0, 1));
    ripple1Scale = lerp(0.35, 2.5, r1);
    ripple1Opacity = clamp(1 - r1, 0, 1);

    const r2 = easeOutExpo(clamp((clickElapsed - 0.08) / 0.7, 0, 1));
    ripple2Scale = lerp(0.25, 3.2, r2);
    ripple2Opacity = clickElapsed > 0.08 ? clamp((1 - r2) * 0.85, 0, 1) : 0;
  }

  return {
    visible: true,
    opacity: Number(opacity.toFixed(4)),
    xPct: Number(xPct.toFixed(3)),
    yPct: Number(yPct.toFixed(3)),
    scale: Number(scale.toFixed(4)),
    ripple1Scale: Number(ripple1Scale.toFixed(4)),
    ripple1Opacity: Number(ripple1Opacity.toFixed(4)),
    ripple2Scale: Number(ripple2Scale.toFixed(4)),
    ripple2Opacity: Number(ripple2Opacity.toFixed(4)),
    clicked,
    labelVisible,
  };
}

export function shouldSuppressCursorLabel(opts: {
  label?: string;
  target?: string;
  targetHandlesLabel?: boolean;
  targetIsCopyControl?: boolean;
}): boolean {
  if (opts.targetHandlesLabel) return true;
  const trimmed = opts.label?.trim() ?? "";
  if (!trimmed) return true;
  const isCopyTarget =
    Boolean(opts.targetIsCopyControl) ||
    Boolean(opts.target && opts.target.endsWith(":copy"));
  if (isCopyTarget && trimmed.toLowerCase() === "copied!") {
    return true;
  }
  return false;
}

/**
 * Shared cursor glyph renderer for CursorClick and CursorDrag.
 * When `color` is provided, tints pointer fill (with white stroke), crosshair, or dot.
 */
export function renderCursorGlyph(
  style: "pointer" | "crosshair" | "dot",
  color?: string
): React.ReactNode {
  const accent = color || "var(--kx-accent)";
  if (style === "crosshair") {
    return (
      <svg
        viewBox="0 0 36 36"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "3.4cqmin",
          height: "3.4cqmin",
          transform: "translate(-50%, -50%)",
          display: "block",
          filter: "drop-shadow(0 0.4cqmin 0.8cqmin rgba(0,0,0,0.45))",
        }}
      >
        <circle
          cx="18"
          cy="18"
          r="11"
          fill="none"
          stroke={color || "var(--kx-ink)"}
          strokeWidth="2"
        />
        <line x1="18" y1="2" x2="18" y2="10" stroke={accent} strokeWidth="2.2" />
        <line x1="18" y1="26" x2="18" y2="34" stroke={accent} strokeWidth="2.2" />
        <line x1="2" y1="18" x2="10" y2="18" stroke={accent} strokeWidth="2.2" />
        <line x1="26" y1="18" x2="34" y2="18" stroke={accent} strokeWidth="2.2" />
        <circle cx="18" cy="18" r="2.6" fill={accent} />
      </svg>
    );
  }
  if (style === "dot") {
    return (
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "2.4cqmin",
          height: "2.4cqmin",
          transform: "translate(-50%, -50%)",
          borderRadius: "999px",
          backgroundColor: accent,
          border: "max(1.5px, 0.25cqmin) solid #FFFFFF",
          boxShadow:
            "0 0 1.4cqmin var(--kx-bloom, var(--kx-highlight)), 0 0.4cqmin 1cqmin rgba(0,0,0,0.35)",
        }}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 28 32"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: "3.2cqmin",
        height: "3.6cqmin",
        // Tip vertex is at (3, 2) inside 28x32 viewBox -> shift (-3/28, -2/32)
        transform: "translate(-10.714%, -6.25%)",
        display: "block",
        filter: "drop-shadow(0 0.45cqmin 0.9cqmin rgba(0,0,0,0.42))",
      }}
    >
      <path
        d="M3 2 L24 14.5 L14.5 17.2 L10.2 27.5 Z"
        fill={color || "#FFFFFF"}
        stroke={color ? "#FFFFFF" : "rgba(0,0,0,0.86)"}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Auto-flips cursor name tags and tooltips to the left side when near the right
 * edge of a 9:16 portrait frame so pills never clip off-canvas.
 */
export function shouldFlipCursorTagLeft(xPct: number, aspect?: string): boolean {
  return aspect === "9:16" && xPct > 78;
}

/**
 * Persistent Figma-style multiplayer cursor name pill attached near the cursor tip.
 */
export function renderCursorNameTag(
  name: string,
  color?: string,
  offsetTop = "2.6cqmin",
  flipLeft = false
): React.ReactNode {
  const bg = color || "var(--kx-accent)";
  return (
    <div
      data-cursor-name-tag="true"
      data-flipped={flipLeft ? "true" : undefined}
      style={{
        position: "absolute",
        ...(flipLeft ? { right: "1.9cqmin" } : { left: "1.9cqmin" }),
        top: offsetTop,
        whiteSpace: "nowrap",
        padding: "0.3cqmin 0.9cqmin",
        borderRadius: "999px",
        backgroundColor: bg,
        color: color ? "#FFFFFF" : "var(--kx-accent-ink)",
        border: "1.5px solid rgba(255,255,255,0.88)",
        boxShadow: "0 0.4cqmin 1cqmin rgba(0,0,0,0.35)",
        fontFamily: "var(--kx-font-body)",
        fontSize: "max(13px, 1.55cqmin)",
        fontWeight: 700,
        lineHeight: 1.15,
        letterSpacing: "0.01em",
      }}
    >
      {name}
    </div>
  );
}

export const CursorClickView: React.FC<{ node: CursorClickNode }> = ({
  node,
}) => {
  const { localT, parentDelay, sceneId, aspect } = useSceneTime();
  const boundsRegistry = useTargetBoundsRegistry();
  const rootRef = useRef<HTMLDivElement>(null);
  const [measuredEnd, setMeasuredEnd] = useState<StagePointPct | null>(null);
  const [targetHandlesLabel, setTargetHandlesLabel] = useState(false);
  const [targetIsCopyControl, setTargetIsCopyControl] = useState(false);

  const measureTarget = () => {
    if (!node.target || typeof document === "undefined") {
      setMeasuredEnd((prev) => (prev === null ? prev : null));
      setTargetHandlesLabel((prev) => (prev ? false : prev));
      setTargetIsCopyControl((prev) => (prev ? false : prev));
      return;
    }
    const rootEl = rootRef.current;
    if (!rootEl) return;
    const stageEl = rootEl.closest("[data-kintax-stage]") as HTMLElement | null;
    const sceneEl = rootEl.closest("[data-scene-id]") as HTMLElement | null;
    if (!stageEl || !sceneEl) return;

    const targetEl = resolveTarget(sceneEl, node.target);
    if (!targetEl) {
      setMeasuredEnd((prev) => (prev === null ? prev : null));
      setTargetHandlesLabel((prev) => (prev ? false : prev));
      return;
    }

    const isCopyControl = Boolean(
      node.target.endsWith(":copy") ||
        targetEl.matches('[data-component="CommandPill"], [data-command-copy-button="true"]') ||
        targetEl.closest('[data-component="CommandPill"]') ||
        targetEl.querySelector('[data-component="CommandPill"], [data-command-copy-button="true"]')
    );
    setTargetIsCopyControl((prev) => (prev === isCopyControl ? prev : isCopyControl));

    const trimmedLabel = node.label?.trim().toLowerCase() ?? "";
    const commandPillCopied = Boolean(
      targetEl.matches('[data-component="CommandPill"][data-copied="true"]') ||
        targetEl.querySelector('[data-component="CommandPill"][data-copied="true"]') ||
        targetEl.closest('[data-component="CommandPill"][data-copied="true"]')
    );
    const badgeClicked = Boolean(
      targetEl.matches('[data-component="Badge"][data-clicked="true"]') ||
        targetEl.querySelector('[data-component="Badge"][data-clicked="true"]') ||
        (commandPillCopied && (!trimmedLabel || trimmedLabel === "copied!"))
    );
    setTargetHandlesLabel((prev) => (prev === badgeClicked ? prev : badgeClicked));

    // If CursorClick targets a CommandPill statementId (no explicit :part), auto-target its inner copy button
    const rectEl = resolveTarget(sceneEl, node.target, { preferCopyButton: true }) ?? targetEl;

    const next = computeTargetAnchorPct(
      rectEl.getBoundingClientRect(),
      stageEl.getBoundingClientRect(),
      0.5,
      0.5
    );
    setMeasuredEnd((prev) =>
      prev &&
      Math.abs(prev.x - next.x) < 0.01 &&
      Math.abs(prev.y - next.y) < 0.01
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

  const state = computeCursorClickState(
    node,
    localT,
    parentDelay,
    node.target ? (measuredEnd ?? undefined) : undefined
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
        data-component="CursorClick"
        data-cursor-target={node.target ?? undefined}
        data-cursor-name={node.name ?? undefined}
        data-audit-ignore="true"
        style={wrapStyle}
      />
    );
  }

  return (
    <div
      ref={rootRef}
      data-component="CursorClick"
      data-cursor-target={node.target ?? undefined}
      data-cursor-style={node.style}
      data-cursor-name={node.name ?? undefined}
      data-clicked={state.clicked ? "true" : "false"}
      data-audit-ignore="true"
      style={wrapStyle}
    >
      {/* 0x0 Hotspot Anchor: exact (left, top) coordinate IS the cursor tip pixel */}
      <div
        data-cursor-hotspot="true"
        data-x-pct={state.xPct}
        data-y-pct={state.yPct}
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
        {/* Dual Concentric Click Ripples centered directly on hotspot (0, 0) */}
        {state.clicked && (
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
            {state.ripple1Opacity > 0.01 && (
              <circle
                cx="30"
                cy="30"
                r={12 * state.ripple1Scale}
                fill="none"
                stroke={rippleColor}
                strokeWidth="2.2"
                strokeOpacity={state.ripple1Opacity}
              />
            )}
            {state.ripple2Opacity > 0.01 && (
              <circle
                cx="30"
                cy="30"
                r={12 * state.ripple2Scale}
                fill="none"
                stroke={rippleColor}
                strokeWidth="1.4"
                strokeOpacity={state.ripple2Opacity}
              />
            )}
          </svg>
        )}

        {/* Cursor Glyph positioned so its exact tip/center sits on (0, 0) */}
        {renderCursorGlyph(node.style, node.color)}

        {/* Persistent Figma-style multiplayer name tag */}
        {node.name && renderCursorNameTag(node.name, node.color, "2.5cqmin", flipTagLeft)}

        {/* Tooltip Label Badge: strictly invisible before clickAt or if target Badge/CommandPill handles it */}
        {state.labelVisible &&
          !shouldSuppressCursorLabel({
            label: node.label,
            target: node.target,
            targetHandlesLabel,
            targetIsCopyControl,
          }) && (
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

