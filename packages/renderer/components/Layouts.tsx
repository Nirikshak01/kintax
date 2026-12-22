import React from "react";
import type { CSSProperties } from "react";
import { computeGridItemTiming } from "../../lang/targets";
import type {
  BentoGridNode,
  CenterStackNode,
  ComponentNode,
  PosterGridNode,
  SplitNode,
} from "../../lang/types";
import { enterStyleToCss, getEnterStyle, resolveMotionPreset } from "../core/physics";
import { ComponentListRenderer, ComponentNodeRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";
import { getSurfaceStyle } from "./surface";
import { partId } from "./targets";

function containsSelectionBox(node: ComponentNode): boolean {
  if (node.kind === "SelectionBox") return true;
  if ("children" in node && Array.isArray(node.children)) {
    return node.children.some((child) => containsSelectionBox(child));
  }
  return false;
}

function getSplitColumns(ratio: SplitNode["ratio"]): string {
  switch (ratio) {
    case "60-40":
      return "minmax(0, 1.5fr) minmax(0, 1fr)";
    case "40-60":
      return "minmax(0, 1fr) minmax(0, 1.5fr)";
    case "70-30":
      return "minmax(0, 2.33fr) minmax(0, 1fr)";
    case "30-70":
      return "minmax(0, 1fr) minmax(0, 2.33fr)";
    case "50-50":
    default:
      return "minmax(0, 1fr) minmax(0, 1fr)";
  }
}

export function computeGridCardTiming(
  index: number,
  total: number,
  requestedStagger: number,
  effectiveDelay: number,
  maxTotalWindow = 0.7
): { cardDelay: number; cardDuration: number } {
  const { cardDelay, cardDuration } = computeGridItemTiming(
    effectiveDelay,
    index,
    requestedStagger,
    total,
    maxTotalWindow
  );
  return { cardDelay, cardDuration };
}

export const CenterStackView: React.FC<{ node: CenterStackNode }> = ({
  node,
}) => {
  const sceneCtx = useSceneTime();
  const effectiveDelay = sceneCtx.parentDelay + (sceneCtx.inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      sceneCtx.inGrid ? "none" : node.enter,
      sceneCtx.localT,
      effectiveDelay,
      Math.min(node.duration, 0.45),
      120,
      sceneCtx.motionPreset
    )
  );

  const maxWidthMap: Record<CenterStackNode["maxWidth"], string> = {
    sm: "min(60cqw, 100%)",
    md: "min(70cqw, 100%)",
    lg: "min(80cqw, 100%)",
    full: "100%",
  };

  const alignItemsMap: Record<CenterStackNode["align"], string> = {
    start: "flex-start",
    center: "center",
    end: "flex-end",
  };

  const style: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: alignItemsMap[node.align],
    justifyContent: "center",
    gap: `var(--kx-gap-${node.gap})`,
    width: "100%",
    maxWidth: maxWidthMap[node.maxWidth],
    minWidth: 0,
    minHeight: 0,
    margin: "0 auto",
    textAlign:
      node.align === "start" ? "left" : node.align === "end" ? "right" : "center",
    ...enterCss,
  };

  return (
    <SceneContext.Provider
      value={{
        sceneId: sceneCtx.sceneId,
        sceneStartTime: sceneCtx.sceneStartTime,
        sceneDuration: sceneCtx.sceneDuration,
        hasSubtitles: sceneCtx.hasSubtitles,
        scenePadding: sceneCtx.scenePadding,
        parentDelay: effectiveDelay,
        inGrid: false,
        inSplit: sceneCtx.inSplit,
        motionPreset: sceneCtx.motionPreset,
      }}
    >
      <div data-component="CenterStack" style={style}>
        <ComponentListRenderer nodes={node.children} />
      </div>
    </SceneContext.Provider>
  );
};

