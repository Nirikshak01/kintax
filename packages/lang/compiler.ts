import { isKnownIconName } from "./iconCatalog";
import { auditBrandTokens } from "./brand";
import { parseOpenUI } from "./parser";
import { computeGridItemTiming, resolveTargetRef } from "./targets";
import {
  VALID_PART_STYLE_OPTIONS,
  VALID_PART_VARIANTS,
  getComponentParts,
  type PartOverride,
  type PartsConfig,
} from "./parts";
import {
  AspectRatio,
  AstCallExpr,
  AstValue,
  AudioCue,
  AudioCueNode,
  AudioWaveNode,
  BackdropNode,
  BadgeNode,
  BentoGridNode,
  BrandTokens,
  CalloutEdge,
  CalloutNode,
  CameraKeyframe,
  CameraNode,
  CenterStackNode,
  ChartDatum,
  ChartNode,
  ChatBubbleNode,
  CodeBlockNode,
  CommandPillNode,
  CompareSplitNode,
  CompiledScene,
  CompiledTimeline,
  CompilerDiagnostic,
  ComponentNode,
  CursorClickNode,
  CursorDragNode,
  DepthStackNode,
  DeviceFrameNode,
  EffectRamp,
  EnterAnim,
  ExitAnim,
  FORBIDDEN_COORDINATE_PROPS,
  GlowOrbNode,
  IconAnim,
  IconNode,
  IconShape,
  IdleAnim,
  ImageAssetRef,
  KineticTextNode,
  LogoRowItem,
  LogoRowNode,
  MediaBgNode,
  MediaCutoutNode,
  MetricCounterNode,
  MotionPreset,
  NodeFlowItem,
  NodeFlowNode,
  OverlayAnchor,
  OverlayNode,
  ParsedProgram,
  PinEdge,
  PinNode,
  PosterGridNode,
  PostFxConfig,
  PromptBoxNode,
  RichTextNode,
  SafeZoneNode,
  SceneEffect,
  SelectionBoxNode,
  SelectionBoxResize,
  SketchAnnotateNode,
  SpacingToken,
  SplitNode,
  SubtitleCue,
  SubtitleTrackNode,
  SurfaceStyle,
  ThemeName,
  TickerNode,
  TimelineTrackItem,
  TimelineUINode,
  TransitionType,
  VALID_ASPECT_RATIOS,
  VALID_EFFECT_RAMPS,
  VALID_ENTER_ANIMS,
  VALID_EXIT_ANIMS,
  VALID_IDLE_ANIMS,
  VALID_MOTION_PRESETS,
  VALID_SCENE_EFFECTS,
  VALID_SEMANTIC_POINTS,
  VALID_SURFACE_STYLES,
  VALID_THEMES,
  VALID_TRANSITIONS,
  VectorStageNode,
  VideoClipCrop,
  VideoClipNode,
  VideoClipRef,
  VideoMaskShape,
  VideoPipCorner,
  VideoSpeedRampStop,
  NeonBorderBoxNode,
  AIGlowPromptNode,
  SparkleMorphNode,
  HorizonBeamNode,
  ChecklistCardNode,
  ChecklistItem,
  ContextActionBarNode,
  ContextActionItem,
  CTABannerNode,
  GlassCardNode,
  OrbitCarouselNode,
  OrbitCarouselItem,
  CylinderCarouselNode,
  CylinderCarouselItem,
  InspectorPanelNode,
  InspectorSection,
  InspectorControl,
  CardFan3DNode,
  CardFanItem,
  ParallaxLayerNode,
  TiltStage3DNode,
  VariableTypeNode,
  EchoTypeStackNode,
  WaveTextNode,
  MaskRevealTextNode,
  MotionTrailShapeNode,
  SwissGridFrameNode,
  KineticCounterNode,
  StaggeredGridMaskNode,
  MicroLoaderNode,
  MicroLoaderVariant,
  LowerThirdNode,
  ChapterCardNode,
  HookBannerNode,
  WordHighlightCaptionsNode,
  WordCaptionCue,
  ProgressRibbonNode,
  ProgressChapter,
  PiPFrameNode,
  SplitScreenClipNode,
  SocialProofCardNode,
  WatermarkBadgeNode,
} from "./types";

interface CompilerContext {
  env: Map<string, AstValue>;
  warnings: CompilerDiagnostic[];
  errors: CompilerDiagnostic[];
  isStreamingPartial: boolean;
  audioCues: AudioCue[];
  imageAssets: ImageAssetRef[];
  videoClips: VideoClipRef[];
  nodeCounter: number;
  assetCounter: number;
}

function nextId(ctx: CompilerContext, prefix: string): string {
  ctx.nodeCounter += 1;
  return `${prefix}_${ctx.nodeCounter}`;
}

function nextAssetId(ctx: CompilerContext, sceneId: string): string {
  ctx.assetCounter += 1;
  return `asset_${sceneId}_${ctx.assetCounter}`;
}

function addWarning(
  ctx: CompilerContext,
  code: string,
  message: string,
  val?: AstValue,
  nodeId?: string
): void {
  ctx.warnings.push({
    severity: "warning",
    code,
    message,
    line: val?.span.startLine,
    column: val?.span.startCol,
    nodeId,
  });
}

function addError(
  ctx: CompilerContext,
  code: string,
  message: string,
  val?: AstValue,
  nodeId?: string
): void {
  ctx.errors.push({
    severity: "error",
    code,
    message,
    line: val?.span.startLine,
    column: val?.span.startCol,
    nodeId,
  });
}

function resolveRefPath(
  ctx: CompilerContext,
  val: AstValue | undefined,
  visited: Set<string>
): { value: AstValue | undefined; visited: Set<string> } {
  if (!val) return { value: undefined, visited };
  if (val.kind !== "ref") return { value: val, visited };

  if (visited.has(val.name)) {
    addError(
      ctx,
      "CIRCULAR_REFERENCE",
      `Circular reference detected for identifier '${val.name}'`,
      val
    );
    return { value: undefined, visited };
  }

  const target = ctx.env.get(val.name);
  if (!target) {
    if (ctx.isStreamingPartial) {
      addWarning(
        ctx,
        "UNRESOLVED_REF_STREAMING",
        `Identifier '${val.name}' is referenced before its definition finished streaming`,
        val
      );
    } else {
      addError(
        ctx,
        "UNRESOLVED_REFERENCE",
        `Undefined identifier '${val.name}'`,
        val
      );
    }
    return { value: undefined, visited };
  }

  const nextVisited = new Set(visited);
  nextVisited.add(val.name);
  return resolveRefPath(ctx, target, nextVisited);
}

function resolveRef(
  ctx: CompilerContext,
  val: AstValue | undefined,
  visited: Set<string>
): AstValue | undefined {
  return resolveRefPath(ctx, val, visited).value;
}

function getPositionalArgs(call: AstCallExpr): AstValue[] {
  return call.args.filter((a) => a.name === undefined).map((a) => a.value);
}

function getNamedArg(call: AstCallExpr, name: string): AstValue | undefined {
  for (let i = call.args.length - 1; i >= 0; i--) {
    if (call.args[i].name === name) {
      return call.args[i].value;
    }
  }
  return undefined;
}

function getArg(
  ctx: CompilerContext,
  call: AstCallExpr,
  name: string,
  positionalIndex?: number,
  visited: Set<string> = new Set()
): AstValue | undefined {
  const named = getNamedArg(call, name);
  if (named !== undefined) {
    return resolveRef(ctx, named, visited);
  }
  if (positionalIndex !== undefined) {
    const pos = getPositionalArgs(call);
    if (positionalIndex < pos.length) {
      return resolveRef(ctx, pos[positionalIndex], visited);
    }
  }
  return undefined;
}

function checkForbiddenProps(ctx: CompilerContext, call: AstCallExpr): void {
  for (const arg of call.args) {
    if (!arg.name) continue;
    // `left` and `right` are valid semantic slot props on Split(...) and CompareSplit(...)
    if (
      (call.callee === "Split" || call.callee === "CompareSplit") &&
      (arg.name === "left" || arg.name === "right")
    ) {
      continue;
    }
    // `x`, `y`, `width`, `height` are valid non-flow placement props on Overlay(...)
    if (
      call.callee === "Overlay" &&
      (arg.name === "x" ||
        arg.name === "y" ||
        arg.name === "width" ||
        arg.name === "height")
    ) {
      continue;
    }
    if (FORBIDDEN_COORDINATE_PROPS.has(arg.name)) {
      addError(
        ctx,
        "FORBIDDEN_COORDINATE_PROP",
        `Coordinate prop '${arg.name}' on '${call.callee}' is forbidden in OpenUI Lang v2. Use semantic layout slots instead of pixel coordinates.`,
        arg.value
      );
    }
  }
}

function asString(val: AstValue | undefined): string | undefined {
  if (!val) return undefined;
  if (val.kind === "string") return val.value;
  if (val.kind === "number") return String(val.value);
  if (val.kind === "boolean") return String(val.value);
  return undefined;
}

function asStringOrNumber(val: AstValue | undefined): number | string | undefined {
  if (!val) return undefined;
  if (val.kind === "number") return val.value;
  if (val.kind === "string") return val.value;
  return undefined;
}

