import React from "react";
import type { WatermarkBadgeNode } from "../../lang/types";
import { clamp } from "../core/physics";
import { resolveIconComponent } from "./Icon";
import { useSceneTime } from "./context";

export const WatermarkBadgeView: React.FC<{ node: WatermarkBadgeNode }> = ({
  node,
}) => {
  const { themeTokens } = useSceneTime();
  const pos = node.position ?? "bottom-right";
  const isTop = pos.includes("top");
  const isLeft = pos.includes("left");
  const IconComp = node.icon ? resolveIconComponent(node.icon) : null;

  return (
    <div
      data-component="WatermarkBadge"
      data-position={pos}
      style={{
        position: "absolute",
        top: isTop ? "clamp(12px, 3.5cqh, 32px)" : undefined,
        bottom: isTop ? undefined : "clamp(12px, 3.5cqh, 32px)",
        left: isLeft ? "clamp(12px, 3.5cqw, 32px)" : undefined,
        right: isLeft ? undefined : "clamp(12px, 3.5cqw, 32px)",
        zIndex: 48,
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "5px 10px",
        borderRadius: "999px",
        backgroundColor: themeTokens.isDark
          ? "rgba(9, 10, 15, 0.5)"
          : "rgba(255, 255, 255, 0.55)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        opacity: clamp(node.opacity ?? 0.72, 0.1, 1),
        pointerEvents: "none",
      }}
    >
      {IconComp && (
        <IconComp size={14} strokeWidth={2.3} color={themeTokens.colors.accent} />
      )}
      <span
        style={{
          fontFamily: themeTokens.fonts.mono,
          fontSize: "clamp(10px, 1.25cqmin, 13px)",
          fontWeight: 700,
          letterSpacing: "0.06em",
          color: themeTokens.colors.ink,
        }}
      >
        {node.logoText}
      </span>
    </div>
  );
};
