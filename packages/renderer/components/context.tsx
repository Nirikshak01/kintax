import React, { createContext, useContext } from "react";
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
  parentDelay: number;
  hideTreeCursor?: boolean;
  inGrid?: boolean;
}

export const SceneContext = createContext<SceneContextValue>({
  sceneId: "scene_1",
  sceneStartTime: 0,
  sceneDuration: 4,
  hasSubtitles: false,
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
