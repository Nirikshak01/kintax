import { computeGridItemTiming, getSubTargetIdsForNode } from "../../lang/targets";
import type { AspectRatio, CompiledTimeline, ComponentNode } from "../../lang/types";
import { resolveTarget } from "../components/targets";
import {
  collectDomElementsForCollision,
  computeCollisions,
  rectToSimple,
  resolveFontTargetElement,
  resolveMeasureElement,
  runKintaxAudit,
  type AuditIssue,
  type CollisionCandidate,
  type KintaxInspectCollision,
  type RectBounds,
} from "./audit";

export type { CollisionCandidate, KintaxInspectCollision, RectBounds };
export { computeCollisions };

export interface KintaxInspectStage {
  width: number;
  height: number;
  aspect: AspectRatio;
}

export interface KintaxInspectSubTarget {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KintaxInspectTiming {
  enterStart: number;
  enterEnd: number;
}

export interface KintaxInspectElement {
  id: string;
  component: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  opacity: number;
  fontFamily: string;
  fontSize: number;
  fontPx: number;
  lineHeight: number;
  textOverflow: boolean;
  clippedByStage: boolean;
  inSafeArea: boolean;
  inCaptionZone: boolean;
  subTargets?: KintaxInspectSubTarget[];
  timing?: KintaxInspectTiming;
}

export interface KintaxInspectCursor {
  x: number;
  y: number;
  targetId: string;
  targetHit: boolean;
  clicking: boolean;
}

export interface KintaxInspectResult {
  time: number;
  frame: number;
  sceneId: string;
  sceneLocalTime: number;
  stage: KintaxInspectStage;
  elements: KintaxInspectElement[];
  cursor: KintaxInspectCursor | null;
  collisions: KintaxInspectCollision[];
  issues: AuditIssue[];
}

export interface InspectRuntimeContext {
  time: number;
  fps: number;
  width: number;
  height: number;
  aspect: AspectRatio;
  timeline: CompiledTimeline | null;
}

function round2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/**
 * Pure bounds classification helper for stage clipping, 6% safe area, and bottom 14% caption zone.
 */
export function computeRectBoundsFlags(
  rect: RectBounds,
  stage: { width: number; height: number },
  isSubtitle = false,
  tol = 2
): {
  clippedByStage: boolean;
  inSafeArea: boolean;
  inCaptionZone: boolean;
} {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;

  const clippedByStage =
    rect.x < -tol ||
    rect.y < -tol ||
    right > stage.width + tol ||
    bottom > stage.height + tol;

  const safeLeft = stage.width * 0.06;
  const safeRight = stage.width * 0.94;
  const safeTop = stage.height * 0.06;
  const safeBottom = stage.height * 0.94;

  const inSafeArea =
    rect.x >= safeLeft - tol &&
    right <= safeRight + tol &&
    rect.y >= safeTop - tol &&
    bottom <= safeBottom + tol;

  const captionZoneTop = stage.height * 0.86;
  const inCaptionZone = !isSubtitle && bottom > captionZoneTop + tol;

  return {
    clippedByStage,
    inSafeArea,
    inCaptionZone,
  };
}

/**
 * Pure hit-test helper checking whether a cursor hotspot point lands inside a target rect.
 */
export function computeCursorHitTest(
  cursor: { x: number; y: number },
  target: RectBounds | null | undefined,
  tolerance = 2
): boolean {
  if (!target || target.width <= 0 || target.height <= 0) {
    return false;
  }
  return (
    cursor.x >= target.x - tolerance &&
    cursor.x <= target.x + target.width + tolerance &&
    cursor.y >= target.y - tolerance &&
    cursor.y <= target.y + target.height + tolerance
  );
}

function resolveZIndex(el: Element, boundary: Element): number {
  let cur: Element | null = el;
  while (cur && cur !== boundary) {
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const z = window.getComputedStyle(cur).zIndex;
      if (z && z !== "auto") {
        const parsed = Number.parseInt(z, 10);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
    cur = cur.parentElement;
  }
  return 0;
}

const TEXT_OVERFLOW_LEAF_SELECTOR =
  '[data-component="KineticText"], [data-component="RichText"], [data-component="Badge"], [data-component="CommandPill"], [data-component="SubtitleTrack"], [data-callout-pill="true"], pre';

function nodeHasDirectText(el: Element): boolean {
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === 3 && (child.textContent ?? "").trim().length > 0) {
      return true;
    }
  }
  return false;
}

