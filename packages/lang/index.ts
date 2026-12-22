export * from "./types";
export { kintaxLibrary } from "./library";
export {
  ICON_NAME_ALIASES,
  KNOWN_ICON_NAMES,
  isKnownIconName,
  normalizeIconName,
} from "./iconCatalog";
export {
  tokenize,
  parseOpenUI,
  parseOpenUIWithCore,
  adaptCoreParseResult,
  createOpenUIStreamParser,
  createStreamingParser,
  isRule5Valid,
  type Token,
  type OpenUIParseBundle,
  type OpenUIStreamSession,
} from "./parser";
export { compileAst, compileOpenUI } from "./compiler";
export {
  getOpenUISystemPrompt,
  getOpenUISchemaCatalog,
  CANONICAL_PROMPT_EXAMPLE,
  type OpenUIPromptOptions,
  type OpenUISchemaCatalog,
} from "./prompt";
export {
  PART_MAP,
  computeGridItemTiming,
  formatInvalidPartError,
  getSubTargetIdsForNode,
  getValidPartsForNode,
  parseTargetRef,
  partId,
  resolveTargetRef,
  type GridItemTiming,
  type PartMapEntry,
  type TargetValidationResult,
  type TargetableNodeLike,
} from "./targets";
export {
  COMMON_PART_NAMES,
  COMPONENT_PARTS_MAP,
  VALID_BASE_CONTROL_OPTIONS,
  VALID_PART_STYLE_OPTIONS,
  VALID_PART_VARIANTS,
  buildScopedPartsCss,
  getComponentParts,
  isPartVisible,
  mergePartStyle,
  partOverrideToCss,
  type PartOverride,
  type PartStyleOptionName,
  type PartsConfig,
} from "./parts";

/**
 * Verification Sample 1: Complete 9:16 multi-scene OpenUI Lang script
 * using official positional OpenUI Lang syntax, statement IDs, and plain-number seconds.
 */
export const SAMPLE_COMPLETE_OUI = `root = Video("9:16", "editorial-light", [s1, s2], {
  fps: 30,
  bgm: "upbeat-editorial-pulse"
})

s1 = Scene(3.5, [
  Camera("push-in", 0.4),
  Backdrop("grid", { vignette: true }),
  GlowOrb("#FF5A36", "top-right", { size: "lg" }),
  CenterStack([heroBadge, heroHeadline, heroCutout], { gap: "md" })
], { transition: "cut", sfx: "whoosh-soft" })

heroBadge = Badge("KINTAX V2", "accent", { enter: "spring-scale", sfx: "pop-crisp" })
heroHeadline = KineticText("Stop working hard on timelines", "hero", {
  highlight: "working hard",
  enter: "spring-up",
  delay: 0.3
})
heroCutout = MediaCutout("minimalist studio desk workspace", "rounded", {
  frame: "shadow",
  delay: 0.6,
  sfx: "shutter-click"
})

s2 = Scene(4.0, [
  Backdrop("paper"),
  Split(
    [speedMetric, growthChart],
    [SketchAnnotate("circle", [detBadge], { label: "Pure Time f(t)" })],
    { ratio: "60-40", direction: "auto" }
  )
], { transition: "wipe-up", transitionDuration: 0.5, sfx: "riser-hit" })

speedMetric = MetricCounter(10, "Faster Motion Shipping", {
  suffix: "x",
  delay: 0.2
})
growthChart = Chart("bar", [25, 52, 84, 100], { delay: 0.4 })
detBadge = Badge("DETERMINISTIC", "neutral")`;

/**
 * Verification Sample 2: Broken syntax / Rule-5-failing OpenUI Lang script
 * Tests parser diagnostics, unresolved refs, forbidden coordinate detection, and non-crashing compilation.
 */
export const SAMPLE_BROKEN_OUI = `root = Video("16:9", "midnight-saas", [s1, s2, missingScene])
broken === syntax line should recover
s1 = Scene(3, [
  KineticText("Valid First Scene", "hero", { x: 120, delay: 0.2 }),
  UnknownWidget("ignored")
])
s2 = Scene(-2, [
  Badge("Recovered Second Scene", "accent")
], { transition: "invalid-wipe" })`;

/**
 * Verification Sample 3: Mid-stream partial OpenUI Lang script
 * Simulates an LLM mid-generation inside s2's unclosed KineticText string/call.
 */
export const SAMPLE_STREAMING_PARTIAL_OUI = `root = Video("9:16", "poster-pop", [s1, s2])

s1 = Scene(3, [
  Backdrop("halftone"),
  CenterStack([
    Badge("LIVE STREAM"),
    KineticText("Scene One Ready", "title", { delay: 0.2 })
  ])
], { sfx: "whoosh-in" })

s2 = Scene(3.5, [
  KineticText("Still typing this headl`;
