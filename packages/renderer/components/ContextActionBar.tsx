import React from "react";
import type { ContextActionBarNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { resolveIconComponent } from "./Icon";
import { useSceneTime } from "./context";

export const ContextActionBarView: React.FC<{ node: ContextActionBarNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const glowScale = themeTokens.glow ?? 1;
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
        borderRadius: "var(--kx-radius-card)",
        backgroundColor: "var(--kx-surface)",
        border: "1px solid var(--kx-surface-border)",
        boxShadow: "var(--kx-shadow-elevated)",
        backdropFilter: "blur(20px) saturate(140%)",
        WebkitBackdropFilter: "blur(20px) saturate(140%)",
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
        const accent = action.accent ?? "var(--kx-accent)";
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
              borderRadius: "calc(var(--kx-radius-card) * 0.72)",
              backgroundColor: isHovered
                ? `color-mix(in srgb, ${accent} 14%, transparent)`
                : "color-mix(in srgb, var(--kx-ink) 5%, transparent)",
              border: isHovered
                ? `1px solid color-mix(in srgb, ${accent} 42%, transparent)`
                : "1px solid var(--kx-surface-border)",
              boxShadow:
                isHovered && glowScale > 0
                  ? `0 8px 22px color-mix(in srgb, ${accent} ${Math.round(18 * glowScale)}%, transparent)`
                  : "none",
              color: isHovered ? "var(--kx-ink)" : "var(--kx-muted)",
              transform: `scale(${pressScale})`,
            }}
          >
            {IconComp && (
              <IconComp
                size={20}
                strokeWidth={2}
                color={isHovered ? accent : "var(--kx-ink)"}
              />
            )}
            <span
              style={{
                fontFamily: "var(--kx-font-body)",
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
