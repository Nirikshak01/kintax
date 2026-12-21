import { computeContrastRatio, parseColorRgba } from "./themes";

export type AuditIssueType =
  | "text-clipped"
  | "text-overlap"
  | "caption-zone-overlap"
  | "low-contrast"
  | "TEXT_TOO_SMALL";

export interface AuditIssue {
  type: AuditIssueType;
  ids: string[];
  detail: string;
}

export interface KintaxAuditResult {
  sceneId: string;
  issues: AuditIssue[];
}

export type AuditTextRole = "hero" | "title" | "xl" | "normal";

export interface AuditBox {
  id: string;
  label: string;
  rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  isText: boolean;
  isTicker?: boolean;
  component?: string;
  fontPx?: number;
  textRole?: AuditTextRole;
  overflowClipped?: boolean;
  overflowDetail?: string;
  el: Element;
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

export interface KintaxInspectCollision {
  a: string;
  b: string;
  overlapPx: number;
  overlapArea: number;
}

const ATOMIC_TEXT_SELECTOR =
  '[data-component="KineticText"], [data-component="RichText"], [data-component="Badge"], [data-component="CommandPill"], [data-component="SubtitleTrack"], [data-callout-pill="true"], pre';

const TEXT_SIZE_AUDITED_COMPONENTS = new Set([
  "KineticText",
  "RichText",
  "Badge",
  "CommandPill",
  "Callout",
]);

const VISUAL_COMPONENT_SELECTOR = [
  '[data-component="Badge"]',
  '[data-component="Icon"]',
  '[data-component="LogoRow"]',
  '[data-component="CommandPill"]',
  '[data-component="RichText"]',
  '[data-component="PromptBox"]',
  '[data-component="SelectionBox"]',
  '[data-component="DepthStack"]',
  '[data-component="MetricCounter"]',
  '[data-component="DeviceFrame"]',
  '[data-component="CodeBlock"]',
  '[data-component="MediaCutout"]',
  '[data-component="Chart"]',
  '[data-component="NodeFlow"]',
  '[data-component="TimelineUI"]',
  '[data-component="AudioWave"]',
  '[data-component="VectorStage"]',
  '[data-component="ChatBubble"]',
  '[data-component="CompareSplit"]',
  '[data-component="Ticker"]',
  '[data-component="VideoClip"]',
  '[data-component="KineticText"]',
  '[data-component="AIGlowPrompt"]',
  '[data-component="ChecklistCard"]',
  '[data-component="ContextActionBar"]',
  '[data-component="CTABanner"]',
  '[data-component="OrbitCarousel"]',
  '[data-component="CylinderCarousel"]',
  '[data-component="InspectorPanel"]',
  '[data-component="CardFan3D"]',
  '[data-component="VariableType"]',
  '[data-component="EchoTypeStack"]',
  '[data-component="WaveText"]',
  '[data-component="MaskRevealText"]',
  '[data-component="MotionTrailShape"]',
  '[data-component="KineticCounter"]',
  '[data-component="MicroLoader"]',
  '[data-component="LowerThird"]',
  '[data-component="ChapterCard"]',
  '[data-component="HookBanner"]',
  '[data-component="SocialProofCard"]',
].join(", ");

function round2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function isIgnoredElement(el: Element): boolean {
  if (el.getAttribute("data-audit-ignore") === "true") return true;
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (
    el.getAttribute("data-component") === "Callout" &&
    el.getAttribute("data-anchored") === "false"
  ) {
    return true;
  }
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const cs = window.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return true;
    const op = parseFloat(cs.opacity || "1");
    if (Number.isFinite(op) && op <= 0.05) return true;
  }
  return false;
}

export function hasIgnoredAncestorWithin(el: Element, boundary: Element): boolean {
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

export function resolveMeasureElement(kintaxEl: Element): Element {
  if (kintaxEl.hasAttribute("data-component")) {
    const comp = kintaxEl.getAttribute("data-component");
    if (comp === "Callout") {
      return kintaxEl.querySelector('[data-callout-pill="true"]') ?? kintaxEl;
    }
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
      return firstChild.querySelector('[data-callout-pill="true"]') ?? firstChild;
    }
    return firstChild;
  }
  return kintaxEl;
}

