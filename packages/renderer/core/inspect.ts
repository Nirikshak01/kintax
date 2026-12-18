import type { AspectRatio, CompiledTimeline } from "../../lang/types";
import {
  isIgnoredElement,
  rectToSimple,
  runKintaxAudit,
  type AuditIssue,
} from "./audit";

export interface KintaxInspectStage {
  width: number;
  height: number;
  aspect: AspectRatio;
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
  lineHeight: number;
  textOverflow: boolean;
  clippedByStage: boolean;
  inSafeArea: boolean;
  inCaptionZone: boolean;
}

export interface KintaxInspectCursor {
  x: number;
  y: number;
  targetId: string;
  targetHit: boolean;
  clicking: boolean;
}

export interface KintaxInspectCollision {
  a: string;
  b: string;
  overlapPx: number;
  overlapArea: number;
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

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CollisionCandidate extends RectBounds {
  id: string;
  compareSplitId?: string | null;
  comparePane?: string | null;
  isAncestor?: (otherIndex: number) => boolean;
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
 * Pure collision detector for non-ancestor visible elements.
 */
export function computeCollisions(
  items: CollisionCandidate[],
  minOverlapPx = 2
): KintaxInspectCollision[] {
  const collisions: KintaxInspectCollision[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a.id === b.id) continue;
      if (a.isAncestor?.(j) || b.isAncestor?.(i)) continue;

      if (
        a.compareSplitId &&
        a.compareSplitId === b.compareSplitId &&
        a.comparePane &&
        b.comparePane &&
        a.comparePane !== b.comparePane
      ) {
        continue;
      }

      const ix =
        Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const iy =
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);

      if (ix > minOverlapPx && iy > minOverlapPx) {
        collisions.push({
          a: a.id,
          b: b.id,
          overlapPx: round2(Math.min(ix, iy)),
          overlapArea: round2(ix * iy),
        });
      }
    }
  }

  return collisions;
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

