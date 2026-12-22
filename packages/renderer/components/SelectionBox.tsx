import React, { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { SelectionBoxNode, SpacingToken } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, lerp, spring } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";
import { partId } from "./targets";

const PADDING_MAP: Record<SpacingToken, string> = {
  none: "0px",
  xs: "0.9cqmin",
  sm: "1.6cqmin",
  md: "2.4cqmin",
  lg: "3.4cqmin",
  xl: "4.6cqmin",
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Pure deterministic helper returning the SelectionBox resize scale multiplier at `localT`.
 */
export function computeSelectionBoxResizeScale(
  node: Pick<SelectionBoxNode, "resize">,
  localT: number,
  parentDelay = 0
): number {
  if (!node.resize) return 1;
  const from = node.resize.from ?? 1.0;
  const to = node.resize.to;
  const startAt = parentDelay + node.resize.startAt;
  const duration = Math.max(0.05, node.resize.duration ?? 0.6);
  if (localT <= startAt) return Number(from.toFixed(4));
  if (localT >= startAt + duration) return Number(to.toFixed(4));
  const p = clamp((localT - startAt) / duration, 0, 1);
  return Number(lerp(from, to, easeInOutCubic(p)).toFixed(4));
}

/**
 * Pure deterministic helper computing SelectionBox chrome opacity (border, handles, label, W × H pill).
 * Smoothly fades to 0 over 0.25s starting at `hideChromeAt`.
 */
export function computeSelectionBoxChromeOpacity(
  node: Pick<SelectionBoxNode, "hideChromeAt">,
  localT: number,
  effectiveDelay: number,
  parentDelay = 0
): number {
  if (localT < effectiveDelay) return 0;
  const enterP = clamp(spring(localT - effectiveDelay, { preset: "snappy" }), 0, 1);
  if (node.hideChromeAt === undefined) {
    return Number(enterP.toFixed(4));
  }
  const fadeStart = parentDelay + node.hideChromeAt;
  if (localT <= fadeStart) {
    return Number(enterP.toFixed(4));
  }
  const fade = 1 - clamp((localT - fadeStart) / 0.25, 0, 1);
  return Number((enterP * fade).toFixed(4));
}

export const SelectionBoxView: React.FC<{ node: SelectionBoxNode }> = ({
  node,
}) => {
  const {
    sceneId,
    sceneStartTime,
    sceneDuration,
    hasSubtitles,
    scenePadding,
    localT,
    parentDelay,
    inGrid,
    inSplit,
    width: stageLogicalW,
    height: stageLogicalH,
    aspect,
  } = useSceneTime();

  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const boxRef = useRef<HTMLDivElement>(null);
  const [baseLogicalDims, setBaseLogicalDims] = useState<{
    w: number;
    h: number;
  } | null>(null);

  const springP = clamp(
    spring(localT - effectiveDelay, { preset: "snappy" }),
    0,
    1.08
  );
  const handleP = clamp(
    spring(localT - (effectiveDelay + 0.08), { preset: "bouncy" }),
    0,
    1.15
  );
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );
  const resizeScale = computeSelectionBoxResizeScale(node, localT, parentDelay);
  const chromeOpacity = computeSelectionBoxChromeOpacity(
    node,
    localT,
    effectiveDelay,
    parentDelay
  );

  // Measure unscaled logical layout dimensions once per structural/aspect change (never on localT!)
  useLayoutEffect(() => {
    if (!node.showDimensions || node.dimensions || typeof document === "undefined") {
      return;
    }
    const el = boxRef.current;
    if (!el) return;
    const rawW = el.offsetWidth;
    const rawH = el.offsetHeight;
    if (rawW > 0 && rawH > 0) {
      const stageEl = el.closest("[data-kintax-stage]") as HTMLElement | null;
      const stageW = stageEl?.offsetWidth ?? 0;
      const stageH = stageEl?.offsetHeight ?? 0;
      const scaleX =
        stageW > 0 && stageLogicalW > 0 ? stageLogicalW / stageW : 1;
      const scaleY =
        stageH > 0 && stageLogicalH > 0 ? stageLogicalH / stageH : 1;
      const w = Math.round(rawW * scaleX);
      const h = Math.round(rawH * scaleY);
      setBaseLogicalDims((prev) =>
        prev && prev.w === w && prev.h === h ? prev : { w, h }
      );
    }
  }, [node.showDimensions, node.dimensions, node.children, aspect, stageLogicalW, stageLogicalH]);

  const accentColor = node.color ?? "var(--kx-accent)";
  const computedDimsText =
    baseLogicalDims !== null
      ? `${Math.round(baseLogicalDims.w * resizeScale)} × ${Math.round(baseLogicalDims.h * resizeScale)}`
      : undefined;
  const dimText = node.dimensions ?? (node.showDimensions ? computedDimsText : undefined);

  const combinedTransform = [
    enterCss.transform && enterCss.transform !== "none" ? enterCss.transform : "",
    resizeScale !== 1 ? `scale(${resizeScale.toFixed(4)})` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const boxStyle: CSSProperties = {
    position: "relative",
    display: "inline-flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: PADDING_MAP[node.padding] ?? PADDING_MAP.sm,
    width: "fit-content",
    maxWidth: "100%",
    marginTop: node.label
      ? "clamp(10px, 3.8cqmin, 46px)"
      : node.handles
        ? "clamp(4px, 0.9cqmin, 14px)"
        : "0px",
    marginBottom: dimText
      ? "clamp(12px, 4.4cqmin, 54px)"
      : node.handles
        ? "clamp(4px, 0.9cqmin, 14px)"
        : "0px",
    marginLeft: "auto",
    marginRight: "auto",
    transformOrigin: "center center",
    ...enterCss,
    transform: combinedTransform || "none",
  };

  const handleSize = "clamp(7px, 1.15cqmin, 14px)";
  const cornerPositions: Array<{ key: string; style: CSSProperties }> = [
    { key: "tl", style: { top: 0, left: 0, transform: `translate(-50%, -50%) scale(${handleP})` } },
    { key: "tr", style: { top: 0, right: 0, transform: `translate(50%, -50%) scale(${handleP})` } },
    { key: "bl", style: { bottom: 0, left: 0, transform: `translate(-50%, 50%) scale(${handleP})` } },
    { key: "br", style: { bottom: 0, right: 0, transform: `translate(50%, 50%) scale(${handleP})` } },
  ];

  return (
    <div
      ref={boxRef}
      data-component="SelectionBox"
      data-handles={node.handles ? "true" : "false"}
      data-resize-scale={resizeScale.toFixed(4)}
      style={boxStyle}
    >
      {/* Bounding Border & Handles */}
      <div
        aria-hidden="true"
        data-selection-frame="true"
        data-kintax-id={partId(node.id, "box")}
        data-chrome-opacity={chromeOpacity.toFixed(4)}
        style={{
          position: "absolute",
          inset: 0,
          border: `max(1.5px, 0.22cqmin) solid ${accentColor}`,
          borderRadius: "0.35cqmin",
          backgroundColor: "transparent",
          pointerEvents: "none",
          opacity: chromeOpacity,
          transform: `scale(${clamp(0.96 + 0.04 * springP, 0.96, 1.02).toFixed(4)})`,
          zIndex: 2,
        }}
      >
        {node.handles &&
          cornerPositions.map((c) => (
            <span
              key={c.key}
              data-selection-handle={c.key}
              data-kintax-id={partId(node.id, `handle-${c.key}`)}
              style={{
                position: "absolute",
                width: handleSize,
                height: handleSize,
                backgroundColor: "var(--kx-bg-elevated)",
                border: `max(1.5px, 0.22cqmin) solid ${accentColor}`,
                borderRadius: "0.22cqmin",
                boxShadow: "0 1px 4px rgba(0,0,0,0.22)",
                ...c.style,
              }}
            />
          ))}

        {node.label && (
          <span
            data-selection-label="true"
            style={{
              position: "absolute",
              left: 0,
              top: "-0.5cqmin",
              transform: "translateY(-100%)",
              padding: "0.28cqmin 0.9cqmin",
              borderRadius: "0.5cqmin",
              backgroundColor: accentColor,
              color: node.color ? "#FFFFFF" : "var(--kx-accent-ink)",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "clamp(var(--kx-floor-body, 18px), 2.6cqmin, 34px)",
              fontWeight: 700,
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
            }}
          >
            {node.label}
          </span>
        )}

        {dimText && (
          <span
            data-selection-dimensions="true"
            style={{
              position: "absolute",
              left: "50%",
              bottom: "-0.55cqmin",
              transform: "translate(-50%, 100%)",
              padding: "0.25cqmin 0.85cqmin",
              borderRadius: "0.45cqmin",
              backgroundColor: accentColor,
              color: node.color ? "#FFFFFF" : "var(--kx-accent-ink)",
              fontFamily: "var(--kx-font-mono)",
              fontSize: "clamp(var(--kx-floor-body, 18px), 2.6cqmin, 34px)",
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
            }}
          >
            {dimText}
          </span>
        )}
      </div>

      <div style={{ position: "relative", zIndex: 1 }}>
        <SceneContext.Provider
          value={{
            sceneId,
            sceneStartTime,
            sceneDuration,
            hasSubtitles,
            scenePadding,
            parentDelay: effectiveDelay,
            hideTreeCursor: true,
            inSplit,
          }}
        >
          <ComponentListRenderer nodes={node.children} />
        </SceneContext.Provider>
      </div>
    </div>
  );
};