export function resolveFontTargetElement(el: Element, component: string): Element {
  if (component === "CommandPill") {
    return el.querySelector("code, pre") ?? el;
  }
  if (component === "CodeBlock") {
    return el.querySelector("pre, code") ?? el;
  }
  if (component === "Callout") {
    return el.querySelector('[data-callout-pill="true"]') ?? el;
  }
  if (component === "MetricCounter") {
    return el.querySelector("span") ?? el;
  }
  return el;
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

      const ix = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const iy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);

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

export interface CollectedDomCandidate {
  id: string;
  component: string;
  bounds: RectBounds;
  domEl: Element;
  measureEl: Element;
  compareSplitEl: Element | null;
  comparePane: string | null;
}

export function collectDomElementsForCollision(
  activeLayer: Element,
  stageDomRect: { left: number; top: number; width: number; height: number },
  targetStageSize: { width: number; height: number }
): { items: CollectedDomCandidate[]; collisions: KintaxInspectCollision[] } {
  const scaleX = targetStageSize.width / stageDomRect.width;
  const scaleY = targetStageSize.height / stageDomRect.height;

  const toStageRect = (r: DOMRect | ClientRect): RectBounds => ({
    x: round2((r.left - stageDomRect.left) * scaleX),
    y: round2((r.top - stageDomRect.top) * scaleY),
    width: round2(r.width * scaleX),
    height: round2(r.height * scaleY),
  });

  const kintaxNodes = Array.from(
    activeLayer.querySelectorAll<HTMLElement>("[data-kintax-id]")
  );

  const items: CollectedDomCandidate[] = [];

  for (const kintaxEl of kintaxNodes) {
    const id = kintaxEl.getAttribute("data-kintax-id")?.trim();
    if (!id || id.includes(":")) continue;
    if (hasIgnoredAncestorWithin(kintaxEl, activeLayer)) continue;
    if (isIgnoredElement(kintaxEl)) continue;

    const measureEl = resolveMeasureElement(kintaxEl);
    if (measureEl !== kintaxEl && isIgnoredElement(measureEl)) continue;

    if (
      measureEl.getAttribute("data-callout-pill") === "true" &&
      measureEl.closest('[data-component="Callout"]')?.getAttribute("data-anchored") === "false"
    ) {
      continue;
    }

    const domRect = measureEl.getBoundingClientRect();
    if (domRect.width <= 0.5 || domRect.height <= 0.5) continue;

    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const cs = window.getComputedStyle(measureEl);
      const opacity = parseFloat(cs.opacity || "1");
      if (Number.isFinite(opacity) && opacity <= 0.05) continue;
    }

    const compEl =
      measureEl.closest("[data-component]") ??
      kintaxEl.querySelector("[data-component]");
    const component = measureEl.hasAttribute("data-callout-pill")
      ? "Callout"
      : (compEl?.getAttribute("data-component") ?? "Element");

    items.push({
      id,
      component,
      bounds: toStageRect(domRect),
      domEl: kintaxEl,
      measureEl,
      compareSplitEl: kintaxEl.closest('[data-component="CompareSplit"]'),
      comparePane:
        kintaxEl.closest("[data-compare-pane]")?.getAttribute("data-compare-pane") ??
        null,
    });
  }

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

  const candidates: CollisionCandidate[] = items.map((entry) => ({
    id: entry.id,
    x: entry.bounds.x,
    y: entry.bounds.y,
    width: entry.bounds.width,
    height: entry.bounds.height,
    compareSplitId: getSplitId(entry.compareSplitEl),
    comparePane: entry.comparePane,
    isAncestor: (otherIdx: number) => entry.domEl.contains(items[otherIdx].domEl),
  }));

  return {
    items,
    collisions: computeCollisions(candidates),
  };
}

