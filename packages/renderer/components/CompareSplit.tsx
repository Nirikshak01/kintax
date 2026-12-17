import React from "react";
import type { CSSProperties } from "react";
import type { CompareSplitNode } from "../../lang/types";
import {
  clamp,
  easeInOutQuint,
  enterStyleToCss,
  getEnterStyle,
  lerp,
} from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";

export function computeCompareSplitRatio(
  sweepFrom: number,
  sweepTo: number,
  localT: number,
  delay: number,
  duration: number
): number {
  const safeFrom = clamp(sweepFrom, 0.04, 0.96);
  const safeTo = clamp(sweepTo, 0.04, 0.96);
  const sweepDur = Math.max(0.25, duration * 1.6);
  const p = easeInOutQuint(clamp((localT - delay) / sweepDur, 0, 1));
  return Number(clamp(lerp(safeFrom, safeTo, p), 0.04, 0.96).toFixed(4));
}

export const CompareSplitView: React.FC<{ node: CompareSplitNode }> = ({
  node,
}) => {
  const sceneCtx = useSceneTime();
  const effectiveDelay = sceneCtx.parentDelay + (sceneCtx.inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      sceneCtx.inGrid ? "none" : node.enter,
      sceneCtx.localT,
      effectiveDelay,
      node.duration
    )
  );

  const isPortrait = sceneCtx.aspect === "9:16";
  const ratio = computeCompareSplitRatio(
    node.sweepFrom,
    node.sweepTo,
    sceneCtx.localT,
    effectiveDelay,
    node.duration
  );
  const splitPct = (ratio * 100).toFixed(2);
  const clipRightPct = ((1 - ratio) * 100).toFixed(2);

  const frameStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    maxWidth: isPortrait ? "min(80cqw, 100%)" : "min(78cqw, 100%)",
    margin: "0 auto",
    minHeight: isPortrait ? "34cqh" : "46cqh",
    borderRadius: "var(--kx-radius-card)",
    border: "1px solid var(--kx-surface-border)",
    boxShadow: "var(--kx-shadow-elevated)",
    backgroundColor: "var(--kx-bg-elevated)",
    overflow: "hidden",
    ...enterCss,
  };

  const paneStyle: CSSProperties = {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "var(--kx-pad-md)",
    gap: "var(--kx-gap-sm)",
  };

  const pillBase: CSSProperties = {
    position: "absolute",
    top: "1.6cqmin",
    zIndex: 4,
    padding: "0.45cqmin 1.1cqmin",
    borderRadius: "var(--kx-radius-pill)",
    fontFamily: "var(--kx-font-mono)",
    fontSize: "var(--kx-text-caption)",
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    pointerEvents: "none",
  };

  return (
    <SceneContext.Provider
      value={{
        sceneId: sceneCtx.sceneId,
        sceneStartTime: sceneCtx.sceneStartTime,
        sceneDuration: sceneCtx.sceneDuration,
        hasSubtitles: sceneCtx.hasSubtitles,
        parentDelay: effectiveDelay,
      }}
    >
      <div
        data-component="CompareSplit"
        data-split-ratio={ratio}
        style={frameStyle}
      >
        {/* Right ("After") Pane Underneath */}
        <div
          data-compare-pane="right"
          style={{
            ...paneStyle,
            backgroundColor: "var(--kx-bg-elevated)",
          }}
        >
          <ComponentListRenderer nodes={node.right} />
        </div>

        {node.rightLabel && (
          <div
            style={{
              ...pillBase,
              right: "1.6cqmin",
              backgroundColor: "var(--kx-accent)",
              color: "var(--kx-accent-ink)",
            }}
          >
            {node.rightLabel}
          </div>
        )}

        {/* Left ("Before") Pane Clipped Dynamically */}
        <div
          data-compare-pane="left"
          style={{
            ...paneStyle,
            backgroundColor: "var(--kx-bg)",
            clipPath: `inset(0 ${clipRightPct}% 0 0)`,
            zIndex: 2,
          }}
        >
          <ComponentListRenderer nodes={node.left} />
        </div>

        {node.leftLabel && (
          <div
            style={{
              ...pillBase,
              left: "1.6cqmin",
              backgroundColor: "var(--kx-bg)",
              color: "var(--kx-ink)",
              border: "1px solid var(--kx-surface-border)",
              zIndex: 3,
            }}
          >
            {node.leftLabel}
          </div>
        )}

        {/* Vertical Sweep Handle Bar */}
        <div
          data-audit-ignore="true"
          aria-hidden="true"
          style={{
            position: "absolute",
            left: `${splitPct}%`,
            top: 0,
            bottom: 0,
            width: "max(2px, 0.25cqmin)",
            backgroundColor: "var(--kx-accent)",
            boxShadow: "0 0 1.2cqmin var(--kx-accent)",
            transform: "translateX(-50%)",
            zIndex: 5,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: "3.6cqmin",
              height: "3.6cqmin",
              borderRadius: "999px",
              backgroundColor: "var(--kx-bg-elevated)",
              border: "max(1.5px, 0.22cqmin) solid var(--kx-accent)",
              boxShadow: "var(--kx-shadow-elevated)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg viewBox="0 0 20 20" style={{ width: "2cqmin", height: "2cqmin" }}>
              <path
                d="M7 6L3 10L7 14M13 6L17 10L13 14"
                fill="none"
                stroke="var(--kx-ink)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </SceneContext.Provider>
  );
};