function checkElementTextOverflow(el: Element, component: string): boolean {
  if (component === "Ticker") return false;
  if (typeof window === "undefined" || typeof window.getComputedStyle !== "function") {
    return false;
  }

  const checkNode = (node: Element): boolean => {
    const cs = window.getComputedStyle(node);
    const hEl = node as HTMLElement;
    const clipsX =
      cs.overflowX === "hidden" ||
      cs.overflowX === "clip" ||
      cs.overflow === "hidden" ||
      cs.overflow === "clip" ||
      cs.textOverflow === "ellipsis";
    if (clipsX && hEl.clientWidth > 0 && hEl.scrollWidth > hEl.clientWidth + 4) {
      return true;
    }
    const clipsY =
      cs.overflowY === "hidden" ||
      cs.overflowY === "clip" ||
      cs.overflow === "hidden" ||
      cs.overflow === "clip";
    if (clipsY && hEl.clientHeight > 0 && hEl.scrollHeight > hEl.clientHeight + 4) {
      return true;
    }
    return false;
  };

  const walk = (node: Element, isRoot: boolean): boolean => {
    if (!isRoot && node.hasAttribute("data-kintax-id")) return false;
    if (
      node.getAttribute("data-component") === "Ticker" ||
      node.getAttribute("data-audit-ignore") === "true" ||
      node.getAttribute("aria-hidden") === "true"
    ) {
      return false;
    }
    const hasText =
      node.matches(TEXT_OVERFLOW_LEAF_SELECTOR) || nodeHasDirectText(node);
    if (hasText && (node.textContent ?? "").trim().length > 0 && checkNode(node)) {
      return true;
    }
    for (let i = 0; i < node.children.length; i++) {
      if (walk(node.children[i], false)) return true;
    }
    return false;
  };

  return walk(el, true);
}

/**
 * Live DOM layout & bbox inspector exposed at `window.__KINTAX_INSPECT__()`.
 */