export const SplitView: React.FC<{ node: SplitNode }> = ({ node }) => {
  const sceneCtx = useSceneTime();
  const effectiveDelay = sceneCtx.parentDelay + (sceneCtx.inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      sceneCtx.inGrid ? "none" : node.enter,
      sceneCtx.localT,
      effectiveDelay,
      Math.min(node.duration, 0.45),
      120,
      sceneCtx.motionPreset
    )
  );

  const isPortraitAspect = sceneCtx.aspect === "9:16";
  const isVertical =
    node.direction === "vertical" ||
    (node.direction === "auto" && isPortraitAspect);

  const alignMap: Record<SplitNode["align"], string> = {
    start: "start",
    center: "center",
    end: "end",
    stretch: "stretch",
  };

  const gapVar = `var(--kx-gap-${node.gap})`;

  const gridStyle: CSSProperties = isVertical
    ? {
        display: "grid",
        width: "100%",
        maxWidth: "min(80cqw, 100%)",
        maxHeight: "100%",
        margin: "0 auto",
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "minmax(0, auto) minmax(0, auto)",
        alignContent: "center",
        alignItems: alignMap[node.align],
        gap: gapVar,
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        ...enterCss,
      }
    : ({
        "--kx-split-cols": getSplitColumns(node.ratio),
        "--kx-split-align": alignMap[node.align],
        "--kx-split-gap": gapVar,
        width: "100%",
        maxWidth: "min(80cqw, 100%)",
        maxHeight: "100%",
        margin: "0 auto",
        minWidth: 0,
        minHeight: 0,
        ...enterCss,
      } as CSSProperties);

  const slotStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: `var(--kx-gap-${node.gap})`,
    minWidth: 0,
    minHeight: 0,
    maxHeight: isVertical ? "43cqh" : "100%",
    overflow: "hidden",
    justifyContent: "center",
  };

  const leftItems =
    isVertical && node.reverseOnPortrait ? node.right : node.left;
  const rightItems =
    isVertical && node.reverseOnPortrait ? node.left : node.right;

  return (
    <SceneContext.Provider
      value={{
        sceneId: sceneCtx.sceneId,
        sceneStartTime: sceneCtx.sceneStartTime,
        sceneDuration: sceneCtx.sceneDuration,
        hasSubtitles: sceneCtx.hasSubtitles,
        scenePadding: sceneCtx.scenePadding,
        parentDelay: effectiveDelay,
        inGrid: false,
        inSplit: true,
        motionPreset: sceneCtx.motionPreset,
      }}
    >
      <div
        data-component="Split"
        className={node.direction === "auto" ? "kx-split-auto" : undefined}
        data-reverse-portrait={node.reverseOnPortrait ? "true" : "false"}
        style={gridStyle}
      >
        <div data-split-pane="left" style={slotStyle}>
          <ComponentListRenderer nodes={leftItems} />
        </div>
        <div data-split-pane="right" style={slotStyle}>
          <ComponentListRenderer nodes={rightItems} />
        </div>
      </div>
    </SceneContext.Provider>
  );
};

export const BentoGridView: React.FC<{ node: BentoGridNode }> = ({ node }) => {
  const sceneCtx = useSceneTime();
  const effectiveDelay = sceneCtx.parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(
      node.enter === "none" ? "none" : "fade-blur",
      sceneCtx.localT,
      effectiveDelay,
      Math.min(node.duration, 0.35),
      120,
      sceneCtx.motionPreset
    )
  );
  const mCfg = resolveMotionPreset(sceneCtx.motionPreset);

  const isPortrait = sceneCtx.aspect === "9:16";
  const effectiveCols = isPortrait ? Math.min(node.columns, 2) : node.columns;

  const gridStyle: CSSProperties = {
    "--kx-cols": String(node.columns),
    display: "grid",
    width: "100%",
    maxWidth: "80cqw",
    margin: "0 auto",
    gridTemplateColumns: `repeat(${effectiveCols}, minmax(0, 1fr))`,
    gap: `var(--kx-gap-${node.gap})`,
    minHeight: 0,
    minWidth: 0,
    ...enterCss,
  } as CSSProperties;

  return (
    <div
      data-component="BentoGrid"
      className="kx-grid-auto"
      style={gridStyle}
    >
      {node.children.map((child, idx) => {
        const { cardDelay, cardDuration } = computeGridCardTiming(
          idx,
          node.children.length,
          node.stagger * (mCfg?.staggerScale ?? 1),
          effectiveDelay,
          0.7 * (mCfg?.staggerScale ?? 1)
        );
        const cardEnter = enterStyleToCss(
          getEnterStyle("spring-up", sceneCtx.localT, cardDelay, cardDuration, 120, sceneCtx.motionPreset)
        );
        const selfFramed =
          child.kind === "MediaCutout" ||
          child.kind === "DeviceFrame" ||
          child.kind === "CodeBlock" ||
          child.kind === "Chart" ||
          child.kind === "TimelineUI" ||
          child.kind === "ChatBubble" ||
          child.kind === "CompareSplit" ||
          child.kind === "AudioWave";

        const hasSelectionBox = containsSelectionBox(child);
        return (
          <SceneContext.Provider
            key={child.id}
            value={{
              sceneId: sceneCtx.sceneId,
              sceneStartTime: sceneCtx.sceneStartTime,
              sceneDuration: sceneCtx.sceneDuration,
              hasSubtitles: sceneCtx.hasSubtitles,
              parentDelay: cardDelay,
              inGrid: true,
              motionPreset: sceneCtx.motionPreset,
            }}
          >
            <div
              data-grid-card={idx}
              data-kintax-id={partId(node.id, `card-${idx}`)}
              data-surface={node.surface ?? "solid"}
              style={{
                minHeight: 0,
                minWidth: 0,
                overflow: hasSelectionBox ? "visible" : "hidden",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: selfFramed ? "transparent" : "var(--kx-surface)",
                border: selfFramed
                  ? "none"
                  : "1px solid var(--kx-surface-border)",
                borderRadius: "var(--kx-radius-card)",
                padding: selfFramed ? 0 : "var(--kx-pad-sm)",
                boxShadow: selfFramed ? "none" : "var(--kx-shadow-card)",
                ...(selfFramed
                  ? {}
                  : getSurfaceStyle(node.surface, sceneCtx.themeTokens.isDark)),
                ...cardEnter,
              }}
            >
              <ComponentNodeRenderer node={child} />
            </div>
          </SceneContext.Provider>
        );
      })}
    </div>
  );
};

