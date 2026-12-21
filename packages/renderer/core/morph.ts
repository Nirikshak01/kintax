import type { CompiledScene, ComponentNode } from "../../lang/types";
import { clamp, easeInOutQuint, lerp } from "./physics";

export interface MorphRect {
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius?: number;
}

export interface MorphTransformResult {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  borderRadius: number;
  /** Outgoing element crossfade opacity (1 -> 0) */
  outgoingOpacity: number;
  /** Incoming element crossfade opacity (0 -> 1) */
  incomingOpacity: number;
  /** CSS transform string centered on the target origin */
  transform: string;
}

/**
 * Pure deterministic FLIP shared-element morph interpolation from `fromRect`
 * to `toRect` over progress `p` in [0..1].
 */
export function computeMorphTransform(
  fromRect: MorphRect,
  toRect: MorphRect,
  progress: number
): MorphTransformResult {
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const e = easeInOutQuint(p);

  const safeFromW = Math.max(1, fromRect.width);
  const safeFromH = Math.max(1, fromRect.height);
  const safeToW = Math.max(1, toRect.width);
  const safeToH = Math.max(1, toRect.height);

  const fromCx = fromRect.x + safeFromW * 0.5;
  const fromCy = fromRect.y + safeFromH * 0.5;
  const toCx = toRect.x + safeToW * 0.5;
  const toCy = toRect.y + safeToH * 0.5;

  const translateX = Number(lerp(fromCx - toCx, 0, e).toFixed(3));
  const translateY = Number(lerp(fromCy - toCy, 0, e).toFixed(3));
  const scaleX = Number(lerp(safeFromW / safeToW, 1, e).toFixed(4));
  const scaleY = Number(lerp(safeFromH / safeToH, 1, e).toFixed(4));

  const fromRadius = Math.max(0, fromRect.borderRadius ?? 0);
  const toRadius = Math.max(0, toRect.borderRadius ?? 0);
  const borderRadius = Number(lerp(fromRadius, toRadius, e).toFixed(2));

  // Smooth crossfade centered around mid-transition
  const outgoingOpacity = Number(clamp(1 - e * 1.15, 0, 1).toFixed(4));
  const incomingOpacity = Number(clamp(e * 1.15 - 0.15, 0, 1).toFixed(4));

  const transform =
    p >= 0.9999
      ? "none"
      : `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`;

  return {
    translateX,
    translateY,
    scaleX,
    scaleY,
    borderRadius,
    outgoingOpacity,
    incomingOpacity,
    transform,
  };
}

/**
 * Pure inverse FLIP transform for the outgoing element so it flies cleanly
 * from its resting rect (`fromRect`) toward the incoming element (`toRect`).
 */
export function computeOutgoingMorphTransform(
  fromRect: MorphRect,
  toRect: MorphRect,
  progress: number
): MorphTransformResult {
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const e = easeInOutQuint(p);

  const safeFromW = Math.max(1, fromRect.width);
  const safeFromH = Math.max(1, fromRect.height);
  const safeToW = Math.max(1, toRect.width);
  const safeToH = Math.max(1, toRect.height);

  const fromCx = fromRect.x + safeFromW * 0.5;
  const fromCy = fromRect.y + safeFromH * 0.5;
  const toCx = toRect.x + safeToW * 0.5;
  const toCy = toRect.y + safeToH * 0.5;

  const translateX = Number(lerp(0, toCx - fromCx, e).toFixed(3));
  const translateY = Number(lerp(0, toCy - fromCy, e).toFixed(3));
  const scaleX = Number(lerp(1, safeToW / safeFromW, e).toFixed(4));
  const scaleY = Number(lerp(1, safeToH / safeFromH, e).toFixed(4));

  const fromRadius = Math.max(0, fromRect.borderRadius ?? 0);
  const toRadius = Math.max(0, toRect.borderRadius ?? 0);
  const borderRadius = Number(lerp(fromRadius, toRadius, e).toFixed(2));

  const outgoingOpacity = Number(clamp(1 - e * 1.15, 0, 1).toFixed(4));
  const incomingOpacity = Number(clamp(e * 1.15 - 0.15, 0, 1).toFixed(4));

  const transform =
    p <= 0.0001
      ? "none"
      : `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`;

  return {
    translateX,
    translateY,
    scaleX,
    scaleY,
    borderRadius,
    outgoingOpacity,
    incomingOpacity,
    transform,
  };
}

function collectMorphIdsFromNodes(
  nodes: readonly ComponentNode[],
  out: Set<string>
): void {
  for (const node of nodes) {
    if ("morphId" in node && typeof node.morphId === "string" && node.morphId.trim()) {
      out.add(node.morphId.trim());
    }
    if ("children" in node && Array.isArray(node.children)) {
      collectMorphIdsFromNodes(node.children, out);
    }
    if ("left" in node && Array.isArray(node.left)) {
      collectMorphIdsFromNodes(node.left, out);
    }
    if ("right" in node && Array.isArray(node.right)) {
      collectMorphIdsFromNodes(node.right, out);
    }
  }
}

/**
 * Finds all `morphId` strings present in BOTH consecutive scenes.
 */
export function findSharedMorphIds(
  outgoingScene: Pick<CompiledScene, "children">,
  incomingScene: Pick<CompiledScene, "children">
): string[] {
  const outSet = new Set<string>();
  const inSet = new Set<string>();
  collectMorphIdsFromNodes(outgoingScene.children, outSet);
  collectMorphIdsFromNodes(incomingScene.children, inSet);
  const shared: string[] = [];
  for (const id of outSet) {
    if (inSet.has(id)) shared.push(id);
  }
  return shared.sort();
}
