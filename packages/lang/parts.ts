/**
 * Kintax v3.4.8 — Unified Component Part Control Registry
 *
 * Allows .oui scripts to hide, show, or restyle parts of every existing
 * component (`box`, `background`, `border`, `shadow`, `button`, `label`, `icon`,
 * plus component-specific parts) through one consistent `parts` option.
 * Unknown part names or unknown option names emit clear compiler diagnostics.
 */

import type { ComponentTypeName } from "./types";

export const COMMON_PART_NAMES = [
  "box",
  "background",
  "border",
  "shadow",
  "button",
  "label",
  "icon",
] as const;

export const VALID_PART_STYLE_OPTIONS = [
  "show",
  "hide",
  "visible",
  "hidden",
  "background",
  "bg",
  "color",
  "border",
  "shadow",
  "radius",
  "opacity",
  "padding",
  "gap",
  "fontSize",
  "fontWeight",
  "variant",
  "label",
  "text",
  "icon",
  "scale",
  "x",
  "y",
] as const;

export type PartStyleOptionName = (typeof VALID_PART_STYLE_OPTIONS)[number];

export const VALID_BASE_CONTROL_OPTIONS = [
  "delay",
  "duration",
  "enter",
  "exit",
  "exitAt",
  "exitDuration",
  "idle",
  "morphId",
  "sfx",
  "sfxVolume",
  "sfxAt",
  "parts",
  "color",
  "bg",
  "background",
  "border",
  "shadow",
  "opacity",
  "position",
  "zIndex",
  "scale",
  "x",
  "y",
  "effect",
  "effects",
  "transition",
] as const;

export interface PartOverride {
  show?: boolean;
  background?: string | false;
  color?: string;
  border?: string | false;
  shadow?: string | false;
  radius?: number | string;
  opacity?: number;
  padding?: number | string;
  gap?: number | string;
  fontSize?: number | string;
  fontWeight?: number | string;
  variant?: "icon" | "text" | "pill" | "minimal" | "default";
  label?: string | false;
  text?: string | false;
  icon?: string | false;
  scale?: number;
  x?: number | string;
  y?: number | string;
}

export type PartsConfig = Record<string, PartOverride>;

export const VALID_PART_VARIANTS = [
  "icon",
  "text",
  "pill",
  "minimal",
  "default",
] as const;

/**
 * Exhaustive part registry for all 73 Kintax components.
 * Every visual component supports the 7 standard parts plus any component-specific parts.
 */
