import React from "react";
import type { SplitScreenClipNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { ComponentNodeRenderer } from "./ComponentRenderer";
import { useSceneTime } from "./context";

export const SplitScreenClipView: React.FC<{ node: SplitScreenClipNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid, motionPreset } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration, 120, motionPreset)
  );
  const isVertical = node.layout === "top-bottom";
  const ratio = clamp(node.ratio ?? 0.5, 0.25, 0.75);
  const dividerStyle = node.dividerStyle ?? "line";
  const firstChild = node.children[0];
  const secondChild = node.children[1];

  const renderLabel = (label: string | undefined) =>
    label ? (
      <span
        style={{
          position: "absolute",
          top: "10px",
          left: "10px",
          zIndex: 4,
          padding: "3px 9px",
          borderRadius: "6px",
          backgroundColor: "color-mix(in srgb, var(--kx-code-bg) 78%, transparent)",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          color: "var(--kx-code-ink)",
          fontFamily: themeTokens.fonts.mono,
          fontSize: "clamp(9px, 1.15cqmin, 12px)",
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
    ) : null;

  return (
    <div
      data-component="SplitScreenClip"
      data-layout={node.layout}
      style={{
        position: "relative",
        width: "100%",
        height: "clamp(220px, 56cqh, 580px)",
        display: "flex",
        flexDirection: isVertical ? "column" : "row",
        borderRadius: "var(--kx-radius, clamp(12px, 2cqmin, 20px))",
        overflow: "hidden",
        backgroundColor: themeTokens.colors.surface,
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: themeTokens.colors.surfaceBorder,
        ...enterCss,
      }}
    >
      <div
        style={{
          position: "relative",
          flex: `${ratio} 1 0`,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {renderLabel(node.topLabel)}
        {firstChild && <ComponentNodeRenderer node={firstChild} />}
      </div>

      {dividerStyle !== "none" && (
        <div
          aria-hidden="true"
          style={{
            flexShrink: 0,
            width: isVertical ? "100%" : dividerStyle === "glow" ? "3px" : "2px",
            height: isVertical ? (dividerStyle === "glow" ? "3px" : "2px") : "100%",
            backgroundColor:
              dividerStyle === "glow"
                ? themeTokens.colors.accent
                : themeTokens.colors.surfaceBorder,
            boxShadow:
              dividerStyle === "glow" && (themeTokens.glow ?? 1) > 0
                ? `0 0 ${Math.round(18 * (themeTokens.glow ?? 1))}px var(--kx-accent)`
                : undefined,
            zIndex: 5,
          }}
        />
      )}

      <div
        style={{
          position: "relative",
          flex: `${1 - ratio} 1 0`,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {renderLabel(node.bottomLabel)}
        {secondChild && <ComponentNodeRenderer node={secondChild} />}
      </div>
    </div>
  );
};
