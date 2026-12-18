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
  | "poster-pop"
  | "katana-crimson"
  | "apple-keynote"
  | "cyber-terminal"
  | "linear-obsidian"
  | "swiss-minimal"
  | "editorial-serif"
  | "bold-ad-pop"
  | "luxury-gold"
  | "blueprint-tech"
  | "retro-synth";

export type TransitionType =
  | "cut"
  | "fade"
  | "wipe-up"
  | "wipe-left"
  | "iris"
  | "blinds"
  | "zoom-punch"
  | "morph-blur"
  | "whip-left"
  | "whip-right"
  | "whip-up"
  | "whip-down"
  | "flash-slam"
  | "split-curtain"
  | "shutter-slice"
  | "zoom-punch-in"
  | "zoom-punch-out"
  | "crash-zoom-blur"
  | "diagonal-slash"
  | "rgb-glitch-cut"
  | "page-flip-3d"
  | "card-push";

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
  | "scramble"
  | "stretch-x"
  | "slam-blur"
  | "flip-3d"
  | "glitch-cut"
  | "letter-stretch"
  | "word-stagger-pop"
  | "svg-draw-on"
  | "beat-pulse";

export type ExitAnim = "fade" | "scale-out" | "slide-down" | "blur-out";

export type SurfaceStyle = "solid" | "glass" | "outline";

export type IdleAnim = "none" | "float" | "pulse" | "breathe";

export type EffectRamp = "none" | "in" | "out";

export type SceneEffect =
  | "laser-sweep"
  | "halftone-dots"
  | "duotone-grade"
  | "rgb-glitch-burst"
  | "depth-of-field-blur"
  | "diagonal-wipe-mask"
  | "circle-iris-mask"
  | "chromatic-aberration"
  | "light-leak"
  | "crt-scanlines"
  | "vignette-pulse";

export type SemanticPoint =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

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
  | "VideoClip"
  | "CursorClick"
  | "CursorDrag"
  | "NodeFlow"
  | "TimelineUI"
  | "VectorStage"
  | "AudioWave"
  | "ChatBubble"
  | "CompareSplit"
  | "Overlay"
  | "Pin"
  | "SafeZone"
  | "Icon"
  | "LogoRow"
  | "CommandPill"
  | "RichText"
  | "PromptBox"
  | "SelectionBox"
  | "DepthStack"
  | "Callout"
  | "MediaBg"
  | "AudioCue";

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
  "CursorClick",
  "CursorDrag",
  "NodeFlow",
  "TimelineUI",
  "VectorStage",
  "AudioWave",
  "ChatBubble",
  "CompareSplit",
  "Overlay",
  "Pin",
  "SafeZone",
  "Icon",
  "LogoRow",
  "CommandPill",
  "RichText",
  "PromptBox",
  "SelectionBox",
  "DepthStack",
  "Callout",
  "MediaBg",
  "AudioCue",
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
  "katana-crimson",
  "apple-keynote",
  "cyber-terminal",
  "linear-obsidian",
  "swiss-minimal",
  "editorial-serif",
  "bold-ad-pop",
  "luxury-gold",
  "blueprint-tech",
  "retro-synth",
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
  "whip-left",
  "whip-right",
  "whip-up",
  "whip-down",
  "flash-slam",
  "split-curtain",
  "shutter-slice",
  "zoom-punch-in",
  "zoom-punch-out",
  "crash-zoom-blur",
  "diagonal-slash",
  "rgb-glitch-cut",
  "page-flip-3d",
  "card-push",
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
  "stretch-x",
  "slam-blur",
  "flip-3d",
  "glitch-cut",
  "letter-stretch",
  "word-stagger-pop",
  "svg-draw-on",
  "beat-pulse",
] as const;

export const VALID_EXIT_ANIMS: readonly ExitAnim[] = [
  "fade",
  "scale-out",
  "slide-down",
  "blur-out",
] as const;

export const VALID_SURFACE_STYLES: readonly SurfaceStyle[] = [
  "solid",
  "glass",
  "outline",
] as const;