export const COMPONENT_PARTS_MAP: Record<ComponentTypeName, readonly string[]> = {
  Video: ["background", "box"],
  Scene: ["background", "box", "border", "shadow"],
  Camera: ["box", "background"],
  Backdrop: ["background", "box", "label"],
  CenterStack: [...COMMON_PART_NAMES],
  Split: [...COMMON_PART_NAMES, "left", "right"],
  BentoGrid: [...COMMON_PART_NAMES, "cards"],
  PosterGrid: [...COMMON_PART_NAMES, "cards"],
  KineticText: [...COMMON_PART_NAMES, "kicker", "highlight"],
  Badge: [...COMMON_PART_NAMES],
  Ticker: [...COMMON_PART_NAMES, "items"],
  SubtitleTrack: [...COMMON_PART_NAMES, "pill", "text"],
  MediaCutout: [...COMMON_PART_NAMES, "media", "frame", "caption"],
  MetricCounter: [...COMMON_PART_NAMES, "value", "prefix", "suffix"],
  Chart: [...COMMON_PART_NAMES, "bars", "axis", "grid"],
  DeviceFrame: [...COMMON_PART_NAMES, "chrome", "screen", "notch"],
  CodeBlock: [...COMMON_PART_NAMES, "header", "code", "lineNumbers"],
  SketchAnnotate: [...COMMON_PART_NAMES, "stroke"],
  GlowOrb: [...COMMON_PART_NAMES, "glow"],
  VideoClip: [...COMMON_PART_NAMES, "media", "frame"],
  CursorClick: [...COMMON_PART_NAMES, "cursor", "ripple"],
  CursorDrag: [...COMMON_PART_NAMES, "cursor", "trail"],
  NodeFlow: [...COMMON_PART_NAMES, "nodes", "edges"],
  TimelineUI: [...COMMON_PART_NAMES, "playhead", "tracks"],
  VectorStage: [...COMMON_PART_NAMES, "canvas"],
  AudioWave: [...COMMON_PART_NAMES, "bars"],
  ChatBubble: [...COMMON_PART_NAMES, "avatar", "bubble", "text"],
  CompareSplit: [...COMMON_PART_NAMES, "divider", "left", "right"],
  Overlay: [...COMMON_PART_NAMES],
  Pin: [...COMMON_PART_NAMES],
  SafeZone: [...COMMON_PART_NAMES],
  Icon: [...COMMON_PART_NAMES],
  LogoRow: [...COMMON_PART_NAMES, "items"],
  CommandPill: [...COMMON_PART_NAMES, "command", "copy"],
  RichText: [...COMMON_PART_NAMES, "text"],
  PromptBox: [...COMMON_PART_NAMES, "input", "chips", "submit", "caret"],
  SelectionBox: [...COMMON_PART_NAMES, "handles", "readout"],
  DepthStack: [...COMMON_PART_NAMES, "layers"],
  Callout: [...COMMON_PART_NAMES, "line", "pill", "dot"],
  MediaBg: [...COMMON_PART_NAMES, "media"],
  AudioCue: ["label", "icon"],
  // Batch A
  NeonBorderBox: [...COMMON_PART_NAMES, "glow"],
  AIGlowPrompt: [...COMMON_PART_NAMES, "input", "toolbar", "pills", "submit", "glow", "caret"],
  SparkleMorph: [...COMMON_PART_NAMES, "trail", "pill"],
  HorizonBeam: [...COMMON_PART_NAMES, "beam", "glow"],
  ChecklistCard: [...COMMON_PART_NAMES, "header", "items", "progress"],
  ContextActionBar: [...COMMON_PART_NAMES, "actions"],
  CTABanner: [...COMMON_PART_NAMES, "title", "subtitle"],
  GlassCard: [...COMMON_PART_NAMES, "glow"],
  // Batch B
  OrbitCarousel: [...COMMON_PART_NAMES, "cards", "centerTitle"],
  CylinderCarousel: [...COMMON_PART_NAMES, "cards", "backface"],
  InspectorPanel: [...COMMON_PART_NAMES, "header", "rows", "slider", "knob", "value"],
  CardFan3D: [...COMMON_PART_NAMES, "cards", "backface"],
  ParallaxLayer: [...COMMON_PART_NAMES],
  TiltStage3D: [...COMMON_PART_NAMES],
  // Batch C
  VariableType: [...COMMON_PART_NAMES, "text"],
  EchoTypeStack: [...COMMON_PART_NAMES, "layers"],
  WaveText: [...COMMON_PART_NAMES, "text"],
  MaskRevealText: [...COMMON_PART_NAMES, "text"],
  MotionTrailShape: [...COMMON_PART_NAMES, "trail"],
  SwissGridFrame: [...COMMON_PART_NAMES, "grid", "header", "footer"],
  KineticCounter: [...COMMON_PART_NAMES, "value"],
  StaggeredGridMask: [...COMMON_PART_NAMES, "tiles"],
  // Batch D
  MicroLoader: [...COMMON_PART_NAMES, "spinner"],
  LowerThird: [...COMMON_PART_NAMES, "accentBar", "title", "subtitle"],
  ChapterCard: [...COMMON_PART_NAMES, "index", "title", "subtitle"],
  HookBanner: [...COMMON_PART_NAMES, "badge", "title", "subtitle"],
  WordHighlightCaptions: [...COMMON_PART_NAMES, "pill", "text", "activeWord"],
  ProgressRibbon: [...COMMON_PART_NAMES, "track", "fill"],
  PiPFrame: [...COMMON_PART_NAMES, "frame", "media"],
  SplitScreenClip: [...COMMON_PART_NAMES, "left", "right", "divider"],
  SocialProofCard: [...COMMON_PART_NAMES, "avatar", "quote", "stars", "badge"],
  WatermarkBadge: [...COMMON_PART_NAMES, "logo", "text"],
};

