import React from "react";
import type { VariableTypeNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, lerp } from "../core/physics";
import { useSceneTime } from "./context";

/**
 * Pure f(t) solver for variable-font axis oscillation per token index.
 */
export function computeVariableTypeStyle(
  index: number,
  elapsed: number,
  opts: {
    weightFrom: number;
    weightTo: number;
    widthFrom: number;
    widthTo: number;
    slantFrom: number;
    slantTo: number;
    waveDelay: number;
  }
): { weight: number; width: number; slant: number; scaleY: number } {
  const phase = elapsed * 2.8 - index * opts.waveDelay;
  const wave = (Math.sin(phase) + 1) / 2;
  const weight = Math.round(lerp(opts.weightFrom, opts.weightTo, wave));
  const width = Math.round(lerp(opts.widthFrom, opts.widthTo, wave));
  const slant = Number(lerp(opts.slantFrom, opts.slantTo, wave).toFixed(2));
  const scaleY = Number(lerp(0.96, 1.04, wave).toFixed(3));
  return { weight, width, slant, scaleY };
}

export const VariableTypeView: React.FC<{ node: VariableTypeNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const elapsed = Math.max(0, localT - effectiveDelay);

  const axisOpts = {
    weightFrom: clamp(node.weightFrom ?? 300, 100, 900),
    weightTo: clamp(node.weightTo ?? 900, 100, 900),
    widthFrom: clamp(node.widthFrom ?? 75, 50, 150),
    widthTo: clamp(node.widthTo ?? 125, 50, 150),
    slantFrom: clamp(node.slantFrom ?? 0, -15, 15),
    slantTo: clamp(node.slantTo ?? -8, -15, 15),
    waveDelay: Math.max(0.02, node.waveDelay ?? 0.28),
  };

  const mode = node.mode ?? "char";
  const tokens =
    mode === "line"
      ? node.text.split("\n")
      : mode === "word"
        ? node.text.split(/(\s+)/)
        : Array.from(node.text);

  return (
    <div
      data-component="VariableType"
      data-mode={mode}
      style={{
        width: "100%",
        textAlign: "center",
        fontFamily: themeTokens.fonts.display,
        fontSize: "clamp(28px, 7.2cqmin, 86px)",
        lineHeight: 1.02,
        letterSpacing: "-0.03em",
        color: node.color ?? themeTokens.colors.ink,
        display: mode === "line" ? "flex" : "block",
        flexDirection: mode === "line" ? "column" : undefined,
        alignItems: mode === "line" ? "center" : undefined,
        ...enterCss,
      }}
    >
      {tokens.map((tok, idx) => {
        if (mode === "word" && /^\s+$/.test(tok)) {
          return <span key={`${node.id}-vt-sp-${idx}`}>{"\u00A0"}</span>;
        }
        const ax = computeVariableTypeStyle(idx, elapsed, axisOpts);
        return (
          <span
            key={`${node.id}-vt-${idx}`}
            style={{
              display: "inline-block",
              fontWeight: ax.weight,
              fontVariationSettings: `"wght" ${ax.weight}, "wdth" ${ax.width}, "slnt" ${ax.slant}`,
              transform: `skewX(${(-ax.slant * 0.6).toFixed(2)}deg) scaleY(${ax.scaleY})`,
              transformOrigin: "center bottom",
              whiteSpace: tok === " " ? "pre" : undefined,
            }}
          >
            {tok === " " ? "\u00A0" : tok}
          </span>
        );
      })}
    </div>
  );
};
