/**
 * Kintax v2 — OpenUI Lang v2 Types, AST & Compiled Timeline Contracts
 *
 * Strict Rules:
 * - Zero raw x/y/width/height pixel coordinates in the OpenUI Lang dialect.
 * - 100% deterministic time-indexed properties.
 */

export type AspectRatio = "16:9" | "9:16" | "1:1";

export type ThemeName =
  | "editorial-light"
  | "nothing-mono"
  | "midnight-saas"
  | "poster-pop";

export type TransitionType =
  | "cut"
  | "fade"
  | "wipe-up"
  | "wipe-left"
  | "iris"
  | "blinds"
  | "zoom-punch"
  | "morph-blur";

export type EnterAnim =
  | "none"
  | "spring-up"
  | "spring-scale"
  | "fade-blur"
  | "mask-rise"
  | "slide-left"
  | "slide-right"
  | "pop-tilt"
  | "typewriter"
  | "scramble";

export type ComponentTypeName =
  | "Video"
  | "Scene"
  | "Camera"
  | "Backdrop"
  | "CenterStack"
  | "Split"
  | "BentoGrid"
  | "PosterGrid"
  | "KineticText"
  | "Badge"
  | "Ticker"
  | "SubtitleTrack"
  | "MediaCutout"
  | "MetricCounter"
  | "Chart"
  | "DeviceFrame"
  | "CodeBlock"
  | "SketchAnnotate"
  | "GlowOrb"
  | "VideoClip";

export const SUPPORTED_COMPONENTS: readonly ComponentTypeName[] = [
  "Video",
  "Scene",
  "Camera",
  "Backdrop",
  "CenterStack",
  "Split",
  "BentoGrid",
  "PosterGrid",
  "KineticText",
  "Badge",
  "Ticker",
  "SubtitleTrack",
  "MediaCutout",
  "MetricCounter",
  "Chart",
  "DeviceFrame",
  "CodeBlock",
  "SketchAnnotate",
  "GlowOrb",
  "VideoClip",
] as const;

export const VALID_ASPECT_RATIOS: readonly AspectRatio[] = [
  "16:9",
  "9:16",
  "1:1",
] as const;

export const VALID_THEMES: readonly ThemeName[] = [
  "editorial-light",
  "nothing-mono",
  "midnight-saas",
  "poster-pop",
] as const;

export const VALID_TRANSITIONS: readonly TransitionType[] = [
  "cut",
  "fade",
  "wipe-up",
  "wipe-left",
  "iris",
  "blinds",
  "zoom-punch",
  "morph-blur",
] as const;

export const VALID_ENTER_ANIMS: readonly EnterAnim[] = [
  "none",
  "spring-up",
  "spring-scale",
  "fade-blur",
  "mask-rise",
  "slide-left",
  "slide-right",
  "pop-tilt",
  "typewriter",
  "scramble",
] as const;

export const FORBIDDEN_COORDINATE_PROPS = new Set([
  "x",
  "y",
  "width",
  "height",
  "left",
  "top",
  "right",
  "bottom",
]);

/* ============================================================================
 * Raw AST Types (Output of Streaming Parser)
 * ========================================================================== */

export interface SourceSpan {
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

export type AstValue =
  | AstStringLiteral
  | AstNumberLiteral
  | AstBooleanLiteral
  | AstDurationLiteral
  | AstArrayLiteral
  | AstObjectLiteral
  | AstIdentifierRef
  | AstCallExpr;

export interface AstStringLiteral {
  kind: "string";
  value: string;
  span: SourceSpan;
}

export interface AstNumberLiteral {
  kind: "number";
  value: number;
  span: SourceSpan;
}

export interface AstBooleanLiteral {
  kind: "boolean";
  value: boolean;
  span: SourceSpan;
}

export interface AstDurationLiteral {
  kind: "duration";
  seconds: number;
  raw: string;
  span: SourceSpan;
}

export interface AstArrayLiteral {
  kind: "array";
  elements: AstValue[];
  span: SourceSpan;
}

export interface AstObjectProperty {
  key: string;
  value: AstValue;
  span: SourceSpan;
}

export interface AstObjectLiteral {
  kind: "object";
  properties: AstObjectProperty[];
  span: SourceSpan;
}

export interface AstIdentifierRef {
  kind: "ref";
  name: string;
  span: SourceSpan;
}

export interface AstArgument {
  name?: string;
  value: AstValue;
  span: SourceSpan;
}

export interface AstCallExpr {
  kind: "call";
  callee: string;
  args: AstArgument[];
  span: SourceSpan;
}

export interface AstDeclarationStatement {
  kind: "declaration";
  id: string;
  expr: AstValue;
  span: SourceSpan;
}

export interface AstExpressionStatement {
  kind: "expression";
  expr: AstValue;
  span: SourceSpan;
}

export type AstStatement = AstDeclarationStatement | AstExpressionStatement;

export interface ParseDiagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  line: number;
  column: number;
}

