import { kintaxLibrary } from "./library";
import {
  SUPPORTED_COMPONENTS,
  VALID_ASPECT_RATIOS,
  VALID_ENTER_ANIMS,
  VALID_SCENE_EFFECTS,
  VALID_THEMES,
  VALID_TRANSITIONS,
} from "./types";

/**
 * Kintax v2.5.1 — Library-Generated OpenUI Lang System Prompt
 */

export interface OpenUIPromptOptions {
  /** Optional summary of available SFX/BGM tags from the user's audio manifest. */
  sfxCatalogSummary?: string | readonly string[];
}

const DEFAULT_SFX_SUMMARY =
  "whoosh-soft, whoosh-tech, shutter-click, pop-crisp, marker-draw, riser-hit, sub-drop, bass-drop, click-confirm, chime-warm | bgm: warm-analog-pulse, hyper-katana-drive, titanium-keynote-pad";

const CANONICAL_EXAMPLE = `root = Video("9:16", "editorial-light", [s1, s2], { fps: 30, title: "Launch Cut", bgm: "warm-analog-pulse" })
s1 = Scene(2.8, [
  Camera("push-in", 0.4),
  Backdrop("paper-grain", { vignette: true }),
  CenterStack([
    eyebrow,
    SketchAnnotate("underline", [heroTitle])
  ])
], { sfx: "whoosh-soft" })
eyebrow = Badge("01", "accent", { enter: "spring-scale", sfx: "pop-crisp" })
heroTitle = KineticText("Ship fast.", "hero", { highlight: "fast", enter: "mask-rise", delay: 0.15 })
s2 = Scene(3.0, [
  Backdrop("swiss-grid"),
  Split(
    [MediaCutout("studio desk", "polaroid", { frame: "shadow", delay: 0.1 })],
    [MetricCounter(60, "Sync Rate", { suffix: "fps", delay: 0.25 })],
    { ratio: "50-50", direction: "auto" }
  )
], { transition: "wipe-up", transitionDuration: 0.4, sfx: "shutter-click" })`;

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
      "For `CursorClick(target, clickAt, label, opts)`, `Pin(target, edge, children, opts)`, `Callout(target, label, opts)`, or `Camera(..., { follow })`: pass the statement name of a sibling component in the same scene as `target`/`follow`.",
      "NEVER pass raw pixel/layout props (`x`, `y`, `width`, `height`, `top`, `bottom`, `left`, `right`) inside `opts` on flow components; use `Overlay(children, opts)`, `Pin(target, edge, children, opts)`, and `SafeZone(children, opts)` for precision placement.",
      "Motion direction profiles: Editorial/Keynote uses 2.2-4.0s scenes, `wipe-up`/`morph-blur`/`split-curtain`, max 6-8 words per hero; Hyper-Kinetic (`katana-crimson`) uses 0.5-1.8s cuts, `whip-left`/`flash-slam`, `poster-slam` + `stretch-x` + `Camera(..., { shakeAt })`.",
      "Transitions & Pacing: keep non-cut `transitionDuration` in `0.25-0.45`s, grid card entrances within `0.7`s total, `MetricCounter` counting <= `0.8`s, and an anchor visual visible by `0.25`s.",
      "Safe Area & Scale: keep main content `60-80%` width inside a `6%` safe area, reserve the bottom `14%` strictly for captions when active, and keep all body/label/code text legible (>= `2.6cqmin`).",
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
    schemaVersion: "2.5.1",
    minVersion: "2.5.0",
    componentCount: components.length,
    components,
    groups,
    aspectRatios: VALID_ASPECT_RATIOS,
    themes: VALID_THEMES,
    transitions: VALID_TRANSITIONS,
    enterAnims: VALID_ENTER_ANIMS,
    sceneEffects: VALID_SCENE_EFFECTS,
  };
}