export const PosterGridView: React.FC<{ node: PosterGridNode }> = ({
  node,
}) => {
  const sceneCtx = useSceneTime();
  const effectiveDelay = sceneCtx.parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(
      node.enter === "none" ? "none" : "fade-blur",
      sceneCtx.localT,
      effectiveDelay,
      Math.min(node.duration, 0.35),
      120,
      sceneCtx.motionPreset
    )
  );
  const mCfg = resolveMotionPreset(sceneCtx.motionPreset);

  const isPortrait = sceneCtx.aspect === "9:16";
  const effectiveCols = isPortrait ? Math.min(node.columns, 2) : node.columns;

  const gridStyle: CSSProperties = {
    "--kx-cols": String(node.columns),
    display: "grid",
    width: "100%",
    maxWidth: "80cqw",
    margin: "0 auto",
    gridTemplateColumns: `repeat(${effectiveCols}, minmax(0, 1fr))`,
    gap: `var(--kx-gap-${node.gap})`,
    minHeight: 0,
    minWidth: 0,
    ...enterCss,
  } as CSSProperties;

  return (
    <div
      data-component="PosterGrid"
      className="kx-grid-auto"
      style={gridStyle}
    >
      {node.children.map((child, idx) => {
        const { cardDelay: panelDelay, cardDuration: panelDuration } =
          computeGridCardTiming(
            idx,
            node.children.length,
            node.stagger * (mCfg?.staggerScale ?? 1),
            effectiveDelay,
            0.7 * (mCfg?.staggerScale ?? 1)
          );
        const panelEnter = enterStyleToCss(
          getEnterStyle("spring-scale", sceneCtx.localT, panelDelay, panelDuration, 120, sceneCtx.motionPreset)
        );
        const tiltDeg =
          node.tilt !== 0 ? (idx % 2 === 0 ? -node.tilt : node.tilt) : 0;

        return (
          <SceneContext.Provider
            key={child.id}
            value={{
              sceneId: sceneCtx.sceneId,
              sceneStartTime: sceneCtx.sceneStartTime,
              sceneDuration: sceneCtx.sceneDuration,
              hasSubtitles: sceneCtx.hasSubtitles,
              parentDelay: panelDelay,
              inGrid: true,
              motionPreset: sceneCtx.motionPreset,
            }}
          >
            <div
              data-grid-card={idx}
              style={{
                minHeight: 0,
                minWidth: 0,
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                background: "var(--kx-bg-elevated)",
                border: "max(1.5px, 0.18cqmin) solid var(--kx-surface-border)",
                borderRadius: "var(--kx-radius-card)",
                padding: "var(--kx-gap-sm)",
                boxShadow: "var(--kx-shadow-elevated)",
                transform:
                  tiltDeg !== 0
                    ? `${panelEnter.transform === "none" ? "" : panelEnter.transform} rotate(${tiltDeg}deg)`.trim()
                    : panelEnter.transform,
                opacity: panelEnter.opacity,
                filter: panelEnter.filter,
                clipPath: panelEnter.clipPath,
              }}
            >
              <ComponentNodeRenderer node={child} />
            </div>
          </SceneContext.Provider>
        );
      })}
    </div>
  );
};
