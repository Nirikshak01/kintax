import { kintaxLibrary } from "./library";
import {
  COMPONENT_PARTS_MAP,
  VALID_BASE_CONTROL_OPTIONS,
  VALID_PART_STYLE_OPTIONS,
} from "./parts";
import {
  SUPPORTED_COMPONENTS,
  VALID_ASPECT_RATIOS,
  VALID_ENTER_ANIMS,
  VALID_MOTION_PRESETS,
  VALID_SCENE_EFFECTS,
  VALID_THEMES,
  VALID_TRANSITIONS,
} from "./types";

/**
 * Kintax v3.4.8 — Library-Generated OpenUI Lang System Prompt
 */

export interface OpenUIPromptOptions {
  /** Optional summary of available SFX/BGM tags from the user's audio manifest. */
  sfxCatalogSummary?: string | readonly string[];
}

const DEFAULT_SFX_SUMMARY =
  "whoosh_fast_air, whoosh_crisp_short, whoosh_quick, transition_soft_slide, ui_pop_button, ui_click_crisp, ui_toggle_on, impact_hit_punch, impact_sub_boom, impact_cinematic, riser_phaser_up, riser_short_2s, notif_bell_ding, glitch_short | bgm: digital_lemonade, inspired, wallpaper, tech_live, voxel_revolution, neon_laser_horizon, 3_am_west_end, study_and_relax";

const CANONICAL_EXAMPLE = `root = Video("9:16", "editorial-light", [s1, s2], { fps: 30, title: "Launch Cut", bgm: "digital_lemonade" })
s1 = Scene(2.8, [
  Camera("push-in", 0.4),
  Backdrop("paper-grain", { vignette: true }),
  CenterStack([
    eyebrow,
    SketchAnnotate("underline", [heroTitle])
  ])
], { sfx: "whoosh_crisp_short" })
eyebrow = Badge("01", "accent", { enter: "spring-scale", sfx: "ui_pop_button" })
heroTitle = KineticText("Ship fast.", "hero", { highlight: "fast", enter: "mask-rise", delay: 0.15 })
s2 = Scene(3.0, [
  Backdrop("swiss-grid"),
  Split(
    [MediaCutout("studio desk", "polaroid", { frame: "shadow", delay: 0.1 })],
    [MetricCounter(60, "Sync Rate", { suffix: "fps", delay: 0.25 })],
    { ratio: "50-50", direction: "auto" }
  )
], { transition: "wipe-up", transitionDuration: 0.4, sfx: "transition_soft_slide" })`;

/**
 * Builds the official OpenUI Lang system prompt directly from `kintaxLibrary`
 * plus Kintax motion-direction rules and SFX catalog context.
 */
