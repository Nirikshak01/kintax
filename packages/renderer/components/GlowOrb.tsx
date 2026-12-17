import React from "react";
import type { CSSProperties } from "react";
import type { GlowOrbNode } from "../../lang/types";
import { getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const GlowOrbView: React.FC<{ node: GlowOrbNode }> = ({ node }) => {
  const { localT, parentDelay } = useSceneTime();
  const effectiveDelay = parentDelay + node.delay;
  const enterStyle = getEnterStyle(
    node.enter,
    localT,
    effectiveDelay,
    node.duration
  );

  const sizeMap: Record<GlowOrbNode["size"], string> = {
    sm: "34cqmin",
    md: "54cqmin",
    lg: "76cqmin",
    xl: "105cqmin",
  };

  const posMap: Record<GlowOrbNode["placement"], CSSProperties> = {
    center: { left: "50%", top: "50%" },
    "top-left": { left: "-10%", top: "-12%" },
    "top-right": { right: "-10%", top: "-12%" },
    "bottom-left": { left: "-10%", bottom: "-12%" },
    "bottom-right": { right: "-10%", bottom: "-12%" },
  };

  const breathScale = node.pulse ? 0.92 + 0.12 * Math.sin(localT * 1.5) : 1;
  const breathOpacity = node.pulse
    ? node.intensity * (0.78 + 0.22 * Math.cos(localT * 1.2))
    : node.intensity;

  const primary = node.color ?? "var(--kx-accent)";
  const secondary = node.secondaryColor ?? "var(--kx-secondary)";

  const placementTranslate =
    node.placement === "center" ? "translate(-50%, -50%) " : "";

  const pos = posMap[node.placement];
  const orbStyle: CSSProperties = {
    position: "absolute",
    left: pos.left,
    right: pos.right,
    top: pos.top,
    bottom: pos.bottom,
    width: sizeMap[node.size],
    height: sizeMap[node.size],
    borderRadius: "9999px",
    pointerEvents: "none",
    zIndex: 0,
    background: `radial-gradient(circle at 42% 42%, ${primary} 0%, ${secondary}55 42%, transparent 72%)`,
    filter: "blur(clamp(4px, 5cqmin, 72px))",
    opacity: Number((enterStyle.opacity * breathOpacity).toFixed(4)),
    transform: `${placementTranslate}scale(${breathScale.toFixed(4)})`,
  };

  return (
    <div
      data-component="GlowOrb"
      data-audit-ignore="true"
      aria-hidden="true"
      style={orbStyle}
    />
  );
};
