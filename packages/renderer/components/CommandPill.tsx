import React from "react";
import type { CSSProperties } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import type { CommandPillNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle, spring } from "../core/physics";
import { useClickTargets, useSceneTime } from "./context";
import { getSurfaceStyle } from "./surface";
import { partId } from "./targets";

export interface CommandPillState {
  isCopied: boolean;
  triggerAt?: number;
  buttonScale: number;
  checkPop: number;
}

export function computeCommandPillState(
  node: CommandPillNode,
  localT: number,
  cursorClickAt?: number
): CommandPillState {
  const triggerAt =
    node.copyAt !== undefined && cursorClickAt !== undefined
      ? Math.min(node.copyAt, cursorClickAt)
      : node.copyAt ?? cursorClickAt;

  if (triggerAt === undefined || localT < triggerAt) {
    return {
      isCopied: false,
      triggerAt,
      buttonScale: 1,
      checkPop: 0,
    };
  }

  const elapsed = localT - triggerAt;
  // Crisp press dip in first 0.14s followed by subtle spring pop
  let buttonScale = 1;
  if (elapsed < 0.16) {
    const p = clamp(elapsed / 0.16, 0, 1);
    buttonScale = 1 - 0.06 * Math.sin(p * Math.PI);
  } else if (elapsed < 0.48) {
    const pop = spring(elapsed - 0.12, { preset: "bouncy" });
    buttonScale = 1 + 0.05 * Math.sin(clamp(pop, 0, 1.2) * Math.PI);
  }

  const checkPop = clamp(spring(elapsed, { preset: "snappy" }), 0, 1.15);

  return {
    isCopied: true,
    triggerAt,
    buttonScale: Number(buttonScale.toFixed(4)),
    checkPop: Number(checkPop.toFixed(4)),
  };
}

export function computeCommandPillFontCqmin(
  command: string,
  isPortrait: boolean,
  fit: "wrap" | "shrink" = "shrink"
): number {
  if (fit === "wrap") return 2.6;
  if (command.length > 75) {
    // 2.41cqmin = 26.03px at 1080p (meets >= 26px floor while maximizing single-line fit)
    return isPortrait ? 2.42 : 2.41;
  }
  if (command.length > 60) {
    return isPortrait ? 2.46 : 2.46;
  }
  if (command.length > 48) {
    return isPortrait ? 2.48 : 2.54;
  }
  return 2.6;
}

export function resolveCommandPillLayout(
  layout: CommandPillNode["layout"] | undefined,
  isPortrait: boolean
): "inline" | "stacked" {
  if (layout === "inline" || layout === "stacked") return layout;
  return isPortrait ? "stacked" : "inline";
}