export function getOpenUISystemPrompt(
  sfxCatalogSummary?: string | readonly string[] | OpenUIPromptOptions
): string {
  let resolvedSfx: string;
  if (typeof sfxCatalogSummary === "string") {
    resolvedSfx = sfxCatalogSummary.trim() || DEFAULT_SFX_SUMMARY;
  } else if (Array.isArray(sfxCatalogSummary)) {
    resolvedSfx =
      sfxCatalogSummary.length > 0
        ? sfxCatalogSummary.join(", ")
        : DEFAULT_SFX_SUMMARY;
  } else if (
    sfxCatalogSummary &&
    typeof sfxCatalogSummary === "object" &&
    "sfxCatalogSummary" in sfxCatalogSummary
  ) {
    const raw = sfxCatalogSummary.sfxCatalogSummary;
    resolvedSfx = Array.isArray(raw)
      ? raw.join(", ") || DEFAULT_SFX_SUMMARY
      : typeof raw === "string" && raw.trim()
        ? raw.trim()
        : DEFAULT_SFX_SUMMARY;
  } else {
    resolvedSfx = DEFAULT_SFX_SUMMARY;
  }

  return kintaxLibrary.prompt({
    toolCalls: false,
    bindings: false,
    builtinFunctions: false,
    preamble:
      "You are the Kintax Motion Director. Output ONLY valid OpenUI Lang (.oui) programs rooted at `root = Video(...)`. No markdown fences or prose.",
    additionalRules: [
      "All arguments are POSITIONAL according to the signatures below, with optional extra properties inside a single trailing `opts` object literal `{ key: value }`. Never write `prop=value` inside parentheses.",
      "Durations, delays, and timestamps are plain numbers in seconds (e.g. `2.8`, `0.45`, minimum scene duration `0.35`). Never write `2.8s` or `450ms` suffixes.",
      "Element IDs come ONLY from top-level statement assignments (`copyBtn = Badge(\"Copy\")`, referenced by `[copyBtn]`). Never pass an `id` property or write `=` inside `[...]`.",
      "For `CursorClick(target, clickAt, label, opts)`, `CursorDrag(target, opts)`, `Pin(target, edge, children, opts)`, `Callout(target, label, opts)`, or `Camera(..., { follow })`: pass the statement name (or semantic sub-target like `prompt:submit`, `cmd:copy`, `sel:handle-br`, `flow:node-0`, `grid:card-0`) of a sibling component in the same scene.",
      "NEVER pass raw pixel/layout props (`x`, `y`, `width`, `height`, `top`, `bottom`, `left`, `right`) inside `opts` on flow components; use `Overlay(children, opts)` (where numeric `x`/`y`/`width`/`height` are `0..100` stage percentages), `Pin(target, edge, children, opts)`, and `SafeZone(children, opts)` for precision placement.",
      "PostFxConfig values (`bloom`, `chromatic`, `grain`, `vignette`) use `0..1` normalized intensity scales.",
      "Motion direction profiles: Editorial/Keynote uses 2.2-4.0s scenes, `wipe-up`/`morph-blur`/`split-curtain`, max 6-8 words per hero; Hyper-Kinetic (`katana-crimson`) uses 0.5-1.8s cuts, `whip-left`/`flash-slam`, `poster-slam` + `stretch-x` + `Camera(..., { shakeAt })`.",
      "Transitions & Pacing: keep non-cut `transitionDuration` in `0.25-0.45`s, keep max 3-4 visual components per scene, grid card entrances within `0.7`s total, `MetricCounter` counting <= `0.8`s, and an anchor visual visible by `0.25`s.",
      "Safe Area & Scale: keep main content `60-80%` width inside a `6%` safe area, reserve the bottom `14%` strictly for captions when active, and keep all body/label/code text legible (>= `2.6cqmin`).",
      `Catalog coverage: ${SUPPORTED_COMPONENTS.length} components, ${VALID_THEMES.length} themes, ${VALID_SCENE_EFFECTS.length} SceneEffects, ${VALID_TRANSITIONS.length} transitions, ${VALID_ENTER_ANIMS.length} enter animations, and ${VALID_MOTION_PRESETS.length} motion presets (${VALID_MOTION_PRESETS.join(", ")}).`,
      "v3.4.8 Brand & Motion: pass optional `brand: { bg, ink, accent, secondary, fontDisplay, fontBody, fontMono, radius, glow }` on `Video` or override per `Scene` (keep `Scene.accent` working). `glow` is `0..1` and defaults to `0` when `brand` is provided. Use `motion: \"calm\" | \"snappy\" | \"bouncy\"` on `Video` or `Scene` to scale spring physics, enter durations, and stagger cadence.",
      "v3.4.8 Brand & Motion: pass optional `brand: { bg, ink, accent, secondary, fontDisplay, fontBody, fontMono, radius, glow }` on `Video` or override per `Scene` (keep `Scene.accent` working). `glow` is `0..1` and defaults to `0` when `brand` is provided. Use `motion: \"calm\" | \"snappy\" | \"bouncy\"` on `Video` or `Scene` to scale spring physics, enter durations, and stagger cadence.",
      "v3.4.8 Unified `parts` Control: every component accepts `parts: { box, background, border, shadow, button, label, icon, ... }` (boolean `false` to hide or style object `{ show, background, border, shadow, color, opacity, radius, padding, variant, label, icon }`). Examples: `PromptBox` icon-only submit button uses `parts: { submit: { variant: \"icon\", icon: \"send\" } }`; `OrbitCarousel` without card chrome uses `parts: { box: false, background: false, border: false, shadow: false }`. Unknown part or option names fail lint with `UNKNOWN_PART` / `UNKNOWN_PART_OPTION`. Defaults are unchanged.",
      "v3.4.8 Cursor & 3D Rules: use one cursor per action — never overlap two cursors sharing the same `name` (sequential handoff hides any earlier cursor with that name). Use `CursorDrag(target, { grabAt, releaseAt, dx, dy, name })` to drag `InspectorPanel` sliders so knob and value move together. `CylinderCarousel` and `CardFan3D` hide back faces by default (`showBackface: false`) so mirrored text never appears.",
      "v3.4.8 Transitions & Captions: Studio preview automatically runs a transform/opacity fast path (heavy CSS/SVG blurs run in final MP4/still render) and pre-mounts the upcoming scene `0.65s` early. Keep non-cut `transitionDuration` snappy (`0.25-0.45s`). Bottom `WordHighlightCaptions` reserves safe bottom padding; keep badges above hero text rather than crowding the caption pill.",
      "Asset Sources: reference SFX/BGM by manifest ID from `assets-manifest.json`, local files or `asset://` URIs for media, and keep optional Monid API keys strictly local (never send keys to Cloudflare MCP).",
      "v3.4.7+ Pro features: Camera v2 supports `keyframes`, `follow` (`\"cursor\"` or nodeId), `deadZone`, `damping`, and `spotlight`; consecutive scenes share element morphs via `morphId` + `transition: \"shared-morph\"`; VideoClip v2 supports `speedRamp`, `freezeAt`, `crop`, `maskShape`, `pip`, and `volume`; enable `autoSfx: true` (and `autoSfxIntensity`) on Video or Scene to synthesize deduplicated micro-foley cues.",
      `Available SFX & BGM tags: ${resolvedSfx}.`,
    ],
    examples: [CANONICAL_EXAMPLE],
  });
}