export function getComponentParts(kind: string): readonly string[] {
  return COMPONENT_PARTS_MAP[kind as ComponentTypeName] ?? COMMON_PART_NAMES;
}

export function isPartVisible(
  parts: PartsConfig | undefined,
  ...names: string[]
): boolean {
  if (!parts) return true;
  for (const name of names) {
    const entry = parts[name];
    if (entry && entry.show === false) return false;
  }
  return true;
}

export function mergePartStyle(
  parts: PartsConfig | undefined,
  ...names: string[]
): PartOverride | undefined {
  if (!parts) return undefined;
  let merged: PartOverride | undefined;
  for (const name of names) {
    const entry = parts[name];
    if (!entry) continue;
    merged = { ...(merged ?? {}), ...entry };
  }
  return merged;
}

function cssLen(v: number | string | undefined): string | undefined {
  if (v === undefined) return undefined;
  return typeof v === "number" ? `${v}px` : v;
}

/**
 * Converts a PartOverride into inline CSS properties.
 * Returns `{}` when no overrides are set so defaults remain byte-identical.
 */
export function partOverrideToCss(
  override: PartOverride | undefined
): Record<string, string | number | undefined> {
  if (!override) return {};
  const css: Record<string, string | number | undefined> = {};
  if (override.show === false) {
    css.display = "none";
    return css;
  }
  if (override.background === false) {
    css.background = "transparent";
    css.backgroundColor = "transparent";
    css.backdropFilter = "none";
    css.WebkitBackdropFilter = "none";
  } else if (typeof override.background === "string") {
    css.background = override.background;
    css.backgroundColor = override.background;
  }
  if (override.color !== undefined) css.color = override.color;
  if (override.border === false) {
    css.border = "none";
  } else if (typeof override.border === "string") {
    css.border = override.border;
  }
  if (override.shadow === false) {
    css.boxShadow = "none";
  } else if (typeof override.shadow === "string") {
    css.boxShadow = override.shadow;
  }
  if (override.radius !== undefined) css.borderRadius = cssLen(override.radius);
  if (override.opacity !== undefined) css.opacity = override.opacity;
  if (override.padding !== undefined) css.padding = cssLen(override.padding);
  if (override.gap !== undefined) css.gap = cssLen(override.gap);
  if (override.fontSize !== undefined) css.fontSize = cssLen(override.fontSize);
  if (override.fontWeight !== undefined) css.fontWeight = override.fontWeight;
  const transforms: string[] = [];
  if (override.x !== undefined || override.y !== undefined) {
    const tx = cssLen(override.x) ?? "0px";
    const ty = cssLen(override.y) ?? "0px";
    transforms.push(`translate3d(${tx}, ${ty}, 0)`);
  }
  if (override.scale !== undefined) {
    transforms.push(`scale(${override.scale})`);
  }
  if (transforms.length > 0) css.transform = transforms.join(" ");
  return css;
}

/**
 * Generates deterministic scoped CSS targeting `[data-kintax-id="<id>"]`
 * so `parts` can hide/restyle box, background, border, shadow, button, label,
 * and icon on ANY existing component without altering default markup.
 */