export interface ParsedProgram {
  statements: AstStatement[];
  diagnostics: ParseDiagnostic[];
  isStreamingPartial: boolean;
  droppedTrailingFragment?: string;
}

/* ============================================================================
 * Semantic Component Node Types (Resolved & Typed)
 * ========================================================================== */

export type SpacingToken = "none" | "xs" | "sm" | "md" | "lg" | "xl";

export interface BaseComponentProps {
  id: string;
  delay: number;
  duration: number;
  enter: EnterAnim;
  sfx?: string;
  sfxVolume?: number;
  sfxAt?: number;
}

export interface CameraNode {
  kind: "Camera";
  id: string;
  motion:
    | "static"
    | "push-in"
    | "pull-out"
    | "pan-left"
    | "pan-right"
    | "handheld"
    | "ken-burns"
    | "tilt-drift";
  intensity: number;
  zoomFrom?: number;
  zoomTo?: number;
  panX?: number;
  panY?: number;
  tiltDeg?: number;
  rackBlurFrom?: number;
  rackBlurTo?: number;
  ease: "linear" | "ease-in-out" | "spring" | "cubic";
}

export type BackdropVariant =
  | "solid"
  | "grid"
  | "swiss-grid"
  | "dots"
  | "dot-grid"
  | "gradient"
  | "halftone"
  | "noise"
  | "paper-grain"
  | "aurora"
  | "mesh-glow"
  | "radial-spot"
  | "scanlines"
  | "paper"
  | "image";

export interface BackdropNode {
  kind: "Backdrop";
  id: string;
  variant: BackdropVariant;
  color?: string;
  accent?: string;
  patternOpacity: number;
  query?: string;
  src?: string;
  assetId?: string;
  blur: number;
  vignette: boolean;
}

export interface CenterStackNode extends BaseComponentProps {
  kind: "CenterStack";
  gap: SpacingToken;
  align: "start" | "center" | "end";
  maxWidth: "sm" | "md" | "lg" | "full";
  children: ComponentNode[];
}

export interface SplitNode extends BaseComponentProps {
  kind: "Split";
  ratio: "50-50" | "60-40" | "40-60" | "70-30" | "30-70";
  direction: "auto" | "horizontal" | "vertical";
  gap: SpacingToken;
  align: "start" | "center" | "end" | "stretch";
  reverseOnPortrait: boolean;
  left: ComponentNode[];
  right: ComponentNode[];
  children: ComponentNode[];
}

export interface BentoGridNode extends BaseComponentProps {
  kind: "BentoGrid";
  columns: number;
  gap: SpacingToken;
  stagger: number;
  children: ComponentNode[];
}

export interface PosterGridNode extends BaseComponentProps {
  kind: "PosterGrid";
  columns: number;
  gap: SpacingToken;
  tilt: number;
  stagger: number;
  children: ComponentNode[];
}

export type KineticTextVariant =
  | "hero"
  | "title"
  | "headline"
  | "subtitle"
  | "subhead"
  | "body"
  | "caption"
  | "eyebrow"
  | "quote"
  | "mono";

export interface KineticTextNode extends BaseComponentProps {
  kind: "KineticText";
  text: string;
  variant: KineticTextVariant;
  align: "left" | "center" | "right";
  highlight?: string;
  highlightStyle: "marker" | "underline" | "pill" | "accent" | "glow";
  stagger: "word" | "char" | "line" | "none";
  emphasis: "normal" | "bold" | "italic" | "uppercase";
  color?: string;
}

export interface BadgeNode extends BaseComponentProps {
  kind: "Badge";
  text: string;
  tone: "accent" | "neutral" | "success" | "warning" | "danger" | "outline";
  icon?: string;
  pulse: boolean;
}

export interface TickerNode extends BaseComponentProps {
  kind: "Ticker";
  items: string[];
  speed: number;
  direction: "left" | "right";
  separator: string;
  variant: "bar" | "ribbon" | "minimal";
}

export interface SubtitleCue {
  text: string;
  start: number;
  end: number;
  highlight?: string;
}

export interface SubtitleTrackNode extends BaseComponentProps {
  kind: "SubtitleTrack";
  cues: SubtitleCue[];
  style: "karaoke" | "minimal" | "pill" | "editorial";
  position: "bottom" | "top" | "center";
}