function asNumber(val: AstValue | undefined): number | undefined {
  if (!val) return undefined;
  if (val.kind === "number") return val.value;
  if (val.kind === "duration") return val.seconds;
  if (val.kind === "string") {
    const parsed = Number(val.value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function asDuration(val: AstValue | undefined): number | undefined {
  if (!val) return undefined;
  if (val.kind === "duration") return val.seconds;
  if (val.kind === "number") return val.value;
  if (val.kind === "string") {
    const trimmed = val.value.trim();
    if (trimmed.endsWith("ms")) {
      const n = Number(trimmed.slice(0, -2));
      return Number.isFinite(n) ? n / 1000 : undefined;
    }
    if (trimmed.endsWith("s")) {
      const n = Number(trimmed.slice(0, -1));
      return Number.isFinite(n) ? n : undefined;
    }
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function asBoolean(val: AstValue | undefined): boolean | undefined {
  if (!val) return undefined;
  if (val.kind === "boolean") return val.value;
  if (val.kind === "string") {
    if (val.value === "true") return true;
    if (val.value === "false") return false;
  }
  return undefined;
}

function asEnum<T extends string>(
  ctx: CompilerContext,
  val: AstValue | undefined,
  allowed: readonly T[],
  fallback: T,
  propName: string
): T {
  if (!val) return fallback;
  const str = asString(val);
  if (str && (allowed as readonly string[]).includes(str)) {
    return str as T;
  }
  addWarning(
    ctx,
    "INVALID_ENUM_VALUE",
    `Invalid value '${str ?? val.kind}' for '${propName}'. Expected one of [${allowed.join(", ")}]; falling back to '${fallback}'.`,
    val
  );
  return fallback;
}

function asSpacing(
  ctx: CompilerContext,
  val: AstValue | undefined,
  fallback: SpacingToken
): SpacingToken {
  return asEnum(
    ctx,
    val,
    ["none", "xs", "sm", "md", "lg", "xl"] as const,
    fallback,
    "gap"
  );
}

function asEnterAnim(
  ctx: CompilerContext,
  val: AstValue | undefined,
  fallback: EnterAnim
): EnterAnim {
  return asEnum(ctx, val, VALID_ENTER_ANIMS, fallback, "enter");
}

function collectChildAstList(
  ctx: CompilerContext,
  call: AstCallExpr,
  visited: Set<string>,
  startPositionalIndex = 0
): AstValue[] {
  const namedChildren = getNamedArg(call, "children");
  if (namedChildren) {
    const resolved = resolveRef(ctx, namedChildren, visited);
    if (resolved?.kind === "array") {
      return resolved.elements;
    }
    if (resolved) {
      return [resolved];
    }
    return [];
  }

  const pos = getPositionalArgs(call);
  const collected: AstValue[] = [];

  for (let i = startPositionalIndex; i < pos.length; i++) {
    const resolved = resolveRef(ctx, pos[i], visited);
    if (!resolved) continue;
    if (resolved.kind === "array") {
      collected.push(...resolved.elements);
    } else if (resolved.kind === "call") {
      collected.push(resolved);
    }
  }

  return collected;
}

function compileChildComponents(
  ctx: CompilerContext,
  astList: AstValue[],
  sceneId: string,
  visited: Set<string>
): ComponentNode[] {
  const result: ComponentNode[] = [];
  for (const item of astList) {
    const { value: resolved, visited: nextVisited } = resolveRefPath(
      ctx,
      item,
      visited
    );
    if (!resolved) continue;
    if (resolved.kind !== "call") {
      addWarning(
        ctx,
        "EXPECTED_COMPONENT_CALL",
        `Expected component call in children list, found '${resolved.kind}'`,
        resolved
      );
      continue;
    }
    const comp = compileComponent(ctx, resolved, sceneId, nextVisited);
    if (comp) {
      result.push(comp);
    }
  }
  return result;
}

function parseStringOrFalse(
  ctx: CompilerContext,
  val: AstValue | undefined,
  visited: Set<string>
): string | false | undefined {
  if (!val) return undefined;
  const resolved = resolveRef(ctx, val, visited);
  if (!resolved) return undefined;
  if (resolved.kind === "boolean" && resolved.value === false) return false;
  if (resolved.kind === "string") {
    const trimmed = resolved.value.trim();
    if (trimmed === "none" || trimmed === "transparent") return false;
    return trimmed;
  }
  return undefined;
}

function parseLengthOrString(
  ctx: CompilerContext,
  val: AstValue | undefined,
  visited: Set<string>
): number | string | undefined {
  if (!val) return undefined;
  const resolved = resolveRef(ctx, val, visited);
  if (!resolved) return undefined;
  if (resolved.kind === "number") return resolved.value;
  if (resolved.kind === "string") return resolved.value;
  return undefined;
}

function parsePartsConfig(
  ctx: CompilerContext,
  call: AstCallExpr,
  rawParts: AstValue | undefined,
  visited: Set<string>
): PartsConfig | undefined {
  if (!rawParts) return undefined;
  const resolved = resolveRef(ctx, rawParts, visited);
  if (!resolved || resolved.kind !== "object") {
    addError(
      ctx,
      "INVALID_PARTS_CONFIG",
      `'parts' on '${call.callee}' must be an object mapping part names to booleans or style objects.`,
      rawParts
    );
    return undefined;
  }

  const validParts = getComponentParts(call.callee);
  const validPartSet = new Set(validParts);
  const validOptSet = new Set<string>(VALID_PART_STYLE_OPTIONS);
  const out: PartsConfig = {};

  for (const prop of resolved.properties) {
    const partName = prop.key;
    if (!validPartSet.has(partName)) {
      addError(
        ctx,
        "UNKNOWN_PART",
        `Unknown part '${partName}' on '${call.callee}'. Valid parts: ${validParts.join(", ")}.`,
        prop.value
      );
      continue;
    }

    const partVal = resolveRef(ctx, prop.value, visited);
    if (!partVal) continue;
    if (partVal.kind === "boolean") {
      out[partName] = { show: partVal.value };
      continue;
    }
    if (partVal.kind === "string") {
      const s = partVal.value.trim().toLowerCase();
      if (s === "hide" || s === "hidden" || s === "none" || s === "false") {
        out[partName] = { show: false };
      } else if (s === "show" || s === "visible" || s === "true") {
        out[partName] = { show: true };
      } else if (partName === "background") {
        out[partName] = { background: partVal.value };
      } else if (partName === "border") {
        out[partName] = { border: partVal.value };
      } else if (partName === "shadow") {
        out[partName] = { shadow: partVal.value };
      } else if (partName === "label") {
        out[partName] = { label: partVal.value };
      } else if (partName === "icon") {
        out[partName] = { icon: partVal.value };
      } else {
        addError(
          ctx,
          "UNKNOWN_PART_OPTION",
          `Invalid shorthand value '${partVal.value}' for part '${partName}' on '${call.callee}'. Use boolean or { ${VALID_PART_STYLE_OPTIONS.slice(0, 8).join(", ")}, ... }.`,
          prop.value
        );
      }
      continue;
    }
    if (partVal.kind !== "object") {
      addError(
        ctx,
        "UNKNOWN_PART_OPTION",
        `Part '${partName}' on '${call.callee}' must be a boolean or an options object.`,
        prop.value
      );
      continue;
    }

    const ov: PartOverride = {};
    for (const opt of partVal.properties) {
      if (!validOptSet.has(opt.key)) {
        addError(
          ctx,
          "UNKNOWN_PART_OPTION",
          `Unknown option '${opt.key}' on part '${partName}' of '${call.callee}'. Valid options: ${VALID_PART_STYLE_OPTIONS.join(", ")}.`,
          opt.value
        );
        continue;
      }
      const v = resolveRef(ctx, opt.value, visited);
      if (!v) continue;
      switch (opt.key) {
        case "show":
        case "visible":
          if (v.kind === "boolean") ov.show = v.value;
          break;
        case "hide":
        case "hidden":
          if (v.kind === "boolean") ov.show = !v.value;
          break;
        case "background":
        case "bg": {
          const parsed = parseStringOrFalse(ctx, v, visited);
          if (parsed !== undefined) ov.background = parsed;
          break;
        }
        case "color":
          if (v.kind === "string") ov.color = v.value;
          break;
        case "border": {
          const parsed = parseStringOrFalse(ctx, v, visited);
          if (parsed !== undefined) ov.border = parsed;
          break;
        }
        case "shadow": {
          const parsed = parseStringOrFalse(ctx, v, visited);
          if (parsed !== undefined) ov.shadow = parsed;
          break;
        }
        case "radius": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.radius = parsed;
          break;
        }
        case "opacity":
          if (v.kind === "number") ov.opacity = Math.max(0, Math.min(1, v.value));
          break;
        case "padding": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.padding = parsed;
          break;
        }
        case "gap": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.gap = parsed;
          break;
        }
        case "fontSize": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.fontSize = parsed;
          break;
        }
        case "fontWeight": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.fontWeight = parsed;
          break;
        }
        case "variant":
          if (
            v.kind === "string" &&
            (VALID_PART_VARIANTS as readonly string[]).includes(v.value)
          ) {
            ov.variant = v.value as PartOverride["variant"];
          } else {
            addError(
              ctx,
              "UNKNOWN_PART_OPTION",
              `Invalid variant for part '${partName}' on '${call.callee}'. Valid variants: ${VALID_PART_VARIANTS.join(", ")}.`,
              opt.value
            );
          }
          break;
        case "label":
        case "text": {
          const parsed = parseStringOrFalse(ctx, v, visited);
          if (parsed !== undefined) {
            if (opt.key === "label") ov.label = parsed;
            else ov.text = parsed;
          }
          break;
        }
        case "icon": {
          const parsed = parseStringOrFalse(ctx, v, visited);
          if (parsed !== undefined) ov.icon = parsed;
          break;
        }
        case "scale":
          if (v.kind === "number") ov.scale = v.value;
          break;
        case "x": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.x = parsed;
          break;
        }
        case "y": {
          const parsed = parseLengthOrString(ctx, v, visited);
          if (parsed !== undefined) ov.y = parsed;
          break;
        }
      }
    }
    out[partName] = ov;
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function compileBaseProps(
  ctx: CompilerContext,
  call: AstCallExpr,
  prefix: string,
  visited: Set<string>,
  defaultEnter: EnterAnim = "spring-up",
  defaultDuration = 0.6
) {
  const id = call.statementId ?? nextId(ctx, prefix);
  const delayRaw = asDuration(getArg(ctx, call, "delay", undefined, visited));
  const delay = delayRaw !== undefined ? Math.max(0, delayRaw) : 0;
  if (delayRaw !== undefined && delayRaw < 0) {
    addWarning(
      ctx,
      "NEGATIVE_DELAY",
      `Negative delay (${delayRaw}s) clamped to 0s on '${call.callee}'`,
      call,
      id
    );
  }
  const durationRaw = asDuration(getArg(ctx, call, "duration", undefined, visited));
  const duration =
    durationRaw !== undefined && durationRaw > 0 ? durationRaw : defaultDuration;
  const enter = asEnterAnim(
    ctx,
    getArg(ctx, call, "enter", undefined, visited),
    defaultEnter
  );
  const exitAtRaw = asDuration(getArg(ctx, call, "exitAt", undefined, visited));
  const exitAt = exitAtRaw !== undefined ? Math.max(0, exitAtRaw) : undefined;
  const exitArg = getArg(ctx, call, "exit", undefined, visited);
  const exit: ExitAnim | undefined =
    exitArg !== undefined
      ? asEnum(ctx, exitArg, VALID_EXIT_ANIMS, "fade", "exit")
      : exitAt !== undefined
        ? "fade"
        : undefined;
  const exitDurationRaw = asDuration(
    getArg(ctx, call, "exitDuration", undefined, visited)
  );
  const exitDuration =
    exitDurationRaw !== undefined && exitDurationRaw > 0
      ? exitDurationRaw
      : exitAt !== undefined
        ? 0.3
        : undefined;
  const idleArg = getArg(ctx, call, "idle", undefined, visited);
  const idle: IdleAnim | undefined =
    idleArg !== undefined
      ? asEnum(ctx, idleArg, VALID_IDLE_ANIMS, "none", "idle")
      : undefined;
  const morphIdRaw = asString(getArg(ctx, call, "morphId", undefined, visited));
  const morphId = morphIdRaw?.trim() ? morphIdRaw.trim() : undefined;
  const sfx = asString(getArg(ctx, call, "sfx", undefined, visited));
  const sfxVolume = asNumber(getArg(ctx, call, "sfxVolume", undefined, visited));
  const sfxAt = asDuration(getArg(ctx, call, "sfxAt", undefined, visited));
  const parts = parsePartsConfig(
    ctx,
    call,
    getArg(ctx, call, "parts", undefined, visited),
    visited
  );
  const baseColor = asString(getArg(ctx, call, "color", undefined, visited));
  const baseOpacityRaw = asNumber(getArg(ctx, call, "opacity", undefined, visited));
  const baseOpacity =
    baseOpacityRaw !== undefined
      ? Math.max(0, Math.min(1, baseOpacityRaw))
      : undefined;
  const baseBackground = parseStringOrFalse(
    ctx,
    getArg(ctx, call, "background", undefined, visited) ??
      getArg(ctx, call, "bg", undefined, visited),
    visited
  );
  const baseBorder = parseStringOrFalse(
    ctx,
    getArg(ctx, call, "border", undefined, visited),
    visited
  );
  const baseShadow = parseStringOrFalse(
    ctx,
    getArg(ctx, call, "shadow", undefined, visited),
    visited
  );
  const rawPosition =
    getArg(ctx, call, "offset", undefined, visited) ??
    getArg(ctx, call, "position", undefined, visited);
  const posObj = rawPosition ? resolveRef(ctx, rawPosition, visited) : undefined;
  let offset:
    | { x?: number | string; y?: number | string; zIndex?: number; scale?: number }
    | undefined;
  if (posObj?.kind === "object") {
    offset = {};
    for (const pp of posObj.properties) {
      if (pp.key === "x") offset.x = parseLengthOrString(ctx, pp.value, visited);
      else if (pp.key === "y") offset.y = parseLengthOrString(ctx, pp.value, visited);
      else if (pp.key === "scale") offset.scale = asNumber(resolveRef(ctx, pp.value, visited));
      else if (pp.key === "zIndex") offset.zIndex = asNumber(resolveRef(ctx, pp.value, visited));
      else {
        addError(
          ctx,
          "UNKNOWN_PART_OPTION",
          `Unknown position option '${pp.key}' on '${call.callee}'. Valid options: x, y, scale, zIndex.`,
          pp.value
        );
      }
    }
  }

  // Only pass top-level color/background/border/shadow where they don't shadow component-specific props
  const passBaseColor =
    baseColor !== undefined &&
    call.callee !== "Badge" &&
    call.callee !== "Icon" &&
    call.callee !== "GlowOrb" &&
    call.callee !== "HorizonBeam" &&
    call.callee !== "ProgressRibbon";
  const passBaseBg =
    baseBackground !== undefined &&
    call.callee !== "Backdrop" &&
    call.callee !== "Badge";

  return {
    id,
    delay,
    duration,
    enter,
    ...(exitAt !== undefined ? { exitAt, exit, exitDuration } : {}),
    ...(idle && idle !== "none" ? { idle } : {}),
    ...(morphId ? { morphId } : {}),
    ...(parts ? { parts } : {}),
    ...(passBaseColor ? { color: baseColor } : {}),
    ...(baseOpacity !== undefined ? { opacity: baseOpacity } : {}),
    ...(passBaseBg ? { background: baseBackground } : {}),
    ...(baseBorder !== undefined ? { border: baseBorder } : {}),
    ...(baseShadow !== undefined ? { shadow: baseShadow } : {}),
    ...(offset && Object.keys(offset).length > 0 ? { offset } : {}),
    sfx,
    sfxVolume:
      sfxVolume !== undefined ? Math.max(0, Math.min(1, sfxVolume)) : undefined,
    sfxAt,
  };
}

function compileComponent(
  ctx: CompilerContext,
  call: AstCallExpr,
  sceneId: string,
  visited: Set<string>
): ComponentNode | null {
  checkForbiddenProps(ctx, call);

  switch (call.callee) {
    case "Video":
    case "Scene": {
      addError(
        ctx,
        "INVALID_NESTING",
        `'${call.callee}' cannot be nested inside another component or scene`,
        call
      );
      return null;
    }

    case "Camera": {
      const id = call.statementId ?? nextId(ctx, "cam");
      const motion = asEnum(
        ctx,
        getArg(ctx, call, "motion", 0, visited),
        [
          "static",
          "push-in",
          "pull-out",
          "pan-left",
          "pan-right",
          "handheld",
          "ken-burns",
          "tilt-drift",
          "whip-zoom",
        ] as const,
        "push-in",
        "motion"
      );
      const intensityRaw =
        asNumber(getArg(ctx, call, "intensity", 1, visited)) ?? 0.5;
      const intensity = Math.max(0, Math.min(1, intensityRaw));
      const zoomFrom = asNumber(getArg(ctx, call, "zoomFrom", undefined, visited));
      const zoomTo = asNumber(getArg(ctx, call, "zoomTo", undefined, visited));
      const panX = asNumber(getArg(ctx, call, "panX", undefined, visited));
      const panY = asNumber(getArg(ctx, call, "panY", undefined, visited));
      const tiltDeg = asNumber(getArg(ctx, call, "tiltDeg", undefined, visited));
      const rackBlurFrom = asNumber(
        getArg(ctx, call, "rackBlurFrom", undefined, visited)
      );
      const rackBlurTo = asNumber(
        getArg(ctx, call, "rackBlurTo", undefined, visited)
      );
      const shakeAtRaw = asDuration(getArg(ctx, call, "shakeAt", undefined, visited));
      const shakeAt = shakeAtRaw !== undefined ? Math.max(0, shakeAtRaw) : undefined;
      const shakeIntRaw = asNumber(
        getArg(ctx, call, "shakeIntensity", undefined, visited)
      );
      const shakeIntensity =
        shakeIntRaw !== undefined ? Math.max(0, Math.min(1, shakeIntRaw)) : undefined;
      const shakeDurRaw = asDuration(
        getArg(ctx, call, "shakeDuration", undefined, visited)
      );
      const shakeDuration =
        shakeDurRaw !== undefined
          ? Math.max(0.05, shakeDurRaw)
          : shakeAt !== undefined
            ? 0.35
            : undefined;
      const ease = asEnum(
        ctx,
        getArg(ctx, call, "ease", undefined, visited),
        ["linear", "ease-in-out", "spring", "cubic"] as const,
        "ease-in-out",
        "ease"
      );
      const follow = asString(getArg(ctx, call, "follow", undefined, visited));
      const followZoomRaw = asNumber(
        getArg(ctx, call, "followZoom", undefined, visited)
      );
      const followZoom =
        followZoomRaw !== undefined ? Math.max(1, followZoomRaw) : undefined;
      const followFromRaw = asDuration(
        getArg(ctx, call, "followFrom", undefined, visited)
      );
      const followFrom =
        followFromRaw !== undefined ? Math.max(0, followFromRaw) : undefined;
      const followDurRaw = asDuration(
        getArg(ctx, call, "followDuration", undefined, visited)
      );
      const followDuration =
        followDurRaw !== undefined ? Math.max(0.05, followDurRaw) : undefined;
      const followEasingRaw = getArg(ctx, call, "followEasing", undefined, visited);
      const followEasing = followEasingRaw
        ? asEnum(
            ctx,
            followEasingRaw,
            ["linear", "ease-in-out", "spring", "cubic"] as const,
            "ease-in-out",
            "followEasing"
          )
        : undefined;
      const keyframesArg = getArg(ctx, call, "keyframes", undefined, visited);
      let keyframes: CameraKeyframe[] | undefined;
      if (keyframesArg?.kind === "array") {
        const parsedKfs: CameraKeyframe[] = [];
        for (const el of keyframesArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r || r.kind !== "object") continue;
          const map = new Map<string, AstValue>();
          for (const p of r.properties) map.set(p.key, p.value);
          const at = asDuration(resolveRef(ctx, map.get("at"), visited));
          if (at === undefined || !Number.isFinite(at)) continue;
          const kfEaseArg = resolveRef(ctx, map.get("ease"), visited);
          const kfEase = kfEaseArg
            ? asEnum(
                ctx,
                kfEaseArg,
                ["linear", "ease-in-out", "spring", "cubic"] as const,
                "ease-in-out",
                "ease"
              )
            : undefined;
          parsedKfs.push({
            at: Math.max(0, at),
            x: asNumber(resolveRef(ctx, map.get("x"), visited)),
            y: asNumber(resolveRef(ctx, map.get("y"), visited)),
            zoom: asNumber(resolveRef(ctx, map.get("zoom"), visited)),
            rotate: asNumber(resolveRef(ctx, map.get("rotate"), visited)),
            blur: asNumber(resolveRef(ctx, map.get("blur"), visited)),
            ...(kfEase ? { ease: kfEase } : {}),
          });
        }
        if (parsedKfs.length > 0) keyframes = parsedKfs;
      }
      const deadZoneRaw = asNumber(getArg(ctx, call, "deadZone", undefined, visited));
      const deadZone =
        deadZoneRaw !== undefined ? Math.max(0, Math.min(0.45, deadZoneRaw)) : undefined;
      const dampingRaw = asNumber(getArg(ctx, call, "damping", undefined, visited));
      const damping =
        dampingRaw !== undefined ? Math.max(0, Math.min(0.98, dampingRaw)) : undefined;
      const spotlight = asBoolean(getArg(ctx, call, "spotlight", undefined, visited));
      const spotlightDimRaw = asNumber(
        getArg(ctx, call, "spotlightDim", undefined, visited)
      );
      const spotlightDim =
        spotlightDimRaw !== undefined
          ? Math.max(0, Math.min(0.85, spotlightDimRaw))
          : undefined;
      const node: CameraNode = {
        kind: "Camera",
        id,
        motion,
        intensity,
        zoomFrom,
        zoomTo,
        panX,
        panY,
        tiltDeg,
        rackBlurFrom,
        rackBlurTo,
        shakeAt,
        shakeIntensity,
        shakeDuration,
        ease,
        follow,
        followZoom,
        followFrom,
        followDuration,
        followEasing,
        ...(keyframes ? { keyframes } : {}),
        ...(deadZone !== undefined ? { deadZone } : {}),
        ...(damping !== undefined ? { damping } : {}),
        ...(spotlight !== undefined ? { spotlight } : {}),
        ...(spotlightDim !== undefined ? { spotlightDim } : {}),
      };
      return node;
    }

    case "Backdrop": {
      const id = call.statementId ?? nextId(ctx, "bg");
      const variant = asEnum(
        ctx,
        getArg(ctx, call, "variant", 0, visited),
        [
          "solid",
          "grid",
          "swiss-grid",
          "dots",
          "dot-grid",
          "gradient",
          "halftone",
          "noise",
          "paper-grain",
          "aurora",
          "mesh-glow",
          "radial-spot",
          "scanlines",
          "paper",
          "image",
          "perspective-grid",
          "bokeh-particles",
          "spotlight-sweep",
          "flash-strobe",
        ] as const,
        "solid",
        "variant"
      );
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const accent = asString(getArg(ctx, call, "accent", undefined, visited));
      const patternOpacityRaw =
        asNumber(getArg(ctx, call, "patternOpacity", undefined, visited)) ?? 0.25;
      const query = asString(getArg(ctx, call, "query", undefined, visited));
      const src = asString(getArg(ctx, call, "src", undefined, visited));
      const blur = Math.max(
        0,
        asNumber(getArg(ctx, call, "blur", undefined, visited)) ?? 0
      );
      const vignette =
        asBoolean(getArg(ctx, call, "vignette", undefined, visited)) ?? false;

      let assetId: string | undefined;
      if (query || src) {
        assetId = nextAssetId(ctx, sceneId);
        ctx.imageAssets.push({ id: assetId, query, src, sceneId });
      }

      const node: BackdropNode = {
        kind: "Backdrop",
        id,
        variant,
        color,
        accent,
        patternOpacity: Math.max(0, Math.min(1, patternOpacityRaw)),
        query,
        src,
        assetId,
        blur,
        vignette,
      };
      return node;
    }

    case "CenterStack": {
      const base = compileBaseProps(ctx, call, "stack", visited, "none", 0.5);
      const gap = asSpacing(
        ctx,
        getArg(ctx, call, "gap", undefined, visited),
        "md"
      );
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["start", "center", "end"] as const,
        "center",
        "align"
      );
      const maxWidth = asEnum(
        ctx,
        getArg(ctx, call, "maxWidth", undefined, visited),
        ["sm", "md", "lg", "full"] as const,
        "lg",
        "maxWidth"
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: CenterStackNode = {
        kind: "CenterStack",
        ...base,
        gap,
        align,
        maxWidth,
        children,
      };
      return node;
    }

    case "Split": {
      const base = compileBaseProps(ctx, call, "split", visited, "none", 0.5);
      const ratio = asEnum(
        ctx,
        getArg(ctx, call, "ratio", undefined, visited),
        ["50-50", "60-40", "40-60", "70-30", "30-70"] as const,
        "50-50",
        "ratio"
      );
      const direction = asEnum(
        ctx,
        getArg(ctx, call, "direction", undefined, visited),
        ["auto", "horizontal", "vertical"] as const,
        "auto",
        "direction"
      );
      const gap = asSpacing(
        ctx,
        getArg(ctx, call, "gap", undefined, visited),
        "md"
      );
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["start", "center", "end", "stretch"] as const,
        "center",
        "align"
      );
      const reverseOnPortrait =
        asBoolean(getArg(ctx, call, "reverseOnPortrait", undefined, visited)) ??
        false;

      const leftArg = getArg(ctx, call, "left", undefined, visited);
      const rightArg = getArg(ctx, call, "right", undefined, visited);

      let left: ComponentNode[] = [];
      let right: ComponentNode[] = [];
      let children: ComponentNode[] = [];

      if (leftArg || rightArg) {
        const leftList =
          leftArg?.kind === "array"
            ? leftArg.elements
            : leftArg
              ? [leftArg]
              : [];
        const rightList =
          rightArg?.kind === "array"
            ? rightArg.elements
            : rightArg
              ? [rightArg]
              : [];
        left = compileChildComponents(ctx, leftList, sceneId, visited);
        right = compileChildComponents(ctx, rightList, sceneId, visited);
        children = [...left, ...right];
      } else {
        const childrenAst = collectChildAstList(ctx, call, visited, 0);
        children = compileChildComponents(ctx, childrenAst, sceneId, visited);
        if (children.length >= 2) {
          left = [children[0]];
          right = children.slice(1);
        } else {
          left = children;
        }
      }

      const node: SplitNode = {
        kind: "Split",
        ...base,
        ratio,
        direction,
        gap,
        align,
        reverseOnPortrait,
        left,
        right,
        children,
      };
      return node;
    }

    case "BentoGrid": {
      const base = compileBaseProps(ctx, call, "bento", visited, "none", 0.5);
      const colsRaw =
        asNumber(getArg(ctx, call, "columns", undefined, visited)) ?? 2;
      const columns = Math.max(1, Math.min(4, Math.round(colsRaw)));
      const gap = asSpacing(
        ctx,
        getArg(ctx, call, "gap", undefined, visited),
        "md"
      );
      const stagger = Math.max(
        0,
        asDuration(getArg(ctx, call, "stagger", undefined, visited)) ?? 0.12
      );
      const surfaceArg = getArg(ctx, call, "surface", undefined, visited);
      const surface: SurfaceStyle | undefined =
        surfaceArg !== undefined
          ? asEnum(ctx, surfaceArg, VALID_SURFACE_STYLES, "solid", "surface")
          : undefined;
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: BentoGridNode = {
        kind: "BentoGrid",
        ...base,
        columns,
        gap,
        stagger,
        ...(surface ? { surface } : {}),
        children,
      };
      return node;
    }

    case "PosterGrid": {
      const base = compileBaseProps(ctx, call, "poster", visited, "none", 0.5);
      const colsRaw =
        asNumber(getArg(ctx, call, "columns", undefined, visited)) ?? 3;
      const columns = Math.max(1, Math.min(4, Math.round(colsRaw)));
      const gap = asSpacing(
        ctx,
        getArg(ctx, call, "gap", undefined, visited),
        "sm"
      );
      const tilt = asNumber(getArg(ctx, call, "tilt", undefined, visited)) ?? 0;
      const stagger = Math.max(
        0,
        asDuration(getArg(ctx, call, "stagger", undefined, visited)) ?? 0.1
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: PosterGridNode = {
        kind: "PosterGrid",
        ...base,
        columns,
        gap,
        tilt,
        stagger,
        children,
      };
      return node;
    }

    case "KineticText": {
      const base = compileBaseProps(
        ctx,
        call,
        "text",
        visited,
        "spring-up",
        0.6
      );
      const text =
        asString(getArg(ctx, call, "text", 0, visited)) ?? "";
      if (!text) {
        addWarning(
          ctx,
          "EMPTY_KINETIC_TEXT",
          "KineticText has empty text",
          call,
          base.id
        );
      }
      const variant = asEnum(
        ctx,
        getArg(ctx, call, "variant", 1, visited),
        [
          "hero",
          "title",
          "headline",
          "subtitle",
          "subhead",
          "body",
          "caption",
          "eyebrow",
          "kicker",
          "quote",
          "mono",
          "poster-slam",
          "outline-stroke",
        ] as const,
        "headline",
        "variant"
      );
      const sizeRaw = asNumber(getArg(ctx, call, "size", undefined, visited));
      const size = sizeRaw !== undefined && sizeRaw > 0 ? sizeRaw : undefined;
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["left", "center", "right"] as const,
        "center",
        "align"
      );
      const highlight = asString(getArg(ctx, call, "highlight", undefined, visited));
      const highlightStyle = asEnum(
        ctx,
        getArg(ctx, call, "highlightStyle", undefined, visited),
        ["marker", "underline", "pill", "accent", "glow"] as const,
        "marker",
        "highlightStyle"
      );
      const stagger = asEnum(
        ctx,
        getArg(ctx, call, "stagger", undefined, visited),
        ["word", "char", "line", "none"] as const,
        "word",
        "stagger"
      );
      const emphasis = asEnum(
        ctx,
        getArg(ctx, call, "emphasis", undefined, visited),
        ["normal", "bold", "italic", "uppercase"] as const,
        "normal",
        "emphasis"
      );
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const viewfinder = asBoolean(
        getArg(ctx, call, "viewfinder", undefined, visited)
      );
      const bloom = asBoolean(getArg(ctx, call, "bloom", undefined, visited));

      const node: KineticTextNode = {
        kind: "KineticText",
        ...base,
        text,
        variant,
        ...(size !== undefined ? { size } : {}),
        align,
        highlight,
        highlightStyle,
        stagger,
        emphasis,
        color,
        viewfinder,
        bloom,
      };
      return node;
    }

    case "Badge": {
      const base = compileBaseProps(
        ctx,
        call,
        "badge",
        visited,
        "spring-scale",
        0.45
      );
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "NEW";
      const tone = asEnum(
        ctx,
        getArg(ctx, call, "tone", 1, visited),
        ["accent", "neutral", "success", "warning", "danger", "outline"] as const,
        "accent",
        "tone"
      );
      const icon = asString(getArg(ctx, call, "icon", undefined, visited));
      const pulse =
        asBoolean(getArg(ctx, call, "pulse", undefined, visited)) ?? false;
      const node: BadgeNode = {
        kind: "Badge",
        ...base,
        text,
        tone,
        icon,
        pulse,
      };
      return node;
    }

    case "Ticker": {
      const base = compileBaseProps(ctx, call, "ticker", visited, "fade-blur", 0.5);
      const itemsArg = getArg(ctx, call, "items", 0, visited);
      const items: string[] = [];
      if (itemsArg?.kind === "array") {
        for (const el of itemsArg.elements) {
          const r = resolveRef(ctx, el, visited);
          const s = asString(r);
          if (s) items.push(s);
        }
      } else {
        const single = asString(itemsArg);
        if (single) items.push(single);
      }
      if (items.length === 0) {
        items.push("KINTAX V2");
      }
      const speed = Math.max(
        0.1,
        asNumber(getArg(ctx, call, "speed", undefined, visited)) ?? 1
      );
      const direction = asEnum(
        ctx,
        getArg(ctx, call, "direction", undefined, visited),
        ["left", "right"] as const,
        "left",
        "direction"
      );
      const separator =
        asString(getArg(ctx, call, "separator", undefined, visited)) ?? "•";
      const variant = asEnum(
        ctx,
        getArg(ctx, call, "variant", undefined, visited),
        ["bar", "ribbon", "minimal"] as const,
        "bar",
        "variant"
      );
      const node: TickerNode = {
        kind: "Ticker",
        ...base,
        items,
        speed,
        direction,
        separator,
        variant,
      };
      return node;
    }

    case "SubtitleTrack": {
      const base = compileBaseProps(ctx, call, "subs", visited, "none", 0.3);
      const cuesArg = getArg(ctx, call, "cues", 0, visited);
      const cues: SubtitleCue[] = [];
      if (cuesArg?.kind === "array") {
        let autoCursor = 0;
        for (const el of cuesArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r) continue;
          if (r.kind === "string") {
            cues.push({
              text: r.value,
              start: autoCursor,
              end: autoCursor + 2,
            });
            autoCursor += 2;
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const text = asString(resolveRef(ctx, map.get("text"), visited)) ?? "";
            const start =
              asDuration(resolveRef(ctx, map.get("start"), visited)) ??
              autoCursor;
            const end =
              asDuration(resolveRef(ctx, map.get("end"), visited)) ?? start + 2;
            const highlight = asString(
              resolveRef(ctx, map.get("highlight"), visited)
            );
            if (text) {
              cues.push({ text, start, end, highlight });
              autoCursor = Math.max(autoCursor, end);
            }
          }
        }
      }
      const style = asEnum(
        ctx,
        getArg(ctx, call, "style", undefined, visited),
        ["karaoke", "minimal", "pill", "editorial"] as const,
        "karaoke",
        "style"
      );
      const position = asEnum(
        ctx,
        getArg(ctx, call, "position", undefined, visited),
        ["bottom", "top", "center"] as const,
        "bottom",
        "position"
      );
      const node: SubtitleTrackNode = {
        kind: "SubtitleTrack",
        ...base,
        cues,
        style,
        position,
      };
      return node;
    }

    case "MediaCutout": {
      const base = compileBaseProps(
        ctx,
        call,
        "media",
        visited,
        "spring-scale",
        0.65
      );
      const query = asString(getArg(ctx, call, "query", 0, visited));
      const src = asString(getArg(ctx, call, "src", undefined, visited));
      const alt =
        asString(getArg(ctx, call, "alt", undefined, visited)) ??
        query ??
        "Visual asset";
      const shapeArg =
        getArg(ctx, call, "shape", undefined, visited) ??
        getArg(ctx, call, "style", undefined, visited);
      const shape = asEnum(
        ctx,
        shapeArg,
        [
          "rounded",
          "circle",
          "pill",
          "cutout",
          "polaroid",
          "arch",
          "card",
          "full-bleed",
          "none",
        ] as const,
        "rounded",
        "shape"
      );
      const frame = asEnum(
        ctx,
        getArg(ctx, call, "frame", undefined, visited),
        ["none", "shadow", "border", "glass", "sticker"] as const,
        "shadow",
        "frame"
      );
      const fit = asEnum(
        ctx,
        getArg(ctx, call, "fit", undefined, visited),
        ["cover", "contain"] as const,
        "cover",
        "fit"
      );
      const float =
        asBoolean(getArg(ctx, call, "float", undefined, visited)) ?? false;
      const tilt = asNumber(getArg(ctx, call, "tilt", undefined, visited)) ?? 0;
      const kenBurns =
        asBoolean(getArg(ctx, call, "kenBurns", undefined, visited)) ?? false;
      const blurFrom = asNumber(
        getArg(ctx, call, "blurFrom", undefined, visited)
      );
      const blurTo = asNumber(getArg(ctx, call, "blurTo", undefined, visited));
      const caption = asString(getArg(ctx, call, "caption", undefined, visited));
      const mode = asEnum(
        ctx,
        getArg(ctx, call, "mode", undefined, visited),
        ["card", "raw", "background"] as const,
        "card",
        "mode"
      );

      const assetId =
        asString(getArg(ctx, call, "assetId", undefined, visited)) ??
        nextAssetId(ctx, sceneId);

      if (query || src) {
        ctx.imageAssets.push({ id: assetId, query, src, sceneId });
      } else {
        addWarning(
          ctx,
          "MISSING_MEDIA_SOURCE",
          "MediaCutout has neither 'query' nor 'src'",
          call,
          base.id
        );
      }

      const node: MediaCutoutNode = {
        kind: "MediaCutout",
        ...base,
        assetId,
        query,
        src,
        alt,
        shape,
        frame,
        fit,
        float,
        tilt,
        kenBurns,
        blurFrom,
        blurTo,
        caption,
        mode,
      };
      return node;
    }

    case "MetricCounter": {
      const base = compileBaseProps(
        ctx,
        call,
        "metric",
        visited,
        "spring-up",
        1.1
      );
      const value =
        asNumber(
          getArg(ctx, call, "value", undefined, visited) ??
            getArg(ctx, call, "to", 0, visited)
        ) ?? 0;
      const from = asNumber(getArg(ctx, call, "from", undefined, visited)) ?? 0;
      const label =
        asString(getArg(ctx, call, "label", 1, visited)) ?? "Metric";
      const prefix =
        asString(getArg(ctx, call, "prefix", undefined, visited)) ?? "";
      const suffix =
        asString(getArg(ctx, call, "suffix", undefined, visited)) ?? "";
      const decimals = Math.max(
        0,
        Math.min(
          6,
          Math.round(
            asNumber(getArg(ctx, call, "decimals", undefined, visited)) ?? 0
          )
        )
      );
      const trend = asString(
        getArg(ctx, call, "trend", undefined, visited) ??
          getArg(ctx, call, "delta", undefined, visited)
      );
      const trendTone = asEnum(
        ctx,
        getArg(ctx, call, "trendTone", undefined, visited),
        ["up", "down", "neutral"] as const,
        "up",
        "trendTone"
      );

      const node: MetricCounterNode = {
        kind: "MetricCounter",
        ...base,
        value,
        from,
        label,
        prefix,
        suffix,
        decimals,
        trend,
        trendTone,
      };
      return node;
    }

    case "Chart": {
      const base = compileBaseProps(
        ctx,
        call,
        "chart",
        visited,
        "spring-up",
        0.9
      );
      const chartType = asEnum(
        ctx,
        getArg(ctx, call, "type", 0, visited),
        ["bar", "line", "area", "donut", "ring", "spark"] as const,
        "bar",
        "type"
      );
      const title = asString(getArg(ctx, call, "title", undefined, visited));
      const dataArg = getArg(ctx, call, "data", 1, visited);
      const data: ChartDatum[] = [];

      if (dataArg?.kind === "array") {
        dataArg.elements.forEach((el, idx) => {
          const r = resolveRef(ctx, el, visited);
          if (!r) return;
          if (r.kind === "number") {
            data.push({ label: String(idx + 1), value: r.value });
          } else if (r.kind === "array" && r.elements.length >= 2) {
            const lbl =
              asString(resolveRef(ctx, r.elements[0], visited)) ??
              String(idx + 1);
            const val = asNumber(resolveRef(ctx, r.elements[1], visited)) ?? 0;
            data.push({ label: lbl, value: val });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const label =
              asString(resolveRef(ctx, map.get("label"), visited)) ??
              String(idx + 1);
            const value =
              asNumber(resolveRef(ctx, map.get("value"), visited)) ?? 0;
            const color = asString(resolveRef(ctx, map.get("color"), visited));
            data.push({ label, value, color });
          }
        });
      }

      if (data.length === 0) {
        data.push(
          { label: "Q1", value: 24 },
          { label: "Q2", value: 48 },
          { label: "Q3", value: 76 },
          { label: "Q4", value: 94 }
        );
      }

      const showValues =
        asBoolean(getArg(ctx, call, "showValues", undefined, visited)) ?? true;
      const showGrid =
        asBoolean(getArg(ctx, call, "showGrid", undefined, visited)) ?? true;

      const node: ChartNode = {
        kind: "Chart",
        ...base,
        chartType,
        title,
        data,
        showValues,
        showGrid,
      };
      return node;
    }

    case "DeviceFrame": {
      const base = compileBaseProps(
        ctx,
        call,
        "device",
        visited,
        "spring-up",
        0.7
      );
      const device = asEnum(
        ctx,
        getArg(ctx, call, "device", 0, visited),
        ["phone", "laptop", "browser", "terminal", "tablet", "watch"] as const,
        "phone",
        "device"
      );
      const title = asString(getArg(ctx, call, "title", undefined, visited));
      const url = asString(getArg(ctx, call, "url", undefined, visited));
      const query = asString(getArg(ctx, call, "query", undefined, visited));
      const src = asString(getArg(ctx, call, "src", undefined, visited));
      const deviceTheme = asEnum(
        ctx,
        getArg(ctx, call, "theme", undefined, visited),
        ["dark", "light"] as const,
        "dark",
        "theme"
      );
      const scrollSpeed =
        asNumber(getArg(ctx, call, "scrollSpeed", undefined, visited)) ?? 0;
      const surfaceArg = getArg(ctx, call, "surface", undefined, visited);
      const surface: SurfaceStyle | undefined =
        surfaceArg !== undefined
          ? asEnum(ctx, surfaceArg, VALID_SURFACE_STYLES, "solid", "surface")
          : undefined;

      let assetId: string | undefined;
      if (query || src) {
        assetId = nextAssetId(ctx, sceneId);
        ctx.imageAssets.push({ id: assetId, query, src, sceneId });
      }

      const childrenAst = collectChildAstList(ctx, call, visited, 1);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);

      const node: DeviceFrameNode = {
        kind: "DeviceFrame",
        ...base,
        device,
        title,
        url,
        query,
        src,
        assetId,
        deviceTheme,
        ...(surface ? { surface } : {}),
        scrollSpeed,
        children,
      };
      return node;
    }

    case "CodeBlock": {
      const base = compileBaseProps(
        ctx,
        call,
        "code",
        visited,
        "fade-blur",
        0.8
      );
      const code = asString(getArg(ctx, call, "code", 0, visited)) ?? "";
      const language =
        asString(getArg(ctx, call, "language", 1, visited)) ?? "ts";
      const filename = asString(getArg(ctx, call, "filename", undefined, visited));
      const hlArg = getArg(ctx, call, "highlightLines", undefined, visited);
      const highlightLines: number[] = [];
      if (hlArg?.kind === "array") {
        for (const el of hlArg.elements) {
          const n = asNumber(resolveRef(ctx, el, visited));
          if (n !== undefined) highlightLines.push(Math.round(n));
        }
      }
      const typing =
        asBoolean(getArg(ctx, call, "typing", undefined, visited)) ?? true;
      const showLineNumbers =
        asBoolean(getArg(ctx, call, "showLineNumbers", undefined, visited)) ??
        true;
      const surfaceArg = getArg(ctx, call, "surface", undefined, visited);
      const surface: SurfaceStyle | undefined =
        surfaceArg !== undefined
          ? asEnum(ctx, surfaceArg, VALID_SURFACE_STYLES, "solid", "surface")
          : undefined;

      const node: CodeBlockNode = {
        kind: "CodeBlock",
        ...base,
        code,
        language,
        filename,
        highlightLines,
        typing,
        showLineNumbers,
        ...(surface ? { surface } : {}),
      };
      return node;
    }

    case "SketchAnnotate": {
      const base = compileBaseProps(
        ctx,
        call,
        "sketch",
        visited,
        "none",
        0.6
      );
      const shape = asEnum(
        ctx,
        getArg(ctx, call, "shape", 0, visited),
        [
          "underline",
          "circle",
          "box",
          "arrow",
          "squiggle",
          "highlight",
          "bracket",
          "strike",
        ] as const,
        "underline",
        "shape"
      );
      const label = asString(getArg(ctx, call, "label", undefined, visited));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const strokeWidth = Math.max(
        1,
        asNumber(getArg(ctx, call, "strokeWidth", undefined, visited)) ?? 3
      );
      const roughness = Math.max(
        0,
        asNumber(getArg(ctx, call, "roughness", undefined, visited)) ?? 1.5
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 1);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);

      const node: SketchAnnotateNode = {
        kind: "SketchAnnotate",
        ...base,
        shape,
        label,
        color,
        strokeWidth,
        roughness,
        children,
      };
      return node;
    }

    case "GlowOrb": {
      const base = compileBaseProps(ctx, call, "orb", visited, "fade-blur", 0.8);
      const color = asString(getArg(ctx, call, "color", 0, visited));
      const secondaryColor = asString(
        getArg(ctx, call, "secondaryColor", undefined, visited)
      );
      const intensityRaw =
        asNumber(getArg(ctx, call, "intensity", undefined, visited)) ?? 0.6;
      const intensity = Math.max(0, Math.min(1, intensityRaw));
      const size = asEnum(
        ctx,
        getArg(ctx, call, "size", undefined, visited),
        ["sm", "md", "lg", "xl"] as const,
        "lg",
        "size"
      );
      const placement = asEnum(
        ctx,
        getArg(ctx, call, "placement", undefined, visited),
        [
          "center",
          "top-left",
          "top-right",
          "bottom-left",
          "bottom-right",
        ] as const,
        "center",
        "placement"
      );
      const pulse =
        asBoolean(getArg(ctx, call, "pulse", undefined, visited)) ?? true;

      const node: GlowOrbNode = {
        kind: "GlowOrb",
        ...base,
        color,
        secondaryColor,
        intensity,
        size,
        placement,
        pulse,
      };
      return node;
    }

    case "VideoClip": {
      const base = compileBaseProps(ctx, call, "clip", visited, "none", 0.4);
      const src = asString(getArg(ctx, call, "src", 0, visited)) ?? "";
      const trimStart = Math.max(
        0,
        asDuration(getArg(ctx, call, "trimStart", undefined, visited)) ?? 0
      );
      const trimEndRaw = asDuration(getArg(ctx, call, "trimEnd", undefined, visited));
      const trimEnd =
        trimEndRaw !== undefined ? Math.max(trimStart, trimEndRaw) : undefined;
      const speedRaw = asNumber(getArg(ctx, call, "speed", undefined, visited));
      const speed =
        speedRaw !== undefined && Number.isFinite(speedRaw)
          ? Math.max(0.05, Math.min(8, speedRaw))
          : undefined;
      const rampArg = getArg(ctx, call, "speedRamp", undefined, visited);
      let speedRamp: VideoSpeedRampStop[] | undefined;
      if (rampArg?.kind === "array") {
        const stops: VideoSpeedRampStop[] = [];
        for (const el of rampArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r || r.kind !== "object") continue;
          const map = new Map<string, AstValue>();
          for (const p of r.properties) map.set(p.key, p.value);
          const at = asDuration(resolveRef(ctx, map.get("at"), visited));
          const spd = asNumber(resolveRef(ctx, map.get("speed"), visited));
          if (at !== undefined && spd !== undefined) {
            stops.push({ at: Math.max(0, at), speed: Math.max(0.05, Math.min(8, spd)) });
          }
        }
        if (stops.length > 0) speedRamp = stops;
      }
      const freezeAtRaw = asDuration(getArg(ctx, call, "freezeAt", undefined, visited));
      const freezeAt =
        freezeAtRaw !== undefined ? Math.max(0, freezeAtRaw) : undefined;
      const freezeDurRaw = asDuration(
        getArg(ctx, call, "freezeDuration", undefined, visited)
      );
      const freezeDuration =
        freezeDurRaw !== undefined && freezeDurRaw > 0
          ? freezeDurRaw
          : freezeAt !== undefined
            ? 0.8
            : undefined;
      const cropArg = getArg(ctx, call, "crop", undefined, visited);
      let crop: VideoClipCrop | undefined;
      if (cropArg?.kind === "object") {
        const map = new Map<string, AstValue>();
        for (const p of cropArg.properties) map.set(p.key, p.value);
        const cx = asNumber(resolveRef(ctx, map.get("x"), visited)) ?? 0;
        const cy = asNumber(resolveRef(ctx, map.get("y"), visited)) ?? 0;
        const cw = asNumber(resolveRef(ctx, map.get("w"), visited)) ?? 100;
        const ch = asNumber(resolveRef(ctx, map.get("h"), visited)) ?? 100;
        crop = {
          x: Math.max(0, Math.min(99, cx)),
          y: Math.max(0, Math.min(99, cy)),
          w: Math.max(1, Math.min(100, cw)),
          h: Math.max(1, Math.min(100, ch)),
        };
      }
      const maskArg = getArg(ctx, call, "maskShape", undefined, visited);
      const maskShape: VideoMaskShape | undefined = maskArg
        ? asEnum(
            ctx,
            maskArg,
            ["none", "rounded", "circle", "squircle", "phone", "browser"] as const,
            "rounded",
            "maskShape"
          )
        : undefined;
      const pipArg = getArg(ctx, call, "pip", undefined, visited);
      const pip: VideoPipCorner | undefined = pipArg
        ? asEnum(
            ctx,
            pipArg,
            ["none", "top-left", "top-right", "bottom-left", "bottom-right"] as const,
            "none",
            "pip"
          )
        : undefined;
      const pipScaleRaw = asNumber(getArg(ctx, call, "pipScale", undefined, visited));
      const pipScale =
        pipScaleRaw !== undefined ? Math.max(0.14, Math.min(0.55, pipScaleRaw)) : undefined;
      const volumeRaw = asNumber(getArg(ctx, call, "volume", undefined, visited));
      const volume =
        volumeRaw !== undefined ? Math.max(0, Math.min(1, volumeRaw)) : undefined;
      const fit = asEnum(
        ctx,
        getArg(ctx, call, "fit", undefined, visited),
        ["cover", "contain"] as const,
        "cover",
        "fit"
      );
      const muted =
        asBoolean(getArg(ctx, call, "muted", undefined, visited)) ?? true;
      const blur = Math.max(
        0,
        asNumber(getArg(ctx, call, "blur", undefined, visited)) ?? 0
      );
      const dimRaw =
        asNumber(getArg(ctx, call, "dim", undefined, visited)) ?? 0;
      const dim = Math.max(0, Math.min(1, dimRaw));
      const rounded =
        asBoolean(getArg(ctx, call, "rounded", undefined, visited)) ?? true;

      const node: VideoClipNode = {
        kind: "VideoClip",
        ...base,
        src,
        trimStart,
        ...(trimEnd !== undefined ? { trimEnd } : {}),
        ...(speed !== undefined ? { speed } : {}),
        ...(speedRamp ? { speedRamp } : {}),
        ...(freezeAt !== undefined ? { freezeAt, freezeDuration } : {}),
        ...(crop ? { crop } : {}),
        ...(maskShape ? { maskShape } : {}),
        ...(pip ? { pip } : {}),
        ...(pipScale !== undefined ? { pipScale } : {}),
        ...(volume !== undefined ? { volume } : {}),
        fit,
        muted,
        blur,
        dim,
        rounded,
      };
      return node;
    }

    case "CursorClick": {
      const base = compileBaseProps(ctx, call, "cursor", visited, "none", 0.7);
      const targetRaw = asString(getArg(ctx, call, "target", 0, visited));
      const target = targetRaw?.trim() ? targetRaw.trim() : undefined;
      const clickAt = Math.max(
        0,
        asDuration(getArg(ctx, call, "clickAt", 1, visited)) ?? 0.85
      );
      const label = asString(getArg(ctx, call, "label", 2, visited));
      const name = asString(getArg(ctx, call, "name", undefined, visited));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const from = asEnum(
        ctx,
        getArg(ctx, call, "from", undefined, visited),
        VALID_SEMANTIC_POINTS,
        "bottom-right",
        "from"
      );
      const to = asEnum(
        ctx,
        getArg(ctx, call, "to", undefined, visited),
        VALID_SEMANTIC_POINTS,
        "center",
        "to"
      );
      const style = asEnum(
        ctx,
        getArg(ctx, call, "style", undefined, visited),
        ["pointer", "crosshair", "dot"] as const,
        "pointer",
        "style"
      );
      const rippleColor = asString(
        getArg(ctx, call, "rippleColor", undefined, visited)
      );
      const node: CursorClickNode = {
        kind: "CursorClick",
        ...base,
        target,
        from,
        to,
        clickAt,
        label,
        name,
        color,
        style,
        rippleColor,
      };
      return node;
    }

    case "CursorDrag": {
      const base = compileBaseProps(ctx, call, "drag", visited, "none", 0.7);
      const targetRaw = asString(getArg(ctx, call, "target", 0, visited));
      const target = targetRaw?.trim() ? targetRaw.trim() : "";
      const grabAt = Math.max(
        0,
        asDuration(getArg(ctx, call, "grabAt", undefined, visited)) ?? 0.8
      );
      const releaseAtRaw = asDuration(
        getArg(ctx, call, "releaseAt", undefined, visited)
      );
      const releaseAt =
        releaseAtRaw !== undefined
          ? Math.max(grabAt + 0.05, releaseAtRaw)
          : grabAt + 0.8;
      const from = asEnum(
        ctx,
        getArg(ctx, call, "from", undefined, visited),
        VALID_SEMANTIC_POINTS,
        "bottom-right",
        "from"
      );
      const exitTo = asEnum(
        ctx,
        getArg(ctx, call, "exitTo", undefined, visited),
        VALID_SEMANTIC_POINTS,
        "top-right",
        "exitTo"
      );
      const dx = asNumber(getArg(ctx, call, "dx", undefined, visited)) ?? 0;
      const dy = asNumber(getArg(ctx, call, "dy", undefined, visited)) ?? 0;
      const label = asString(getArg(ctx, call, "label", undefined, visited));
      const name = asString(getArg(ctx, call, "name", undefined, visited));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const style = asEnum(
        ctx,
        getArg(ctx, call, "style", undefined, visited),
        ["pointer", "crosshair", "dot"] as const,
        "pointer",
        "style"
      );
      const rippleColor = asString(
        getArg(ctx, call, "rippleColor", undefined, visited)
      );
      const node: CursorDragNode = {
        kind: "CursorDrag",
        ...base,
        target,
        from,
        grabAt,
        releaseAt,
        exitTo,
        dx,
        dy,
        label,
        name,
        color,
        style,
        rippleColor,
      };
      return node;
    }

    case "NodeFlow": {
      const base = compileBaseProps(
        ctx,
        call,
        "flow",
        visited,
        "spring-up",
        0.7
      );
      const nodesArg = getArg(ctx, call, "nodes", 0, visited);
      const nodes: NodeFlowItem[] = [];
      if (nodesArg?.kind === "array") {
        nodesArg.elements.forEach((el, idx) => {
          const r = resolveRef(ctx, el, visited);
          if (!r) return;
          if (r.kind === "string") {
            nodes.push({ id: `n_${idx + 1}`, label: r.value });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const id = asString(resolveRef(ctx, map.get("id"), visited));
            const label =
              asString(resolveRef(ctx, map.get("label"), visited)) ??
              `Node ${idx + 1}`;
            const sublabel = asString(
              resolveRef(ctx, map.get("sublabel"), visited)
            );
            const icon = asString(resolveRef(ctx, map.get("icon"), visited));
            const tone = asString(resolveRef(ctx, map.get("tone"), visited));
            nodes.push({ id, label, sublabel, icon, tone });
          }
        });
      }
      if (nodes.length === 0) {
        nodes.push(
          { id: "n_1", label: "Prompt" },
          { id: "n_2", label: "Compile" },
          { id: "n_3", label: "Render" }
        );
      }
      const direction = asEnum(
        ctx,
        getArg(ctx, call, "direction", undefined, visited),
        ["horizontal", "vertical"] as const,
        "horizontal",
        "direction"
      );
      const beamStyle = asEnum(
        ctx,
        getArg(ctx, call, "beamStyle", undefined, visited),
        ["solid", "dashed", "pulse"] as const,
        "pulse",
        "beamStyle"
      );
      const activeIndex = Math.round(
        asNumber(getArg(ctx, call, "activeIndex", undefined, visited)) ?? -1
      );
      const node: NodeFlowNode = {
        kind: "NodeFlow",
        ...base,
        nodes,
        direction,
        beamStyle,
        activeIndex,
      };
      return node;
    }

    case "TimelineUI": {
      const base = compileBaseProps(
        ctx,
        call,
        "timeline",
        visited,
        "spring-up",
        0.75
      );
      const tracksArg = getArg(ctx, call, "tracks", 0, visited);
      const tracks: TimelineTrackItem[] = [];
      if (tracksArg?.kind === "array") {
        tracksArg.elements.forEach((el, idx) => {
          const r = resolveRef(ctx, el, visited);
          if (!r || r.kind !== "object") return;
          const map = new Map<string, AstValue>();
          for (const p of r.properties) map.set(p.key, p.value);
          const label =
            asString(resolveRef(ctx, map.get("label"), visited)) ??
            `Track ${idx + 1}`;
          const start = Math.max(
            0,
            Math.min(
              1,
              asNumber(resolveRef(ctx, map.get("start"), visited)) ?? 0.08
            )
          );
          const end = Math.max(
            start,
            Math.min(
              1,
              asNumber(resolveRef(ctx, map.get("end"), visited)) ?? 0.88
            )
          );
          const color = asString(resolveRef(ctx, map.get("color"), visited));
          const keyframes: number[] = [];
          const kfRaw = resolveRef(ctx, map.get("keyframes"), visited);
          if (kfRaw?.kind === "array") {
            for (const k of kfRaw.elements) {
              const kv = asNumber(resolveRef(ctx, k, visited));
              if (kv !== undefined) keyframes.push(Math.max(0, Math.min(1, kv)));
            }
          }
          tracks.push({ label, start, end, color, keyframes });
        });
      }
      if (tracks.length === 0) {
        tracks.push(
          { label: "Camera", start: 0.05, end: 0.9, keyframes: [0.1, 0.5, 0.85] },
          { label: "KineticText", start: 0.12, end: 0.78, keyframes: [0.15, 0.45] },
          { label: "Audio", start: 0.0, end: 0.95, keyframes: [0.05, 0.6] }
        );
      }
      const playheadSpeed = Math.max(
        0.1,
        asNumber(getArg(ctx, call, "playheadSpeed", undefined, visited)) ?? 1
      );
      const title = asString(getArg(ctx, call, "title", undefined, visited));
      const node: TimelineUINode = {
        kind: "TimelineUI",
        ...base,
        tracks,
        playheadSpeed,
        title,
      };
      return node;
    }

    case "VectorStage": {
      const base = compileBaseProps(
        ctx,
        call,
        "vector",
        visited,
        "spring-scale",
        0.65
      );
      const preset = asEnum(
        ctx,
        getArg(ctx, call, "preset", 0, visited),
        [
          "starburst",
          "radar",
          "bezier-editor",
          "wireframe-cube",
          "orbit-rings",
          "wave-ribbon",
        ] as const,
        "starburst",
        "preset"
      );
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const secondaryColor = asString(
        getArg(ctx, call, "secondaryColor", undefined, visited)
      );
      const speed = Math.max(
        0.1,
        asNumber(getArg(ctx, call, "speed", undefined, visited)) ?? 1
      );
      const label = asString(getArg(ctx, call, "label", undefined, visited));
      const labelPosition = asEnum(
        ctx,
        getArg(ctx, call, "labelPosition", undefined, visited),
        ["inside", "outside-bottom", "outside-top", "none"] as const,
        "inside",
        "labelPosition"
      );
      const labelGap = Math.max(
        0,
        asNumber(getArg(ctx, call, "labelGap", undefined, visited)) ?? 1.4
      );
      const intensityRaw =
        asNumber(getArg(ctx, call, "intensity", undefined, visited)) ?? 0.75;
      const intensity = Math.max(0, Math.min(1, intensityRaw));
      const node: VectorStageNode = {
        kind: "VectorStage",
        ...base,
        preset,
        color,
        secondaryColor,
        speed,
        label,
        labelPosition,
        labelGap,
        intensity,
      };
      return node;
    }

    case "AudioWave": {
      const base = compileBaseProps(
        ctx,
        call,
        "wave",
        visited,
        "spring-up",
        0.6
      );
      const style = asEnum(
        ctx,
        getArg(ctx, call, "style", 0, visited),
        ["bars", "oscilloscope", "radial"] as const,
        "bars",
        "style"
      );
      const barsRaw =
        asNumber(getArg(ctx, call, "bars", undefined, visited)) ?? 24;
      const bars = Math.max(4, Math.min(64, Math.round(barsRaw)));
      const intensityRaw =
        asNumber(getArg(ctx, call, "intensity", undefined, visited)) ?? 0.8;
      const intensity = Math.max(0, Math.min(1, intensityRaw));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const label = asString(getArg(ctx, call, "label", undefined, visited));
      const node: AudioWaveNode = {
        kind: "AudioWave",
        ...base,
        style,
        bars,
        intensity,
        color,
        label,
      };
      return node;
    }

    case "ChatBubble": {
      const base = compileBaseProps(
        ctx,
        call,
        "chat",
        visited,
        "spring-up",
        0.7
      );
      const prompt = asString(getArg(ctx, call, "prompt", 0, visited)) ?? "";
      const reply = asString(getArg(ctx, call, "reply", 1, visited));
      const sender = asString(getArg(ctx, call, "sender", undefined, visited));
      const assistant = asString(
        getArg(ctx, call, "assistant", undefined, visited)
      );
      const typing =
        asBoolean(getArg(ctx, call, "typing", undefined, visited)) ?? true;
      const bubbleTheme = asEnum(
        ctx,
        getArg(ctx, call, "theme", undefined, visited) ??
          getArg(ctx, call, "bubbleTheme", undefined, visited),
        ["dark", "light"] as const,
        "dark",
        "theme"
      );
      const surfaceArg = getArg(ctx, call, "surface", undefined, visited);
      const surface: SurfaceStyle | undefined =
        surfaceArg !== undefined
          ? asEnum(ctx, surfaceArg, VALID_SURFACE_STYLES, "solid", "surface")
          : undefined;
      const node: ChatBubbleNode = {
        kind: "ChatBubble",
        ...base,
        prompt,
        reply,
        sender,
        assistant,
        typing,
        bubbleTheme,
        ...(surface ? { surface } : {}),
      };
      return node;
    }

    case "CompareSplit": {
      const base = compileBaseProps(
        ctx,
        call,
        "compare",
        visited,
        "spring-scale",
        0.6
      );
      const leftLabel = asString(
        getArg(ctx, call, "leftLabel", undefined, visited)
      );
      const rightLabel = asString(
        getArg(ctx, call, "rightLabel", undefined, visited)
      );
      const sweepFromRaw =
        asNumber(getArg(ctx, call, "sweepFrom", undefined, visited)) ?? 0.2;
      const sweepToRaw =
        asNumber(getArg(ctx, call, "sweepTo", undefined, visited)) ?? 0.8;
      const sweepFrom = Math.max(0, Math.min(1, sweepFromRaw));
      const sweepTo = Math.max(0, Math.min(1, sweepToRaw));

      const leftArg = getArg(ctx, call, "left", undefined, visited);
      const rightArg = getArg(ctx, call, "right", undefined, visited);
      let left: ComponentNode[] = [];
      let right: ComponentNode[] = [];
      let children: ComponentNode[] = [];

      if (leftArg || rightArg) {
        const leftList =
          leftArg?.kind === "array"
            ? leftArg.elements
            : leftArg
              ? [leftArg]
              : [];
        const rightList =
          rightArg?.kind === "array"
            ? rightArg.elements
            : rightArg
              ? [rightArg]
              : [];
        left = compileChildComponents(ctx, leftList, sceneId, visited);
        right = compileChildComponents(ctx, rightList, sceneId, visited);
        children = [...left, ...right];
      } else {
        const childrenAst = collectChildAstList(ctx, call, visited, 0);
        children = compileChildComponents(ctx, childrenAst, sceneId, visited);
        if (children.length >= 2) {
          left = [children[0]];
          right = children.slice(1);
        } else {
          left = children;
        }
      }

      const node: CompareSplitNode = {
        kind: "CompareSplit",
        ...base,
        leftLabel,
        rightLabel,
        sweepFrom,
        sweepTo,
        left,
        right,
        children,
      };
      return node;
    }

    case "Overlay": {
      const base = compileBaseProps(ctx, call, "overlay", visited, "none", 0.45);
      const space = asEnum(
        ctx,
        getArg(ctx, call, "space", undefined, visited),
        ["world", "screen"] as const,
        "world",
        "space"
      );
      const zIndex =
        asNumber(getArg(ctx, call, "zIndex", undefined, visited)) ?? 25;
      const x = asStringOrNumber(getArg(ctx, call, "x", undefined, visited));
      const y = asStringOrNumber(getArg(ctx, call, "y", undefined, visited));
      const width = asStringOrNumber(
        getArg(ctx, call, "width", undefined, visited)
      );
      const height = asStringOrNumber(
        getArg(ctx, call, "height", undefined, visited)
      );
      const anchor = asEnum<OverlayAnchor>(
        ctx,
        getArg(ctx, call, "anchor", undefined, visited),
        VALID_SEMANTIC_POINTS,
        "center",
        "anchor"
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: OverlayNode = {
        kind: "Overlay",
        ...base,
        space,
        zIndex,
        x,
        y,
        width,
        height,
        anchor,
        children,
      };
      return node;
    }

    case "Pin": {
      const base = compileBaseProps(ctx, call, "pin", visited, "none", 0.45);
      const targetArg = getArg(ctx, call, "target", 0, visited);
      const target =
        targetArg?.kind === "ref"
          ? targetArg.name
          : asString(targetArg) ?? "";
      const edge = asEnum<PinEdge>(
        ctx,
        getArg(ctx, call, "edge", 1, visited),
        [
          "top",
          "bottom",
          "left",
          "right",
          "top-left",
          "top-right",
          "bottom-left",
          "bottom-right",
          "center",
        ] as const,
        "top",
        "edge"
      );
      const gap = asNumber(getArg(ctx, call, "gap", undefined, visited)) ?? 12;
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["start", "center", "end"] as const,
        "center",
        "align"
      );
      const offsetX =
        asNumber(getArg(ctx, call, "offsetX", undefined, visited)) ?? 0;
      const offsetY =
        asNumber(getArg(ctx, call, "offsetY", undefined, visited)) ?? 0;
      const zIndex =
        asNumber(getArg(ctx, call, "zIndex", undefined, visited)) ?? 28;
      const childrenAst = collectChildAstList(ctx, call, visited, 2);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: PinNode = {
        kind: "Pin",
        ...base,
        target,
        edge,
        gap,
        align,
        offsetX,
        offsetY,
        zIndex,
        children,
      };
      return node;
    }

    case "SafeZone": {
      const base = compileBaseProps(ctx, call, "safe", visited, "none", 0.5);
      const justify = asEnum(
        ctx,
        getArg(ctx, call, "justify", undefined, visited),
        ["start", "center", "end", "space-between"] as const,
        "center",
        "justify"
      );
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["start", "center", "end", "stretch"] as const,
        "center",
        "align"
      );
      const gap = asSpacing(
        ctx,
        getArg(ctx, call, "gap", undefined, visited),
        "md"
      );
      const maxWidth = asEnum(
        ctx,
        getArg(ctx, call, "maxWidth", undefined, visited),
        ["sm", "md", "lg", "full"] as const,
        "full",
        "maxWidth"
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: SafeZoneNode = {
        kind: "SafeZone",
        ...base,
        justify,
        align,
        gap,
        maxWidth,
        children,
      };
      return node;
    }

    case "Icon": {
      const base = compileBaseProps(ctx, call, "icon", visited, "spring-scale", 0.45);
      const name = (asString(getArg(ctx, call, "name", 0, visited)) ?? "").trim();
      if (!name || !isKnownIconName(name)) {
        addWarning(
          ctx,
          "UNKNOWN_ICON",
          `Unknown Icon name '${name || "(empty)"}'; rendering fallback glyph.`,
          call,
          base.id
        );
      }
      const sizeRaw = asNumber(getArg(ctx, call, "size", undefined, visited));
      const size = sizeRaw !== undefined && sizeRaw > 0 ? sizeRaw : undefined;
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const strokeRaw = asNumber(
        getArg(ctx, call, "strokeWidth", undefined, visited)
      );
      const strokeWidth =
        strokeRaw !== undefined ? Math.max(0.5, Math.min(4, strokeRaw)) : 2;
      const bg = asString(getArg(ctx, call, "bg", undefined, visited));
      const shape = asEnum<IconShape>(
        ctx,
        getArg(ctx, call, "shape", undefined, visited),
        ["none", "circle", "rounded", "square", "pill"] as const,
        bg ? "rounded" : "none",
        "shape"
      );
      const anim = asEnum<IconAnim>(
        ctx,
        getArg(ctx, call, "anim", undefined, visited),
        ["none", "pulse", "spin", "bounce", "float"] as const,
        "none",
        "anim"
      );
      const node: IconNode = {
        kind: "Icon",
        ...base,
        name: name || "sparkles",
        size,
        color,
        strokeWidth,
        bg,
        shape,
        anim,
      };
      return node;
    }

    case "LogoRow": {
      const base = compileBaseProps(ctx, call, "logos", visited, "spring-up", 0.45);
      const itemsArg = getArg(ctx, call, "items", 0, visited);
      const items: LogoRowItem[] = [];
      if (itemsArg?.kind === "array") {
        for (const el of itemsArg.elements) {
          const resolved = resolveRef(ctx, el, visited);
          if (!resolved) continue;
          if (resolved.kind === "string") {
            const raw = resolved.value;
            const looksLikeAsset =
              !isKnownIconName(raw) &&
              (/^(https?:\/\/|data:|blob:|asset:\/\/|\/|\.\/|\.\.\/)/i.test(raw) ||
                /\.[a-z0-9]{2,5}(\?.*)?$/i.test(raw));
            if (looksLikeAsset) {
              const assetId = nextAssetId(ctx, sceneId);
              ctx.imageAssets.push({ id: assetId, src: raw, sceneId });
              items.push({ src: raw, assetId });
            } else {
              if (!isKnownIconName(raw)) {
                addWarning(
                  ctx,
                  "UNKNOWN_ICON",
                  `Unknown LogoRow icon name '${raw || "(empty)"}'; rendering fallback badge.`,
                  resolved,
                  base.id
                );
              }
              items.push({ name: raw });
            }
          } else if (resolved.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of resolved.properties) map.set(p.key, p.value);
            const src = asString(resolveRef(ctx, map.get("src"), visited));
            const name = asString(resolveRef(ctx, map.get("name"), visited));
            const label = asString(resolveRef(ctx, map.get("label"), visited));
            const rounded = asBoolean(resolveRef(ctx, map.get("rounded"), visited));
            const effectiveSrc = src || undefined;
            if (!effectiveSrc && name && !isKnownIconName(name)) {
              addWarning(
                ctx,
                "UNKNOWN_ICON",
                `Unknown LogoRow icon name '${name}'; rendering fallback badge.`,
                resolved,
                base.id
              );
            }
            const assetId = effectiveSrc ? nextAssetId(ctx, sceneId) : undefined;
            if (assetId && effectiveSrc) {
              ctx.imageAssets.push({ id: assetId, src: effectiveSrc, sceneId });
            }
            items.push({
              ...(effectiveSrc ? { src: effectiveSrc } : {}),
              ...(name ? { name } : {}),
              label,
              rounded,
              assetId,
            });
          }
        }
      }
      const sizeRaw = asNumber(getArg(ctx, call, "size", undefined, visited));
      const size = sizeRaw !== undefined && sizeRaw > 0 ? sizeRaw : 4.8;
      const gapRaw = asNumber(getArg(ctx, call, "gap", undefined, visited));
      const gap = gapRaw !== undefined && gapRaw >= 0 ? gapRaw : 2.6;
      const rowStyle = asEnum(
        ctx,
        getArg(ctx, call, "style", undefined, visited),
        ["raw", "monochrome", "pill"] as const,
        "raw",
        "style"
      );
      const stagger = Math.max(
        0,
        asDuration(getArg(ctx, call, "stagger", undefined, visited)) ?? 0.06
      );
      const node: LogoRowNode = {
        kind: "LogoRow",
        ...base,
        items,
        size,
        gap,
        rowStyle,
        stagger,
      };
      return node;
    }

    case "CommandPill": {
      const base = compileBaseProps(ctx, call, "cmd", visited, "spring-up", 0.5);
      const command = asString(getArg(ctx, call, "command", 0, visited)) ?? "";
      const copyLabel =
        asString(getArg(ctx, call, "copyLabel", undefined, visited)) ?? "Copy";
      const copiedLabel =
        asString(getArg(ctx, call, "copiedLabel", undefined, visited)) ?? "Copied!";
      const copyAtRaw = asDuration(getArg(ctx, call, "copyAt", undefined, visited));
      const copyAt = copyAtRaw !== undefined ? Math.max(0, copyAtRaw) : undefined;
      const prefix =
        asString(getArg(ctx, call, "prefix", undefined, visited)) ?? "$";
      const pillTheme = asEnum(
        ctx,
        getArg(ctx, call, "theme", undefined, visited),
        ["dark", "light", "auto"] as const,
        "dark",
        "theme"
      );
      const fit = asEnum(
        ctx,
        getArg(ctx, call, "fit", undefined, visited),
        ["wrap", "shrink"] as const,
        "shrink",
        "fit"
      );
      const layout = asEnum(
        ctx,
        getArg(ctx, call, "layout", undefined, visited),
        ["auto", "inline", "stacked"] as const,
        "auto",
        "layout"
      );
      const surfaceArg = getArg(ctx, call, "surface", undefined, visited);
      const surface: SurfaceStyle | undefined =
        surfaceArg !== undefined
          ? asEnum(ctx, surfaceArg, VALID_SURFACE_STYLES, "solid", "surface")
          : undefined;
      const node: CommandPillNode = {
        kind: "CommandPill",
        ...base,
        command,
        copyLabel,
        copiedLabel,
        copyAt,
        prefix,
        pillTheme,
        ...(surface ? { surface } : {}),
        fit,
        layout,
      };
      return node;
    }

    case "RichText": {
      const base = compileBaseProps(ctx, call, "rtext", visited, "mask-rise", 0.5);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "";
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["left", "center", "right"] as const,
        "center",
        "align"
      );
      const sizeVal = getArg(ctx, call, "size", undefined, visited);
      let size: RichTextNode["size"] = "md";
      const sizeNum = asNumber(sizeVal);
      if (sizeNum !== undefined && sizeNum > 0 && sizeVal?.kind === "number") {
        size = sizeNum;
      } else if (sizeVal) {
        size = asEnum(
          ctx,
          sizeVal,
          ["sm", "md", "lg", "xl"] as const,
          "md",
          "size"
        );
      }
      const wordStagger = Math.max(
        0,
        asDuration(getArg(ctx, call, "wordStagger", undefined, visited)) ?? 0.048
      );
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const node: RichTextNode = {
        kind: "RichText",
        ...base,
        text,
        align,
        size,
        wordStagger,
        color,
      };
      return node;
    }

    case "PromptBox": {
      const base = compileBaseProps(ctx, call, "prompt", visited, "spring-up", 0.6);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "";
      const submitAtRaw = asDuration(
        getArg(ctx, call, "submitAt", undefined, visited)
      );
      const submitAt =
        submitAtRaw !== undefined ? Math.max(0, submitAtRaw) : undefined;
      const typingSpeedRaw = asNumber(
        getArg(ctx, call, "typingSpeed", undefined, visited)
      );
      const typingSpeed =
        typingSpeedRaw !== undefined && typingSpeedRaw > 0 ? typingSpeedRaw : 1;
      const placeholder = asString(
        getArg(ctx, call, "placeholder", undefined, visited)
      );
      const chipsArg = getArg(ctx, call, "chips", undefined, visited);
      const chips: string[] = [];
      if (chipsArg?.kind === "array") {
        for (const el of chipsArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) chips.push(s);
        }
      }
      const buttonLabel = asString(
        getArg(ctx, call, "buttonLabel", undefined, visited)
      );
      const boxTheme = asEnum(
        ctx,
        getArg(ctx, call, "theme", undefined, visited),
        ["dark", "light", "auto"] as const,
        "auto",
        "theme"
      );
      const surfaceArg = getArg(ctx, call, "surface", undefined, visited);
      const surface: SurfaceStyle | undefined =
        surfaceArg !== undefined
          ? asEnum(ctx, surfaceArg, VALID_SURFACE_STYLES, "solid", "surface")
          : undefined;
      const node: PromptBoxNode = {
        kind: "PromptBox",
        ...base,
        text,
        submitAt,
        typingSpeed,
        placeholder,
        chips,
        buttonLabel,
        boxTheme,
        ...(surface ? { surface } : {}),
      };
      return node;
    }

    case "SelectionBox": {
      const base = compileBaseProps(ctx, call, "selbox", visited, "spring-scale", 0.5);
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const label = asString(getArg(ctx, call, "label", undefined, visited));
      const handles =
        asBoolean(getArg(ctx, call, "handles", undefined, visited)) ?? true;
      const dimensions = asString(
        getArg(ctx, call, "dimensions", undefined, visited)
      );
      const showDimensions =
        asBoolean(getArg(ctx, call, "showDimensions", undefined, visited)) ??
        Boolean(dimensions);
      const padding = asSpacing(
        ctx,
        getArg(ctx, call, "padding", undefined, visited),
        "sm"
      );
      const resizeArg = getArg(ctx, call, "resize", undefined, visited);
      let resize: SelectionBoxResize | undefined;
      if (resizeArg?.kind === "object") {
        const rMap = new Map<string, AstValue>();
        for (const p of resizeArg.properties) rMap.set(p.key, p.value);
        const toVal = asNumber(resolveRef(ctx, rMap.get("to"), visited));
        const startAtVal = asDuration(
          resolveRef(ctx, rMap.get("startAt"), visited)
        );
        if (toVal !== undefined && startAtVal !== undefined) {
          const fromVal = asNumber(resolveRef(ctx, rMap.get("from"), visited));
          const durVal = asDuration(
            resolveRef(ctx, rMap.get("duration"), visited)
          );
          resize = {
            from: fromVal !== undefined && fromVal > 0 ? fromVal : 1.0,
            to: Math.max(0.1, toVal),
            startAt: Math.max(0, startAtVal),
            duration: durVal !== undefined ? Math.max(0.05, durVal) : 0.6,
          };
        }
      }
      const hideChromeAtRaw = asDuration(
        getArg(ctx, call, "hideChromeAt", undefined, visited)
      );
      const hideChromeAt =
        hideChromeAtRaw !== undefined ? Math.max(0, hideChromeAtRaw) : undefined;
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: SelectionBoxNode = {
        kind: "SelectionBox",
        ...base,
        color,
        label,
        handles,
        dimensions,
        showDimensions,
        padding,
        resize,
        hideChromeAt,
        children,
      };
      return node;
    }

    case "DepthStack": {
      const base = compileBaseProps(ctx, call, "dstack", visited, "spring-up", 0.8);
      const linesArg = getArg(ctx, call, "lines", 0, visited);
      const lines: string[] = [];
      if (linesArg?.kind === "array") {
        for (const el of linesArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) lines.push(s);
        }
      } else {
        const single = asString(linesArg);
        if (single) lines.push(single);
      }
      const copiesRaw = asNumber(getArg(ctx, call, "copies", undefined, visited));
      const copies =
        copiesRaw !== undefined
          ? Math.max(1, Math.min(12, Math.round(copiesRaw)))
          : Math.max(3, lines.length);
      const depthRaw = asNumber(getArg(ctx, call, "depth", undefined, visited));
      const depth =
        depthRaw !== undefined ? Math.max(0.1, Math.min(2, depthRaw)) : 1;
      const speedRaw = asNumber(getArg(ctx, call, "speed", undefined, visited));
      const speed =
        speedRaw !== undefined ? Math.max(0.1, Math.min(4, speedRaw)) : 1;
      const accentLast =
        asBoolean(getArg(ctx, call, "accentLast", undefined, visited)) ?? true;
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["left", "center", "right"] as const,
        "center",
        "align"
      );
      const node: DepthStackNode = {
        kind: "DepthStack",
        ...base,
        lines,
        copies,
        depth,
        speed,
        accentLast,
        color,
        align,
      };
      return node;
    }

    case "Callout": {
      const base = compileBaseProps(ctx, call, "callout", visited, "none", 0.6);
      const targetArg = getArg(ctx, call, "target", 0, visited);
      const target =
        targetArg?.kind === "ref"
          ? targetArg.name
          : asString(targetArg) ?? "";
      const label = asString(getArg(ctx, call, "label", 1, visited)) ?? "";
      const edge = asEnum<CalloutEdge>(
        ctx,
        getArg(ctx, call, "edge", undefined, visited),
        ["top-right", "top-left", "bottom-right", "bottom-left"] as const,
        "top-right",
        "edge"
      );
      const defaultDx = edge.endsWith("left") ? -72 : 72;
      const defaultDy = edge.startsWith("bottom") ? 56 : -56;
      const dx = asNumber(getArg(ctx, call, "dx", undefined, visited)) ?? defaultDx;
      const dy = asNumber(getArg(ctx, call, "dy", undefined, visited)) ?? defaultDy;
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const node: CalloutNode = {
        kind: "Callout",
        ...base,
        target,
        label,
        edge,
        dx,
        dy,
        color,
      };
      return node;
    }

    case "MediaBg": {
      const base = compileBaseProps(ctx, call, "mediabg", visited, "none", 0.5);
      const src = asString(getArg(ctx, call, "src", 0, visited)) ?? "";
      const opacityRaw = asNumber(getArg(ctx, call, "opacity", undefined, visited));
      const opacity =
        opacityRaw !== undefined ? Math.max(0, Math.min(1, opacityRaw)) : 1;
      const blur = Math.max(
        0,
        asNumber(getArg(ctx, call, "blur", undefined, visited)) ?? 0
      );
      const tint = asString(getArg(ctx, call, "tint", undefined, visited));
      const fit = asEnum(
        ctx,
        getArg(ctx, call, "fit", undefined, visited),
        ["cover", "contain"] as const,
        "cover",
        "fit"
      );
      const kenBurns = asEnum(
        ctx,
        getArg(ctx, call, "kenBurns", undefined, visited),
        ["none", "zoom-in", "zoom-out", "pan"] as const,
        "none",
        "kenBurns"
      );
      const trimStart = Math.max(
        0,
        asDuration(getArg(ctx, call, "trimStart", undefined, visited)) ?? 0
      );
      const muted =
        asBoolean(getArg(ctx, call, "muted", undefined, visited)) ?? true;
      const isVideo = /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(src);

      let assetId: string | undefined;
      if (src) {
        assetId = nextAssetId(ctx, sceneId);
        if (!isVideo) {
          ctx.imageAssets.push({ id: assetId, src, sceneId });
        }
      }

      const node: MediaBgNode = {
        kind: "MediaBg",
        ...base,
        src,
        assetId,
        opacity,
        blur,
        tint,
        fit,
        kenBurns,
        trimStart,
        muted,
        isVideo,
      };
      return node;
    }

    case "AudioCue": {
      const id = call.statementId ?? nextId(ctx, "acue");
      const atRaw = asDuration(getArg(ctx, call, "at", 0, visited));
      const at = atRaw !== undefined ? Math.max(0, atRaw) : 0;
      if (atRaw !== undefined && atRaw < 0) {
        addWarning(
          ctx,
          "NEGATIVE_DELAY",
          `Negative AudioCue time (${atRaw}s) clamped to 0s`,
          call,
          id
        );
      }
      const sfx = asString(getArg(ctx, call, "sfx", 1, visited)) ?? "";
      if (!sfx.trim()) {
        addWarning(
          ctx,
          "EMPTY_AUDIO_CUE",
          `AudioCue '${id}' has empty sfx name/URI`,
          call,
          id
        );
      }
      const volRaw = asNumber(getArg(ctx, call, "volume", undefined, visited));
      const volume =
        volRaw !== undefined ? Math.max(0, Math.min(1, volRaw)) : undefined;
      const duckGroup = asEnum(
        ctx,
        getArg(ctx, call, "duckGroup", undefined, visited),
        ["none", "vo"] as const,
        "none",
        "duckGroup"
      );
      const node: AudioCueNode = {
        kind: "AudioCue",
        id,
        delay: 0,
        duration: 0,
        enter: "none",
        at,
        sfx,
        volume,
        duckGroup,
      };
      return node;
    }

    /* --- v3.4.7 Phase 2A — Batch A (Neon / AI / SaaS UI) --- */

    case "NeonBorderBox": {
      const base = compileBaseProps(ctx, call, "neon", visited, "spring-scale", 0.55);
      const colorsArg = getArg(ctx, call, "colors", undefined, visited);
      const colors: string[] = [];
      if (colorsArg?.kind === "array") {
        for (const el of colorsArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) colors.push(s);
        }
      }
      const speed = Math.max(0.1, asNumber(getArg(ctx, call, "speed", undefined, visited)) ?? 1);
      const glowIntensity = Math.max(
        0,
        Math.min(1, asNumber(getArg(ctx, call, "glowIntensity", undefined, visited)) ?? 0.78)
      );
      const traceDuration = Math.max(
        0,
        asDuration(getArg(ctx, call, "traceDuration", undefined, visited)) ?? 0.65
      );
      const radius = Math.max(4, asNumber(getArg(ctx, call, "radius", undefined, visited)) ?? 22);
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: NeonBorderBoxNode = {
        kind: "NeonBorderBox",
        ...base,
        colors,
        speed,
        glowIntensity,
        traceDuration,
        radius,
        children,
      };
      return node;
    }

    case "AIGlowPrompt": {
      const base = compileBaseProps(ctx, call, "aiprompt", visited, "spring-up", 0.55);
      const prompt = asString(getArg(ctx, call, "prompt", 0, visited)) ?? "";
      const typingStart = Math.max(
        0,
        asDuration(getArg(ctx, call, "typingStart", undefined, visited)) ?? 0.25
      );
      const cps = Math.max(2, asNumber(getArg(ctx, call, "cps", undefined, visited)) ?? 18);
      const glowColor = asString(getArg(ctx, call, "glowColor", undefined, visited));
      const showToolbar = asBoolean(getArg(ctx, call, "showToolbar", undefined, visited)) ?? true;
      const pillsArg = getArg(ctx, call, "pills", undefined, visited);
      const pills: string[] = [];
      if (pillsArg?.kind === "array") {
        for (const el of pillsArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) pills.push(s);
        }
      }
      const node: AIGlowPromptNode = {
        kind: "AIGlowPrompt",
        ...base,
        prompt,
        typingStart,
        cps,
        ...(glowColor ? { glowColor } : {}),
        showToolbar,
        pills,
      };
      return node;
    }

    case "SparkleMorph": {
      const base = compileBaseProps(ctx, call, "sparkle", visited, "none", 0.75);
      const from = asEnum(
        ctx,
        getArg(ctx, call, "from", 0, visited),
        VALID_SEMANTIC_POINTS,
        "bottom-left",
        "from"
      );
      const to = asEnum(
        ctx,
        getArg(ctx, call, "to", 1, visited),
        VALID_SEMANTIC_POINTS,
        "center",
        "to"
      );
      const morphAtRaw = asDuration(getArg(ctx, call, "morphAt", undefined, visited));
      const morphAt = morphAtRaw !== undefined ? Math.max(0, morphAtRaw) : undefined;
      const morphTarget = asEnum(
        ctx,
        getArg(ctx, call, "morphTarget", undefined, visited),
        ["pill", "cursor"] as const,
        "pill",
        "morphTarget"
      );
      const morphLabel = asString(getArg(ctx, call, "morphLabel", undefined, visited));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const trailColor = asString(getArg(ctx, call, "trailColor", undefined, visited));
      const node: SparkleMorphNode = {
        kind: "SparkleMorph",
        ...base,
        from,
        to,
        ...(morphAt !== undefined ? { morphAt } : {}),
        morphTarget,
        ...(morphLabel ? { morphLabel } : {}),
        ...(color ? { color } : {}),
        ...(trailColor ? { trailColor } : {}),
      };
      return node;
    }

    case "HorizonBeam": {
      const base = compileBaseProps(ctx, call, "beam", visited, "none", 0.5);
      const orientation = asEnum(
        ctx,
        getArg(ctx, call, "orientation", 0, visited),
        ["horizontal", "vertical"] as const,
        "horizontal",
        "orientation"
      );
      const colorsArg = getArg(ctx, call, "colors", undefined, visited);
      const colors: string[] = [];
      if (colorsArg?.kind === "array") {
        for (const el of colorsArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) colors.push(s);
        }
      }
      const sweepSpeed = Math.max(
        0,
        asNumber(getArg(ctx, call, "sweepSpeed", undefined, visited)) ?? 1
      );
      const bloom = Math.max(
        0,
        Math.min(1, asNumber(getArg(ctx, call, "bloom", undefined, visited)) ?? 0.78)
      );
      const node: HorizonBeamNode = {
        kind: "HorizonBeam",
        ...base,
        orientation,
        colors,
        sweepSpeed,
        bloom,
      };
      return node;
    }

    case "ChecklistCard": {
      const base = compileBaseProps(ctx, call, "check", visited, "spring-up", 0.55);
      const title = asString(getArg(ctx, call, "title", undefined, visited));
      const cardTheme = asEnum(
        ctx,
        getArg(ctx, call, "theme", undefined, visited),
        ["dark", "light", "auto"] as const,
        "auto",
        "theme"
      );
      const itemsArg = getArg(ctx, call, "items", 0, visited);
      const items: ChecklistItem[] = [];
      if (itemsArg?.kind === "array") {
        for (const el of itemsArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r) continue;
          if (r.kind === "string") {
            items.push({ label: r.value });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const label = asString(resolveRef(ctx, map.get("label"), visited)) ?? "";
            const checkAt = asDuration(resolveRef(ctx, map.get("checkAt"), visited));
            const strikeAt = asDuration(resolveRef(ctx, map.get("strikeAt"), visited));
            if (label) {
              items.push({
                label,
                ...(checkAt !== undefined ? { checkAt: Math.max(0, checkAt) } : {}),
                ...(strikeAt !== undefined ? { strikeAt: Math.max(0, strikeAt) } : {}),
              });
            }
          }
        }
      }
      const node: ChecklistCardNode = {
        kind: "ChecklistCard",
        ...base,
        ...(title ? { title } : {}),
        cardTheme,
        items,
      };
      return node;
    }

    case "ContextActionBar": {
      const base = compileBaseProps(ctx, call, "actions", visited, "spring-up", 0.45);
      const actionsArg = getArg(ctx, call, "actions", 0, visited);
      const actions: ContextActionItem[] = [];
      if (actionsArg?.kind === "array") {
        actionsArg.elements.forEach((el, idx) => {
          const r = resolveRef(ctx, el, visited);
          if (!r) return;
          if (r.kind === "string") {
            actions.push({ id: `action_${idx}`, icon: "Sparkles", label: r.value });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const label = asString(resolveRef(ctx, map.get("label"), visited)) ?? `Action ${idx + 1}`;
            const idVal = asString(resolveRef(ctx, map.get("id"), visited)) ?? label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
            const icon = asString(resolveRef(ctx, map.get("icon"), visited)) ?? "Sparkles";
            const accent = asString(resolveRef(ctx, map.get("accent"), visited));
            actions.push({ id: idVal, icon, label, ...(accent ? { accent } : {}) });
          }
        });
      }
      const hoverId = asString(getArg(ctx, call, "hoverId", undefined, visited));
      const hoverAtRaw = asDuration(getArg(ctx, call, "hoverAt", undefined, visited));
      const clickAtRaw = asDuration(getArg(ctx, call, "clickAt", undefined, visited));
      const node: ContextActionBarNode = {
        kind: "ContextActionBar",
        ...base,
        actions,
        ...(hoverId ? { hoverId } : {}),
        ...(hoverAtRaw !== undefined ? { hoverAt: Math.max(0, hoverAtRaw) } : {}),
        ...(clickAtRaw !== undefined ? { clickAt: Math.max(0, clickAtRaw) } : {}),
      };
      return node;
    }

    case "CTABanner": {
      const base = compileBaseProps(ctx, call, "cta", visited, "spring-scale", 0.55);
      const title = asString(getArg(ctx, call, "title", 0, visited)) ?? "Get Started";
      const subtitle = asString(getArg(ctx, call, "subtitle", 1, visited));
      const icon = asString(getArg(ctx, call, "icon", undefined, visited));
      const gradient = asString(getArg(ctx, call, "gradient", undefined, visited));
      const shimmerSpeed = Math.max(
        0,
        asNumber(getArg(ctx, call, "shimmerSpeed", undefined, visited)) ?? 1
      );
      const sparkleCount = Math.max(
        0,
        Math.min(20, Math.round(asNumber(getArg(ctx, call, "sparkleCount", undefined, visited)) ?? 8))
      );
      const flipInAtRaw = asDuration(getArg(ctx, call, "flipInAt", undefined, visited));
      const node: CTABannerNode = {
        kind: "CTABanner",
        ...base,
        title,
        ...(subtitle ? { subtitle } : {}),
        ...(icon ? { icon } : {}),
        ...(gradient ? { gradient } : {}),
        shimmerSpeed,
        sparkleCount,
        ...(flipInAtRaw !== undefined ? { flipInAt: Math.max(0, flipInAtRaw) } : {}),
      };
      return node;
    }

    case "GlassCard": {
      const base = compileBaseProps(ctx, call, "glass", visited, "fade-blur", 0.55);
      const blur = Math.max(0, Math.min(48, asNumber(getArg(ctx, call, "blur", undefined, visited)) ?? 20));
      const specularAngle = asNumber(getArg(ctx, call, "specularAngle", undefined, visited)) ?? 135;
      const tint = asString(getArg(ctx, call, "tint", undefined, visited));
      const borderOpacity = Math.max(
        0,
        Math.min(0.8, asNumber(getArg(ctx, call, "borderOpacity", undefined, visited)) ?? 0.2)
      );
      const noiseOpacity = Math.max(
        0,
        Math.min(0.3, asNumber(getArg(ctx, call, "noiseOpacity", undefined, visited)) ?? 0.04)
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: GlassCardNode = {
        kind: "GlassCard",
        ...base,
        blur,
        specularAngle,
        ...(tint ? { tint } : {}),
        borderOpacity,
        noiseOpacity,
        children,
      };
      return node;
    }

    /* --- v3.4.7 Phase 2A — Batch B (3D Spatial & Carousels) --- */

    case "OrbitCarousel": {
      const base = compileBaseProps(ctx, call, "orbit", visited, "fade-blur", 0.6);
      const centerTitle = asString(getArg(ctx, call, "centerTitle", undefined, visited));
      const rpm = asNumber(getArg(ctx, call, "rpm", undefined, visited)) ?? 8;
      const focalAngle = asNumber(getArg(ctx, call, "focalAngle", undefined, visited)) ?? 0;
      const minScale = Math.max(0.05, asNumber(getArg(ctx, call, "minScale", undefined, visited)) ?? 0.2);
      const maxScale = Math.max(minScale, asNumber(getArg(ctx, call, "maxScale", undefined, visited)) ?? 1.24);
      const itemsArg = getArg(ctx, call, "items", 0, visited);
      const items: OrbitCarouselItem[] = [];
      if (itemsArg?.kind === "array") {
        for (const el of itemsArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r) continue;
          if (r.kind === "string") {
            items.push({ title: r.value });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const title = asString(resolveRef(ctx, map.get("title"), visited));
            const image = asString(resolveRef(ctx, map.get("image"), visited));
            const src = asString(resolveRef(ctx, map.get("src"), visited));
            const color = asString(resolveRef(ctx, map.get("color"), visited));
            const label = asString(resolveRef(ctx, map.get("label"), visited));
            items.push({
              ...(title ? { title } : {}),
              ...(image ? { image } : {}),
              ...(src ? { src } : {}),
              ...(color ? { color } : {}),
              ...(label ? { label } : {}),
            });
          }
        }
      }
      const node: OrbitCarouselNode = {
        kind: "OrbitCarousel",
        ...base,
        ...(centerTitle ? { centerTitle } : {}),
        items,
        rpm,
        focalAngle,
        minScale,
        maxScale,
      };
      return node;
    }

    case "CylinderCarousel": {
      const base = compileBaseProps(ctx, call, "cyl", visited, "fade-blur", 0.65);
      const radius = Math.max(120, Math.min(620, asNumber(getArg(ctx, call, "radius", undefined, visited)) ?? 260));
      const tiltX = Math.max(-45, Math.min(45, asNumber(getArg(ctx, call, "tiltX", undefined, visited)) ?? -6));
      const rpm = asNumber(getArg(ctx, call, "rpm", undefined, visited)) ?? 6;
      const perspective = Math.max(400, asNumber(getArg(ctx, call, "perspective", undefined, visited)) ?? 1100);
      const specularLight = asBoolean(getArg(ctx, call, "specularLight", undefined, visited)) ?? true;
      const showBackface = asBoolean(getArg(ctx, call, "showBackface", undefined, visited)) ?? false;
      const itemsArg = getArg(ctx, call, "items", 0, visited);
      const items: CylinderCarouselItem[] = [];
      if (itemsArg?.kind === "array") {
        for (const el of itemsArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r) continue;
          if (r.kind === "string") {
            items.push({ title: r.value });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const title = asString(resolveRef(ctx, map.get("title"), visited));
            const subtitle = asString(resolveRef(ctx, map.get("subtitle"), visited));
            const image = asString(resolveRef(ctx, map.get("image"), visited));
            const src = asString(resolveRef(ctx, map.get("src"), visited));
            const color = asString(resolveRef(ctx, map.get("color"), visited));
            const label = asString(resolveRef(ctx, map.get("label"), visited));
            items.push({
              ...(title ? { title } : {}),
              ...(subtitle ? { subtitle } : {}),
              ...(image ? { image } : {}),
              ...(src ? { src } : {}),
              ...(color ? { color } : {}),
              ...(label ? { label } : {}),
            });
          }
        }
      }
      const node: CylinderCarouselNode = {
        kind: "CylinderCarousel",
        ...base,
        items,
        radius,
        tiltX,
        rpm,
        perspective,
        specularLight,
        showBackface,
      };
      return node;
    }

    case "InspectorPanel": {
      const base = compileBaseProps(ctx, call, "inspector", visited, "spring-up", 0.55);
      const title = asString(getArg(ctx, call, "title", 0, visited)) ?? "Inspector";
      const cardTheme = asEnum(
        ctx,
        getArg(ctx, call, "theme", undefined, visited),
        ["dark", "light", "auto"] as const,
        "dark",
        "theme"
      );
      const sectionsArg = getArg(ctx, call, "sections", 1, visited);
      const sections: InspectorSection[] = [];
      if (sectionsArg?.kind === "array") {
        for (const secEl of sectionsArg.elements) {
          const secR = resolveRef(ctx, secEl, visited);
          if (!secR || secR.kind !== "object") continue;
          const secMap = new Map<string, AstValue>();
          for (const p of secR.properties) secMap.set(p.key, p.value);
          const secLabel = asString(resolveRef(ctx, secMap.get("label"), visited)) ?? "Properties";
          const ctrlsArg = resolveRef(ctx, secMap.get("controls"), visited);
          const controls: InspectorControl[] = [];
          if (ctrlsArg?.kind === "array") {
            for (const cEl of ctrlsArg.elements) {
              const cR = resolveRef(ctx, cEl, visited);
              if (!cR || cR.kind !== "object") continue;
              const cMap = new Map<string, AstValue>();
              for (const p of cR.properties) cMap.set(p.key, p.value);
              const type = asEnum(
                ctx,
                resolveRef(ctx, cMap.get("type"), visited),
                ["slider", "toggle", "select", "color", "number"] as const,
                "slider",
                "type"
              );
              const label = asString(resolveRef(ctx, cMap.get("label"), visited)) ?? "Value";
              const rawVal = resolveRef(ctx, cMap.get("value"), visited);
              const value: string | number | boolean =
                rawVal?.kind === "boolean"
                  ? rawVal.value
                  : rawVal?.kind === "number"
                    ? rawVal.value
                    : asString(rawVal) ?? 0;
              const rawAnimTo = resolveRef(ctx, cMap.get("animateTo"), visited);
              const animateTo: string | number | boolean | undefined = rawAnimTo
                ? rawAnimTo.kind === "boolean"
                  ? rawAnimTo.value
                  : rawAnimTo.kind === "number"
                    ? rawAnimTo.value
                    : asString(rawAnimTo)
                : undefined;
              const at = asDuration(resolveRef(ctx, cMap.get("at"), visited));
              const min = asNumber(resolveRef(ctx, cMap.get("min"), visited));
              const max = asNumber(resolveRef(ctx, cMap.get("max"), visited));
              const unit = asString(resolveRef(ctx, cMap.get("unit"), visited));
              controls.push({
                type,
                label,
                value,
                ...(animateTo !== undefined ? { animateTo } : {}),
                ...(at !== undefined ? { at: Math.max(0, at) } : {}),
                ...(min !== undefined ? { min } : {}),
                ...(max !== undefined ? { max } : {}),
                ...(unit ? { unit } : {}),
              });
            }
          }
          sections.push({ label: secLabel, controls });
        }
      }
      const node: InspectorPanelNode = {
        kind: "InspectorPanel",
        ...base,
        title,
        sections,
        cardTheme,
      };
      return node;
    }

    case "CardFan3D": {
      const base = compileBaseProps(ctx, call, "fan", visited, "spring-scale", 0.6);
      const spreadDeg = Math.max(2, Math.min(28, asNumber(getArg(ctx, call, "spreadDeg", undefined, visited)) ?? 11));
      const activeIndexRaw = asNumber(getArg(ctx, call, "activeIndex", undefined, visited));
      const switchAtArg = getArg(ctx, call, "switchAt", undefined, visited);
      const switchAt: number[] = [];
      if (switchAtArg?.kind === "array") {
        for (const el of switchAtArg.elements) {
          const n = asDuration(resolveRef(ctx, el, visited));
          if (n !== undefined && n >= 0) switchAt.push(n);
        }
      }
      const cardsArg = getArg(ctx, call, "cards", 0, visited);
      const cards: CardFanItem[] = [];
      if (cardsArg?.kind === "array") {
        for (const el of cardsArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r) continue;
          if (r.kind === "string") {
            cards.push({ title: r.value });
          } else if (r.kind === "object") {
            const map = new Map<string, AstValue>();
            for (const p of r.properties) map.set(p.key, p.value);
            const title = asString(resolveRef(ctx, map.get("title"), visited)) ?? "Card";
            const subtitle = asString(resolveRef(ctx, map.get("subtitle"), visited));
            const color = asString(resolveRef(ctx, map.get("color"), visited));
            const image = asString(resolveRef(ctx, map.get("image"), visited));
            const src = asString(resolveRef(ctx, map.get("src"), visited));
            const label = asString(resolveRef(ctx, map.get("label"), visited));
            cards.push({
              title,
              ...(subtitle ? { subtitle } : {}),
              ...(color ? { color } : {}),
              ...(image ? { image } : {}),
              ...(src ? { src } : {}),
              ...(label ? { label } : {}),
            });
          }
        }
      }
      const activeIndex =
        activeIndexRaw !== undefined
          ? Math.max(0, Math.round(activeIndexRaw))
          : Math.floor(Math.max(1, cards.length) / 2);
      const node: CardFan3DNode = {
        kind: "CardFan3D",
        ...base,
        cards,
        spreadDeg,
        activeIndex,
        ...(switchAt.length > 0 ? { switchAt } : {}),
      };
      return node;
    }

    case "ParallaxLayer": {
      const base = compileBaseProps(ctx, call, "parallax", visited, "none", 0.5);
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const depth = Math.max(-1, Math.min(1, asNumber(getArg(ctx, call, "depth", 1, visited)) ?? 0.35));
      const strength = Math.max(0, Math.min(3, asNumber(getArg(ctx, call, "strength", undefined, visited)) ?? 1));
      const node: ParallaxLayerNode = {
        kind: "ParallaxLayer",
        ...base,
        depth,
        strength,
        children,
      };
      return node;
    }

    case "TiltStage3D": {
      const base = compileBaseProps(ctx, call, "tilt3d", visited, "fade-blur", 0.6);
      const rotateX = asNumber(getArg(ctx, call, "rotateX", undefined, visited)) ?? 14;
      const rotateY = asNumber(getArg(ctx, call, "rotateY", undefined, visited)) ?? -14;
      const rotateZ = asNumber(getArg(ctx, call, "rotateZ", undefined, visited)) ?? 0;
      const perspective = Math.max(400, asNumber(getArg(ctx, call, "perspective", undefined, visited)) ?? 1200);
      const animateTilt = asBoolean(getArg(ctx, call, "animateTilt", undefined, visited)) ?? true;
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: TiltStage3DNode = {
        kind: "TiltStage3D",
        ...base,
        rotateX,
        rotateY,
        rotateZ,
        perspective,
        animateTilt,
        children,
      };
      return node;
    }

    /* --- v3.4.7 Phase 2B — Batch C (Kinetic Typography & Swiss Editorial) --- */

    case "VariableType": {
      const base = compileBaseProps(ctx, call, "vtype", visited, "none", 0.5);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "KINTAX";
      const weightFrom = Math.max(100, Math.min(900, asNumber(getArg(ctx, call, "weightFrom", undefined, visited)) ?? 300));
      const weightTo = Math.max(100, Math.min(900, asNumber(getArg(ctx, call, "weightTo", undefined, visited)) ?? 900));
      const widthFrom = Math.max(50, Math.min(150, asNumber(getArg(ctx, call, "widthFrom", undefined, visited)) ?? 75));
      const widthTo = Math.max(50, Math.min(150, asNumber(getArg(ctx, call, "widthTo", undefined, visited)) ?? 125));
      const slantFrom = Math.max(-15, Math.min(15, asNumber(getArg(ctx, call, "slantFrom", undefined, visited)) ?? 0));
      const slantTo = Math.max(-15, Math.min(15, asNumber(getArg(ctx, call, "slantTo", undefined, visited)) ?? -8));
      const waveDelay = Math.max(0.02, asNumber(getArg(ctx, call, "waveDelay", undefined, visited)) ?? 0.28);
      const mode = asEnum(
        ctx,
        getArg(ctx, call, "mode", undefined, visited),
        ["char", "word", "line"] as const,
        "char",
        "mode"
      );
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const node: VariableTypeNode = {
        kind: "VariableType",
        ...base,
        text,
        weightFrom,
        weightTo,
        widthFrom,
        widthTo,
        slantFrom,
        slantTo,
        waveDelay,
        mode,
        ...(color ? { color } : {}),
      };
      return node;
    }

    case "EchoTypeStack": {
      const base = compileBaseProps(ctx, call, "echo", visited, "fade-blur", 0.55);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "MOTION";
      const copies = Math.max(2, Math.min(9, Math.round(asNumber(getArg(ctx, call, "copies", undefined, visited)) ?? 5)));
      const offsetY = asNumber(getArg(ctx, call, "offsetY", undefined, visited)) ?? 22;
      const gradArg = getArg(ctx, call, "gradientColors", undefined, visited);
      const gradientColors: string[] = [];
      if (gradArg?.kind === "array") {
        for (const el of gradArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) gradientColors.push(s);
        }
      }
      const stagger = Math.max(0, asDuration(getArg(ctx, call, "stagger", undefined, visited)) ?? 0.08);
      const outlineAlternating = asBoolean(getArg(ctx, call, "outlineAlternating", undefined, visited)) ?? true;
      const node: EchoTypeStackNode = {
        kind: "EchoTypeStack",
        ...base,
        text,
        copies,
        offsetY,
        ...(gradientColors.length > 0 ? { gradientColors } : {}),
        stagger,
        outlineAlternating,
      };
      return node;
    }

    case "WaveText": {
      const base = compileBaseProps(ctx, call, "wave", visited, "fade-blur", 0.55);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "FLUID MOTION";
      const amplitude = Math.max(4, Math.min(72, asNumber(getArg(ctx, call, "amplitude", undefined, visited)) ?? 26));
      const frequency = Math.max(0.5, Math.min(5, asNumber(getArg(ctx, call, "frequency", undefined, visited)) ?? 1.6));
      const speed = asNumber(getArg(ctx, call, "speed", undefined, visited)) ?? 1.8;
      const fontSize = Math.max(18, Math.min(84, asNumber(getArg(ctx, call, "fontSize", undefined, visited)) ?? 44));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const node: WaveTextNode = {
        kind: "WaveText",
        ...base,
        text,
        amplitude,
        frequency,
        speed,
        fontSize,
        ...(color ? { color } : {}),
      };
      return node;
    }

    case "MaskRevealText": {
      const base = compileBaseProps(ctx, call, "mreveal", visited, "none", 0.55);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "PURE CRAFT";
      const maskStyle = asEnum(
        ctx,
        getArg(ctx, call, "maskStyle", 1, visited),
        ["line-up", "box-wipe", "split-center", "curtain"] as const,
        "line-up",
        "maskStyle"
      );
      const lineStagger = Math.max(0, asDuration(getArg(ctx, call, "lineStagger", undefined, visited)) ?? 0.12);
      const highlightWord = asString(getArg(ctx, call, "highlightWord", undefined, visited));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const node: MaskRevealTextNode = {
        kind: "MaskRevealText",
        ...base,
        text,
        maskStyle,
        lineStagger,
        ...(highlightWord ? { highlightWord } : {}),
        ...(color ? { color } : {}),
      };
      return node;
    }

    case "MotionTrailShape": {
      const base = compileBaseProps(ctx, call, "mtrail", visited, "fade-blur", 0.5);
      const shape = asEnum(
        ctx,
        getArg(ctx, call, "shape", 0, visited),
        ["pill", "circle", "capsule"] as const,
        "pill",
        "shape"
      );
      const path = asEnum(
        ctx,
        getArg(ctx, call, "path", 1, visited),
        ["arc", "orbit", "wave", "bounce"] as const,
        "arc",
        "path"
      );
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const count = Math.max(1, Math.min(8, Math.round(asNumber(getArg(ctx, call, "count", undefined, visited)) ?? 3)));
      const blurLength = Math.max(3, Math.min(12, Math.round(asNumber(getArg(ctx, call, "blurLength", undefined, visited)) ?? 8)));
      const node: MotionTrailShapeNode = {
        kind: "MotionTrailShape",
        ...base,
        shape,
        path,
        ...(color ? { color } : {}),
        count,
        blurLength,
      };
      return node;
    }

    case "SwissGridFrame": {
      const base = compileBaseProps(ctx, call, "swiss", visited, "fade-blur", 0.55);
      const columns = Math.max(1, Math.min(8, Math.round(asNumber(getArg(ctx, call, "columns", undefined, visited)) ?? 4)));
      const rows = Math.max(1, Math.min(6, Math.round(asNumber(getArg(ctx, call, "rows", undefined, visited)) ?? 3)));
      const hairlineOpacity = Math.max(0.04, Math.min(0.8, asNumber(getArg(ctx, call, "hairlineOpacity", undefined, visited)) ?? 0.2));
      const indexLabels = asBoolean(getArg(ctx, call, "indexLabels", undefined, visited)) ?? true;
      const metaArg = getArg(ctx, call, "cornerMeta", undefined, visited);
      const cornerMeta: string[] = [];
      if (metaArg?.kind === "array") {
        for (const el of metaArg.elements) {
          const s = asString(resolveRef(ctx, el, visited));
          if (s) cornerMeta.push(s);
        }
      }
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: SwissGridFrameNode = {
        kind: "SwissGridFrame",
        ...base,
        columns,
        rows,
        hairlineOpacity,
        indexLabels,
        ...(cornerMeta.length > 0 ? { cornerMeta } : {}),
        children,
      };
      return node;
    }

    case "KineticCounter": {
      const base = compileBaseProps(ctx, call, "kcount", visited, "spring-scale", 0.55);
      const to = asNumber(getArg(ctx, call, "to", 0, visited)) ?? 100;
      const from = asNumber(getArg(ctx, call, "from", undefined, visited)) ?? 0;
      const prefix = asString(getArg(ctx, call, "prefix", undefined, visited));
      const suffix = asString(getArg(ctx, call, "suffix", undefined, visited));
      const decimals = Math.max(0, Math.min(4, Math.round(asNumber(getArg(ctx, call, "decimals", undefined, visited)) ?? 0)));
      const rollDuration = Math.max(0.2, asDuration(getArg(ctx, call, "rollDuration", undefined, visited)) ?? 1.2);
      const staggerDigits = Math.max(0, asDuration(getArg(ctx, call, "staggerDigits", undefined, visited)) ?? 0.06);
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const node: KineticCounterNode = {
        kind: "KineticCounter",
        ...base,
        from,
        to,
        ...(prefix ? { prefix } : {}),
        ...(suffix ? { suffix } : {}),
        decimals,
        rollDuration,
        staggerDigits,
        ...(color ? { color } : {}),
      };
      return node;
    }

    case "StaggeredGridMask": {
      const base = compileBaseProps(ctx, call, "gridmask", visited, "none", 0.9);
      const cols = Math.max(2, Math.min(10, Math.round(asNumber(getArg(ctx, call, "cols", undefined, visited)) ?? 6)));
      const rows = Math.max(2, Math.min(8, Math.round(asNumber(getArg(ctx, call, "rows", undefined, visited)) ?? 4)));
      const pattern = asEnum(
        ctx,
        getArg(ctx, call, "pattern", undefined, visited),
        ["diagonal", "random-det", "spiral", "rows"] as const,
        "diagonal",
        "pattern"
      );
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const node: StaggeredGridMaskNode = {
        kind: "StaggeredGridMask",
        ...base,
        cols,
        rows,
        pattern,
        children,
      };
      return node;
    }

    /* --- v3.4.7 Phase 2B — Batch D (Pro Video Editor, YouTube, Ads & Micro-Icons) --- */

    case "MicroLoader": {
      const base = compileBaseProps(ctx, call, "loader", visited, "spring-scale", 0.4);
      const VALID_LOADERS: readonly MicroLoaderVariant[] = [
        "ring-arc", "ring-dash", "ring-split", "dots-wave", "dots-orbit", "dots-pulse",
        "fade-rings", "ball-bounce", "ball-squash", "clock-sweep", "hourglass", "pendulum",
        "wifi-pulse", "signal-bars", "radar-ping", "search-scan", "mail-open", "upload-arrow",
        "download-arrow", "truck-move", "book-flip", "spark-spin", "check-draw", "lock-click",
        "sync-arrows", "play-pulse", "mic-level", "bell-ring", "heart-beat", "code-blink",
      ];
      const variant = asEnum(
        ctx,
        getArg(ctx, call, "variant", 0, visited),
        VALID_LOADERS,
        "ring-arc",
        "variant"
      );
      const size = Math.max(18, Math.min(180, asNumber(getArg(ctx, call, "size", undefined, visited)) ?? 48));
      const color = asString(getArg(ctx, call, "color", undefined, visited));
      const speed = Math.max(0.1, asNumber(getArg(ctx, call, "speed", undefined, visited)) ?? 1);
      const strokeWidth = Math.max(1.2, Math.min(6, asNumber(getArg(ctx, call, "strokeWidth", undefined, visited)) ?? 3));
      const node: MicroLoaderNode = {
        kind: "MicroLoader",
        ...base,
        variant,
        size,
        ...(color ? { color } : {}),
        speed,
        strokeWidth,
      };
      return node;
    }

    case "LowerThird": {
      const base = compileBaseProps(ctx, call, "lthird", visited, "none", 0.5);
      const name = asString(getArg(ctx, call, "name", 0, visited)) ?? "Speaker";
      const role = asString(getArg(ctx, call, "role", 1, visited));
      const accentColor = asString(getArg(ctx, call, "accentColor", undefined, visited));
      const ltStyle = asEnum(
        ctx,
        getArg(ctx, call, "style", undefined, visited),
        ["minimal", "broadcast", "glass", "editorial"] as const,
        "broadcast",
        "style"
      );
      const align = asEnum(
        ctx,
        getArg(ctx, call, "align", undefined, visited),
        ["left", "right"] as const,
        "left",
        "align"
      );
      const node: LowerThirdNode = {
        kind: "LowerThird",
        ...base,
        name,
        ...(role ? { role } : {}),
        ...(accentColor ? { accentColor } : {}),
        ltStyle,
        align,
      };
      return node;
    }

    case "ChapterCard": {
      const base = compileBaseProps(ctx, call, "chapter", visited, "spring-up", 0.55);
      const number = asString(getArg(ctx, call, "number", 0, visited)) ?? "01";
      const title = asString(getArg(ctx, call, "title", 1, visited)) ?? "Introduction";
      const subtitle = asString(getArg(ctx, call, "subtitle", undefined, visited));
      const durationLabel = asString(getArg(ctx, call, "durationLabel", undefined, visited));
      const cardStyle = asEnum(
        ctx,
        getArg(ctx, call, "style", undefined, visited),
        ["minimal", "bold", "terminal"] as const,
        "bold",
        "style"
      );
      const node: ChapterCardNode = {
        kind: "ChapterCard",
        ...base,
        number,
        title,
        ...(subtitle ? { subtitle } : {}),
        ...(durationLabel ? { durationLabel } : {}),
        cardStyle,
      };
      return node;
    }

    case "HookBanner": {
      const base = compileBaseProps(ctx, call, "hook", visited, "spring-scale", 0.45);
      const text = asString(getArg(ctx, call, "text", 0, visited)) ?? "WATCH THIS";
      const subtext = asString(getArg(ctx, call, "subtext", 1, visited));
      const badge = asString(getArg(ctx, call, "badge", undefined, visited));
      const emphasis = asEnum(
        ctx,
        getArg(ctx, call, "emphasis", undefined, visited),
        ["urgent", "clean", "neon"] as const,
        "urgent",
        "emphasis"
      );
      const node: HookBannerNode = {
        kind: "HookBanner",
        ...base,
        text,
        ...(subtext ? { subtext } : {}),
        ...(badge ? { badge } : {}),
        emphasis,
      };
      return node;
    }

    case "WordHighlightCaptions": {
      const base = compileBaseProps(ctx, call, "wcaps", visited, "none", 0.3);
      const wordsArg = getArg(ctx, call, "words", 0, visited);
      const words: WordCaptionCue[] = [];
      if (wordsArg?.kind === "array") {
        for (const el of wordsArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r || r.kind !== "object") continue;
          const map = new Map<string, AstValue>();
          for (const p of r.properties) map.set(p.key, p.value);
          const text = asString(resolveRef(ctx, map.get("text"), visited)) ?? "";
          const start = asDuration(resolveRef(ctx, map.get("start"), visited)) ?? 0;
          const end = asDuration(resolveRef(ctx, map.get("end"), visited)) ?? start + 0.4;
          const emphasis = asBoolean(resolveRef(ctx, map.get("emphasis"), visited));
          if (text) {
            words.push({ text, start, end, ...(emphasis !== undefined ? { emphasis } : {}) });
          }
        }
      }
      const capStyle = asEnum(
        ctx,
        getArg(ctx, call, "style", 1, visited),
        ["hormozi", "clean-pill", "karaoke-bar", "neon-pop", "editorial"] as const,
        "hormozi",
        "style"
      );
      const maxWordsPerLine = Math.max(2, Math.min(10, Math.round(asNumber(getArg(ctx, call, "maxWordsPerLine", undefined, visited)) ?? 5)));
      const position = asEnum(
        ctx,
        getArg(ctx, call, "position", undefined, visited),
        ["bottom", "center"] as const,
        "bottom",
        "position"
      );
      const node: WordHighlightCaptionsNode = {
        kind: "WordHighlightCaptions",
        ...base,
        words,
        capStyle,
        maxWordsPerLine,
        position,
      };
      return node;
    }

    case "ProgressRibbon": {
      const base = compileBaseProps(ctx, call, "ribbon", visited, "none", 0.3);
      const chArg = getArg(ctx, call, "chapters", undefined, visited);
      const chapters: ProgressChapter[] = [];
      if (chArg?.kind === "array") {
        for (const el of chArg.elements) {
          const r = resolveRef(ctx, el, visited);
          if (!r || r.kind !== "object") continue;
          const map = new Map<string, AstValue>();
          for (const p of r.properties) map.set(p.key, p.value);
          const label = asString(resolveRef(ctx, map.get("label"), visited)) ?? "";
          const start = asDuration(resolveRef(ctx, map.get("start"), visited)) ?? 0;
          const end = asDuration(resolveRef(ctx, map.get("end"), visited)) ?? start + 2;
          if (label) chapters.push({ label, start, end });
        }
      }
      const position = asEnum(
        ctx,
        getArg(ctx, call, "position", undefined, visited),
        ["top", "bottom"] as const,
        "bottom",
        "position"
      );
      const thickness = Math.max(3, Math.min(18, asNumber(getArg(ctx, call, "thickness", undefined, visited)) ?? 6));
      const showTimestamp = asBoolean(getArg(ctx, call, "showTimestamp", undefined, visited)) ?? false;
      const node: ProgressRibbonNode = {
        kind: "ProgressRibbon",
        ...base,
        ...(chapters.length > 0 ? { chapters } : {}),
        position,
        thickness,
        showTimestamp,
      };
      return node;
    }

    case "PiPFrame": {
      const base = compileBaseProps(ctx, call, "pip", visited, "spring-scale", 0.5);
      const src = asString(getArg(ctx, call, "src", 0, visited)) ?? "";
      const trimStart = Math.max(0, asDuration(getArg(ctx, call, "trimStart", undefined, visited)) ?? 0);
      const shape = asEnum(
        ctx,
        getArg(ctx, call, "shape", undefined, visited),
        ["circle", "squircle", "rounded"] as const,
        "circle",
        "shape"
      );
      const corner = asEnum(
        ctx,
        getArg(ctx, call, "corner", undefined, visited),
        ["bottom-right", "bottom-left", "top-right", "top-left"] as const,
        "bottom-right",
        "corner"
      );
      const borderGlow = asBoolean(getArg(ctx, call, "borderGlow", undefined, visited)) ?? true;
      const speakingWave = asBoolean(getArg(ctx, call, "speakingWave", undefined, visited)) ?? false;
      const node: PiPFrameNode = {
        kind: "PiPFrame",
        ...base,
        src,
        trimStart,
        shape,
        corner,
        borderGlow,
        speakingWave,
      };
      return node;
    }

    case "SplitScreenClip": {
      const base = compileBaseProps(ctx, call, "splitclip", visited, "fade-blur", 0.5);
      const childrenAst = collectChildAstList(ctx, call, visited, 0);
      const children = compileChildComponents(ctx, childrenAst, sceneId, visited);
      const layout = asEnum(
        ctx,
        getArg(ctx, call, "layout", 1, visited),
        ["left-right", "top-bottom"] as const,
        "left-right",
        "layout"
      );
      const ratio = Math.max(0.25, Math.min(0.75, asNumber(getArg(ctx, call, "ratio", undefined, visited)) ?? 0.5));
      const dividerStyle = asEnum(
        ctx,
        getArg(ctx, call, "dividerStyle", undefined, visited),
        ["line", "glow", "none"] as const,
        "line",
        "dividerStyle"
      );
      const topLabel = asString(getArg(ctx, call, "topLabel", undefined, visited));
      const bottomLabel = asString(getArg(ctx, call, "bottomLabel", undefined, visited));
      const node: SplitScreenClipNode = {
        kind: "SplitScreenClip",
        ...base,
        layout,
        ratio,
        dividerStyle,
        ...(topLabel ? { topLabel } : {}),
        ...(bottomLabel ? { bottomLabel } : {}),
        children,
      };
      return node;
    }

    case "SocialProofCard": {
      const base = compileBaseProps(ctx, call, "proof", visited, "spring-up", 0.55);
      const platform = asEnum(
        ctx,
        getArg(ctx, call, "platform", 0, visited),
        ["x", "youtube", "producthunt", "review"] as const,
        "review",
        "platform"
      );
      const author = asString(getArg(ctx, call, "author", 1, visited)) ?? "Alex";
      const quote = asString(getArg(ctx, call, "quote", 2, visited)) ?? "Ships 60fps videos effortlessly.";
      const handle = asString(getArg(ctx, call, "handle", undefined, visited));
      const avatar = asString(getArg(ctx, call, "avatar", undefined, visited));
      const rating = asNumber(getArg(ctx, call, "rating", undefined, visited));
      const metric = asString(getArg(ctx, call, "metric", undefined, visited));
      const node: SocialProofCardNode = {
        kind: "SocialProofCard",
        ...base,
        platform,
        author,
        quote,
        ...(handle ? { handle } : {}),
        ...(avatar ? { avatar } : {}),
        ...(rating !== undefined ? { rating } : {}),
        ...(metric ? { metric } : {}),
      };
      return node;
    }

    case "WatermarkBadge": {
      const base = compileBaseProps(ctx, call, "watermark", visited, "none", 0.3);
      const logoText = asString(getArg(ctx, call, "logoText", 0, visited)) ?? "KINTAX";
      const icon = asString(getArg(ctx, call, "icon", undefined, visited));
      const position = asEnum(
        ctx,
        getArg(ctx, call, "position", undefined, visited),
        ["top-left", "top-right", "bottom-left", "bottom-right"] as const,
        "bottom-right",
        "position"
      );
      const opacity = Math.max(0.1, Math.min(1, asNumber(getArg(ctx, call, "opacity", undefined, visited)) ?? 0.72));
      const node: WatermarkBadgeNode = {
        kind: "WatermarkBadge",
        ...base,
        logoText,
        ...(icon ? { icon } : {}),
        position,
        opacity,
      };
      return node;
    }

    default: {
      addError(
        ctx,
        "UNKNOWN_COMPONENT",
        `Unknown component '${call.callee}' in OpenUI Lang v2`,
        call
      );
      return null;
    }
  }
}