export const VALID_IDLE_ANIMS: readonly IdleAnim[] = [
  "none",
  "float",
  "pulse",
  "breathe",
] as const;

export const VALID_EFFECT_RAMPS: readonly EffectRamp[] = [
  "none",
  "in",
  "out",
] as const;

export const VALID_SCENE_EFFECTS: readonly SceneEffect[] = [
  "laser-sweep",
  "halftone-dots",
  "duotone-grade",
  "rgb-glitch-burst",
  "depth-of-field-blur",
  "diagonal-wipe-mask",
  "circle-iris-mask",
  "chromatic-aberration",
  "light-leak",
  "crt-scanlines",
  "vignette-pulse",
] as const;

export const VALID_SEMANTIC_POINTS: readonly SemanticPoint[] = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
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
  statementId?: string;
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
  unresolved?: string[];
  orphaned?: string[];
  hasRoot?: boolean;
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
  exitAt?: number;
  exit?: ExitAnim;
  exitDuration?: number;
  idle?: IdleAnim;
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
    | "tilt-drift"
    | "whip-zoom";
  intensity: number;
  zoomFrom?: number;
  zoomTo?: number;
  panX?: number;
  panY?: number;
  tiltDeg?: number;
  rackBlurFrom?: number;
  rackBlurTo?: number;
  shakeAt?: number;
  shakeIntensity?: number;
  shakeDuration?: number;
  ease: "linear" | "ease-in-out" | "spring" | "cubic";
  follow?: string;
  followZoom?: number;
  followFrom?: number;
  followDuration?: number;
  followEasing?: "linear" | "ease-in-out" | "spring" | "cubic";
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
  | "image"
  | "perspective-grid"
  | "bokeh-particles"
  | "spotlight-sweep"
  | "flash-strobe";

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
  surface?: SurfaceStyle;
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
  | "kicker"
  | "quote"
  | "mono"
  | "poster-slam"
  | "outline-stroke";