export function buildScopedPartsCss(
  nodeId: string,
  parts: PartsConfig | undefined
): string {
  if (!parts || Object.keys(parts).length === 0) return "";
  const safeId = nodeId.replace(/["\\]/g, "\\$&");
  const root = `[data-kintax-id="${safeId}"]`;
  const rules: string[] = [];

  const pushRule = (selector: string, decls: string[]) => {
    if (decls.length > 0) rules.push(`${selector}{${decls.join(";")}}`);
  };

  const partToDecls = (ov: PartOverride): string[] => {
    const d: string[] = [];
    if (ov.show === false) {
      d.push("display:none !important");
      return d;
    }
    if (ov.background === false) {
      d.push("background:transparent !important", "background-color:transparent !important", "backdrop-filter:none !important", "-webkit-backdrop-filter:none !important");
    } else if (typeof ov.background === "string") {
      d.push(`background:${ov.background} !important`);
    }
    if (ov.color) d.push(`color:${ov.color} !important`);
    if (ov.border === false) d.push("border:none !important");
    else if (typeof ov.border === "string") d.push(`border:${ov.border} !important`);
    if (ov.shadow === false) d.push("box-shadow:none !important");
    else if (typeof ov.shadow === "string") d.push(`box-shadow:${ov.shadow} !important`);
    if (ov.radius !== undefined) d.push(`border-radius:${cssLen(ov.radius)} !important`);
    if (ov.opacity !== undefined) d.push(`opacity:${ov.opacity} !important`);
    if (ov.padding !== undefined) d.push(`padding:${cssLen(ov.padding)} !important`);
    if (ov.gap !== undefined) d.push(`gap:${cssLen(ov.gap)} !important`);
    if (ov.fontSize !== undefined) d.push(`font-size:${cssLen(ov.fontSize)} !important`);
    if (ov.fontWeight !== undefined) d.push(`font-weight:${ov.fontWeight} !important`);
    return d;
  };

  if (parts.box) {
    if (parts.box.show === false) {
      pushRule(`${root} > [data-component]`, [
        "background:transparent !important",
        "background-color:transparent !important",
        "border:none !important",
        "box-shadow:none !important",
        "backdrop-filter:none !important",
        "-webkit-backdrop-filter:none !important",
        "padding:0 !important",
      ]);
      pushRule(`${root} [data-part="box"]`, [
        "background:transparent !important",
        "border:none !important",
        "box-shadow:none !important",
      ]);
    } else {
      pushRule(`${root} > [data-component]`, partToDecls(parts.box));
    }
  }
  if (parts.background) {
    const bgDecls =
      parts.background.show === false
        ? [
            "background:transparent !important",
            "background-color:transparent !important",
            "backdrop-filter:none !important",
            "-webkit-backdrop-filter:none !important",
          ]
        : partToDecls(parts.background);
    pushRule(`${root} > [data-component], ${root} [data-part="background"]`, bgDecls);
  }
  if (parts.border) {
    const bDecls =
      parts.border.show === false ? ["border:none !important"] : partToDecls(parts.border);
    pushRule(`${root} > [data-component], ${root} [data-part="border"]`, bDecls);
  }
  if (parts.shadow) {
    const sDecls =
      parts.shadow.show === false ? ["box-shadow:none !important"] : partToDecls(parts.shadow);
    pushRule(`${root} > [data-component], ${root} [data-part="shadow"]`, sDecls);
  }
  if (parts.button) {
    pushRule(
      `${root} [data-part="button"], ${root} [data-prompt-submit="true"], ${root} button`,
      partToDecls(parts.button)
    );
  }
  if (parts.submit) {
    pushRule(
      `${root} [data-part="submit"], ${root} [data-prompt-submit="true"]`,
      partToDecls(parts.submit)
    );
  }
  if (parts.label) {
    pushRule(
      `${root} [data-part="label"], ${root} [data-prompt-submit="true"] > span`,
      partToDecls(parts.label)
    );
  }
  if (parts.icon) {
    pushRule(`${root} [data-part="icon"], ${root} svg`, partToDecls(parts.icon));
  }
  if (parts.glow && parts.glow.show === false) {
    pushRule(`${root} [data-part="glow"]`, ["display:none !important", "box-shadow:none !important"]);
  }

  for (const [partName, ov] of Object.entries(parts)) {
    if (
      partName === "box" ||
      partName === "background" ||
      partName === "border" ||
      partName === "shadow" ||
      partName === "button" ||
      partName === "submit" ||
      partName === "label" ||
      partName === "icon" ||
      partName === "glow"
    ) {
      continue;
    }
    pushRule(`${root} [data-part="${partName}"]`, partToDecls(ov));
  }

  return rules.join("\n");
}