export function runKintaxInspect(
  ctx: InspectRuntimeContext
): KintaxInspectResult {
  const fps = ctx.fps > 0 ? ctx.fps : 30;
  const frame = Math.round(ctx.time * fps);
  const stageMeta: KintaxInspectStage = {
    width: ctx.width,
    height: ctx.height,
    aspect: ctx.aspect,
  };

  const emptyResult = (sceneId = "", sceneLocalTime = 0): KintaxInspectResult => ({
    time: round2(ctx.time),
    frame,
    sceneId,
    sceneLocalTime: round2(sceneLocalTime),
    stage: stageMeta,
    elements: [],
    cursor: null,
    collisions: [],
    issues: [],
  });

  if (typeof document === "undefined") {
    return emptyResult();
  }

  const stageEl = document.querySelector("[data-kintax-stage]") as HTMLElement | null;
  if (!stageEl) {
    return emptyResult();
  }

  const sceneLayers = Array.from(
    stageEl.querySelectorAll<HTMLElement>("[data-scene-id]")
  );
  const soleScene = sceneLayers.find(
    (s) =>
      s.getAttribute("data-scene-role") === "sole" &&
      s.getAttribute("data-audit-ignore") !== "true"
  );
  const activeLayer =
    soleScene ?? sceneLayers[sceneLayers.length - 1] ?? null;

  const sceneId = activeLayer?.getAttribute("data-scene-id") ?? "";
  const compiledScene = ctx.timeline?.scenes.find((s) => s.id === sceneId);
  const sceneLocalTime = compiledScene
    ? Math.max(0, ctx.time - compiledScene.startTime)
    : 0;

  const stageDomRect = rectToSimple(stageEl.getBoundingClientRect());
  if (!activeLayer || stageDomRect.width <= 0 || stageDomRect.height <= 0) {
    return emptyResult(sceneId, sceneLocalTime);
  }

  const scaleX = stageMeta.width / stageDomRect.width;
  const scaleY = stageMeta.height / stageDomRect.height;

  const toStageRect = (r: DOMRect | ClientRect): RectBounds => ({
    x: round2((r.left - stageDomRect.left) * scaleX),
    y: round2((r.top - stageDomRect.top) * scaleY),
    width: round2(r.width * scaleX),
    height: round2(r.height * scaleY),
  });

  // Index AST nodes in the active scene for sub-target lookup and exact entrance timing
  const nodeMetaMap = new Map<
    string,
    { node: ComponentNode; enterStart: number; enterEnd: number }
  >();
  if (compiledScene) {
    const walkNodes = (
      nodes: ComponentNode[],
      parentDelay = 0,
      gridCardTiming?: { cardDelay: number; cardDuration: number; enterEnd: number }
    ) => {
      for (const n of nodes) {
        if (n.kind === "Camera" || n.kind === "Backdrop") continue;
        const ownDelay = "delay" in n ? (n.delay ?? 0) : 0;
        const ownDur = "duration" in n ? (n.duration ?? 0) : 0;
        const enterStart = gridCardTiming
          ? gridCardTiming.cardDelay
          : Number((parentDelay + ownDelay).toFixed(4));
        const enterEnd = gridCardTiming
          ? gridCardTiming.enterEnd
          : Number((enterStart + ownDur).toFixed(4));
        nodeMetaMap.set(n.id, { node: n, enterStart, enterEnd });

        const effDelay = parentDelay + ownDelay;
        if (n.kind === "BentoGrid" || n.kind === "PosterGrid") {
          n.children.forEach((child, idx) => {
            const ct = computeGridItemTiming(effDelay, idx, n.stagger, n.children.length);
            walkNodes([child], ct.cardDelay, ct);
          });
        } else if ("children" in n && Array.isArray(n.children)) {
          walkNodes(n.children as ComponentNode[], effDelay);
        }
        if (n.kind === "CompareSplit") {
          walkNodes(n.left, effDelay);
          walkNodes(n.right, effDelay);
        }
      }
    };
    walkNodes(compiledScene.children, 0);
  }

  const { items: collectedItems, collisions } = collectDomElementsForCollision(
    activeLayer,
    stageDomRect,
    stageMeta
  );

  const elements: KintaxInspectElement[] = collectedItems.map((entry) => {
    const cs = window.getComputedStyle(entry.measureEl);
    const opacity = parseFloat(cs.opacity || "1");
    const isSubtitle = entry.component === "SubtitleTrack";
    const flags = computeRectBoundsFlags(entry.bounds, stageMeta, isSubtitle);

    const fontTarget = resolveFontTargetElement(entry.measureEl, entry.component);
    const fontCs =
      fontTarget === entry.measureEl ? cs : window.getComputedStyle(fontTarget);
    const fontSizeRaw = parseFloat(fontCs.fontSize || "0");
    const fontPx = Number.isFinite(fontSizeRaw) ? round2(fontSizeRaw * scaleY) : 0;

    let lineHeight = 0;
    if (fontCs.lineHeight === "normal") {
      lineHeight = round2(fontPx * 1.2);
    } else {
      const lhRaw = parseFloat(fontCs.lineHeight || "0");
      lineHeight = Number.isFinite(lhRaw) ? round2(lhRaw * scaleY) : 0;
    }

    const meta = nodeMetaMap.get(entry.id);
    let subTargets: KintaxInspectSubTarget[] | undefined;
    if (meta) {
      const subIds = getSubTargetIdsForNode(meta.node);
      if (subIds.length > 0) {
        const resolvedSubs: KintaxInspectSubTarget[] = [];
        for (const subId of subIds) {
          const subEl = resolveTarget(activeLayer, subId);
          if (!subEl) continue;
          const r = toStageRect(subEl.getBoundingClientRect());
          if (r.width <= 0 || r.height <= 0) continue;
          resolvedSubs.push({
            id: subId,
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          });
        }
        if (resolvedSubs.length > 0) {
          subTargets = resolvedSubs;
        }
      }
    }

    return {
      id: entry.id,
      component: entry.component,
      x: entry.bounds.x,
      y: entry.bounds.y,
      width: entry.bounds.width,
      height: entry.bounds.height,
      zIndex: resolveZIndex(entry.measureEl, activeLayer),
      opacity: Number((Number.isFinite(opacity) ? opacity : 1).toFixed(3)),
      fontFamily: fontCs.fontFamily || cs.fontFamily || "",
      fontSize: fontPx,
      fontPx,
      lineHeight,
      textOverflow: checkElementTextOverflow(entry.measureEl, entry.component),
      clippedByStage: flags.clippedByStage,
      inSafeArea: flags.inSafeArea,
      inCaptionZone: flags.inCaptionZone,
      ...(subTargets ? { subTargets } : {}),
      ...(meta ? { timing: { enterStart: meta.enterStart, enterEnd: meta.enterEnd } } : {}),
    };
  });

  // Active CursorClick / CursorDrag inspection
  let cursor: KintaxInspectCursor | null = null;
  const hotspots = Array.from(
    activeLayer.querySelectorAll<HTMLElement>(
      '[data-component="CursorClick"] [data-cursor-hotspot="true"], [data-component="CursorDrag"] [data-cursor-hotspot="true"]'
    )
  );
  if (hotspots.length > 0) {
    const hotspotEl = hotspots[hotspots.length - 1];
    const cursorRoot = hotspotEl.closest(
      '[data-component="CursorClick"], [data-component="CursorDrag"]'
    );
    const xPct = parseFloat(hotspotEl.getAttribute("data-x-pct") || "");
    const yPct = parseFloat(hotspotEl.getAttribute("data-y-pct") || "");
    const hotspotRect = hotspotEl.getBoundingClientRect();

    const cx = Number.isFinite(xPct)
      ? round2((xPct / 100) * stageMeta.width)
      : round2((hotspotRect.left - stageDomRect.left) * scaleX);
    const cy = Number.isFinite(yPct)
      ? round2((yPct / 100) * stageMeta.height)
      : round2((hotspotRect.top - stageDomRect.top) * scaleY);

    const targetId = cursorRoot?.getAttribute("data-cursor-target") ?? "";
    const clicking =
      cursorRoot?.getAttribute("data-clicked") === "true" ||
      cursorRoot?.getAttribute("data-grabbing") === "true";

    let targetHit = false;
    if (targetId) {
      const targetEl = resolveTarget(activeLayer, targetId, {
        preferCopyButton: true,
      });
      if (targetEl) {
        const hitEl = targetId.includes(":")
          ? targetEl
          : targetEl.matches('[data-command-copy-button="true"]')
            ? targetEl
            : resolveMeasureElement(targetEl);
        const hitRect = toStageRect(hitEl.getBoundingClientRect());
        targetHit = computeCursorHitTest({ x: cx, y: cy }, hitRect);
      }
    }

    cursor = {
      x: cx,
      y: cy,
      targetId,
      targetHit,
      clicking,
    };
  }

  const audit = runKintaxAudit();
  const issues = [...audit.issues];
  for (const col of collisions) {
    const exists = issues.some(
      (iss) =>
        iss.type === "text-overlap" &&
        ((iss.ids[0] === col.a && iss.ids[1] === col.b) ||
          (iss.ids[0] === col.b && iss.ids[1] === col.a))
    );
    if (!exists) {
      issues.push({
        type: "text-overlap",
        ids: [col.a, col.b],
        detail: `${col.a} and ${col.b} collide (${col.overlapPx}px overlap, ${col.overlapArea}px² area)`,
      });
    }
  }

  return {
    time: round2(ctx.time),
    frame,
    sceneId,
    sceneLocalTime: round2(sceneLocalTime),
    stage: stageMeta,
    elements,
    cursor,
    collisions,
    issues,
  };
}