export interface KineticTextNode extends BaseComponentProps {
  kind: "KineticText";
  text: string;
  variant: KineticTextVariant;
  size?: number;
  align: "left" | "center" | "right";
  highlight?: string;
  highlightStyle: "marker" | "underline" | "pill" | "accent" | "glow";
  stagger: "word" | "char" | "line" | "none";
  emphasis: "normal" | "bold" | "italic" | "uppercase";
  color?: string;
  viewfinder?: boolean;
  bloom?: boolean;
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
  mode?: "card" | "raw" | "background";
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
  surface?: SurfaceStyle;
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
  surface?: SurfaceStyle;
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

export interface CursorClickNode extends BaseComponentProps {
  kind: "CursorClick";
  target?: string;
  from: SemanticPoint;
  to: SemanticPoint;
  clickAt: number;
  label?: string;
  name?: string;
  color?: string;
  style: "pointer" | "crosshair" | "dot";
  rippleColor?: string;
}

export interface CursorDragNode extends BaseComponentProps {
  kind: "CursorDrag";
  target: string;
  from: SemanticPoint;
  grabAt: number;
  releaseAt: number;
  exitTo: SemanticPoint;
  dx: number;
  dy: number;
  label?: string;
  name?: string;
  color?: string;
  style: "pointer" | "crosshair" | "dot";
  rippleColor?: string;
}

export interface NodeFlowItem {
  id?: string;
  label: string;
  sublabel?: string;
  icon?: string;
  tone?: string;
}

export interface NodeFlowNode extends BaseComponentProps {
  kind: "NodeFlow";
  nodes: NodeFlowItem[];
  direction: "horizontal" | "vertical";
  beamStyle: "solid" | "dashed" | "pulse";
  activeIndex: number;
}

export interface TimelineTrackItem {
  label: string;
  start: number;
  end: number;
  color?: string;
  keyframes: number[];
}

export interface TimelineUINode extends BaseComponentProps {
  kind: "TimelineUI";
  tracks: TimelineTrackItem[];
  playheadSpeed: number;
  title?: string;
}

export type VectorStagePreset =
  | "starburst"
  | "radar"
  | "bezier-editor"
  | "wireframe-cube"
  | "orbit-rings"
  | "wave-ribbon";

export interface VectorStageNode extends BaseComponentProps {
  kind: "VectorStage";
  preset: VectorStagePreset;
  color?: string;
  secondaryColor?: string;
  speed: number;
  label?: string;
  labelPosition?: "inside" | "outside-bottom" | "outside-top" | "none";
  labelGap?: number;
  intensity: number;
}

export interface AudioWaveNode extends BaseComponentProps {
  kind: "AudioWave";
  style: "bars" | "oscilloscope" | "radial";
  bars: number;
  intensity: number;
  color?: string;
  label?: string;
}

export interface ChatBubbleNode extends BaseComponentProps {
  kind: "ChatBubble";
  prompt: string;
  reply?: string;
  sender?: string;
  assistant?: string;
  typing: boolean;
  bubbleTheme: "dark" | "light";
  surface?: SurfaceStyle;
}

export interface CompareSplitNode extends BaseComponentProps {
  kind: "CompareSplit";
  leftLabel?: string;
  rightLabel?: string;
  sweepFrom: number;
  sweepTo: number;
  left: ComponentNode[];
  right: ComponentNode[];
  children: ComponentNode[];
}

export type OverlayAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type PinEdge =
  | "top"
  | "bottom"
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center";

export interface OverlayNode extends BaseComponentProps {
  kind: "Overlay";
  space: "world" | "screen";
  zIndex: number;
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  anchor: OverlayAnchor;
  children: ComponentNode[];
}

export interface PinNode extends BaseComponentProps {
  kind: "Pin";
  target: string;
  edge: PinEdge;
  gap: number;
  align: "start" | "center" | "end";
  offsetX: number;
  offsetY: number;
  zIndex: number;
  children: ComponentNode[];
}

export interface SafeZoneNode extends BaseComponentProps {
  kind: "SafeZone";
  justify: "start" | "center" | "end" | "space-between";
  align: "start" | "center" | "end" | "stretch";
  gap: SpacingToken;
  maxWidth: "sm" | "md" | "lg" | "full";
  children: ComponentNode[];
}

export type IconShape = "none" | "circle" | "rounded" | "square" | "pill";
export type IconAnim = "none" | "pulse" | "spin" | "bounce" | "float";

export interface IconNode extends BaseComponentProps {
  kind: "Icon";
  name: string;
  size?: number;
  color?: string;
  strokeWidth: number;
  bg?: string;
  shape: IconShape;
  anim: IconAnim;
}

export interface LogoRowItem {
  src?: string;
  name?: string;
  label?: string;
  rounded?: boolean;
  assetId?: string;
}

export interface LogoRowNode extends BaseComponentProps {
  kind: "LogoRow";
  items: LogoRowItem[];
  size: number;
  gap: number;
  rowStyle: "raw" | "monochrome" | "pill";
  stagger: number;
}

export interface CommandPillNode extends BaseComponentProps {
  kind: "CommandPill";
  command: string;
  copyLabel: string;
  copiedLabel: string;
  copyAt?: number;
  prefix: string;
  pillTheme: "dark" | "light" | "auto";
  surface?: SurfaceStyle;
  fit?: "wrap" | "shrink";
  layout?: "auto" | "inline" | "stacked";
}

export interface RichTextNode extends BaseComponentProps {
  kind: "RichText";
  text: string;
  align: "left" | "center" | "right";
  size: "sm" | "md" | "lg" | "xl" | number;
  wordStagger: number;
  color?: string;
}

export interface PromptBoxNode extends BaseComponentProps {
  kind: "PromptBox";
  text: string;
  submitAt?: number;
  typingSpeed: number;
  placeholder?: string;
  chips: string[];
  buttonLabel?: string;
  boxTheme: "dark" | "light" | "auto";
  surface?: SurfaceStyle;
}

export interface SelectionBoxResize {
  from?: number;
  to: number;
  startAt: number;
  duration?: number;
}

export interface SelectionBoxNode extends BaseComponentProps {
  kind: "SelectionBox";
  color?: string;
  label?: string;
  handles: boolean;
  dimensions?: string;
  showDimensions: boolean;
  padding: SpacingToken;
  resize?: SelectionBoxResize;
  hideChromeAt?: number;
  children: ComponentNode[];
}

export interface DepthStackNode extends BaseComponentProps {
  kind: "DepthStack";
  lines: string[];
  copies: number;
  depth: number;
  speed: number;
  accentLast: boolean;
  color?: string;
  align: "left" | "center" | "right";
}

export type CalloutEdge =
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left";

export interface CalloutNode extends BaseComponentProps {
  kind: "Callout";
  target: string;
  label: string;
  edge: CalloutEdge;
  dx: number;
  dy: number;
  color?: string;
}

export interface MediaBgNode extends BaseComponentProps {
  kind: "MediaBg";
  src: string;
  assetId?: string;
  opacity: number;
  blur: number;
  tint?: string;
  fit: "cover" | "contain";
  kenBurns: "none" | "zoom-in" | "zoom-out" | "pan";
  trimStart: number;
  muted: boolean;
  isVideo: boolean;
}

export interface AudioCueNode extends BaseComponentProps {
  kind: "AudioCue";
  at: number;
  sfx: string;
  volume?: number;
  duckGroup: "none" | "vo";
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
  | VideoClipNode
  | CursorClickNode
  | CursorDragNode
  | NodeFlowNode
  | TimelineUINode
  | VectorStageNode
  | AudioWaveNode
  | ChatBubbleNode
  | CompareSplitNode
  | OverlayNode
  | PinNode
  | SafeZoneNode
  | IconNode
  | LogoRowNode
  | CommandPillNode
  | RichTextNode
  | PromptBoxNode
  | SelectionBoxNode
  | DepthStackNode
  | CalloutNode
  | MediaBgNode
  | AudioCueNode;

/* ============================================================================
 * Compiled Timeline Output (Consumed by Player, Renderer, Audio & Exporter)
 * ========================================================================== */

export interface PostFxConfig {
  bloom?: number;
  chromatic?: number;
  grain?: number;
  vignette?: number;
  letterbox?: boolean;
  effects?: SceneEffect[];
  effectRamp?: EffectRamp;
}

export interface CompiledScene {
  id: string;
  index: number;
  duration: number;
  startTime: number;
  endTime: number;
  transition: TransitionType;
  transitionDuration: number;
  padding: "none" | "sm" | "md" | "lg";
  flashColor?: string;
  bgAsset?: string;
  bgAssetId?: string;
  accent?: string;
  effects?: SceneEffect[];
  effectRamp?: EffectRamp;
  camera?: CameraNode;
  backdrop?: BackdropNode;
  sfx?: string;
  sfxVolume?: number;
  subtitles?: SubtitleTrackNode;
  children: ComponentNode[];
  isPlaceholder?: boolean;
}

export interface AudioCue {
  time: number;
  sfx: string;
  volume?: number;
  duckGroup?: "none" | "vo";
  sceneId?: string;
  source?: string;
}

export interface ImageAssetRef {
  id: string;
  query?: string;
  src?: string;
  sceneId?: string;
}

export interface VideoClipRef {
  id: string;
  src: string;
  trimStart: number;
  muted: boolean;
  fit: "cover" | "contain";
  blur: number;
  dim: number;
  rounded: boolean;
  sceneId: string;
  startTime: number;
  duration: number;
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
  bpm?: number;
  aspect: AspectRatio;
  theme: ThemeName;
  title?: string;
  bgm?: string;
  bgmVolume: number;
  postFx?: PostFxConfig;
  scenes: CompiledScene[];
  subtitles?: SubtitleTrackNode;
  audioCues: AudioCue[];
  imageAssets: ImageAssetRef[];
  videoClips: VideoClipRef[];
  warnings: CompilerDiagnostic[];
  errors: CompilerDiagnostic[];
  unresolved: string[];
  orphaned: string[];
  hasRoot: boolean;
  valid: boolean;
  isStreamingPartial: boolean;
}