export const CANONICAL_PROMPT_EXAMPLE = CANONICAL_EXAMPLE;

export interface OpenUISchemaCatalog {
  schemaVersion: string;
  minVersion: string;
  componentCount: number;
  components: Array<{ name: string; description: string }>;
  groups: Array<{ name: string; components: string[]; notes?: string[] }>;
  aspectRatios: readonly string[];
  themes: readonly string[];
  transitions: readonly string[];
  enterAnims: readonly string[];
  sceneEffects: readonly string[];
  motionPresets: readonly string[];
  componentParts: Record<string, readonly string[]>;
  partOptions: readonly string[];
  baseControlOptions: readonly string[];
}

/**
 * Generates a machine-readable component & enum catalog synchronized with `kintaxLibrary`.
 */
export function getOpenUISchemaCatalog(): OpenUISchemaCatalog {
  const components = SUPPORTED_COMPONENTS.map((name) => {
    const def = kintaxLibrary.components[name];
    return {
      name,
      description: def?.description ?? "",
    };
  });
  const groups = (kintaxLibrary.componentGroups ?? []).map((g) => ({
    name: g.name,
    components: [...g.components],
    ...(g.notes ? { notes: [...g.notes] } : {}),
  }));

  return {
    schemaVersion: "3.4.8",
    minVersion: "3.4.8",
    componentCount: components.length,
    components,
    groups,
    aspectRatios: VALID_ASPECT_RATIOS,
    themes: VALID_THEMES,
    transitions: VALID_TRANSITIONS,
    enterAnims: VALID_ENTER_ANIMS,
    sceneEffects: VALID_SCENE_EFFECTS,
    motionPresets: VALID_MOTION_PRESETS,
    componentParts: COMPONENT_PARTS_MAP,
    partOptions: VALID_PART_STYLE_OPTIONS,
    baseControlOptions: VALID_BASE_CONTROL_OPTIONS,
  };
}