function collectAudioCuesFromComponent(
  ctx: CompilerContext,
  node: ComponentNode,
  sceneId: string,
  sceneStartTime: number,
  parentDelay: number
): void {
  if (node.kind === "Camera" || node.kind === "Backdrop") {
    return;
  }

  if (node.kind === "AudioCue") {
    if (node.sfx.trim()) {
      const cueTime = Math.max(
        0,
        Number((sceneStartTime + parentDelay + node.at).toFixed(4))
      );
      ctx.audioCues.push({
        time: cueTime,
        sfx: node.sfx,
        volume: node.volume,
        duckGroup: node.duckGroup,
        sceneId,
        source: node.id,
      });
    }
    return;
  }

  const effectiveDelay = parentDelay + (node.delay ?? 0);
  if (node.sfx) {
    const cueOffset =
      node.kind === "CursorClick" && node.sfxAt === undefined
        ? parentDelay + node.clickAt
        : node.kind === "CursorDrag" && node.sfxAt === undefined
          ? parentDelay + node.grabAt
          : effectiveDelay + (node.sfxAt ?? 0);
    const cueTime = Math.max(0, Number((sceneStartTime + cueOffset).toFixed(4)));
    ctx.audioCues.push({
      time: cueTime,
      sfx: node.sfx,
      volume: node.sfxVolume,
      sceneId,
      source: node.id,
    });
  }

  if (node.kind === "BentoGrid" || node.kind === "PosterGrid") {
    node.children.forEach((child, idx) => {
      const timing = computeGridItemTiming(
        effectiveDelay,
        idx,
        node.stagger,
        node.children.length
      );
      collectAudioCuesFromComponent(
        ctx,
        child,
        sceneId,
        sceneStartTime,
        timing.cardDelay
      );
    });
    return;
  }

  if (node.kind === "Split" || node.kind === "CompareSplit") {
    for (const child of node.children) {
      collectAudioCuesFromComponent(
        ctx,
        child,
        sceneId,
        sceneStartTime,
        effectiveDelay
      );
    }
    return;
  }

  if (
    node.kind === "CenterStack" ||
    node.kind === "DeviceFrame" ||
    node.kind === "SketchAnnotate" ||
    node.kind === "SelectionBox" ||
    node.kind === "Overlay" ||
    node.kind === "Pin" ||
    node.kind === "SafeZone" ||
    node.kind === "NeonBorderBox" ||
    node.kind === "GlassCard" ||
    node.kind === "ParallaxLayer" ||
    node.kind === "TiltStage3D" ||
    node.kind === "SwissGridFrame" ||
    node.kind === "StaggeredGridMask" ||
    node.kind === "SplitScreenClip"
  ) {
    for (const child of node.children) {
      collectAudioCuesFromComponent(
        ctx,
        child,
        sceneId,
        sceneStartTime,
        effectiveDelay
      );
    }
  }
}

