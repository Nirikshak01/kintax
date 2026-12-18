import React, { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { SelectionBoxNode, SpacingToken } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, spring } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";

const PADDING_MAP: Record<SpacingToken, string> = {
  none: "0px",
  xs: "0.9cqmin",
  sm: "1.6cqmin",
  md: "2.4cqmin",
  lg: "3.4cqmin",
  xl: "4.6cqmin",
};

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
  const [measuredDims, setMeasuredDims] = useState<string | null>(null);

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

  useLayoutEffect(() => {
    if (!node.showDimensions || node.dimensions || typeof document === "undefined") {
      return;
    }
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const stageEl = el.closest("[data-kintax-stage]") as HTMLElement | null;
      const stageRect = stageEl?.getBoundingClientRect();
      const scaleX =
        stageRect && stageRect.width > 0 && stageLogicalW > 0
          ? stageLogicalW / stageRect.width
          : 1;
      const scaleY =
        stageRect && stageRect.height > 0 && stageLogicalH > 0
          ? stageLogicalH / stageRect.height
          : 1;
      const logicalW = Math.round(r.width * scaleX);
      const logicalH = Math.round(r.height * scaleY);
      const next = `${logicalW} × ${logicalH}`;
      setMeasuredDims((prev) => (prev === next ? prev : next));
    }
  }, [node.showDimensions, node.dimensions, node.children, aspect, stageLogicalW, stageLogicalH, localT]);

  const accentColor = node.color ?? "var(--kx-accent)";
  const dimText = node.dimensions ?? (node.showDimensions ? measuredDims : undefined);
  const borderVisible = localT >= effectiveDelay;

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
    ...enterCss,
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
      style={boxStyle}
    >
      {/* Bounding Border & Handles */}
      <div
        aria-hidden="true"
        data-selection-frame="true"
        style={{
          position: "absolute",
          inset: 0,
          border: `max(1.5px, 0.22cqmin) solid ${accentColor}`,
          borderRadius: "0.35cqmin",
          backgroundColor: "transparent",
          pointerEvents: "none",
          opacity: borderVisible ? clamp(springP, 0, 1) : 0,
          transform: `scale(${clamp(0.96 + 0.04 * springP, 0.96, 1.02).toFixed(4)})`,
          zIndex: 2,
        }}
      >
        {node.handles &&
          cornerPositions.map((c) => (
            <span
              key={c.key}
              data-selection-handle={c.key}
              style={{
                position: "absolute",
                width: handleSize,
                height: handleSize,
                backgroundColor: "#FFFFFF",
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
              color: "#FFFFFF",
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
              color: "#FFFFFF",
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
