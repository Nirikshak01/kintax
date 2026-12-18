import { computeContrastRatio, parseColorRgba } from "./themes";

export type AuditIssueType =
  | "text-clipped"
  | "text-overlap"
  | "caption-zone-overlap"
  | "low-contrast";

export interface AuditIssue {
  type: AuditIssueType;
  ids: string[];
  detail: string;
}

export interface KintaxAuditResult {
  sceneId: string;
  issues: AuditIssue[];
}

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
  overflowClipped?: boolean;
  overflowDetail?: string;
  el: Element;
}

const ATOMIC_TEXT_SELECTOR =
  '[data-component="KineticText"], [data-component="RichText"], [data-component="Badge"], [data-component="CommandPill"], [data-component="SubtitleTrack"], pre';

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
].join(", ");

export function isIgnoredElement(el: Element): boolean {
  if (el.getAttribute("data-audit-ignore") === "true") return true;
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const cs = window.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return true;
    const op = parseFloat(cs.opacity || "1");
    if (Number.isFinite(op) && op <= 0.05) return true;
  }
  return false;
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

/**
 * Pure audit evaluator operating on pre-measured boxes + stage bounds
 * (used both by unit tests and the live DOM `__KINTAX_AUDIT__()` walker).
 */
export function evaluateAuditBoxes(params: {
  sceneId: string;
  stageRect: { left: number; top: number; right: number; bottom: number; width: number; height: number };
  hasBottomCaptions: boolean;
  boxes: AuditBox[];
}): KintaxAuditResult {
  const { sceneId, stageRect, hasBottomCaptions, boxes } = params;
  const issues: AuditIssue[] = [];
  const tol = 2;

  const safeLeft = stageRect.left + stageRect.width * 0.06;
  const safeRight = stageRect.right - stageRect.width * 0.06;
  const safeTop = stageRect.top + stageRect.height * 0.06;
  const safeBottom = stageRect.bottom - stageRect.height * 0.06;
  const captionZoneTop = stageRect.top + stageRect.height * 0.86;

  // 1. Text clipped by stage bounds, 6% safe area, or CSS overflow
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

  // 2. Pairwise text overlaps (ignoring parent/child pairs and opposite CompareSplit panes)
  const textBoxes = boxes.filter(
    (b) => b.isText && !b.el.closest('[data-component="SubtitleTrack"]')
  );
  for (let i = 0; i < textBoxes.length; i++) {
    for (let j = i + 1; j < textBoxes.length; j++) {
      const a = textBoxes[i];
      const b = textBoxes[j];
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

      const ix = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const iy = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (ix > 3 && iy > 3) {
        issues.push({
          type: "text-overlap",
          ids: [a.id, b.id],
          detail: `${a.id} and ${b.id} overlap by ${Math.round(ix)}x${Math.round(iy)}px`,
        });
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
          el,
        });
      }
      return;
    }

    const rect = rectToSimple(el.getBoundingClientRect());
    if (rect.width <= 0.5 || rect.height <= 0.5) return;

    const isAtomicText = el.matches(ATOMIC_TEXT_SELECTOR);
    const hasTxt = isAtomicText || hasDirectText(el);

    if (hasTxt && (el.textContent ?? "").trim().length > 0 && !seenEls.has(el)) {
      seenEls.add(el);
      let overflowClipped = false;
      let overflowDetail: string | undefined;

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
      }

      boxes.push({
        id: resolveAuditId(el),
        label: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 32),
        rect,
        isText: true,
        overflowClipped,
        overflowDetail,
        el,
      });

      if (isAtomicText) {
        return;
      }
    }

    // Track visual components for caption-zone checks even if they contain sub-elements
    if (el.matches(VISUAL_COMPONENT_SELECTOR) && !seenEls.has(el)) {
      seenEls.add(el);
      boxes.push({
        id: resolveAuditId(el),
        label: compType ?? el.tagName.toLowerCase(),
        rect,
        isText: false,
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
        el: subEl,
      });
    }
  }

  const result = evaluateAuditBoxes({
    sceneId,
    stageRect,
    hasBottomCaptions,
    boxes,
  });

  // 4. Contrast warnings on text boxes when flat background color can be resolved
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
