import React, { useMemo } from "react";
import type { CSSProperties } from "react";
import rough from "roughjs";
import type { PathInfo } from "roughjs/bin/core";
import type { SketchAnnotateNode } from "../../lang/types";
import {
  clamp,
  easeOutCubic,
  enterStyleToCss,
  getEnterStyle,
} from "../core/physics";
import { ComponentListRenderer } from "./ComponentRenderer";
import { SceneContext, useSceneTime } from "./context";

/**
 * Deterministic string -> positive 31-bit integer hash for Rough.js seed.
 * Ensures hand-drawn strokes NEVER flicker across frames.
 */
export function hashStringToSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 1) || 1;
}

export interface SketchPathOutput {
  paths: PathInfo[];
  seed: number;
  viewBox: string;
}

/**
 * Pure deterministic Rough.js SVG path generator.
 */
export function buildSketchPaths(
  shape: SketchAnnotateNode["shape"],
  seedInput: string,
  strokeWidth = 3,
  roughness = 1.5,
  color = "currentColor"
): SketchPathOutput {
  const seed = hashStringToSeed(seedInput);
  const gen = rough.generator({
    options: {
      seed,
      roughness,
      bowing: 1.4,
      strokeWidth,
      stroke: color,
      fill: "none",
      disableMultiStroke: false,
    },
  });

  const w = 240;
  const h = 100;
  const drawables = [];

  switch (shape) {
    case "circle": {
      drawables.push(
        gen.ellipse(w / 2, h / 2, w - 16, h - 14, {
          seed,
          roughness,
          strokeWidth,
          stroke: color,
        })
      );
      break;
    }

    case "box": {
      drawables.push(
        gen.rectangle(10, 10, w - 20, h - 20, {
          seed,
          roughness,
          strokeWidth,
          stroke: color,
        })
      );
      break;
    }

    case "underline": {
      drawables.push(
        gen.curve(
          [
            [8, h - 10],
            [w * 0.35, h - 14],
            [w * 0.72, h - 8],
            [w - 8, h - 12],
          ],
          {
            seed,
            roughness,
            strokeWidth,
            stroke: color,
          }
        )
      );
      break;
    }

    case "squiggle": {
      const pts: Array<[number, number]> = [];
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const px = 8 + ((w - 16) * i) / steps;
        const py = h - 12 + (i % 2 === 0 ? -5 : 5);
        pts.push([px, py]);
      }
      drawables.push(
        gen.curve(pts, {
          seed,
          roughness: Math.max(0.8, roughness * 0.75),
          strokeWidth,
          stroke: color,
        })
      );
      break;
    }

    case "arrow": {
      drawables.push(
        gen.curve(
          [
            [14, h * 0.78],
            [w * 0.35, h * 0.32],
            [w * 0.72, h * 0.24],
            [w - 22, h * 0.36],
          ],
          { seed, roughness, strokeWidth, stroke: color }
        )
      );
      drawables.push(
        gen.line(w - 36, h * 0.2, w - 18, h * 0.36, {
          seed: seed + 1,
          roughness,
          strokeWidth,
          stroke: color,
        })
      );
      drawables.push(
        gen.line(w - 34, h * 0.52, w - 18, h * 0.36, {
          seed: seed + 2,
          roughness,
          strokeWidth,
          stroke: color,
        })
      );
      break;
    }

    case "strike": {
      drawables.push(
        gen.line(10, h * 0.62, w - 10, h * 0.38, {
          seed,
          roughness,
          strokeWidth: strokeWidth * 1.25,
          stroke: color,
        })
      );
      break;
    }

    case "bracket": {
      drawables.push(
        gen.linearPath(
          [
            [24, 10],
            [10, 10],
            [10, h - 10],
            [24, h - 10],
          ],
          { seed, roughness, strokeWidth, stroke: color }
        )
      );
      drawables.push(
        gen.linearPath(
          [
            [w - 24, 10],
            [w - 10, 10],
            [w - 10, h - 10],
            [w - 24, h - 10],
          ],
          { seed: seed + 1, roughness, strokeWidth, stroke: color }
        )
      );
      break;
    }

    case "highlight":
    default: {
      drawables.push(
        gen.line(12, h * 0.56, w - 12, h * 0.52, {
          seed,
          roughness: roughness * 0.8,
          strokeWidth: Math.max(12, strokeWidth * 4.5),
          stroke: color,
        })
      );
      break;
    }
  }

  const paths: PathInfo[] = [];
  for (const d of drawables) {
    paths.push(...gen.toPaths(d));
  }

  return {
    paths,
    seed,
    viewBox: `0 0 ${w} ${h}`,
  };
}

