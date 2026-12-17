import React from "react";
import type { CSSProperties } from "react";
import type { TickerNode } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const TickerView: React.FC<{ node: TickerNode }> = ({ node }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );

  // Seamless dual-track marquee strictly computed from (t * speed) % 50%
  const rawMod = (Math.max(0, localT) * node.speed * 10) % 50;
  const translatePct = node.direction === "left" ? -rawMod : rawMod - 50;

  const isRibbon = node.variant === "ribbon";
  const isMinimal = node.variant === "minimal";

  const wrapperStyle: CSSProperties = {
    width: "100%",
    maxWidth: "min(80cqw, 100%)",
    margin: "0 auto",
    overflow: "hidden",
    backgroundColor: isRibbon
      ? "var(--kx-accent)"
      : isMinimal
        ? "transparent"
        : "var(--kx-surface)",
    color: isRibbon ? "var(--kx-accent-ink)" : "var(--kx-ink)",
    borderTop: isMinimal ? "none" : "1px solid var(--kx-surface-border)",
    borderBottom: isMinimal ? "none" : "1px solid var(--kx-surface-border)",
    borderRadius: isMinimal ? 0 : "var(--kx-radius-pill)",
    padding: "clamp(1.5px, 0.8cqmin, 14px) 0",
    ...enterCss,
  };

  const trackStyle: CSSProperties = {
    display: "flex",
    width: "max-content",
    alignItems: "center",
    transform: `translate3d(${translatePct.toFixed(4)}%, 0, 0)`,
    willChange: "transform",
  };

  // Duplicate items twice inside each half-track for guaranteed seamless wrap across wide stages
  const halfTrackItems = [...node.items, ...node.items, ...node.items];

  const renderGroup = (prefix: string) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
      }}
    >
      {halfTrackItems.map((item, idx) => (
        <span
          key={`${prefix}-${idx}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "clamp(3px, 1.8cqw, 28px)",
            paddingRight: "clamp(3px, 1.8cqw, 28px)",
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            whiteSpace: "nowrap",
          }}
        >
          <span>{item}</span>
          <span
            aria-hidden="true"
            style={{
              opacity: isRibbon ? 0.75 : 0.45,
            }}
          >
            {node.separator}
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <div data-component="Ticker" data-variant={node.variant} style={wrapperStyle}>
      <div style={trackStyle}>
        {renderGroup("a")}
        {renderGroup("b")}
      </div>
    </div>
  );
};