function collectVideoClipsFromComponent(
  ctx: CompilerContext,
  node: ComponentNode,
  sceneId: string,
  startTime: number,
  duration: number
): void {
  if (node.kind === "VideoClip") {
    ctx.videoClips.push({
      id: node.id,
      src: node.src,
      trimStart: node.trimStart,
      ...(node.trimEnd !== undefined ? { trimEnd: node.trimEnd } : {}),
      ...(node.speed !== undefined ? { speed: node.speed } : {}),
      ...(node.speedRamp ? { speedRamp: node.speedRamp } : {}),
      ...(node.freezeAt !== undefined ? { freezeAt: node.freezeAt } : {}),
      ...(node.freezeDuration !== undefined ? { freezeDuration: node.freezeDuration } : {}),
      ...(node.crop ? { crop: node.crop } : {}),
      ...(node.maskShape ? { maskShape: node.maskShape } : {}),
      ...(node.pip ? { pip: node.pip } : {}),
      ...(node.pipScale !== undefined ? { pipScale: node.pipScale } : {}),
      ...(node.volume !== undefined ? { volume: node.volume } : {}),
      muted: node.muted,
      fit: node.fit,
      blur: node.blur,
      dim: node.dim,
      rounded: node.rounded,
      sceneId,
      startTime,
      duration,
    });
    return;
  }

  if (node.kind === "MediaBg" && node.isVideo && node.src) {
    ctx.videoClips.push({
      id: node.id,
      src: node.src,
      trimStart: node.trimStart,
      muted: node.muted,
      fit: node.fit,
      blur: node.blur,
      dim: 0,
      rounded: false,
      sceneId,
      startTime,
      duration,
    });
    return;
  }

  if (
    node.kind === "BentoGrid" ||
    node.kind === "PosterGrid" ||
    node.kind === "CenterStack" ||
    node.kind === "DeviceFrame" ||
    node.kind === "SketchAnnotate" ||
    node.kind === "SelectionBox" ||
    node.kind === "Split" ||
    node.kind === "CompareSplit" ||
    node.kind === "Overlay" ||
    node.kind === "Pin" ||
    node.kind === "SafeZone" ||
    node.kind === "NeonBorderBox" ||
    node.kind === "GlassCard" ||
    node.kind === "ParallaxLayer" ||
    node.kind === "TiltStage3D" ||
    node.kind === "SwissGridFrame" ||
    node.kind === "StaggeredGridMask" ||
    node.kind === "SplitScreenClip"
  ) {
    for (const child of node.children) {
      collectVideoClipsFromComponent(ctx, child, sceneId, startTime, duration);
    }
  }
}