export const CommandPillView: React.FC<{ node: CommandPillNode }> = ({
  node,
}) => {
  const { localT, parentDelay, themeTokens, inGrid, aspect } = useSceneTime();
  const isPortrait = aspect === "9:16";
  const resolvedLayout = resolveCommandPillLayout(node.layout, isPortrait);
  const isStacked = resolvedLayout === "stacked";
  const fitMode = node.fit ?? "shrink";
  const isLongShrink = fitMode === "shrink" && node.command.length > 55;
  const keepSingleLine =
    fitMode === "shrink" &&
    !isStacked &&
    node.command.length > 60 &&
    node.command.length <= 95;
  const cmdFontCqmin = computeCommandPillFontCqmin(node.command, isPortrait, fitMode);
  const cmdFontSize = `clamp(var(--kx-floor-pill, 16px), ${cmdFontCqmin}cqmin, 32px)`;

  const clickTargets = useClickTargets();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );

  const matchingClick = clickTargets.find(
    (t) => t.targetId === node.id || t.targetId === partId(node.id, "copy")
  );
  const state = computeCommandPillState(node, localT, matchingClick?.clickAt);

  const useDark =
    node.pillTheme === "dark" ||
    (node.pillTheme === "auto" && themeTokens.isDark);

  const bg = useDark ? "var(--kx-code-bg)" : "var(--kx-bg-elevated)";
  const fg = useDark ? "var(--kx-code-ink)" : "var(--kx-ink)";
  const border = useDark
    ? "color-mix(in srgb, var(--kx-code-ink) 16%, transparent)"
    : "var(--kx-surface-border)";
  const accent = "var(--kx-accent)";
  const btnBg = isStacked
    ? state.isCopied
      ? "color-mix(in srgb, var(--kx-success) 20%, transparent)"
      : accent
    : state.isCopied
      ? "color-mix(in srgb, var(--kx-success) 16%, transparent)"
      : useDark
        ? "color-mix(in srgb, var(--kx-code-ink) 10%, transparent)"
        : "color-mix(in srgb, var(--kx-ink) 6%, transparent)";
  const btnBorder = state.isCopied
    ? "color-mix(in srgb, var(--kx-success) 45%, transparent)"
    : isStacked
      ? "transparent"
      : useDark
        ? "color-mix(in srgb, var(--kx-code-ink) 14%, transparent)"
        : "var(--kx-surface-border)";
  const btnColor = state.isCopied
    ? "var(--kx-success)"
    : isStacked
      ? "var(--kx-accent-ink)"
      : fg;

  const surfaceCss = getSurfaceStyle(node.surface, useDark);
  const pillCss: CSSProperties = isStacked
    ? {
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        gap: "clamp(10px, 1.8cqmin, 24px)",
        padding: "clamp(12px, 2.2cqmin, 28px)",
        borderRadius: "1.8cqmin",
        backgroundColor: bg,
        color: fg,
        border: `1px solid ${border}`,
        boxShadow: "var(--kx-shadow-elevated)",
        width: "min(86cqw, 100%)",
        maxWidth: "min(86cqw, 100%)",
        boxSizing: "border-box",
        margin: "0 auto",
        fontSize: cmdFontSize,
        ...surfaceCss,
        ...enterCss,
      }
    : {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: isLongShrink ? "clamp(6px, 1.4cqmin, 20px)" : "clamp(8px, 2.2cqmin, 28px)",
        padding: isLongShrink
          ? "clamp(5px, 1.15cqmin, 15px) clamp(8px, 1.5cqmin, 20px)"
          : "clamp(6px, 1.35cqmin, 18px) clamp(8px, 1.8cqmin, 24px)",
        borderRadius: "1.6cqmin",
        backgroundColor: bg,
        color: fg,
        border: `1px solid ${border}`,
        boxShadow: "var(--kx-shadow-elevated)",
        maxWidth: isLongShrink ? "min(94cqw, 100%)" : "min(88cqw, 100%)",
        width: "fit-content",
        boxSizing: "border-box",
        margin: "0 auto",
        fontSize: cmdFontSize,
        ...surfaceCss,
        ...enterCss,
      };

  return (
    <div
      data-component="CommandPill"
      data-surface={node.surface ?? "solid"}
      data-copied={state.isCopied ? "true" : "false"}
      data-pill-theme={useDark ? "dark" : "light"}
      data-fit={fitMode}
      data-layout={resolvedLayout}
      data-long-shrink={isLongShrink ? "true" : undefined}
      style={pillCss}
    >
      <div
        style={{
          display: "flex",
          alignItems: isStacked ? "flex-start" : "center",
          gap: "clamp(6px, 1.1cqmin, 16px)",
          minWidth: 0,
          flex: isStacked ? undefined : "1 1 auto",
        }}
      >
        {node.prefix === "$" ? (
          <Terminal
            aria-hidden="true"
            style={{
              width: "clamp(14px, 2.4cqmin, 30px)",
              height: "clamp(14px, 2.4cqmin, 30px)",
              color: accent,
              flexShrink: 0,
              marginTop: isStacked ? "0.18em" : undefined,
            }}
          />
        ) : (
          <span
            aria-hidden="true"
            style={{
              fontFamily: "var(--kx-font-mono)",
              fontSize: cmdFontSize,
              fontWeight: 700,
              color: accent,
              flexShrink: 0,
            }}
          >
            {node.prefix}
          </span>
        )}
        <code
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: cmdFontSize,
            fontWeight: 500,
            color: fg,
            textAlign: "left",
            whiteSpace: keepSingleLine ? "nowrap" : "normal",
            overflowWrap: keepSingleLine ? "normal" : "anywhere",
            wordBreak: keepSingleLine ? "normal" : "break-word",
            minWidth: 0,
            flex: "1 1 auto",
            lineHeight: 1.32,
          }}
        >
          {node.command}
        </code>
      </div>

      <div
        data-kintax-id={partId(node.id, "copy")}
        data-command-copy-button="true"
        data-copied={state.isCopied ? "true" : "false"}
        style={{
          display: isStacked ? "flex" : "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: isStacked ? "100%" : undefined,
          boxSizing: "border-box",
          gap: "0.7cqmin",
          padding: isStacked
            ? "clamp(10px, 1.5cqmin, 18px) clamp(12px, 2cqmin, 24px)"
            : isLongShrink
              ? "clamp(4px, 0.75cqmin, 10px) clamp(8px, 1.15cqmin, 14px)"
              : "clamp(4px, 0.85cqmin, 12px) clamp(8px, 1.4cqmin, 18px)",
          borderRadius: "1.05cqmin",
          backgroundColor: btnBg,
          border: `1px solid ${btnBorder}`,
          color: btnColor,
          fontFamily: "var(--kx-font-mono)",
          fontSize: "clamp(var(--kx-floor-body, 18px), 2.6cqmin, 28px)",
          fontWeight: 600,
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          flexShrink: 0,
          transform: `scale(${state.buttonScale})`,
          transformOrigin: "center center",
        }}
      >
        {state.isCopied ? (
          <Check
            aria-hidden="true"
            style={{
              width: "clamp(12px, 2.2cqmin, 26px)",
              height: "clamp(12px, 2.2cqmin, 26px)",
              transform: `scale(${clamp(state.checkPop, 0.5, 1.15).toFixed(3)})`,
            }}
          />
        ) : (
          <Copy
            aria-hidden="true"
            style={{
              width: "clamp(12px, 2.2cqmin, 26px)",
              height: "clamp(12px, 2.2cqmin, 26px)",
            }}
          />
        )}
        <span>{state.isCopied ? node.copiedLabel : node.copyLabel}</span>
      </div>
    </div>
  );
};
