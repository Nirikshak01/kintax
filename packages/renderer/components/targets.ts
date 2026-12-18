import {
  PART_MAP,
  getSubTargetIdsForNode,
  getValidPartsForNode,
  parseTargetRef,
  partId,
} from "../../lang/targets";

export {
  PART_MAP,
  getSubTargetIdsForNode,
  getValidPartsForNode,
  parseTargetRef,
  partId,
};

function escapeAttrValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Shared DOM target resolver for CursorClick, CursorDrag, Callout, Pin,
 * Camera.follow, and inspect.ts sub-target rect lookups.
 *
 * Resolves exact `data-kintax-id="<id>"` or sub-part `data-kintax-id="<id>:<part>"`.
 * When `preferCopyButton` is true and a base `CommandPill` ID is targeted
 * (without an explicit `:part`), automatically resolves its inner `:copy` button.
 */
export function resolveTarget(
  scopeEl: Element | null | undefined,
  targetId: string | undefined,
  opts?: { preferCopyButton?: boolean }
): HTMLElement | null {
  if (!scopeEl || !targetId) return null;
  const trimmed = targetId.trim();
  if (!trimmed) return null;

  const safeId = escapeAttrValue(trimmed);
  const direct = scopeEl.querySelector(
    `[data-kintax-id="${safeId}"]`
  ) as HTMLElement | null;
  if (!direct) return null;

  if (opts?.preferCopyButton && !trimmed.includes(":")) {
    const copyBtn = direct.matches('[data-command-copy-button="true"]')
      ? direct
      : (direct.querySelector(
          '[data-command-copy-button="true"]'
        ) as HTMLElement | null);
    if (copyBtn) return copyBtn;
  }

  return direct;
}