interface SceneTargetEntry {
  node: ComponentNode;
  effectiveDelay: number;
  enterEnd: number;
}

function indexSceneNodes(
  nodes: ComponentNode[],
  parentDelay: number,
  targets: Map<string, SceneTargetEntry>,
  cursors: Array<{ node: CursorClickNode | CursorDragNode; parentDelay: number }>,
  pins: PinNode[] = [],
  callouts: CalloutNode[] = [],
  gridCardTiming?: { cardDelay: number; cardDuration: number; enterEnd: number }
): void {
  for (const node of nodes) {
    if (
      node.kind === "Camera" ||
      node.kind === "Backdrop" ||
      node.kind === "AudioCue"
    ) {
      continue;
    }
    const effectiveDelay = gridCardTiming
      ? gridCardTiming.cardDelay
      : parentDelay + (node.delay ?? 0);
    if (node.kind === "CursorClick" || node.kind === "CursorDrag") {
      cursors.push({ node, parentDelay });
    } else {
      const enterEnd = gridCardTiming
        ? gridCardTiming.enterEnd
        : effectiveDelay + (node.enter === "none" ? 0 : node.duration);
      targets.set(node.id, { node, effectiveDelay, enterEnd });
    }
    if (node.kind === "Pin") {
      pins.push(node);
    } else if (node.kind === "Callout") {
      callouts.push(node);
    }

    if (node.kind === "BentoGrid" || node.kind === "PosterGrid") {
      node.children.forEach((child, idx) => {
        const timing = computeGridItemTiming(
          effectiveDelay,
          idx,
          node.stagger,
          node.children.length
        );
        indexSceneNodes(
          [child],
          timing.cardDelay,
          targets,
          cursors,
          pins,
          callouts,
          timing
        );
      });
    } else if (
      node.kind === "CenterStack" ||
      node.kind === "Split" ||
      node.kind === "CompareSplit" ||
      node.kind === "DeviceFrame" ||
      node.kind === "SketchAnnotate" ||
      node.kind === "SelectionBox" ||
      node.kind === "Overlay" ||
      node.kind === "Pin" ||
      node.kind === "SafeZone" ||
      node.kind === "NeonBorderBox" ||
      node.kind === "GlassCard" ||
      node.kind === "ParallaxLayer" ||
      node.kind === "TiltStage3D" ||
      node.kind === "SwissGridFrame" ||
      node.kind === "StaggeredGridMask" ||
      node.kind === "SplitScreenClip"
    ) {
      indexSceneNodes(
        node.children,
        effectiveDelay,
        targets,
        cursors,
        pins,
        callouts
      );
    }
  }
}