export const SketchAnnotateView: React.FC<{ node: SketchAnnotateNode }> = ({
  node,
}) => {
  const {
    localT,
    parentDelay,
    sceneId,
    sceneStartTime,
    sceneDuration,
    hasSubtitles,
    inGrid,
  } = useSceneTime();

  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, Math.min(node.duration, 0.5))
  );

  // Progressive hand-drawn reveal over 0.45s using easeOutCubic
  const drawDelay = effectiveDelay + 0.12;
  const drawProgress = easeOutCubic(clamp((localT - drawDelay) / 0.45, 0, 1));
  const strokeColor = node.color ?? "var(--kx-accent)";

  const sketch = useMemo(
    () =>
      buildSketchPaths(
        node.shape,
        `${node.id}:${node.shape}:${node.label ?? ""}`,
        node.strokeWidth,
        node.roughness,
        strokeColor
      ),
    [node.id, node.shape, node.label, node.strokeWidth, node.roughness, strokeColor]
  );

  const wrapperStyle: CSSProperties = {
    position: "relative",
    display: "inline-flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "min(80cqw, 100%)",
    padding:
      node.shape === "circle" || node.shape === "box" || node.shape === "bracket"
        ? "clamp(2px, 1.4cqmin, 20px) clamp(4px, 2.6cqmin, 36px)"
        : "0 clamp(1.5px, 0.8cqmin, 12px)",
    ...enterCss,
  };

  const isHighlightBehind = node.shape === "highlight";

  return (
    <div
      data-component="SketchAnnotate"
      data-shape={node.shape}
      data-seed={sketch.seed}
      style={wrapperStyle}
    >
      <div style={{ position: "relative", zIndex: 2 }}>
        <SceneContext.Provider
          value={{
            sceneId,
            sceneStartTime,
            sceneDuration,
            hasSubtitles,
            parentDelay: effectiveDelay,
            inGrid,
          }}
        >
          <ComponentListRenderer nodes={node.children} />
        </SceneContext.Provider>
      </div>

      <svg
        data-audit-ignore="true"
        viewBox={sketch.viewBox}
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: "absolute",
          inset:
            node.shape === "underline" || node.shape === "squiggle"
              ? "0 -4% -16% -4%"
              : "-12% -6%",
          width:
            node.shape === "underline" || node.shape === "squiggle"
              ? "108%"
              : "112%",
          height:
            node.shape === "underline" || node.shape === "squiggle"
              ? "116%"
              : "124%",
          pointerEvents: "none",
          overflow: "visible",
          zIndex: isHighlightBehind ? 1 : 3,
          opacity: isHighlightBehind ? 0.34 : 1,
        }}
      >
        {sketch.paths.map((p, idx) => (
          <path
            key={idx}
            d={p.d}
            fill="none"
            stroke={p.stroke}
            strokeWidth={p.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={(1 - drawProgress).toFixed(4)}
            opacity={drawProgress <= 0.002 ? 0 : 1}
          />
        ))}
      </svg>

      {node.label && (
        <div
          style={{
            marginTop: "clamp(1.5px, 0.8cqmin, 12px)",
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            fontWeight: 600,
            color: strokeColor,
            opacity: easeOutCubic(clamp((localT - drawDelay - 0.15) / 0.25, 0, 1)),
            whiteSpace: "nowrap",
          }}
        >
          {node.label}
        </div>
      )}
    </div>
  );
};
