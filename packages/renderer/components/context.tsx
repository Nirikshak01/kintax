import React, { createContext, useContext, useLayoutEffect } from "react";
import type { RefObject } from "react";
import { useClock } from "../core/clock";

export interface ClickTargetTiming {
  targetId: string;
  clickAt: number;
  label?: string;
}

export interface SceneContextValue {
  sceneId: string;
  sceneStartTime: number;
  sceneDuration: number;
  hasSubtitles: boolean;
  scenePadding?: "none" | "sm" | "md" | "lg";
  parentDelay: number;
  hideTreeCursor?: boolean;
  inGrid?: boolean;
}

export const SceneContext = createContext<SceneContextValue>({
  sceneId: "scene_1",
  sceneStartTime: 0,
  sceneDuration: 4,
  hasSubtitles: false,
  scenePadding: "md",
  parentDelay: 0,
  hideTreeCursor: false,
  inGrid: false,
});

export const ClickTargetsContext = createContext<ClickTargetTiming[]>([]);

export function useClickTargets(): ClickTargetTiming[] {
  return useContext(ClickTargetsContext);
}

/**
 * Reads global `t` strictly from `useClock()` and returns scene-relative `localT`.
 */
export function useSceneTime() {
  const clock = useClock();
  const scene = useContext(SceneContext);
  const localT = clock.t - scene.sceneStartTime;
  return {
    ...clock,
    ...scene,
    localT,
  };
}

/**
 * Resolves an asset:// URI, local path, data: URI, or query through the runtime assetMap.
 * Never returns an unresolved asset:// URI to DOM media elements.
 */
export function resolveAssetSrc(
  assets: Record<string, string>,
  opts: { src?: string; assetId?: string; query?: string }
): string | undefined {
  const { src, assetId, query } = opts;
  if (src) {
    const trimmed = src.trim();
    if (assets[trimmed]) return assets[trimmed];
    if (assetId && assets[assetId]) return assets[assetId];
    if (trimmed.startsWith("asset://")) return undefined;
    return trimmed;
  }
  if (assetId && assets[assetId]) return assets[assetId];
  if (query && assets[query]) return assets[query];
  return undefined;
}

/**
 * Pure helper computing fitted font size (px) respecting the 2.6cqmin floor.
 */
export function computeAutoFitFontSize(params: {
  basePx: number;
  clientWidth: number;
  scrollWidth: number;
  clientHeight: number;
  scrollHeight: number;
  floorPx: number;
}): number | null {
  const { basePx, clientWidth, scrollWidth, clientHeight, scrollHeight, floorPx } = params;
  if (!Number.isFinite(basePx) || basePx <= floorPx) return null;
  const overW = clientWidth > 0 && scrollWidth > clientWidth + 1;
  const overH = clientHeight > 0 && scrollHeight > clientHeight + 1;
  if (!overW && !overH) return null;

  const ratioW = overW ? clientWidth / scrollWidth : 1;
  const ratioH = overH ? clientHeight / scrollHeight : 1;
  const target = Math.max(floorPx, Math.floor(basePx * Math.min(ratioW, ratioH) * 0.96));
  return target < basePx ? target : null;
}

/**
 * Deterministic auto-fit typography guard: scales overflowing text down to
 * the 2.6cqmin floor in useLayoutEffect instead of clipping.
 */
export function useAutoFitText(
  ref: RefObject<HTMLElement | null>,
  deps: readonly unknown[]
): void {
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const el = ref.current;
    if (!el) return;

    el.style.fontSize = "";
    const cs = window.getComputedStyle(el);
    const basePx = parseFloat(cs.fontSize);
    if (!Number.isFinite(basePx) || basePx <= 0) return;

    const stageEl = el.closest("[data-kintax-stage]") as HTMLElement | null;
    const stageRect = stageEl?.getBoundingClientRect();
    const minStageDim =
      stageRect && stageRect.width > 0 && stageRect.height > 0
        ? Math.min(stageRect.width, stageRect.height)
        : 0;
    const floorPx = minStageDim > 0 ? Math.max(2.6, minStageDim * 0.026) : 12;

    const fitted = computeAutoFitFontSize({
      basePx,
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      floorPx,
    });
    if (fitted !== null) {
      el.style.fontSize = `${fitted}px`;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