function compileSceneCall(
  ctx: CompilerContext,
  call: AstCallExpr,
  index: number,
  declaredId?: string,
  visited: Set<string> = new Set()
): Omit<CompiledScene, "startTime" | "endTime"> {
  checkForbiddenProps(ctx, call);

  const id = declaredId ?? call.statementId ?? `scene_${index + 1}`;

  const rawDuration = asDuration(getArg(ctx, call, "duration", 0, visited));
  let duration = rawDuration ?? 4;
  if (rawDuration !== undefined && rawDuration <= 0) {
    addError(
      ctx,
      "INVALID_SCENE_DURATION",
      `Scene '${id}' has non-positive duration (${rawDuration}s); clamped to 0.5s.`,
      call,
      id
    );
    duration = 0.5;
  } else if (rawDuration !== undefined && rawDuration > 0 && rawDuration < 0.35) {
    addWarning(
      ctx,
      "SHORT_SCENE_DURATION",
      `Scene '${id}' duration (${rawDuration}s) raised to minimum 0.35s.`,
      call,
      id
    );
    duration = 0.35;
  }

  const transition = asEnum<TransitionType>(
    ctx,
    getArg(ctx, call, "transition", undefined, visited),
    VALID_TRANSITIONS,
    "cut",
    "transition"
  );

  const rawTransDuration = asDuration(
    getArg(ctx, call, "transitionDuration", undefined, visited)
  );
  let transitionDuration =
    rawTransDuration !== undefined
      ? Math.max(0, rawTransDuration)
      : transition === "cut"
        ? 0
        : 0.35;
  if (transition === "cut") {
    transitionDuration = 0;
  }

  const padding = asEnum(
    ctx,
    getArg(ctx, call, "padding", undefined, visited),
    ["none", "sm", "md", "lg"] as const,
    "md",
    "padding"
  );

  const flashColor = asString(
    getArg(ctx, call, "flashColor", undefined, visited)
  );
  const bgAsset = asString(getArg(ctx, call, "bgAsset", undefined, visited));
  const accent = asString(getArg(ctx, call, "accent", undefined, visited));
  const brandArg = getArg(ctx, call, "brand", undefined, visited);
  const brand = parseBrandTokensArg(ctx, brandArg, visited);
  const effectsArg = getArg(ctx, call, "effects", undefined, visited);
  let effects: SceneEffect[] | undefined;
  if (effectsArg?.kind === "array") {
    const parsedEffects: SceneEffect[] = [];
    for (const el of effectsArg.elements) {
      const resolved = resolveRef(ctx, el, visited);
      if (!resolved) continue;
      const eff = asEnum(
        ctx,
        resolved,
        VALID_SCENE_EFFECTS,
        "laser-sweep",
        "effects"
      );
      if (!parsedEffects.includes(eff)) parsedEffects.push(eff);
    }
    if (parsedEffects.length > 0) effects = parsedEffects;
  }
  const effectRampArg = getArg(ctx, call, "effectRamp", undefined, visited);
  const effectRamp: EffectRamp | undefined =
    effectRampArg !== undefined
      ? asEnum(ctx, effectRampArg, VALID_EFFECT_RAMPS, "none", "effectRamp")
      : undefined;

  let bgAssetId: string | undefined;
  const bgAssetIsVideo = Boolean(
    bgAsset && /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(bgAsset)
  );
  if (bgAsset && !bgAssetIsVideo) {
    bgAssetId = nextAssetId(ctx, id);
    ctx.imageAssets.push({ id: bgAssetId, src: bgAsset, sceneId: id });
  }

  const sfx = asString(getArg(ctx, call, "sfx", undefined, visited));
  const sfxVolumeRaw = asNumber(getArg(ctx, call, "sfxVolume", undefined, visited));
  const sfxVolume =
    sfxVolumeRaw !== undefined
      ? Math.max(0, Math.min(1, sfxVolumeRaw))
      : undefined;
  const sfxDelay = Math.max(
    0,
    asDuration(getArg(ctx, call, "sfxDelay", undefined, visited)) ?? 0
  );
  const autoSfxArg = getArg(ctx, call, "autoSfx", undefined, visited);
  const autoSfx = autoSfxArg !== undefined ? asBoolean(autoSfxArg) : undefined;
  const autoSfxIntensityRaw = asNumber(
    getArg(ctx, call, "autoSfxIntensity", undefined, visited)
  );
  const autoSfxIntensity =
    autoSfxIntensityRaw !== undefined
      ? Math.max(0, Math.min(1, autoSfxIntensityRaw))
      : undefined;

  // Extract children from named `children`, positional array, or positional calls
  // Note: positional index 0 on Scene might be duration (if number/duration) OR array/call
  const pos = getPositionalArgs(call);
  let childStartPos = 0;
  if (
    pos.length > 0 &&
    (pos[0].kind === "duration" || pos[0].kind === "number") &&
    !getNamedArg(call, "duration")
  ) {
    childStartPos = 1;
  }

  const childAsts = collectChildAstList(ctx, call, visited, childStartPos);
  const compiledAll = compileChildComponents(ctx, childAsts, id, visited);

  let camera: CameraNode | undefined;
  let backdrop: BackdropNode | undefined;
  let subtitles: SubtitleTrackNode | undefined;
  const children: ComponentNode[] = [];

  for (const node of compiledAll) {
    if (node.kind === "Camera") {
      camera = node;
    } else if (node.kind === "Backdrop") {
      backdrop = node;
    } else if (node.kind === "SubtitleTrack") {
      subtitles = node;
    } else {
      children.push(node);
    }
  }

  // Also check explicit named `camera` / `backdrop` props on Scene
  const namedCam = getArg(ctx, call, "camera", undefined, visited);
  if (namedCam?.kind === "call" && namedCam.callee === "Camera") {
    const camNode = compileComponent(ctx, namedCam, id, visited);
    if (camNode?.kind === "Camera") camera = camNode;
  }
  const namedBg = getArg(ctx, call, "backdrop", undefined, visited);
  if (namedBg?.kind === "call" && namedBg.callee === "Backdrop") {
    const bgNode = compileComponent(ctx, namedBg, id, visited);
    if (bgNode?.kind === "Backdrop") backdrop = bgNode;
  }

  const isPlaceholder =
    asBoolean(getArg(ctx, call, "__isPlaceholder", undefined, visited)) ?? false;

  if (!isPlaceholder && !ctx.isStreamingPartial) {
    const targets = new Map<string, SceneTargetEntry>();
    const cursors: Array<{ node: CursorClickNode | CursorDragNode; parentDelay: number }> = [];
    const pins: PinNode[] = [];
    const callouts: CalloutNode[] = [];
    indexSceneNodes(children, 0, targets, cursors, pins, callouts);
    for (const { node: cur, parentDelay } of cursors) {
      if (!cur.target) continue;
      const resolved = resolveTargetRef(targets, cur.target);
      if (!resolved.ok) {
        if (resolved.reason === "invalid-part") {
          addError(ctx, "INVALID_TARGET_PART", resolved.message, call, id);
        } else {
          const fallbackHint =
            cur.kind === "CursorClick"
              ? ` Falling back to semantic point '${cur.to}'.`
              : "";
          addWarning(
            ctx,
            "CURSOR_TARGET_NOT_FOUND",
            `${cur.kind} '${cur.id}' target '${cur.target}' was not found in scene '${id}'.${fallbackHint}`,
            call,
            id
          );
        }
        continue;
      }
      if (cur.kind === "CursorClick") {
        const effectiveClickAt = parentDelay + cur.clickAt;
        const minClickAt = Number((resolved.entry.enterEnd + 0.6).toFixed(4));
        if (effectiveClickAt + 1e-4 < minClickAt) {
          addWarning(
            ctx,
            "CURSOR_CLICK_TOO_EARLY",
            `CursorClick '${cur.id}' clicks target '${cur.target}' at ${effectiveClickAt}s (< 0.6s after '${cur.target}' entered at ${resolved.entry.enterEnd.toFixed(2)}s). Use clickAt >= ${minClickAt.toFixed(2)}.`,
            call,
            id
          );
        }
      } else {
        const effectiveGrabAt = parentDelay + cur.grabAt;
        if (effectiveGrabAt + 1e-4 < resolved.entry.enterEnd) {
          addWarning(
            ctx,
            "CURSOR_CLICK_TOO_EARLY",
            `CursorDrag '${cur.id}' grabs target '${cur.target}' at ${effectiveGrabAt}s (before '${cur.target}' finishes entering at ${resolved.entry.enterEnd.toFixed(2)}s). Use grabAt >= ${resolved.entry.enterEnd.toFixed(2)}.`,
            call,
            id
          );
        }
      }
    }
    for (const pin of pins) {
      if (!pin.target) {
        addWarning(
          ctx,
          "PIN_TARGET_NOT_FOUND",
          `Pin '${pin.id}' target '${pin.target}' was not found in scene '${id}'.`,
          call,
          id
        );
        continue;
      }
      const resolved = resolveTargetRef(targets, pin.target);
      if (!resolved.ok) {
        if (resolved.reason === "invalid-part") {
          addError(ctx, "INVALID_TARGET_PART", resolved.message, call, id);
        } else {
          addWarning(
            ctx,
            "PIN_TARGET_NOT_FOUND",
            `Pin '${pin.id}' target '${pin.target}' was not found in scene '${id}'.`,
            call,
            id
          );
        }
      }
    }
    for (const callout of callouts) {
      if (!callout.target) {
        addWarning(
          ctx,
          "CALLOUT_TARGET_NOT_FOUND",
          `Callout '${callout.id}' target '${callout.target}' was not found in scene '${id}'.`,
          call,
          id
        );
        continue;
      }
      const resolved = resolveTargetRef(targets, callout.target);
      if (!resolved.ok) {
        if (resolved.reason === "invalid-part") {
          addError(ctx, "INVALID_TARGET_PART", resolved.message, call, id);
        } else {
          addWarning(
            ctx,
            "CALLOUT_TARGET_NOT_FOUND",
            `Callout '${callout.id}' target '${callout.target}' was not found in scene '${id}'.`,
            call,
            id
          );
        }
      }
    }
    if (camera?.follow && camera.follow !== "cursor") {
      const resolved = resolveTargetRef(targets, camera.follow);
      if (!resolved.ok) {
        if (resolved.reason === "invalid-part") {
          addError(ctx, "INVALID_TARGET_PART", resolved.message, call, id);
        } else {
          addWarning(
            ctx,
            "CAMERA_FOLLOW_TARGET_NOT_FOUND",
            `Camera '${camera.id}' follow target '${camera.follow}' was not found in scene '${id}'.`,
            call,
            id
          );
        }
      }
    }
  }

  // Stash sfxDelay temporarily if needed via closure/return; handled when computing scene startTime
  const sceneBase = {
    id,
    index,
    duration,
    transition,
    transitionDuration,
    padding,
    flashColor,
    bgAsset,
    bgAssetId,
    accent,
    ...(brand ? { brand } : {}),
    effects,
    ...(effectRamp && effectRamp !== "none" ? { effectRamp } : {}),
    camera,
    backdrop,
    sfx,
    sfxVolume,
    ...(autoSfx !== undefined ? { autoSfx } : {}),
    ...(autoSfxIntensity !== undefined ? { autoSfxIntensity } : {}),
    subtitles,
    children,
    ...(isPlaceholder ? { isPlaceholder: true } : {}),
    _sfxDelay: sfxDelay,
  };

  return sceneBase as Omit<CompiledScene, "startTime" | "endTime"> & {
    _sfxDelay?: number;
  };
}

