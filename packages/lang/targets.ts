/**
 * Kintax v3.4.0 — Shared Sub-Target Registry, Timing & Resolution Helpers
 *
 * Pure JS/TS module shared across compiler (`packages/lang/compiler.ts`),
 * renderer (`packages/renderer/components/`), and DOM inspector (`packages/renderer/core/inspect.ts`).
 */

export interface GridItemTiming {
  cardDelay: number;
  cardDuration: number;
  enterEnd: number;
}

/**
 * Single source of truth for BentoGrid / PosterGrid card entrance timing.
 * Clamps stagger so every card finishes entering within `maxTotalWindow` (default 0.7s).
 */
export function computeGridItemTiming(
  delay: number,
  idx: number,
  stagger: number,
  count: number,
  maxTotalWindow = 0.7
): GridItemTiming {
  const safeCount = Math.max(1, count);
  const cardDuration = Math.min(0.42, maxTotalWindow);
  const maxStaggerBudget = Math.max(0, maxTotalWindow - cardDuration);
  const step =
    safeCount > 1
      ? Math.min(Math.max(0, stagger), maxStaggerBudget / (safeCount - 1))
      : 0;
  const cardDelay = Number((delay + idx * step).toFixed(4));
  return {
    cardDelay,
    cardDuration,
    enterEnd: Number((cardDelay + cardDuration).toFixed(4)),
  };
}

export interface TargetableNodeLike {
  id: string;
  kind: string;
  nodes?: readonly unknown[];
  children?: readonly unknown[];
}

export type PartMapEntry =
  | readonly string[]
  | ((node: Pick<TargetableNodeLike, "nodes" | "children">) => string[]);

/**
 * Canonical semantic sub-part registry for every addressable Kintax component.
 */
export const PART_MAP: Record<string, PartMapEntry> = {
  CommandPill: ["copy"] as const,
  PromptBox: ["input", "submit", "chips"] as const,
  SelectionBox: [
    "box",
    "handle-tl",
    "handle-tr",
    "handle-bl",
    "handle-br",
  ] as const,
  NodeFlow: (node) => {
    const count = Math.min(5, node.nodes?.length ?? 0);
    return Array.from({ length: count }, (_, i) => `node-${i}`);
  },
  BentoGrid: (node) => {
    const count = node.children?.length ?? 0;
    return Array.from({ length: count }, (_, i) => `card-${i}`);
  },
};

/**
 * Canonical DOM `data-kintax-id` formatter for semantic sub-targets.
 */
export function partId(nodeId: string, part: string): string {
  return `${nodeId}:${part}`;
}

/**
 * Splits a target reference such as `"p3_prompt:submit"` into `{ baseId, part }`.
 */
export function parseTargetRef(rawTarget: string): {
  baseId: string;
  part?: string;
} {
  const trimmed = rawTarget.trim();
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx === -1) {
    return { baseId: trimmed };
  }
  return {
    baseId: trimmed.slice(0, colonIdx),
    part: trimmed.slice(colonIdx + 1),
  };
}

/**
 * Returns the valid semantic part names for a given AST node.
 */
export function getValidPartsForNode(
  node: Pick<TargetableNodeLike, "kind" | "nodes" | "children">
): string[] {
  const entry = PART_MAP[node.kind];
  if (!entry) return [];
  if (typeof entry === "function") {
    return entry(node);
  }
  return [...entry];
}

/**
 * Returns all full `"id:part"` sub-target IDs for a given AST node.
 */
export function getSubTargetIdsForNode(node: TargetableNodeLike): string[] {
  const parts = getValidPartsForNode(node);
  return parts.map((p) => partId(node.id, p));
}

export function formatInvalidPartError(
  rawTarget: string,
  baseId: string,
  nodeKind: string,
  validParts: readonly string[]
): string {
  if (validParts.length > 0) {
    return `Invalid target "${rawTarget}". Valid parts for ${nodeKind} "${baseId}": ${validParts.join(", ")}.`;
  }
  return `Invalid target "${rawTarget}". Component ${nodeKind} "${baseId}" has no valid sub-parts.`;
}

export type TargetValidationResult<T extends { node: TargetableNodeLike }> =
  | { ok: true; entry: T; baseId: string; part?: string }
  | { ok: false; reason: "missing-base"; baseId: string; part?: string }
  | {
      ok: false;
      reason: "invalid-part";
      baseId: string;
      part: string;
      nodeKind: string;
      validParts: string[];
      message: string;
    };

/**
 * Validates and resolves a target reference against an indexed scene target map.
 */
export function resolveTargetRef<T extends { node: TargetableNodeLike }>(
  targets: ReadonlyMap<string, T>,
  rawTarget: string
): TargetValidationResult<T> {
  const { baseId, part } = parseTargetRef(rawTarget);
  const entry = targets.get(baseId);
  if (!entry) {
    return { ok: false, reason: "missing-base", baseId, part };
  }
  if (part === undefined) {
    return { ok: true, entry, baseId };
  }
  const validParts = getValidPartsForNode(entry.node);
  if (!validParts.includes(part)) {
    return {
      ok: false,
      reason: "invalid-part",
      baseId,
      part,
      nodeKind: entry.node.kind,
      validParts,
      message: formatInvalidPartError(rawTarget, baseId, entry.node.kind, validParts),
    };
  }
  return { ok: true, entry, baseId, part };
}