function hasDirectText(el: Element): boolean {
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === 3 && (child.textContent ?? "").trim().length > 0) {
      return true;
    }
  }
  return false;
}

function resolveAuditId(el: Element): string {
  const kintaxEl = el.closest("[data-kintax-id]");
  const kintaxId = kintaxEl?.getAttribute("data-kintax-id");
  const comp = el.closest("[data-component]")?.getAttribute("data-component");
  if (kintaxId) {
    return kintaxId;
  }
  if (comp) {
    return comp;
  }
  const txt = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
  return txt ? `node:${txt}` : el.tagName.toLowerCase();
}

function resolveComponentName(el: Element): string | undefined {
  if (el.hasAttribute("data-callout-pill")) return "Callout";
  return el.getAttribute("data-component") ??
    el.closest("[data-component]")?.getAttribute("data-component") ??
    undefined;
}

function resolveTextRole(el: Element, component: string | undefined): AuditTextRole {
  if (component === "KineticText") {
    const variant = el.getAttribute("data-variant");
    if (
      variant === "hero" ||
      variant === "poster-slam" ||
      variant === "outline-stroke"
    ) {
      return "hero";
    }
    if (variant === "title" || variant === "headline") {
      return "title";
    }
  } else if (component === "RichText") {
    if (el.getAttribute("data-size") === "xl") {
      return "xl";
    }
  }
  return "normal";
}