function parseBrandTokensArg(
  ctx: CompilerContext,
  arg: AstValue | undefined,
  visited: Set<string> = new Set()
): BrandTokens | undefined {
  if (!arg || arg.kind !== "object") return undefined;
  const bMap = new Map<string, AstValue>();
  for (const prop of arg.properties) bMap.set(prop.key, prop.value);
  const bg = asString(resolveRef(ctx, bMap.get("bg"), visited));
  const ink = asString(resolveRef(ctx, bMap.get("ink"), visited));
  const accent = asString(resolveRef(ctx, bMap.get("accent"), visited));
  const secondary = asString(resolveRef(ctx, bMap.get("secondary"), visited));
  const fontDisplay = asString(resolveRef(ctx, bMap.get("fontDisplay"), visited));
  const fontBody = asString(resolveRef(ctx, bMap.get("fontBody"), visited));
  const fontMono = asString(resolveRef(ctx, bMap.get("fontMono"), visited));
  const radiusRaw = asNumber(resolveRef(ctx, bMap.get("radius"), visited));
  const glowRaw = asNumber(resolveRef(ctx, bMap.get("glow"), visited));
  const out: BrandTokens = {};
  if (bg) out.bg = bg;
  if (ink) out.ink = ink;
  if (accent) out.accent = accent;
  if (secondary) out.secondary = secondary;
  if (fontDisplay) out.fontDisplay = fontDisplay;
  if (fontBody) out.fontBody = fontBody;
  if (fontMono) out.fontMono = fontMono;
  if (radiusRaw !== undefined && Number.isFinite(radiusRaw)) {
    out.radius = Math.max(0, Math.min(64, radiusRaw));
  }
  if (glowRaw !== undefined && Number.isFinite(glowRaw)) {
    out.glow = glowRaw;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const THEME_CONTRAST_BASELINES: Record<ThemeName, { bg: string; ink: string }> = {
  "editorial-light": { bg: "#F7F5F0", ink: "#141413" },
  "nothing-mono": { bg: "#F4F4F2", ink: "#0A0A0A" },
  "midnight-saas": { bg: "#07090F", ink: "#F8FAFC" },
  "poster-pop": { bg: "#FFFFFF", ink: "#0A0A0A" },
  "katana-crimson": { bg: "#070608", ink: "#F8FAFC" },
  "apple-keynote": { bg: "#050507", ink: "#F5F5F7" },
  "cyber-terminal": { bg: "#040A07", ink: "#E4FCEC" },
  "linear-obsidian": { bg: "#0B0B0D", ink: "#F4F4F6" },
  "swiss-minimal": { bg: "#F7F7F5", ink: "#000000" },
  "editorial-serif": { bg: "#FAF8F4", ink: "#181612" },
  "bold-ad-pop": { bg: "#FDE047", ink: "#09090B" },
  "luxury-gold": { bg: "#09090B", ink: "#FAF6EE" },
  "blueprint-tech": { bg: "#0A1628", ink: "#F0F9FF" },
  "retro-synth": { bg: "#120B16", ink: "#FEF3C7" },
};

/**
 * Compiles a ParsedProgram AST into a deterministic CompiledTimeline.
 */
export function compileAst(program: ParsedProgram): CompiledTimeline {
  const ctx: CompilerContext = {
    env: new Map(),
    warnings: [],
    errors: [],
    isStreamingPartial: program.isStreamingPartial,
    audioCues: [],
    imageAssets: [],
    videoClips: [],
    nodeCounter: 0,
    assetCounter: 0,
  };

  // Surface parser diagnostics into compiler warnings/errors
  for (const diag of program.diagnostics) {
    if (diag.severity === "error") {
      ctx.errors.push({
        severity: "error",
        code: diag.code,
        message: diag.message,
        line: diag.line,
        column: diag.column,
      });
    } else {
      ctx.warnings.push({
        severity: "warning",
        code: diag.code,
        message: diag.message,
        line: diag.line,
        column: diag.column,
      });
    }
  }

  // Index declarations
  const declNameByAst = new WeakMap<AstValue, string>();
  for (const stmt of program.statements) {
    if (stmt.kind === "declaration") {
      if (ctx.env.has(stmt.id)) {
        addWarning(
          ctx,
          "DUPLICATE_DECLARATION",
          `Identifier '${stmt.id}' declared multiple times; latest definition takes precedence.`,
          stmt.expr
        );
      }
      ctx.env.set(stmt.id, stmt.expr);
      declNameByAst.set(stmt.expr, stmt.id);
    }
  }

  // Locate root Video call
  let videoCall: AstCallExpr | undefined;
  const rootVal = ctx.env.get("root");
  if (rootVal) {
    const resolvedRoot = resolveRef(ctx, rootVal, new Set(["root"]));
    if (resolvedRoot?.kind === "call" && resolvedRoot.callee === "Video") {
      videoCall = resolvedRoot;
    }
  }

  if (!videoCall) {
    for (const stmt of program.statements) {
      const resolved = resolveRef(ctx, stmt.expr, new Set());
      if (resolved?.kind === "call" && resolved.callee === "Video") {
        videoCall = resolved;
        break;
      }
    }
  }

  let aspect: AspectRatio = "16:9";
  let theme: ThemeName = "editorial-light";
  let brand: BrandTokens | undefined;
  let motion: MotionPreset | undefined;
  let fps = 30;
  let bpm: number | undefined;
  let title: string | undefined;
  let bgm: string | undefined;
  let bgmVolume = 0.35;
  let autoSfx: boolean | undefined;
  let autoSfxIntensity: number | undefined;
  let postFx: PostFxConfig | undefined;
  let subtitles: SubtitleTrackNode | undefined;

  interface SceneEntry {
    call: AstCallExpr;
    declaredId?: string;
    visited: Set<string>;
  }
  const sceneEntries: SceneEntry[] = [];

  if (videoCall) {
    checkForbiddenProps(ctx, videoCall);

    // Inspect Video arguments
    const pos = getPositionalArgs(videoCall);
    const aspectArg = getArg(
      ctx,
      videoCall,
      "aspect",
      pos[0]?.kind === "string" ? 0 : undefined
    );
    aspect = asEnum(
      ctx,
      aspectArg,
      VALID_ASPECT_RATIOS,
      "16:9",
      "aspect"
    );

    const themeArg = getArg(
      ctx,
      videoCall,
      "theme",
      pos[1]?.kind === "string" ? 1 : undefined
    );
    theme = asEnum(
      ctx,
      themeArg,
      VALID_THEMES,
      "editorial-light",
      "theme"
    );

    const videoBrand = parseBrandTokensArg(ctx, getArg(ctx, videoCall, "brand"));
    if (videoBrand) {
      const basePair = THEME_CONTRAST_BASELINES[theme] ?? THEME_CONTRAST_BASELINES["editorial-light"];
      const issues = auditBrandTokens(videoBrand, basePair.bg, basePair.ink, "Video");
      for (const iss of issues) {
        addWarning(ctx, iss.code, iss.message, videoCall);
      }
      if (videoBrand.glow !== undefined) {
        videoBrand.glow = Math.max(0, Math.min(1, videoBrand.glow));
      }
      brand = videoBrand;
    }

    const motionArg = getArg(ctx, videoCall, "motion");
    if (motionArg !== undefined) {
      motion = asEnum(ctx, motionArg, VALID_MOTION_PRESETS, "snappy", "motion");
    }

    const fpsRaw = asNumber(getArg(ctx, videoCall, "fps"));
    if (fpsRaw !== undefined) {
      if (fpsRaw < 1 || fpsRaw > 120) {
        addWarning(
          ctx,
          "FPS_CLAMPED",
          `fps (${fpsRaw}) clamped to valid range [1, 120]`,
          videoCall
        );
      }
      fps = Math.max(1, Math.min(120, Math.round(fpsRaw)));
    }

    const bpmRaw = asNumber(getArg(ctx, videoCall, "bpm"));
    if (bpmRaw !== undefined && bpmRaw > 0) {
      bpm = Math.max(30, Math.min(300, bpmRaw));
    }

    title = asString(getArg(ctx, videoCall, "title"));
    bgm = asString(getArg(ctx, videoCall, "bgm"));
    const bgmVolRaw = asNumber(getArg(ctx, videoCall, "bgmVolume"));
    if (bgmVolRaw !== undefined) {
      bgmVolume = Math.max(0, Math.min(1, bgmVolRaw));
    }
    const videoAutoSfxArg = getArg(ctx, videoCall, "autoSfx");
    if (videoAutoSfxArg !== undefined) {
      autoSfx = asBoolean(videoAutoSfxArg);
    }
    const videoAutoSfxIntRaw = asNumber(getArg(ctx, videoCall, "autoSfxIntensity"));
    if (videoAutoSfxIntRaw !== undefined) {
      autoSfxIntensity = Math.max(0, Math.min(1, videoAutoSfxIntRaw));
    }

    const postFxArg = getArg(ctx, videoCall, "postFx");
    if (postFxArg?.kind === "object") {
      const pMap = new Map<string, AstValue>();
      for (const p of postFxArg.properties) pMap.set(p.key, p.value);
      const bloom = asNumber(resolveRef(ctx, pMap.get("bloom"), new Set()));
      const chromatic = asNumber(
        resolveRef(ctx, pMap.get("chromatic"), new Set())
      );
      const grain = asNumber(resolveRef(ctx, pMap.get("grain"), new Set()));
      const vignette = asNumber(
        resolveRef(ctx, pMap.get("vignette"), new Set())
      );
      const letterbox = asBoolean(
        resolveRef(ctx, pMap.get("letterbox"), new Set())
      );
      const effectsVal = resolveRef(ctx, pMap.get("effects"), new Set());
      let effects: SceneEffect[] | undefined;
      if (effectsVal?.kind === "array") {
        const parsedEffects: SceneEffect[] = [];
        for (const el of effectsVal.elements) {
          const resolved = resolveRef(ctx, el, new Set());
          if (!resolved) continue;
          const eff = asEnum(
            ctx,
            resolved,
            VALID_SCENE_EFFECTS,
            "laser-sweep",
            "postFx.effects"
          );
          if (!parsedEffects.includes(eff)) parsedEffects.push(eff);
        }
        if (parsedEffects.length > 0) effects = parsedEffects;
      }
      const effectRampVal = resolveRef(ctx, pMap.get("effectRamp"), new Set());
      const effectRamp: EffectRamp | undefined =
        effectRampVal !== undefined
          ? asEnum(
              ctx,
              effectRampVal,
              VALID_EFFECT_RAMPS,
              "none",
              "postFx.effectRamp"
            )
          : undefined;
      postFx = {
        bloom: bloom !== undefined ? Math.max(0, Math.min(1, bloom)) : undefined,
        chromatic:
          chromatic !== undefined
            ? Math.max(0, Math.min(1, chromatic))
            : undefined,
        grain: grain !== undefined ? Math.max(0, Math.min(1, grain)) : undefined,
        vignette:
          vignette !== undefined ? Math.max(0, Math.min(1, vignette)) : undefined,
        letterbox,
        ...(effects ? { effects } : {}),
        ...(effectRamp && effectRamp !== "none" ? { effectRamp } : {}),
      };
    }

    const subsArg = getArg(ctx, videoCall, "subtitles");
    if (subsArg?.kind === "call" && subsArg.callee === "SubtitleTrack") {
      const subNode = compileComponent(ctx, subsArg, "global", new Set());
      if (subNode?.kind === "SubtitleTrack") {
        subtitles = subNode;
      }
    }

    // Collect scenes from named `scenes` or positional arrays / Scene refs
    const namedScenes = getNamedArg(videoCall, "scenes");
    const candidateValues: AstValue[] = [];
    if (namedScenes) {
      candidateValues.push(namedScenes);
    } else {
      for (const argVal of pos) {
        if (argVal.kind === "string") continue;
        candidateValues.push(argVal);
      }
    }

    const pushSceneValue = (rawVal: AstValue, visited: Set<string>) => {
      const refName = rawVal.kind === "ref" ? rawVal.name : undefined;
      const nextVisited = new Set(visited);
      const resolved = resolveRef(ctx, rawVal, nextVisited);
      if (!resolved) return;

      if (resolved.kind === "array") {
        for (const el of resolved.elements) {
          pushSceneValue(el, nextVisited);
        }
        return;
      }

      if (resolved.kind === "call" && resolved.callee === "Scene") {
        sceneEntries.push({
          call: resolved,
          declaredId: refName ?? declNameByAst.get(resolved),
          visited: nextVisited,
        });
      } else if (
        resolved.kind === "call" &&
        resolved.callee === "SubtitleTrack"
      ) {
        const subNode = compileComponent(ctx, resolved, "global", nextVisited);
        if (subNode?.kind === "SubtitleTrack") {
          subtitles = subNode;
        }
      } else {
        addWarning(
          ctx,
          "NON_SCENE_IN_VIDEO",
          `Expected Scene(...) in Video scenes list, found '${resolved.kind === "call" ? resolved.callee : resolved.kind}'`,
          resolved
        );
      }
    };

    for (const cv of candidateValues) {
      pushSceneValue(cv, new Set());
    }
  } else {
    // Fallback: collect top-level Scene statements if Video(...) hasn't streamed yet
    for (const stmt of program.statements) {
      const resolved = resolveRef(ctx, stmt.expr, new Set());
      if (resolved?.kind === "call" && resolved.callee === "Scene") {
        sceneEntries.push({
          call: resolved,
          declaredId: stmt.kind === "declaration" ? stmt.id : undefined,
          visited: new Set(),
        });
      }
    }

    if (program.statements.length > 0 || program.isStreamingPartial) {
      if (sceneEntries.length > 0) {
        addWarning(
          ctx,
          "MISSING_ROOT_VIDEO",
          "No Video(...) root found; compiling top-level Scene declarations with default 16:9 settings.",
          undefined
        );
      } else if (!program.isStreamingPartial) {
        addError(
          ctx,
          "NO_VIDEO_FOUND",
          "No root Video(...) or Scene(...) declaration found in script."
        );
      }
    }
  }

  // Compile each scene and compute deterministic timeline start/end with transition overlaps
  const rawScenes = sceneEntries.map((entry, index) =>
    compileSceneCall(ctx, entry.call, index, entry.declaredId, entry.visited)
  ) as Array<
    Omit<CompiledScene, "startTime" | "endTime"> & { _sfxDelay?: number }
  >;

  const scenes: CompiledScene[] = [];
  let prevEnd = 0;

  for (let i = 0; i < rawScenes.length; i++) {
    const raw = rawScenes[i];
    const sfxDelay = raw._sfxDelay ?? 0;
    const { _sfxDelay: _ignored, ...sceneWithoutInternal } = raw;

    let overlap = 0;
    if (i > 0 && raw.transition !== "cut") {
      const prevScene = scenes[i - 1];
      const maxAllowedOverlap = Math.min(
        prevScene.duration * 0.5,
        raw.duration * 0.5
      );
      if (raw.transitionDuration > maxAllowedOverlap) {
        addWarning(
          ctx,
          "TRANSITION_DURATION_CLAMPED",
          `Scene '${raw.id}' transitionDuration (${raw.transitionDuration}s) clamped to ${Number(maxAllowedOverlap.toFixed(3))}s to prevent scene inversion.`,
          undefined,
          raw.id
        );
      }
      overlap = Math.max(0, Math.min(raw.transitionDuration, maxAllowedOverlap));
    }

    const startTime = Number(Math.max(0, prevEnd - overlap).toFixed(4));
    const endTime = Number((startTime + raw.duration).toFixed(4));

    const compiledScene: CompiledScene = {
      ...sceneWithoutInternal,
      transitionDuration: raw.transition === "cut" ? 0 : raw.transitionDuration,
      startTime,
      endTime,
    };

    if (compiledScene.brand) {
      const basePair = THEME_CONTRAST_BASELINES[theme] ?? THEME_CONTRAST_BASELINES["editorial-light"];
      const issues = auditBrandTokens(
        compiledScene.brand,
        brand?.bg ?? basePair.bg,
        brand?.ink ?? basePair.ink,
        `Scene '${compiledScene.id}'`
      );
      for (const iss of issues) {
        addWarning(ctx, iss.code, iss.message, undefined, compiledScene.id);
      }
      if (compiledScene.brand.glow !== undefined) {
        compiledScene.brand.glow = Math.max(0, Math.min(1, compiledScene.brand.glow));
      }
    }

    scenes.push(compiledScene);
    prevEnd = endTime;

    // Collect Scene-level bgAsset video if video URL/asset
    if (
      compiledScene.bgAsset &&
      /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(compiledScene.bgAsset)
    ) {
      ctx.videoClips.push({
        id: `${compiledScene.id}_bgAsset`,
        src: compiledScene.bgAsset,
        trimStart: 0,
        muted: true,
        fit: "cover",
        blur: 0,
        dim: 0,
        rounded: false,
        sceneId: compiledScene.id,
        startTime,
        duration: compiledScene.duration,
      });
    }

    // Collect Scene-level SFX
    if (compiledScene.sfx) {
      ctx.audioCues.push({
        time: Number((startTime + sfxDelay).toFixed(4)),
        sfx: compiledScene.sfx,
        volume: compiledScene.sfxVolume,
        sceneId: compiledScene.id,
        source: compiledScene.id,
      });
    }

    // Collect Child Component SFX & VideoClips recursively
    for (const child of compiledScene.children) {
      collectAudioCuesFromComponent(
        ctx,
        child,
        compiledScene.id,
        startTime,
        0
      );
      collectVideoClipsFromComponent(
        ctx,
        child,
        compiledScene.id,
        startTime,
        compiledScene.duration
      );
    }

    // Auto-Foley SFX Event Compiler (deduplicates within 80ms against explicit cues)
    const sceneAutoSfx = compiledScene.autoSfx ?? autoSfx ?? false;
    if (sceneAutoSfx) {
      const intensity = compiledScene.autoSfxIntensity ?? autoSfxIntensity ?? 0.7;
      const scaleVol = (base: number) =>
        Number(Math.max(0.05, Math.min(1, base * intensity)).toFixed(3));
      const emitAuto = (timeSec: number, sfxId: string, baseVol: number, src: string) => {
        const tRounded = Number(Math.max(0, timeSec).toFixed(4));
        const collides = ctx.audioCues.some(
          (existing) => Math.abs(existing.time - tRounded) < 0.08
        );
        if (collides) return;
        ctx.audioCues.push({
          time: tRounded,
          sfx: sfxId,
          volume: scaleVol(baseVol),
          sceneId: compiledScene.id,
          source: `auto:${src}`,
        });
      };

      // 1. Transition boundary cue
      if (i > 0) {
        const tr = compiledScene.transition;
        if (tr === "flash-slam" || tr === "crash-zoom-blur" || tr === "portal-zoom") {
          emitAuto(startTime, "sub_boom_clean", 0.65, `${compiledScene.id}:transition`);
        } else if (tr === "glitch-slices" || tr === "rgb-glitch-cut") {
          emitAuto(startTime, "shutter_snap", 0.5, `${compiledScene.id}:transition`);
        } else if (
          tr.startsWith("whip-") ||
          tr.startsWith("zoom-punch") ||
          tr === "swiss-grid-wipe" ||
          tr === "shared-morph" ||
          tr === "cube-spin-3d" ||
          tr === "liquid-blob-wipe" ||
          tr === "clock-wipe" ||
          tr === "film-burn" ||
          tr === "tile-flip" ||
          tr === "accordion-fold"
        ) {
          emitAuto(startTime, "whoosh_air_fast", 0.52, `${compiledScene.id}:transition`);
        }
      }

      // 2. Recursive component walk for deterministic micro-foley cues
      const walkAuto = (node: ComponentNode, parentDelay: number) => {
        const nodeDelay =
          "delay" in node && typeof node.delay === "number" ? node.delay : 0;
        const nodeEnter =
          "enter" in node && typeof node.enter === "string" ? node.enter : undefined;
        const nodeDuration =
          "duration" in node && typeof node.duration === "number" ? node.duration : 0.7;
        const effDelay = parentDelay + nodeDelay;
        const absBase = startTime + effDelay;

        if (node.kind === "AIGlowPrompt") {
          const textLen = Math.min(node.prompt.length, 32);
          const cps = Math.max(8, node.cps || 22);
          const tickCount = Math.min(6, Math.max(2, Math.round(textLen / 5)));
          const span = Math.max(0.25, Math.min(compiledScene.duration - effDelay, textLen / cps));
          for (let k = 0; k < tickCount; k++) {
            emitAuto(
              absBase + (node.typingStart ?? 0.1) + (k / tickCount) * span,
              "key_tick_crisp",
              0.28,
              `${node.id}:type-${k}`
            );
          }
        } else if (nodeEnter === "typewriter" || nodeEnter === "glow-type") {
          const ticks = 4;
          const dur = Math.max(0.32, Math.min(1.2, nodeDuration));
          for (let k = 0; k < ticks; k++) {
            emitAuto(absBase + (k / ticks) * dur, "key_tick_crisp", 0.24, `${node.id}:enter-tick-${k}`);
          }
        }

        if (node.kind === "CursorClick") {
          const clickT = startTime + parentDelay + node.clickAt;
          if (clickT - 0.18 >= startTime) {
            emitAuto(clickT - 0.18, "ui_hover_soft", 0.3, `${node.id}:hover`);
          }
          emitAuto(clickT, "shutter_snap", 0.52, `${node.id}:click`);
        } else if (node.kind === "ContextActionBar") {
          if (node.hoverAt !== undefined) {
            emitAuto(startTime + parentDelay + node.hoverAt, "ui_hover_soft", 0.32, `${node.id}:hover`);
          }
          if (node.clickAt !== undefined) {
            emitAuto(startTime + parentDelay + node.clickAt, "shutter_snap", 0.48, `${node.id}:click`);
          }
        } else if (node.kind === "NeonBorderBox" || node.kind === "HorizonBeam") {
          emitAuto(absBase, "neon_hum_rise", 0.42, `${node.id}:neon`);
        } else if (node.kind === "SparkleMorph") {
          emitAuto(absBase, "sparkle_chime", 0.45, `${node.id}:sparkle`);
          if (node.morphAt !== undefined) {
            emitAuto(startTime + parentDelay + node.morphAt, "neon_hum_rise", 0.38, `${node.id}:morph`);
          }
        } else if (node.kind === "ChecklistCard") {
          node.items.forEach((item, idx) => {
            if (item.checkAt !== undefined) {
              emitAuto(startTime + parentDelay + item.checkAt, "ui_hover_soft", 0.36, `${node.id}:check-${idx}`);
            }
          });
        } else if (node.kind === "HookBanner") {
          emitAuto(absBase, "sub_boom_clean", 0.44, `${node.id}:hook`);
        } else if (node.kind === "ChapterCard") {
          emitAuto(absBase, "whoosh_air_fast", 0.4, `${node.id}:chapter`);
        } else if (node.kind === "LowerThird" || node.kind === "SocialProofCard") {
          emitAuto(absBase, "ui_hover_soft", 0.34, `${node.id}:reveal`);
        } else if (node.kind === "KineticCounter") {
          emitAuto(absBase, "key_tick_crisp", 0.32, `${node.id}:roll`);
        }

        if ("children" in node && Array.isArray((node as { children?: ComponentNode[] }).children)) {
          for (const ch of (node as { children: ComponentNode[] }).children) {
            walkAuto(ch, effDelay);
          }
        }
        if (node.kind === "Split") {
          for (const ch of node.left) walkAuto(ch, effDelay);
          for (const ch of node.right) walkAuto(ch, effDelay);
        }
      };

      for (const child of compiledScene.children) {
        walkAuto(child, 0);
      }
    }
  }

  // Sort audio cues deterministically by timestamp
  ctx.audioCues.sort((a, b) => a.time - b.time);

  const duration =
    scenes.length > 0 ? scenes[scenes.length - 1].endTime : 0;

  const unresolved = program.unresolved ?? [];
  const orphaned = program.orphaned ?? [];
  const hasRoot = program.hasRoot ?? Boolean(videoCall);
  const valid =
    hasRoot &&
    ctx.errors.filter((e) => e.severity === "error").length === 0 &&
    unresolved.length === 0;

  return {
    duration,
    fps,
    bpm,
    aspect,
    theme,
    ...(brand ? { brand } : {}),
    ...(motion ? { motion } : {}),
    title,
    bgm,
    bgmVolume,
    ...(autoSfx !== undefined ? { autoSfx } : {}),
    ...(autoSfxIntensity !== undefined ? { autoSfxIntensity } : {}),
    postFx,
    scenes,
    subtitles,
    audioCues: ctx.audioCues,
    imageAssets: ctx.imageAssets,
    videoClips: ctx.videoClips,
    warnings: ctx.warnings,
    errors: ctx.errors,
    unresolved,
    orphaned,
    hasRoot,
    valid,
    isStreamingPartial: program.isStreamingPartial,
  };
}

/**
 * Convenience entry point: parses and compiles an OpenUI Lang v2 string into a CompiledTimeline.
 */
export function compileOpenUI(source: string): CompiledTimeline {
  const parsed = parseOpenUI(source);
  return compileAst(parsed);
}
