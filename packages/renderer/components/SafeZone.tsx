import React from "react";
import type { CSSProperties } from "react";
import type { SafeZoneNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";

const MAX_WIDTH_MAP: Record<SafeZoneNode["maxWidth"], string> = {
  sm: "min(52cqw, 100%)",
  md: "min(68cqw, 100%)",
  lg: "min(84cqw, 100%)",
  full: "100%",
};

export const SafeZoneView: React.FC<{ node: SafeZoneNode }> = ({ node }) => {
  const {
    sceneId,
    sceneStartTime,
    sceneDuration,
    hasSubtitles,
    scenePadding,
    localT,
    parentDelay,
    inGrid,
  } = useSceneTime();

  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const justifyContent =
    node.justify === "start"
      ? "flex-start"
      : node.justify === "end"
        ? "flex-end"
        : node.justify === "space-between"
          ? "space-between"
          : "center";

  const alignItems =
    node.align === "start"
      ? "flex-start"
      : node.align === "end"
        ? "flex-end"
        : node.align === "stretch"
          ? "stretch"
          : "center";

  // When Scene uses padding="none", SafeZone enforces exact 6% outer safe area and 14% bottom caption reserve.
  // When Scene already applies padding, avoid double-padding.
  const applyOuterSafePadding = scenePadding === "none" || scenePadding === undefined;
  const paddingStyle: CSSProperties = applyOuterSafePadding
    ? {
        paddingTop: "6cqh",
        paddingLeft: "6cqw",
        paddingRight: "6cqw",
        paddingBottom: hasSubtitles ? "14cqh" : "6cqh",
      }
    : {};

  const style: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    justifyContent,
    alignItems,
    gap: `var(--kx-gap-${node.gap})`,
    width: MAX_WIDTH_MAP[node.maxWidth] ?? "100%",
    height: "100%",
    flex: 1,
    margin: "0 auto",
    boxSizing: "border-box",
    ...paddingStyle,
    ...enterCss,
  };

  return (
    <div
      data-component="SafeZone"
      data-justify={node.justify}
      data-align={node.align}
      style={style}
    >
      <SceneContext.Provider
        value={{
          sceneId,
          sceneStartTime,
          sceneDuration,
          hasSubtitles,
          scenePadding,
          parentDelay: effectiveDelay,
        }}
      >
        <ComponentListRenderer nodes={node.children} />
      </SceneContext.Provider>
    </div>
  );
};