export function rectToSimple(r: DOMRect | ClientRect) {
  return {
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

function hasOverlapIssue(issues: AuditIssue[], a: string, b: string): boolean {
  return issues.some(
    (iss) =>
      iss.type === "text-overlap" &&
      ((iss.ids[0] === a && iss.ids[1] === b) ||
        (iss.ids[0] === b && iss.ids[1] === a))
  );
}

/**
 * Pure audit evaluator operating on pre-measured boxes + stage bounds
 * (used both by unit tests and the live DOM `__KINTAX_AUDIT__()` walker).
 */
export function evaluateAuditBoxes(params: {
  sceneId: string;
  stageRect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  hasBottomCaptions: boolean;
  is1080pStage?: boolean;
  boxes: AuditBox[];
}): KintaxAuditResult {
  const { sceneId, stageRect, hasBottomCaptions, is1080pStage, boxes } = params;
  const issues: AuditIssue[] = [];
  const tol = 2;

  const safeLeft = stageRect.left + stageRect.width * 0.06;
  const safeRight = stageRect.right - stageRect.width * 0.06;
  const safeTop = stageRect.top + stageRect.height * 0.06;
  const safeBottom = stageRect.bottom - stageRect.height * 0.06;
  const captionZoneTop = stageRect.top + stageRect.height * 0.86;

  const minStageDim = Math.min(stageRect.width, stageRect.height);
  const is1080pClass =
    is1080pStage !== undefined
      ? is1080pStage
      : minStageDim >= 900 || minStageDim <= 0;

  // 1. Text clipped by stage bounds, 6% safe area, CSS overflow, or font too small
  for (const box of boxes) {
    if (!box.isText) continue;
    const { rect } = box;

    if (box.overflowClipped) {
      issues.push({
        type: "text-clipped",
        ids: [box.id],
        detail: box.overflowDetail ?? `${box.id} text overflows clipped container`,
      });
    }

    if (
      typeof box.fontPx === "number" &&
      Number.isFinite(box.fontPx) &&
      box.fontPx > 0 &&
      (!box.component || TEXT_SIZE_AUDITED_COMPONENTS.has(box.component))
    ) {
      if (box.fontPx < 26) {
        issues.push({
          type: "TEXT_TOO_SMALL",
          ids: [box.id],
          detail: `${box.id} (${box.component ?? "Text"}) font size ${box.fontPx.toFixed(1)}px is below 26px minimum`,
        });
      } else if (
        is1080pClass &&
        (box.textRole === "hero" ||
          box.textRole === "title" ||
          box.textRole === "xl") &&
        box.fontPx < 44
      ) {
        issues.push({
          type: "TEXT_TOO_SMALL",
          ids: [box.id],
          detail: `${box.id} (${box.component ?? "Text"} ${box.textRole}) font size ${box.fontPx.toFixed(1)}px is below 44px display minimum`,
        });
      }
    }

    const outsideStage =
      rect.left < stageRect.left - tol ||
      rect.right > stageRect.right + tol ||
      rect.top < stageRect.top - tol ||
      rect.bottom > stageRect.bottom + tol;

    const isSubtitle = box.el.closest('[data-component="SubtitleTrack"]') !== null;
    const outsideSafeArea =
      !isSubtitle &&
      (rect.left < safeLeft - tol ||
        rect.right > safeRight + tol ||
        rect.top < safeTop - tol ||
        rect.bottom > safeBottom + tol);

    if (outsideStage) {
      issues.push({
        type: "text-clipped",
        ids: [box.id],
        detail: `${box.id} (${box.label}) extends outside stage bounds`,
      });
    } else if (outsideSafeArea) {
      issues.push({
        type: "text-clipped",
        ids: [box.id],
        detail: `${box.id} (${box.label}) violates 6% stage safe area`,
      });
    }
  }

  // 2. Pairwise overlaps for text & non-container visual components (ignoring parent/child & opposite CompareSplit panes)
  const layoutContainers = new Set([
    "CenterStack",
    "Split",
    "BentoGrid",
    "PosterGrid",
    "SafeZone",
    "NeonBorderBox",
    "GlassCard",
    "ParallaxLayer",
    "TiltStage3D",
    "SwissGridFrame",
    "StaggeredGridMask",
    "SplitScreenClip",
  ]);
  const overlapBoxes = boxes.filter(
    (b) =>
      (b.isText || !layoutContainers.has(b.component ?? "")) &&
      !b.el.closest('[data-component="SubtitleTrack"]')
  );
  for (let i = 0; i < overlapBoxes.length; i++) {
    for (let j = i + 1; j < overlapBoxes.length; j++) {
      const a = overlapBoxes[i];
      const b = overlapBoxes[j];
      if (a.el === b.el) continue;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;

      const splitA = a.el.closest('[data-component="CompareSplit"]');
      const splitB = b.el.closest('[data-component="CompareSplit"]');
      if (splitA && splitA === splitB) {
        const paneA = a.el.closest("[data-compare-pane]");
        const paneB = b.el.closest("[data-compare-pane]");
        if (paneA && paneB && paneA !== paneB) {
          continue;
        }
      }

      const ix =
        Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const iy =
        Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (ix > 3 && iy > 3) {
        if (!hasOverlapIssue(issues, a.id, b.id)) {
          issues.push({
            type: "text-overlap",
            ids: [a.id, b.id],
            detail: `${a.id} and ${b.id} overlap by ${Math.round(ix)}x${Math.round(iy)}px`,
          });
        }
      }
    }
  }

  // 3. Caption zone overlap (bottom 14% while captions are on)
  if (hasBottomCaptions) {
    for (const box of boxes) {
      if (box.el.closest('[data-component="SubtitleTrack"]')) continue;
      if (box.rect.bottom > captionZoneTop + tol) {
        issues.push({
          type: "caption-zone-overlap",
          ids: [box.id],
          detail: `${box.id} enters bottom 14% caption zone while captions are active`,
        });
      }
    }
  }

  return { sceneId, issues };
}

/**
 * Live browser DOM inspector exposed at `window.__KINTAX_AUDIT__()`.
 */
export function runKintaxAudit(): KintaxAuditResult {
  if (typeof document === "undefined") {
    return { sceneId: "", issues: [] };
  }

  const stageEl = document.querySelector("[data-kintax-stage]") as HTMLElement | null;
  if (!stageEl) {
    return { sceneId: "", issues: [] };
  }

  const sceneLayers = Array.from(
    stageEl.querySelectorAll<HTMLElement>("[data-scene-id]")
  );
  if (sceneLayers.length === 0) {
    return { sceneId: "", issues: [] };
  }

  // Ignore frames during a transition (marked data-audit-ignore / role !== "sole")
  const inTransition = sceneLayers.some(
    (s) =>
      s.getAttribute("data-scene-role") !== "sole" ||
      s.getAttribute("data-audit-ignore") === "true"
  );
  const soleScene = sceneLayers.find(
    (s) =>
      s.getAttribute("data-scene-role") === "sole" &&
      s.getAttribute("data-audit-ignore") !== "true"
  );
  if (inTransition || !soleScene) {
    const firstId =
      sceneLayers[sceneLayers.length - 1]?.getAttribute("data-scene-id") ?? "";
    return { sceneId: firstId, issues: [] };
  }

  const sceneId = soleScene.getAttribute("data-scene-id") ?? "";
  const stageRect = rectToSimple(stageEl.getBoundingClientRect());
  if (stageRect.width <= 0 || stageRect.height <= 0) {
    return { sceneId, issues: [] };
  }

  const minDomDim = Math.min(stageRect.width, stageRect.height);
  const normScale = minDomDim > 0 && minDomDim < 900 ? 1080 / minDomDim : 1;

  const captionsEnabled =
    soleScene.getAttribute("data-scene-has-captions") === "true" ||
    stageEl.getAttribute("data-has-captions") === "true";
  const subEl = stageEl.querySelector('[data-component="SubtitleTrack"]');
  const subPos = subEl?.getAttribute("data-position") ?? "bottom";
  const hasBottomCaptions = captionsEnabled && subPos === "bottom";

  const boxes: AuditBox[] = [];
  const seenEls = new Set<Element>();

  const walk = (el: Element): void => {
    if (isIgnoredElement(el)) return;

    const compType = el.getAttribute("data-component");
    // Ticker marquee internally scrolls items past overflow:hidden; audit Ticker container bounds only
    if (compType === "Ticker") {
      const r = rectToSimple(el.getBoundingClientRect());
      if (r.width > 0.5 && r.height > 0.5 && !seenEls.has(el)) {
        seenEls.add(el);
        boxes.push({
          id: resolveAuditId(el),
          label: (el.textContent ?? "").trim().slice(0, 32),
          rect: r,
          isText: true,
          isTicker: true,
          component: "Ticker",
          el,
        });
      }
      return;
    }

    const rect = rectToSimple(el.getBoundingClientRect());
    const isAtomicText = el.matches(ATOMIC_TEXT_SELECTOR);
    const hasTxt = isAtomicText || hasDirectText(el);

    if (
      rect.width > 0.5 &&
      rect.height > 0.5 &&
      hasTxt &&
      (el.textContent ?? "").trim().length > 0 &&
      !seenEls.has(el)
    ) {
      seenEls.add(el);
      let overflowClipped = false;
      let overflowDetail: string | undefined;
      let fontPx: number | undefined;
      const resolvedComp = resolveComponentName(el);

      if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
        const cs = window.getComputedStyle(el);
        const hEl = el as HTMLElement;
        if (
          (cs.overflowX === "hidden" || cs.overflow === "hidden") &&
          hEl.clientWidth > 0 &&
          hEl.scrollWidth > hEl.clientWidth + 4
        ) {
          overflowClipped = true;
          overflowDetail = `${resolveAuditId(el)} text overflows horizontally (${hEl.scrollWidth}px > ${hEl.clientWidth}px)`;
        }

        const fontEl = resolveFontTargetElement(el, resolvedComp ?? "");
        const fontCs = fontEl === el ? cs : window.getComputedStyle(fontEl);
        const parsedPx = parseFloat(fontCs.fontSize || "0");
        if (Number.isFinite(parsedPx) && parsedPx > 0) {
          fontPx = round2(parsedPx * normScale);
        }
      }

      boxes.push({
        id: resolveAuditId(el),
        label: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32),
        rect,
        isText: true,
        component: resolvedComp,
        fontPx,
        textRole: resolveTextRole(el, resolvedComp),
        overflowClipped,
        overflowDetail,
        el,
      });

      if (isAtomicText) {
        return;
      }
    }

    // Track visual components for caption-zone checks even if they contain sub-elements
    if (
      rect.width > 0.5 &&
      rect.height > 0.5 &&
      el.matches(VISUAL_COMPONENT_SELECTOR) &&
      !seenEls.has(el)
    ) {
      seenEls.add(el);
      boxes.push({
        id: resolveAuditId(el),
        label: compType ?? el.tagName.toLowerCase(),
        rect,
        isText: false,
        component: compType ?? undefined,
        el,
      });
    }

    for (let i = 0; i < el.children.length; i++) {
      walk(el.children[i]);
    }
  };

  walk(soleScene);

  // Also inspect global SubtitleTrack cues outside soleScene if mounted on stage
  if (subEl && !soleScene.contains(subEl) && !isIgnoredElement(subEl)) {
    const r = rectToSimple(subEl.getBoundingClientRect());
    if (r.width > 0.5 && r.height > 0.5) {
      boxes.push({
        id: "SubtitleTrack",
        label: (subEl.textContent ?? "").trim().slice(0, 32),
        rect: r,
        isText: true,
        component: "SubtitleTrack",
        el: subEl,
      });
    }
  }

  const result = evaluateAuditBoxes({
    sceneId,
    stageRect,
    hasBottomCaptions,
    is1080pStage: minDomDim * normScale >= 900,
    boxes,
  });

  // 4. Collision parity with __KINTAX_INSPECT__(): emit every non-ancestor [data-kintax-id] collision
  const normalizedTargetStage = {
    width: round2(stageRect.width * normScale),
    height: round2(stageRect.height * normScale),
  };
  const { collisions } = collectDomElementsForCollision(
    soleScene,
    stageRect,
    normalizedTargetStage
  );
  for (const col of collisions) {
    if (!hasOverlapIssue(result.issues, col.a, col.b)) {
      result.issues.push({
        type: "text-overlap",
        ids: [col.a, col.b],
        detail: `${col.a} and ${col.b} collide (${col.overlapPx}px overlap, ${col.overlapArea}px² area)`,
      });
    }
  }

  // 5. Contrast warnings on text boxes when flat background color can be resolved
  const hasDynamicBgMedia = Boolean(
    soleScene.querySelector(
      '[data-scene-bg-asset="true"], [data-component="MediaBg"], [data-component="VideoClip"]'
    )
  );
  if (!hasDynamicBgMedia && typeof window.getComputedStyle === "function") {
    const seenContrastIds = new Set<string>();
    for (const box of boxes) {
      if (!box.isText || box.isTicker || seenContrastIds.has(box.id)) continue;
      const cs = window.getComputedStyle(box.el);
      if (cs.webkitTextFillColor === "transparent") continue;
      const fg = parseColorRgba(cs.color);
      if (!fg || fg[3] < 0.8) continue;

      let bgColorStr: string | null = null;
      let cur: Element | null = box.el;
      let abortedByGradient = false;
      while (cur) {
        const curCs = window.getComputedStyle(cur);
        if (cur !== stageEl && curCs.backgroundImage && curCs.backgroundImage !== "none") {
          abortedByGradient = true;
          break;
        }
        const bgRgba = parseColorRgba(curCs.backgroundColor);
        if (bgRgba && bgRgba[3] >= 0.85) {
          bgColorStr = curCs.backgroundColor;
          break;
        }
        if (cur === stageEl) break;
        cur = cur.parentElement;
      }
      if (abortedByGradient || !bgColorStr) continue;

      const fontSize = parseFloat(cs.fontSize || "16");
      const minRatio = Number.isFinite(fontSize) && fontSize < 24 ? 4.5 : 3.0;
      const ratio = computeContrastRatio(cs.color, bgColorStr);
      if (ratio > 0 && ratio < minRatio) {
        seenContrastIds.add(box.id);
        result.issues.push({
          type: "low-contrast",
          ids: [box.id],
          detail: `${box.id} contrast ratio ${ratio}:1 is below ${minRatio}:1`,
        });
      }
    }
  }

  return result;
}
