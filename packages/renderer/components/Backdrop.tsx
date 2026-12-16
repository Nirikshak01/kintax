import React from "react";
import type { CSSProperties } from "react";
import type { BackdropNode } from "../../lang/types";
import { useSceneTime } from "./context";

export interface BackdropRendererProps {
  node?: BackdropNode;
}

function resolvePatternClass(variant: BackdropNode["variant"]): string {
  switch (variant) {
    case "grid":
    case "swiss-grid":
      return "kx-pattern-grid";
    case "dots":
    case "dot-grid":
      return "kx-pattern-dots";
    case "halftone":
      return "kx-pattern-halftone";
    case "scanlines":
      return "kx-pattern-scanlines";
    case "paper":
    case "paper-grain":
      return "kx-pattern-paper";
    case "aurora":
    case "mesh-glow":
      return "kx-pattern-aurora";
    default:
      return "";
  }
}

export const BackdropRenderer: React.FC<BackdropRendererProps> = ({ node }) => {
  const { localT, assets, themeTokens } = useSceneTime();

  const variant = node?.variant ?? "solid";
  const baseBg = node?.color ?? "var(--kx-bg)";
  const accent = node?.accent ?? "var(--kx-accent)";
  const patternOpacity = node?.patternOpacity ?? 0.25;

  // Deterministic gentle parallax drift driven purely by localT
  const driftX = Math.sin(localT * 0.45) * 1.1;
  const driftY = Math.cos(localT * 0.35) * 1.1;

  const patternClass = resolvePatternClass(variant);
  const resolvedSrc =
    node?.src || (node?.assetId ? assets[node.assetId] : undefined);

  const driftTransform = `translate3d(${driftX.toFixed(3)}cqw, ${driftY.toFixed(3)}cqh, 0) scale(1.05)`;

  const layerStyle: CSSProperties = {
    backgroundColor: baseBg,
    transform: variant === "solid" ? "none" : driftTransform,
  };

  if (variant === "gradient") {
    layerStyle.backgroundImage = `linear-gradient(135deg, ${baseBg} 0%, ${themeTokens.colors.bgElevated} 55%, ${accent}22 100%)`;
  } else if (variant === "radial-spot") {
    layerStyle.backgroundImage = `radial-gradient(circle 58cqmax at 50% 42%, ${accent}38 0%, transparent 72%)`;
  } else if (variant === "noise") {
    layerStyle.backgroundImage = `radial-gradient(at 30% 25%, ${accent}1f 0%, transparent 55%), radial-gradient(at 75% 75%, ${themeTokens.colors.secondary}1a 0%, transparent 60%)`;
  }

  return (
    <>
      <div
        className={`kx-backdrop-layer ${patternClass}`.trim()}
        data-backdrop-variant={variant}
        style={layerStyle}
      >
        {variant === "aurora" || variant === "mesh-glow" ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              opacity: Math.max(0.2, patternOpacity * 1.4),
              filter: "blur(40px)",
            }}
          />
        ) : null}

        {resolvedSrc && (
          <img
            src={resolvedSrc}
            alt={node?.query ?? "Scene backdrop"}
            referrerPolicy="no-referrer"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter:
                node?.blur && node.blur > 0
                  ? `blur(${node.blur}px)`
                  : undefined,
              opacity: variant === "image" ? 1 : 0.32,
            }}
          />
        )}
      </div>

      {node?.vignette && <div className="kx-vignette" aria-hidden="true" />}
    </>
  );
};
