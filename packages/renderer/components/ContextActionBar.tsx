import React from "react";
import type { ContextActionBarNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { resolveIconComponent } from "./Icon";
import { useSceneTime } from "./context";

export const ContextActionBarView: React.FC<{ node: ContextActionBarNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const isDark = themeTokens.isDark;
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const hoverAt = node.hoverAt !== undefined ? parentDelay + node.hoverAt : undefined;
  const clickAt = node.clickAt !== undefined ? parentDelay + node.clickAt : undefined;

  return (
    <div
      data-component="ContextActionBar"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "clamp(8px, 1.4cqmin, 16px)",
        padding: "clamp(8px, 1.2cqmin, 14px)",
        borderRadius: "clamp(16px, 2.4cqmin, 28px)",
        backgroundColor: isDark ? "rgba(20, 22, 28, 0.88)" : "rgba(255, 255, 255, 0.88)",
        border: isDark
          ? "1px solid rgba(255, 255, 255, 0.12)"
          : "1px solid rgba(15, 23, 42, 0.08)",
        boxShadow: isDark
          ? "0 20px 48px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255,255,255,0.12)"
          : "0 18px 42px rgba(15, 23, 42, 0.09), inset 0 1px 0 rgba(255,255,255,0.95)",
        backdropFilter: "blur(20px) saturate(150%)",
        WebkitBackdropFilter: "blur(20px) saturate(150%)",
        margin: "0 auto",
        ...enterCss,
      }}
    >
      {node.actions.map((action) => {
        const isTarget = node.hoverId === action.id;
        const isHovered = isTarget && hoverAt !== undefined && localT >= hoverAt;
        const clickElapsed = isTarget && clickAt !== undefined ? localT - clickAt : -1;
        const isClicked = clickElapsed >= 0 && clickElapsed < 0.24;
        const pressScale = isClicked
          ? Number((1 - 0.06 * Math.sin(clamp(clickElapsed / 0.24, 0, 1) * Math.PI)).toFixed(4))
          : isHovered
            ? 1.03
            : 1;
        const accent = action.accent ?? "#2563EB";
        const IconComp = resolveIconComponent(action.icon);

        return (
          <div
            key={action.id}
            data-action-id={action.id}
            data-hovered={isHovered ? "true" : "false"}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "clamp(4px, 0.65cqmin, 8px)",
              minWidth: "clamp(64px, 11cqmin, 128px)",
              padding: "clamp(10px, 1.5cqmin, 18px) clamp(12px, 1.9cqmin, 22px)",
              borderRadius: "clamp(12px, 1.8cqmin, 20px)",
              backgroundColor: isHovered
                ? `${accent}${isDark ? "20" : "14"}`
                : isDark
                  ? "rgba(255, 255, 255, 0.05)"
                  : "rgba(15, 23, 42, 0.035)",
              border: isHovered
                ? `1px solid ${accent}66`
                : isDark
                  ? "1px solid rgba(255, 255, 255, 0.08)"
                  : "1px solid rgba(15, 23, 42, 0.06)",
              boxShadow: isHovered
                ? `0 8px 22px ${accent}24, inset 0 1px 0 rgba(255,255,255,${isDark ? "0.18" : "0.85"})`
                : "none",
              color: isHovered
                ? isDark ? "#FFFFFF" : "#0F172A"
                : isDark ? "#CBD5E1" : "#475569",
              transform: `scale(${pressScale})`,
            }}
          >
            {IconComp && (
              <IconComp
                size={20}
                strokeWidth={2}
                color={isHovered ? accent : isDark ? "#E2E8F0" : "#334155"}
              />
            )}
            <span
              style={{
                fontFamily: "var(--kx-font-sans)",
                fontWeight: 600,
                fontSize: "max(11px, 1.45cqmin)",
                whiteSpace: "nowrap",
              }}
            >
              {action.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};