function hasIgnoredAncestorWithin(el: Element, boundary: Element): boolean {
  let cur: Element | null = el.parentElement;
  while (cur && cur !== boundary) {
    if (
      cur.getAttribute("data-audit-ignore") === "true" ||
      cur.getAttribute("aria-hidden") === "true"
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function resolveMeasureElement(kintaxEl: Element): Element {
  if (kintaxEl.hasAttribute("data-component")) {
    return kintaxEl;
  }
  const firstChild = kintaxEl.firstElementChild;
  if (
    kintaxEl.children.length === 1 &&
    firstChild &&
    firstChild.hasAttribute("data-component")
  ) {
    const comp = firstChild.getAttribute("data-component");
    if (comp === "Pin" || comp === "Overlay") {
      return firstChild.firstElementChild ?? firstChild;
    }
    if (comp === "Callout") {
      return (
        firstChild.querySelector('[data-callout-pill="true"]') ?? firstChild
      );
    }
    return firstChild;
  }
  return kintaxEl;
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
  '[data-component="KineticText"], [data-component="RichText"], [data-component="Badge"], [data-component="CommandPill"], [data-component="SubtitleTrack"], pre';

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

  const kintaxNodes = Array.from(
    activeLayer.querySelectorAll<HTMLElement>("[data-kintax-id]")
  );

  interface CollectedEntry {
    element: KintaxInspectElement;
    domEl: Element;
    compareSplitEl: Element | null;
    comparePane: string | null;
  }

  const collected: CollectedEntry[] = [];

  for (const kintaxEl of kintaxNodes) {
    const id = kintaxEl.getAttribute("data-kintax-id")?.trim();
    if (!id) continue;
    if (hasIgnoredAncestorWithin(kintaxEl, activeLayer)) continue;
    if (isIgnoredElement(kintaxEl)) continue;

    const measureEl = resolveMeasureElement(kintaxEl);
    if (measureEl !== kintaxEl && isIgnoredElement(measureEl)) continue;

    // Callout pill stays invisible until anchored
    if (
      measureEl.getAttribute("data-callout-pill") === "true" &&
      measureEl.closest('[data-component="Callout"]')?.getAttribute("data-anchored") === "false"
    ) {
      continue;
    }

    const domRect = measureEl.getBoundingClientRect();
    if (domRect.width <= 0.5 || domRect.height <= 0.5) continue;

    const cs = window.getComputedStyle(measureEl);
    const opacity = parseFloat(cs.opacity || "1");
    if (Number.isFinite(opacity) && opacity <= 0.05) continue;

    const compEl =
      measureEl.closest("[data-component]") ??
      kintaxEl.querySelector("[data-component]");
    const component = compEl?.getAttribute("data-component") ?? "Element";
    const stageBounds = toStageRect(domRect);
    const isSubtitle = component === "SubtitleTrack";
    const flags = computeRectBoundsFlags(stageBounds, stageMeta, isSubtitle);

    const fontSizeRaw = parseFloat(cs.fontSize || "0");
    const fontSize = Number.isFinite(fontSizeRaw) ? round2(fontSizeRaw * scaleY) : 0;
    let lineHeight = 0;
    if (cs.lineHeight === "normal") {
      lineHeight = round2(fontSize * 1.2);
    } else {
      const lhRaw = parseFloat(cs.lineHeight || "0");
      lineHeight = Number.isFinite(lhRaw) ? round2(lhRaw * scaleY) : 0;
    }

    collected.push({
      element: {
        id,
        component,
        x: stageBounds.x,
        y: stageBounds.y,
        width: stageBounds.width,
        height: stageBounds.height,
        zIndex: resolveZIndex(measureEl, activeLayer),
        opacity: Number((Number.isFinite(opacity) ? opacity : 1).toFixed(3)),
        fontFamily: cs.fontFamily || "",
        fontSize,
        lineHeight,
        textOverflow: checkElementTextOverflow(measureEl, component),
        clippedByStage: flags.clippedByStage,
        inSafeArea: flags.inSafeArea,
        inCaptionZone: flags.inCaptionZone,
      },
      domEl: kintaxEl,
      compareSplitEl: kintaxEl.closest('[data-component="CompareSplit"]'),
      comparePane:
        kintaxEl.closest("[data-compare-pane]")?.getAttribute("data-compare-pane") ??
        null,
    });
  }

  // Pairwise collisions among non-ancestor visible elements
  const splitIdMap = new Map<Element, string>();
  let nextSplitIdx = 1;
  const getSplitId = (el: Element | null): string | null => {
    if (!el) return null;
    let sid = splitIdMap.get(el);
    if (!sid) {
      sid = `split_${nextSplitIdx++}`;
      splitIdMap.set(el, sid);
    }
    return sid;
  };

  const candidates: CollisionCandidate[] = collected.map((entry) => ({
    id: entry.element.id,
    x: entry.element.x,
    y: entry.element.y,
    width: entry.element.width,
    height: entry.element.height,
    compareSplitId: getSplitId(entry.compareSplitEl),
    comparePane: entry.comparePane,
    isAncestor: (otherIdx: number) =>
      entry.domEl.contains(collected[otherIdx].domEl),
  }));

  const collisions = computeCollisions(candidates);

  // Active CursorClick inspection
  let cursor: KintaxInspectCursor | null = null;
  const hotspots = Array.from(
    activeLayer.querySelectorAll<HTMLElement>(
      '[data-component="CursorClick"] [data-cursor-hotspot="true"]'
    )
  );
  if (hotspots.length > 0) {
    const hotspotEl = hotspots[hotspots.length - 1];
    const cursorRoot = hotspotEl.closest('[data-component="CursorClick"]');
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
    const clicking = cursorRoot?.getAttribute("data-clicked") === "true";

    let targetHit = false;
    if (targetId) {
      const safeId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(targetId)
          : targetId.replace(/"/g, '\\"');
      const targetEl = activeLayer.querySelector(
        `[data-kintax-id="${safeId}"]`
      ) as HTMLElement | null;
      if (targetEl) {
        const copyBtn = targetEl.matches('[data-command-copy-button="true"]')
          ? targetEl
          : (targetEl.querySelector(
              '[data-command-copy-button="true"]'
            ) as HTMLElement | null);
        const hitEl = copyBtn ?? resolveMeasureElement(targetEl);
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

  return {
    time: round2(ctx.time),
    frame,
    sceneId,
    sceneLocalTime: round2(sceneLocalTime),
    stage: stageMeta,
    elements: collected.map((c) => c.element),
    cursor,
    collisions,
    issues: audit.issues,
  };
}
