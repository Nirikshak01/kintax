import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { RefObject } from "react";
import { useClock } from "../core/clock";
import type { MotionPreset } from "../../lang/types";
import type { NormalizedBounds } from "../core/camera";

export interface ClickTargetTiming {
  targetId: string;
  clickAt: number;
  label?: string;
}

export interface DragTargetTiming {
  targetId: string;
  grabAt: number;
  releaseAt: number;
  dx: number;
  dy: number;
}

export interface TargetBoundsRegistryValue {
  registerBounds: (id: string, bounds: NormalizedBounds | null) => void;
  getBounds: (id: string) => NormalizedBounds | undefined;
  snapshotBounds: () => Record<string, NormalizedBounds>;
}

const noopRegistry: TargetBoundsRegistryValue = {
  registerBounds: () => {},
  getBounds: () => undefined,
  snapshotBounds: () => ({}),
};

export const TargetBoundsRegistryContext =
  createContext<TargetBoundsRegistryValue>(noopRegistry);

export const TargetBoundsRegistryProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const mapRef = useRef<Map<string, NormalizedBounds>>(new Map());

  const registerBounds = useCallback(
    (id: string, bounds: NormalizedBounds | null) => {
      if (!id) return;
      if (!bounds) {
        mapRef.current.delete(id);
      } else {
        mapRef.current.set(id, bounds);
      }
    },
    []
  );

  const getBounds = useCallback((id: string) => {
    return mapRef.current.get(id);
  }, []);

  const snapshotBounds = useCallback(() => {
    const out: Record<string, NormalizedBounds> = {};
    mapRef.current.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }, []);

  const value = useMemo<TargetBoundsRegistryValue>(
    () => ({ registerBounds, getBounds, snapshotBounds }),
    [registerBounds, getBounds, snapshotBounds]
  );

  return (
    <TargetBoundsRegistryContext.Provider value={value}>
      {children}
    </TargetBoundsRegistryContext.Provider>
  );
};

export function useTargetBoundsRegistry(): TargetBoundsRegistryValue {
  return useContext(TargetBoundsRegistryContext);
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
  inSplit?: boolean;
  motionPreset?: MotionPreset;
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
  inSplit: false,
});

export const ClickTargetsContext = createContext<ClickTargetTiming[]>([]);

export function useClickTargets(): ClickTargetTiming[] {
  return useContext(ClickTargetsContext);
}

export const DragTargetsContext = createContext<DragTargetTiming[]>([]);

export function useDragTargets(): DragTargetTiming[] {
  return useContext(DragTargetsContext);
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
 * Guards against false shrinking of `fit-content` flex children when the parent
 * layout container still has horizontal room available.
 */
export function computeAutoFitFontSize(params: {
  basePx: number;
  clientWidth: number;
  scrollWidth: number;
  clientHeight: number;
  scrollHeight: number;
  floorPx: number;
  maxAvailableWidth?: number;
  checkHeightOverflow?: boolean;
}): number | null {
  const {
    basePx,
    clientWidth,
    scrollWidth,
    clientHeight,
    scrollHeight,
    floorPx,
    maxAvailableWidth,
    checkHeightOverflow = true,
  } = params;
  if (!Number.isFinite(basePx) || basePx <= floorPx) return null;

  const hasMaxAvail =
    typeof maxAvailableWidth === "number" &&
    Number.isFinite(maxAvailableWidth) &&
    maxAvailableWidth > 0;
  const effectiveMaxW = hasMaxAvail ? maxAvailableWidth : clientWidth;

  // Never shrink a fit-content element when parent still has horizontal headroom
  if (
    hasMaxAvail &&
    clientWidth > 0 &&
    clientWidth < maxAvailableWidth - 4 &&
    scrollWidth <= maxAvailableWidth + 2 &&
    (!checkHeightOverflow || scrollHeight <= clientHeight + 2)
  ) {
    return null;
  }

  const overW = effectiveMaxW > 0 && scrollWidth > effectiveMaxW + 2;
  const overH =
    checkHeightOverflow && clientHeight > 0 && scrollHeight > clientHeight + 2;
  if (!overW && !overH) return null;

  const ratioW = overW ? effectiveMaxW / scrollWidth : 1;
  const ratioH = overH ? clientHeight / scrollHeight : 1;
  const target = Math.max(
    floorPx,
    Math.floor(basePx * Math.min(ratioW, ratioH) * 0.96)
  );
  return target < basePx ? target : null;
}

function resolveMaxAvailableWidth(
  el: HTMLElement,
  stageEl: HTMLElement | null
): number | undefined {
  let maxW = Number.POSITIVE_INFINITY;
  const selfCs = window.getComputedStyle(el);
  const selfMax = parseFloat(selfCs.maxWidth);
  if (Number.isFinite(selfMax) && selfMax > 0) {
    maxW = Math.min(maxW, selfMax);
  }

  let cur: HTMLElement | null = el.parentElement;
  while (cur) {
    const cs = window.getComputedStyle(cur);
    const isFitContent =
      cur.style.width === "fit-content" ||
      cur.style.width === "max-content" ||
      cur.hasAttribute("data-kintax-id");
    const padX =
      (parseFloat(cs.paddingLeft || "0") || 0) +
      (parseFloat(cs.paddingRight || "0") || 0);
    const innerW = cur.clientWidth - padX;
    if (innerW > 0 && (!isFitContent || cur === stageEl)) {
      maxW = Math.min(maxW, innerW);
      break;
    }
    if (cur === stageEl) break;
    cur = cur.parentElement;
  }

  return Number.isFinite(maxW) && maxW > 0 ? maxW : undefined;
}

/**
 * Deterministic auto-fit typography guard: scales overflowing text down to
 * the 2.6cqmin floor in useLayoutEffect instead of clipping, without
 * collapsing unconstrained `fit-content` text boxes.
 */
export function useAutoFitText(
  ref: RefObject<HTMLElement | null>,
  deps: readonly unknown[],
  baseFontSize?: string
): void {
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const el = ref.current;
    if (!el) return;

    const declaredBase =
      baseFontSize ?? el.dataset.baseFontSize ?? el.style.fontSize;
    if (declaredBase) {
      el.dataset.baseFontSize = declaredBase;
      el.style.fontSize = declaredBase;
    }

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

    const maxAvailableWidth = resolveMaxAvailableWidth(el, stageEl);
    const checkHeightOverflow =
      cs.maxHeight !== "none" ||
      cs.overflowY === "hidden" ||
      cs.overflowY === "clip";

    const fitted = computeAutoFitFontSize({
      basePx,
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      floorPx,
      maxAvailableWidth,
      checkHeightOverflow,
    });
    if (fitted !== null) {
      el.style.fontSize = `${fitted}px`;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