export interface MediaCutoutNode extends BaseComponentProps {
  kind: "MediaCutout";
  assetId: string;
  query?: string;
  src?: string;
  alt: string;
  shape:
    | "rounded"
    | "circle"
    | "pill"
    | "cutout"
    | "polaroid"
    | "arch"
    | "card"
    | "full-bleed"
    | "none";
  frame: "none" | "shadow" | "border" | "glass" | "sticker";
  fit: "cover" | "contain";
  float: boolean;
  tilt: number;
  kenBurns: boolean;
  blurFrom?: number;
  blurTo?: number;
  caption?: string;
}

export interface MetricCounterNode extends BaseComponentProps {
  kind: "MetricCounter";
  value: number;
  from: number;
  label: string;
  prefix: string;
  suffix: string;
  decimals: number;
  trend?: string;
  trendTone: "up" | "down" | "neutral";
}

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

export interface ChartNode extends BaseComponentProps {
  kind: "Chart";
  chartType: "bar" | "line" | "area" | "donut" | "ring" | "spark";
  title?: string;
  data: ChartDatum[];
  showValues: boolean;
  showGrid: boolean;
}

export interface DeviceFrameNode extends BaseComponentProps {
  kind: "DeviceFrame";
  device: "phone" | "laptop" | "browser" | "terminal" | "tablet" | "watch";
  title?: string;
  url?: string;
  query?: string;
  src?: string;
  assetId?: string;
  deviceTheme: "dark" | "light";
  scrollSpeed: number;
  children: ComponentNode[];
}

export interface CodeBlockNode extends BaseComponentProps {
  kind: "CodeBlock";
  code: string;
  language: string;
  filename?: string;
  highlightLines: number[];
  typing: boolean;
  showLineNumbers: boolean;
}

export interface SketchAnnotateNode extends BaseComponentProps {
  kind: "SketchAnnotate";
  shape:
    | "underline"
    | "circle"
    | "box"
    | "arrow"
    | "squiggle"
    | "highlight"
    | "bracket"
    | "strike";
  label?: string;
  color?: string;
  strokeWidth: number;
  roughness: number;
  children: ComponentNode[];
}

export interface GlowOrbNode extends BaseComponentProps {
  kind: "GlowOrb";
  color?: string;
  secondaryColor?: string;
  intensity: number;
  size: "sm" | "md" | "lg" | "xl";
  placement: "center" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  pulse: boolean;
}

export interface VideoClipNode extends BaseComponentProps {
  kind: "VideoClip";
  src: string;
  trimStart: number;
  fit: "cover" | "contain";
  muted: boolean;
  blur: number;
  dim: number;
  rounded: boolean;
}

export type ComponentNode =
  | CameraNode
  | BackdropNode
  | CenterStackNode
  | SplitNode
  | BentoGridNode
  | PosterGridNode
  | KineticTextNode
  | BadgeNode
  | TickerNode
  | SubtitleTrackNode
  | MediaCutoutNode
  | MetricCounterNode
  | ChartNode
  | DeviceFrameNode
  | CodeBlockNode
  | SketchAnnotateNode
  | GlowOrbNode
  | VideoClipNode;

/* ============================================================================
 * Compiled Timeline Output (Consumed by Player, Renderer, Audio & Exporter)
 * ========================================================================== */

export interface CompiledScene {
  id: string;
  index: number;
  duration: number;
  startTime: number;
  endTime: number;
  transition: TransitionType;
  transitionDuration: number;
  padding: "none" | "sm" | "md" | "lg";
  camera?: CameraNode;
  backdrop?: BackdropNode;
  sfx?: string;
  sfxVolume?: number;
  subtitles?: SubtitleTrackNode;
  children: ComponentNode[];
}

export interface AudioCue {
  time: number;
  sfx: string;
  volume?: number;
  sceneId?: string;
  source?: string;
}

export interface ImageAssetRef {
  id: string;
  query?: string;
  src?: string;
  sceneId?: string;
}

export interface CompilerDiagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  line?: number;
  column?: number;
  nodeId?: string;
}

export interface CompiledTimeline {
  duration: number;
  fps: number;
  aspect: AspectRatio;
  theme: ThemeName;
  title?: string;
  bgm?: string;
  bgmVolume: number;
  scenes: CompiledScene[];
  subtitles?: SubtitleTrackNode;
  audioCues: AudioCue[];
  imageAssets: ImageAssetRef[];
  warnings: CompilerDiagnostic[];
  errors: CompilerDiagnostic[];
  isStreamingPartial: boolean;
}
