import React, { useLayoutEffect, useRef, useState } from "react";
import type { AspectRatio, CompiledTimeline, ThemeName } from "../../lang/types";
import { getAspectDimensions, StageClockProvider } from "../core/clock";
import { Stage } from "./Stage";

export interface ScaledStageFrameProps {
  timeline: CompiledTimeline;
  t: number;
  aspect: AspectRatio;
  themeOverride?: ThemeName;
  assets?: Record<string, string>;
  registerCdpBridge?: boolean;
  previewMode?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Renders <Stage /> at its true native pixel resolution (1920x1080 / 1080x1920 / 1080x1080)
 * and uniformly CSS-scales it to fit any thumbnail or preview container.
 * This guarantees typography px floors, SelectionBox readouts, and Rough.js strokes
 * match headless Chromium renders identically at every size.
 */
export const ScaledStageFrame: React.FC<ScaledStageFrameProps> = ({
  timeline,
  t,
  aspect,
  themeOverride,
  assets,
  registerCdpBridge = false,
  previewMode = true,
  className = "",
  style,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const { width: nativeW, height: nativeH } = getAspectDimensions(aspect);
  const [scale, setScale] = useState<number>(1);

  useLayoutEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setScale(Math.min(rect.width / nativeW, rect.height / nativeH));
      } else if (rect.width > 0) {
        setScale(rect.width / nativeW);
      }
    };

    update();
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [nativeW, nativeH]);

  return (
    <div
      ref={outerRef}
      data-scaled-stage-frame={aspect}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        width: "100%",
        height: "100%",
        ...style,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${nativeW}px`,
          height: `${nativeH}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          pointerEvents: "none",
        }}
      >
        <StageClockProvider
          timeline={timeline}
          t={t}
          aspectOverride={aspect}
          themeOverride={themeOverride}
          assets={assets}
          registerCdpBridge={registerCdpBridge}
          previewMode={previewMode}
        >
          <Stage />
        </StageClockProvider>
      </div>
    </div>
  );
};
