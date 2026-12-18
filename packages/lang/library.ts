import {
  createLibrary,
  defineComponent,
  tagSchemaId,
  type ComponentGroup,
  type Library,
} from "@openuidev/lang-core";
import { z } from "zod";
import {
  SUPPORTED_COMPONENTS,
  VALID_ASPECT_RATIOS,
  VALID_ENTER_ANIMS,
  VALID_SCENE_EFFECTS,
  VALID_SEMANTIC_POINTS,
  VALID_THEMES,
  VALID_TRANSITIONS,
} from "./types";

/* ============================================================================
 * Shared Enums & Value Schemas (Tagged for Compact Signatures & JSON Schema)
 * ========================================================================== */

export const AspectRatioSchema = z.enum(
  VALID_ASPECT_RATIOS as unknown as [string, ...string[]]
);
tagSchemaId(AspectRatioSchema, "AspectRatio");

export const ThemeNameSchema = z.enum(
  VALID_THEMES as unknown as [string, ...string[]]
);
tagSchemaId(ThemeNameSchema, "ThemeName");

export const TransitionTypeSchema = z.enum(
  VALID_TRANSITIONS as unknown as [string, ...string[]]
);
tagSchemaId(TransitionTypeSchema, "TransitionType");

export const EnterAnimSchema = z.enum(
  VALID_ENTER_ANIMS as unknown as [string, ...string[]]
);
tagSchemaId(EnterAnimSchema, "EnterAnim");

export const SpacingTokenSchema = z.enum(["none", "xs", "sm", "md", "lg", "xl"]);
tagSchemaId(SpacingTokenSchema, "Spacing");

export const SemanticPointSchema = z.enum(
  VALID_SEMANTIC_POINTS as unknown as [string, ...string[]]
);
tagSchemaId(SemanticPointSchema, "SemanticPoint");

export const BackdropVariantSchema = z.enum([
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
]);
tagSchemaId(BackdropVariantSchema, "BackdropVariant");

export const KineticVariantSchema = z.enum([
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
]);
tagSchemaId(KineticVariantSchema, "KineticVariant");

export const SceneEffectSchema = z.enum(
  VALID_SCENE_EFFECTS as unknown as [string, ...string[]]
);
tagSchemaId(SceneEffectSchema, "SceneEffect");

export const ExitAnimSchema = z.enum([
  "fade",
  "scale-out",
  "slide-down",
  "blur-out",
]);
tagSchemaId(ExitAnimSchema, "ExitAnim");

export const SurfaceStyleSchema = z.enum(["solid", "glass", "outline"]);
tagSchemaId(SurfaceStyleSchema, "SurfaceStyle");

export const IdleAnimSchema = z.enum(["none", "float", "pulse", "breathe"]);
tagSchemaId(IdleAnimSchema, "IdleAnim");

export const EffectRampSchema = z.enum(["none", "in", "out"]);
tagSchemaId(EffectRampSchema, "EffectRamp");

export const PostFxSchema = z.object({
  bloom: z.number().optional(),
  chromatic: z.number().optional(),
  grain: z.number().optional(),
  vignette: z.number().optional(),
  letterbox: z.boolean().optional(),
  effects: z.array(SceneEffectSchema).optional(),
  effectRamp: EffectRampSchema.optional(),
});
tagSchemaId(PostFxSchema, "PostFxConfig");

export const SubtitleCueSchema = z.object({
  text: z.string(),
  start: z.number().optional(),
  end: z.number().optional(),
  highlight: z.string().optional(),
});
tagSchemaId(SubtitleCueSchema, "SubtitleCue");

export const ChartDatumSchema = z.object({
  label: z.string(),
  value: z.number(),
  color: z.string().optional(),
});
tagSchemaId(ChartDatumSchema, "ChartDatum");

export const NodeFlowItemSchema = z.object({
  id: z.string().optional(),
  label: z.string(),
  sublabel: z.string().optional(),
  icon: z.string().optional(),
  tone: z.string().optional(),
});
tagSchemaId(NodeFlowItemSchema, "NodeFlowItem");

export const TimelineTrackItemSchema = z.object({
  label: z.string(),
  start: z.number().optional(),
  end: z.number().optional(),
  color: z.string().optional(),
  keyframes: z.array(z.number()).optional(),
});
tagSchemaId(TimelineTrackItemSchema, "TimelineTrackItem");

export const LogoRowItemSchema = z.object({
  src: z.string().optional(),
  name: z.string().optional(),
  label: z.string().optional(),
  rounded: z.boolean().optional(),
});
tagSchemaId(LogoRowItemSchema, "LogoRowItem");

const baseAnimOptFields = {
  delay: z.number().optional(),
  duration: z.number().optional(),
  enter: EnterAnimSchema.optional(),
  exitAt: z.number().optional(),
  exit: ExitAnimSchema.optional(),
  exitDuration: z.number().optional(),
  idle: IdleAnimSchema.optional(),
  sfx: z.string().optional(),
  sfxVolume: z.number().optional(),
  sfxAt: z.number().optional(),
};

/* ============================================================================
 * 1. Leaf Components (Defined First)
 * ========================================================================== */

export const CameraDef = defineComponent({
  name: "Camera",
  description: "Scene-level deterministic motion, rack-focus blur, and impact shake.",
  props: z.object({
    motion: z
      .enum([
        "static",
        "push-in",
        "pull-out",
        "pan-left",
        "pan-right",
        "handheld",
        "ken-burns",
        "tilt-drift",
        "whip-zoom",
      ])
      .optional(),
    intensity: z.number().optional(),
    opts: z
      .object({
        zoomFrom: z.number().optional(),
        zoomTo: z.number().optional(),
        panX: z.number().optional(),
        panY: z.number().optional(),
        tiltDeg: z.number().optional(),
        rackBlurFrom: z.number().optional(),
        rackBlurTo: z.number().optional(),
        shakeAt: z.number().optional(),
        shakeIntensity: z.number().optional(),
        shakeDuration: z.number().optional(),
        ease: z.enum(["linear", "ease-in-out", "spring", "cubic"]).optional(),
        follow: z.string().optional(),
        followZoom: z.number().optional(),
        followFrom: z.number().optional(),
        followDuration: z.number().optional(),
        followEasing: z.enum(["linear", "ease-in-out", "spring", "cubic"]).optional(),
      })
      .optional(),
  }),
  component: () => null,
});

export const BackdropDef = defineComponent({
  name: "Backdrop",
  description: "Scene surface background texture, grid, perspective, bokeh, or strobe.",
  props: z.object({
    variant: BackdropVariantSchema.optional(),
    opts: z
      .object({
        color: z.string().optional(),
        accent: z.string().optional(),
        patternOpacity: z.number().optional(),
        query: z.string().optional(),
        src: z.string().optional(),
        blur: z.number().optional(),
        vignette: z.boolean().optional(),
      })
      .optional(),
  }),
  component: () => null,
});

export const GlowOrbDef = defineComponent({
  name: "GlowOrb",
  description: "Ambient radial color glow behind foreground layouts.",
  props: z.object({
    color: z.string().optional(),
    placement: z
      .enum(["center", "top-left", "top-right", "bottom-left", "bottom-right"])
      .optional(),
    opts: z
      .object({
        secondaryColor: z.string().optional(),
        intensity: z.number().optional(),
        size: z.enum(["sm", "md", "lg", "xl"]).optional(),
        pulse: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const KineticTextDef = defineComponent({
  name: "KineticText",
  description: "Word/char-staggered display or editorial typography with highlight.",
  props: z.object({
    text: z.string(),
    variant: KineticVariantSchema.optional(),
    opts: z
      .object({
        align: z.enum(["left", "center", "right"]).optional(),
        size: z.number().optional(),
        highlight: z.string().optional(),
        highlightStyle: z
          .enum(["marker", "underline", "pill", "accent", "glow"])
          .optional(),
        stagger: z.enum(["word", "char", "line", "none"]).optional(),
        emphasis: z.enum(["normal", "bold", "italic", "uppercase"]).optional(),
        color: z.string().optional(),
        viewfinder: z.boolean().optional(),
        bloom: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const BadgeDef = defineComponent({
  name: "Badge",
  description: "Compact status pill, eyebrow tag, or callout chip.",
  props: z.object({
    text: z.string(),
    tone: z
      .enum(["accent", "neutral", "success", "warning", "danger", "outline"])
      .optional(),
    opts: z
      .object({
        icon: z.string().optional(),
        pulse: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const TickerDef = defineComponent({
  name: "Ticker",
  description: "Infinite deterministic horizontal marquee bar or ribbon.",
  props: z.object({
    items: z.array(z.string()),
    variant: z.enum(["bar", "ribbon", "minimal"]).optional(),
    opts: z
      .object({
        speed: z.number().optional(),
        direction: z.enum(["left", "right"]).optional(),
        separator: z.string().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const SubtitleTrackDef = defineComponent({
  name: "SubtitleTrack",
  description: "Time-synced captions or karaoke cues (times in seconds).",
  props: z.object({
    cues: z.array(z.union([z.string(), SubtitleCueSchema])),
    style: z.enum(["karaoke", "minimal", "pill", "editorial"]).optional(),
    opts: z
      .object({
        position: z.enum(["bottom", "top", "center"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const MediaCutoutDef = defineComponent({
  name: "MediaCutout",
  description: "Photogenic image frame/cutout resolved via asset search query or src.",
  props: z.object({
    query: z.string().optional(),
    shape: z
      .enum([
        "rounded",
        "circle",
        "pill",
        "cutout",
        "polaroid",
        "arch",
        "card",
        "full-bleed",
        "none",
      ])
      .optional(),
    opts: z
      .object({
        src: z.string().optional(),
        assetId: z.string().optional(),
        alt: z.string().optional(),
        frame: z.enum(["none", "shadow", "border", "glass", "sticker"]).optional(),
        fit: z.enum(["cover", "contain"]).optional(),
        float: z.boolean().optional(),
        tilt: z.number().optional(),
        kenBurns: z.boolean().optional(),
        blurFrom: z.number().optional(),
        blurTo: z.number().optional(),
        caption: z.string().optional(),
        mode: z.enum(["card", "raw", "background"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const VideoClipDef = defineComponent({
  name: "VideoClip",
  description: "Deterministic trimmed B-roll or demo video surface.",
  props: z.object({
    src: z.string(),
    opts: z
      .object({
        trimStart: z.number().optional(),
        fit: z.enum(["cover", "contain"]).optional(),
        muted: z.boolean().optional(),
        blur: z.number().optional(),
        dim: z.number().optional(),
        rounded: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const MetricCounterDef = defineComponent({
  name: "MetricCounter",
  description: "Spring-animated KPI number counter with optional trend badge.",
  props: z.object({
    to: z.number(),
    label: z.string().optional(),
    opts: z
      .object({
        from: z.number().optional(),
        prefix: z.string().optional(),
        suffix: z.string().optional(),
        decimals: z.number().optional(),
        trend: z.string().optional(),
        trendTone: z.enum(["up", "down", "neutral"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const ChartDef = defineComponent({
  name: "Chart",
  description: "Animated SVG data visualization (bar, line, area, donut, ring, spark).",
  props: z.object({
    type: z.enum(["bar", "line", "area", "donut", "ring", "spark"]),
    data: z.array(
      z.union([
        z.number(),
        z.array(z.union([z.string(), z.number()])),
        ChartDatumSchema,
      ])
    ),
    opts: z
      .object({
        title: z.string().optional(),
        showValues: z.boolean().optional(),
        showGrid: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CodeBlockDef = defineComponent({
  name: "CodeBlock",
  description: "Syntax-colored code card with optional deterministic typing and line highlights.",
  props: z.object({
    code: z.string(),
    language: z.string().optional(),
    opts: z
      .object({
        filename: z.string().optional(),
        highlightLines: z.array(z.number()).optional(),
        typing: z.boolean().optional(),
        showLineNumbers: z.boolean().optional(),
        surface: SurfaceStyleSchema.optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CursorClickDef = defineComponent({
  name: "CursorClick",
  description:
    "Curved Bezier pointer travel hitting a target statement ID or id:part in the same scene + click dip, ripples, post-click label, and optional persistent name/color tag.",
  props: z.object({
    target: z.string().optional(),
    clickAt: z.number().optional(),
    label: z.string().optional(),
    opts: z
      .object({
        from: SemanticPointSchema.optional(),
        to: SemanticPointSchema.optional(),
        name: z.string().optional(),
        color: z.string().optional(),
        style: z.enum(["pointer", "crosshair", "dot"]).optional(),
        rippleColor: z.string().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CursorDragDef = defineComponent({
  name: "CursorDrag",
  description:
    "Deterministic 2-leg drag pointer: travels to target (or id:part such as sel:handle-br) by grabAt, tracks live target rect (or optional dx/dy offset) until releaseAt, then exits to exitTo.",
  props: z.object({
    target: z.string(),
    opts: z
      .object({
        from: SemanticPointSchema.optional(),
        grabAt: z.number().optional(),
        releaseAt: z.number().optional(),
        exitTo: SemanticPointSchema.optional(),
        dx: z.number().optional(),
        dy: z.number().optional(),
        label: z.string().optional(),
        name: z.string().optional(),
        color: z.string().optional(),
        style: z.enum(["pointer", "crosshair", "dot"]).optional(),
        rippleColor: z.string().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const NodeFlowDef = defineComponent({
  name: "NodeFlow",
  description: "Connected pipeline workflow cards with animated SVG pulse beams.",
  props: z.object({
    nodes: z.array(z.union([z.string(), NodeFlowItemSchema])),
    opts: z
      .object({
        direction: z.enum(["horizontal", "vertical"]).optional(),
        beamStyle: z.enum(["solid", "dashed", "pulse"]).optional(),
        activeIndex: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const TimelineUIDef = defineComponent({
  name: "TimelineUI",
  description: "Studio NLE multi-track keyframe timeline widget with moving playhead.",
  props: z.object({
    tracks: z.array(TimelineTrackItemSchema),
    title: z.string().optional(),
    opts: z
      .object({
        playheadSpeed: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const VectorStageDef = defineComponent({
  name: "VectorStage",
  description: "SVG/CSS-3D motion centerpiece (bezier-editor, wireframe-cube, starburst, radar, orbit-rings, wave-ribbon).",
  props: z.object({
    preset: z.enum([
      "starburst",
      "radar",
      "bezier-editor",
      "wireframe-cube",
      "orbit-rings",
      "wave-ribbon",
    ]),
    label: z.string().optional(),
    opts: z
      .object({
        color: z.string().optional(),
        secondaryColor: z.string().optional(),
        speed: z.number().optional(),
        intensity: z.number().optional(),
        labelPosition: z
          .enum(["inside", "outside-bottom", "outside-top", "none"])
          .optional(),
        labelGap: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const AudioWaveDef = defineComponent({
  name: "AudioWave",
  description: "Deterministic harmonic equalizer bars, oscilloscope, or radial wave.",
  props: z.object({
    style: z.enum(["bars", "oscilloscope", "radial"]).optional(),
    label: z.string().optional(),
    opts: z
      .object({
        bars: z.number().optional(),
        intensity: z.number().optional(),
        color: z.string().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const ChatBubbleDef = defineComponent({
  name: "ChatBubble",
  description: "AI prompt-to-reply conversation card with typing reveal.",
  props: z.object({
    prompt: z.string(),
    reply: z.string().optional(),
    opts: z
      .object({
        sender: z.string().optional(),
        assistant: z.string().optional(),
        typing: z.boolean().optional(),
        theme: z.enum(["dark", "light"]).optional(),
        surface: SurfaceStyleSchema.optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const IconDef = defineComponent({
  name: "Icon",
  description: "Crisp Lucide vector icon by name with optional container and motion.",
  props: z.object({
    name: z.string(),
    opts: z
      .object({
        size: z.number().optional(),
        color: z.string().optional(),
        strokeWidth: z.number().optional(),
        bg: z.string().optional(),
        shape: z.enum(["none", "circle", "rounded", "square", "pill"]).optional(),
        anim: z.enum(["none", "pulse", "spin", "bounce", "float"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const LogoRowDef = defineComponent({
  name: "LogoRow",
  description: "Compact wrap-grid or strip of raw logos/icons without card bloat.",
  props: z.object({
    items: z.array(z.union([z.string(), LogoRowItemSchema])),
    opts: z
      .object({
        size: z.number().optional(),
        gap: z.number().optional(),
        style: z.enum(["raw", "monochrome", "pill"]).optional(),
        stagger: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CommandPillDef = defineComponent({
  name: "CommandPill",
  description: "Hero CLI/promo pill with targetable copy button (:copy), copyAt state swap, and portrait-native stacked layout.",
  props: z.object({
    command: z.string(),
    opts: z
      .object({
        copyLabel: z.string().optional(),
        copiedLabel: z.string().optional(),
        copyAt: z.number().optional(),
        prefix: z.string().optional(),
        theme: z.enum(["dark", "light", "auto"]).optional(),
        surface: SurfaceStyleSchema.optional(),
        fit: z.enum(["wrap", "shrink"]).optional(),
        layout: z.enum(["auto", "inline", "stacked"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const RichTextDef = defineComponent({
  name: "RichText",
  description: "Inline kinetic text supporting **bold**, *italic-serif*, {{highlight}}, ~~strike~~, [box].",
  props: z.object({
    text: z.string(),
    opts: z
      .object({
        align: z.enum(["left", "center", "right"]).optional(),
        size: z.union([z.enum(["sm", "md", "lg", "xl"]), z.number()]).optional(),
        wordStagger: z.number().optional(),
        color: z.string().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const PromptBoxDef = defineComponent({
  name: "PromptBox",
  description: "AI prompt input box with typewriter, chips, caret, and submitAt press.",
  props: z.object({
    text: z.string(),
    opts: z
      .object({
        submitAt: z.number().optional(),
        typingSpeed: z.number().optional(),
        placeholder: z.string().optional(),
        chips: z.array(z.string()).optional(),
        buttonLabel: z.string().optional(),
        theme: z.enum(["dark", "light", "auto"]).optional(),
        surface: SurfaceStyleSchema.optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const DepthStackDef = defineComponent({
  name: "DepthStack",
  description: "3D perspective Z-depth repeating typography tunnel driven by f(t).",
  props: z.object({
    lines: z.array(z.string()),
    opts: z
      .object({
        copies: z.number().optional(),
        depth: z.number().optional(),
        speed: z.number().optional(),
        accentLast: z.boolean().optional(),
        color: z.string().optional(),
        align: z.enum(["left", "center", "right"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CalloutDef = defineComponent({
  name: "Callout",
  description: "Animated SVG leader line, dot, and label pill anchored to a sibling statementId.",
  props: z.object({
    target: z.string(),
    label: z.string(),
    opts: z
      .object({
        edge: z.enum(["top-right", "top-left", "bottom-right", "bottom-left"]).optional(),
        dx: z.number().optional(),
        dy: z.number().optional(),
        color: z.string().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const MediaBgDef = defineComponent({
  name: "MediaBg",
  description: "Non-flow full-bleed background image or video with blur, tint, and Ken Burns.",
  props: z.object({
    src: z.string(),
    opts: z
      .object({
        opacity: z.number().optional(),
        blur: z.number().optional(),
        tint: z.string().optional(),
        fit: z.enum(["cover", "contain"]).optional(),
        kenBurns: z.enum(["none", "zoom-in", "zoom-out", "pan"]).optional(),
        trimStart: z.number().optional(),
        muted: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const AudioCueDef = defineComponent({
  name: "AudioCue",
  description: "Invisible timeline SFX trigger at seconds offset for native audio mixing.",
  props: z.object({
    at: z.number(),
    sfx: z.string(),
    opts: z
      .object({
        volume: z.number().optional(),
        duckGroup: z.enum(["none", "vo"]).optional(),
      })
      .optional(),
  }),
  component: () => null,
});

/* ============================================================================
 * 2. Layout & Wrapper Components (Recursive Content Child Union)
 * ========================================================================== */

export const ContentChildSchema: z.ZodTypeAny = z.lazy(() =>
  z.union([
    GlowOrbDef.ref,
    KineticTextDef.ref,
    BadgeDef.ref,
    TickerDef.ref,
    MediaCutoutDef.ref,
    VideoClipDef.ref,
    MetricCounterDef.ref,
    ChartDef.ref,
    CodeBlockDef.ref,
    CursorClickDef.ref,
    CursorDragDef.ref,
    NodeFlowDef.ref,
    TimelineUIDef.ref,
    VectorStageDef.ref,
    AudioWaveDef.ref,
    ChatBubbleDef.ref,
    SketchAnnotateDef.ref,
    DeviceFrameDef.ref,
    CenterStackDef.ref,
    BentoGridDef.ref,
    PosterGridDef.ref,
    SplitDef.ref,
    CompareSplitDef.ref,
    OverlayDef.ref,
    PinDef.ref,
    SafeZoneDef.ref,
    IconDef.ref,
    LogoRowDef.ref,
    CommandPillDef.ref,
    RichTextDef.ref,
    PromptBoxDef.ref,
    SelectionBoxDef.ref,
    DepthStackDef.ref,
    CalloutDef.ref,
    AudioCueDef.ref,
  ])
);
tagSchemaId(ContentChildSchema, "ContentNode");

export const SelectionBoxResizeSchema = z.object({
  from: z.number().optional(),
  to: z.number(),
  startAt: z.number(),
  duration: z.number().optional(),
});

export const SelectionBoxDef = defineComponent({
  name: "SelectionBox",
  description: "Design-tool bounding box with 4 corner handles (:box, :handle-tl, :handle-tr, :handle-bl, :handle-br), optional live resize, and hideChromeAt fade-out.",
  props: z.object({
    children: z.array(ContentChildSchema),
    opts: z
      .object({
        color: z.string().optional(),
        label: z.string().optional(),
        handles: z.boolean().optional(),
        dimensions: z.string().optional(),
        showDimensions: z.boolean().optional(),
        padding: SpacingTokenSchema.optional(),
        resize: SelectionBoxResizeSchema.optional(),
        hideChromeAt: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const SketchAnnotateDef = defineComponent({
  name: "SketchAnnotate",
  description: "Rough.js hand-drawn stroke overlay (underline, circle, box, squiggle, etc.) wrapping child content.",
  props: z.object({
    shape: z.enum([
      "underline",
      "circle",
      "box",
      "arrow",
      "squiggle",
      "highlight",
      "bracket",
      "strike",
    ]),
    children: z.array(ContentChildSchema),
    opts: z
      .object({
        label: z.string().optional(),
        color: z.string().optional(),
        strokeWidth: z.number().optional(),
        roughness: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const DeviceFrameDef = defineComponent({
  name: "DeviceFrame",
  description: "Phone, browser, terminal, laptop, tablet, or watch bezel framing children or an image.",
  props: z.object({
    device: z.enum(["phone", "laptop", "browser", "terminal", "tablet", "watch"]),
    children: z.array(ContentChildSchema).optional(),
    opts: z
      .object({
        title: z.string().optional(),
        url: z.string().optional(),
        query: z.string().optional(),
        src: z.string().optional(),
        theme: z.enum(["dark", "light"]).optional(),
        surface: SurfaceStyleSchema.optional(),
        scrollSpeed: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CenterStackDef = defineComponent({
  name: "CenterStack",
  description: "Centered vertical stack layout.",
  props: z.object({
    children: z.array(ContentChildSchema),
    opts: z
      .object({
        gap: SpacingTokenSchema.optional(),
        align: z.enum(["start", "center", "end"]).optional(),
        maxWidth: z.enum(["sm", "md", "lg", "full"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const BentoGridDef = defineComponent({
  name: "BentoGrid",
  description: "Responsive multi-column bento card grid with staggered child reveals.",
  props: z.object({
    children: z.array(ContentChildSchema),
    columns: z.number().optional(),
    opts: z
      .object({
        gap: SpacingTokenSchema.optional(),
        stagger: z.number().optional(),
        surface: SurfaceStyleSchema.optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const PosterGridDef = defineComponent({
  name: "PosterGrid",
  description: "Editorial poster grid with optional card tilt and staggered reveals.",
  props: z.object({
    children: z.array(ContentChildSchema),
    columns: z.number().optional(),
    opts: z
      .object({
        gap: SpacingTokenSchema.optional(),
        tilt: z.number().optional(),
        stagger: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const SplitDef = defineComponent({
  name: "Split",
  description: "Two-slot split layout (left, right) that auto-stacks cleanly in 9:16 portrait.",
  props: z.object({
    left: z.array(ContentChildSchema),
    right: z.array(ContentChildSchema),
    opts: z
      .object({
        ratio: z.enum(["50-50", "60-40", "40-60", "70-30", "30-70"]).optional(),
        direction: z.enum(["auto", "horizontal", "vertical"]).optional(),
        gap: SpacingTokenSchema.optional(),
        align: z.enum(["start", "center", "end", "stretch"]).optional(),
        reverseOnPortrait: z.boolean().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const CompareSplitDef = defineComponent({
  name: "CompareSplit",
  description: "Animated before/after slider comparison split.",
  props: z.object({
    left: z.array(ContentChildSchema),
    right: z.array(ContentChildSchema),
    opts: z
      .object({
        leftLabel: z.string().optional(),
        rightLabel: z.string().optional(),
        sweepFrom: z.number().optional(),
        sweepTo: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const OverlayAnchorSchema = SemanticPointSchema;

export const PinEdgeSchema = z.enum([
  "top",
  "bottom",
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "center",
]);
tagSchemaId(PinEdgeSchema, "PinEdge");

export const OverlayDef = defineComponent({
  name: "Overlay",
  description:
    "Non-flow absolute overlay layer in world (moves with Camera) or screen (locked to viewport) space. Numeric x/y/width/height are stage percentages (0..100).",
  props: z.object({
    children: z.array(ContentChildSchema),
    opts: z
      .object({
        space: z.enum(["world", "screen"]).optional(),
        zIndex: z.number().optional(),
        x: z.union([z.number(), z.string()]).optional(),
        y: z.union([z.number(), z.string()]).optional(),
        width: z.union([z.number(), z.string()]).optional(),
        height: z.union([z.number(), z.string()]).optional(),
        anchor: OverlayAnchorSchema.optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const PinDef = defineComponent({
  name: "Pin",
  description: "Non-flow callout pinned deterministically to an edge of another element's statementId in the same scene.",
  props: z.object({
    target: z.string(),
    edge: PinEdgeSchema,
    children: z.array(ContentChildSchema),
    opts: z
      .object({
        gap: z.number().optional(),
        align: z.enum(["start", "center", "end"]).optional(),
        offsetX: z.number().optional(),
        offsetY: z.number().optional(),
        zIndex: z.number().optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

export const SafeZoneDef = defineComponent({
  name: "SafeZone",
  description: "Explicit safe-area container respecting 6% outer margins and 14% bottom caption reserve.",
  props: z.object({
    children: z.array(ContentChildSchema),
    opts: z
      .object({
        justify: z.enum(["start", "center", "end", "space-between"]).optional(),
        align: z.enum(["start", "center", "end", "stretch"]).optional(),
        gap: SpacingTokenSchema.optional(),
        maxWidth: z.enum(["sm", "md", "lg", "full"]).optional(),
        ...baseAnimOptFields,
      })
      .optional(),
  }),
  component: () => null,
});

/* ============================================================================
 * 3. Scene & Root Video
 * ========================================================================== */

export const SceneChildSchema: z.ZodTypeAny = z.lazy(() =>
  z.union([
    CameraDef.ref,
    BackdropDef.ref,
    SubtitleTrackDef.ref,
    GlowOrbDef.ref,
    KineticTextDef.ref,
    BadgeDef.ref,
    TickerDef.ref,
    MediaCutoutDef.ref,
    VideoClipDef.ref,
    MetricCounterDef.ref,
    ChartDef.ref,
    CodeBlockDef.ref,
    CursorClickDef.ref,
    CursorDragDef.ref,
    NodeFlowDef.ref,
    TimelineUIDef.ref,
    VectorStageDef.ref,
    AudioWaveDef.ref,
    ChatBubbleDef.ref,
    SketchAnnotateDef.ref,
    DeviceFrameDef.ref,
    CenterStackDef.ref,
    BentoGridDef.ref,
    PosterGridDef.ref,
    SplitDef.ref,
    CompareSplitDef.ref,
    OverlayDef.ref,
    PinDef.ref,
    SafeZoneDef.ref,
    IconDef.ref,
    LogoRowDef.ref,
    CommandPillDef.ref,
    RichTextDef.ref,
    PromptBoxDef.ref,
    SelectionBoxDef.ref,
    DepthStackDef.ref,
    CalloutDef.ref,
    MediaBgDef.ref,
    AudioCueDef.ref,
  ])
);
tagSchemaId(SceneChildSchema, "SceneChild");

export const SceneDef = defineComponent({
  name: "Scene",
  description:
    "Timed motion scene (duration in plain seconds >= 0.35, children, opts; non-cut transitions 0.25-0.45s).",
  props: z.object({
    duration: z.number(),
    children: z.array(SceneChildSchema),
    opts: z
      .object({
        transition: TransitionTypeSchema.optional(),
        transitionDuration: z.number().optional(),
        padding: z.enum(["none", "sm", "md", "lg"]).optional(),
        flashColor: z.string().optional(),
        bgAsset: z.string().optional(),
        accent: z.string().optional(),
        effects: z.array(SceneEffectSchema).optional(),
        effectRamp: EffectRampSchema.optional(),
        sfx: z.string().optional(),
        sfxVolume: z.number().optional(),
        sfxDelay: z.number().optional(),
        camera: z.optional(CameraDef.ref),
        backdrop: z.optional(BackdropDef.ref),
      })
      .optional(),
  }),
  component: () => null,
});

export const VideoDef = defineComponent({
  name: "Video",
  description: "Root video container controlling aspect ratio, curated theme, and scene order.",
  props: z.object({
    aspect: AspectRatioSchema.optional(),
    theme: ThemeNameSchema.optional(),
    scenes: z.array(SceneDef.ref),
    opts: z
      .object({
        fps: z.number().optional(),
        bpm: z.number().optional(),
        title: z.string().optional(),
        bgm: z.string().optional(),
        bgmVolume: z.number().optional(),
        postFx: PostFxSchema.optional(),
        subtitles: z.optional(SubtitleTrackDef.ref),
      })
      .optional(),
  }),
  component: () => null,
});

const COMPONENT_GROUPS: ComponentGroup[] = [
  {
    name: "Root & Scene",
    components: ["Video", "Scene", "SubtitleTrack"],
    notes: [
      `AspectRatio: ${VALID_ASPECT_RATIOS.join(" | ")}`,
      `ThemeName: ${VALID_THEMES.join(" | ")}`,
      `TransitionType: ${VALID_TRANSITIONS.join(" | ")}`,
      `EnterAnim (opts.enter): ${VALID_ENTER_ANIMS.join(" | ")}`,
      `SceneEffect: ${VALID_SCENE_EFFECTS.join(" | ")}`,
      `PostFxConfig: { bloom?: 0..1, chromatic?: 0..1, grain?: 0..1, vignette?: 0..1, letterbox?: boolean, effects?: SceneEffect[] }`,
      `SubtitleCue: { text, start?, end?, highlight? }`,
    ],
  },
  {
    name: "Optics & Atmosphere",
    components: ["Camera", "Backdrop", "GlowOrb", "MediaBg", "AudioCue"],
    notes: [
      `BackdropVariant: solid | grid | swiss-grid | dots | dot-grid | gradient | halftone | noise | paper-grain | aurora | mesh-glow | radial-spot | scanlines | paper | image | perspective-grid | bokeh-particles | spotlight-sweep | flash-strobe`,
    ],
  },
  {
    name: "Layouts",
    components: [
      "CenterStack",
      "Split",
      "BentoGrid",
      "PosterGrid",
      "CompareSplit",
      "Overlay",
      "Pin",
      "SafeZone",
      "DeviceFrame",
      "SketchAnnotate",
      "SelectionBox",
    ],
    notes: [
      `Overlay opts: { space?: "world" | "screen", anchor?: SemanticPoint, x?: number(0..100%) | string, y?: number(0..100%) | string, width?: number(0..100%) | string, height?: number(0..100%) | string, zIndex?: number }`,
    ],
  },
  {
    name: "Typography & Data",
    components: [
      "KineticText",
      "RichText",
      "DepthStack",
      "Badge",
      "Icon",
      "Ticker",
      "MetricCounter",
      "Chart",
      "CodeBlock",
    ],
    notes: [
      `KineticVariant: hero | title | headline | subtitle | subhead | body | caption | eyebrow | kicker | quote | mono | poster-slam | outline-stroke`,
      `ChartDatum: { label, value, color? }`,
    ],
  },
  {
    name: "Media & Motion Modules",
    components: [
      "MediaCutout",
      "VideoClip",
      "LogoRow",
      "CommandPill",
      "PromptBox",
      "Callout",
      "CursorClick",
      "CursorDrag",
      "NodeFlow",
      "TimelineUI",
      "VectorStage",
      "AudioWave",
      "ChatBubble",
    ],
    notes: [
      `SemanticPoint: ${VALID_SEMANTIC_POINTS.join(" | ")}`,
      `Sub-Targets (id:part): CommandPill (:copy) | PromptBox (:input, :submit, :chips) | SelectionBox (:box, :handle-tl, :handle-tr, :handle-bl, :handle-br) | NodeFlow (:node-0..) | BentoGrid (:card-0..)`,
      `LogoRowItem: { src?, name?, label?, rounded? }`,
      `NodeFlowItem: { id?, label, sublabel?, icon?, tone? }`,
      `TimelineTrackItem: { label, start?, end?, color?, keyframes? }`,
    ],
  },
];

export const kintaxLibrary: Library = createLibrary({
  root: "Video",
  components: [
    // Leaves
    CameraDef,
    BackdropDef,
    GlowOrbDef,
    KineticTextDef,
    BadgeDef,
    TickerDef,
    SubtitleTrackDef,
    MediaCutoutDef,
    VideoClipDef,
    MetricCounterDef,
    ChartDef,
    CodeBlockDef,
    CursorClickDef,
    CursorDragDef,
    NodeFlowDef,
    TimelineUIDef,
    VectorStageDef,
    AudioWaveDef,
    ChatBubbleDef,
    IconDef,
    LogoRowDef,
    CommandPillDef,
    RichTextDef,
    PromptBoxDef,
    DepthStackDef,
    CalloutDef,
    MediaBgDef,
    AudioCueDef,
    // Layouts & Wrappers
    SketchAnnotateDef,
    SelectionBoxDef,
    DeviceFrameDef,
    CenterStackDef,
    BentoGridDef,
    PosterGridDef,
    SplitDef,
    CompareSplitDef,
    OverlayDef,
    PinDef,
    SafeZoneDef,
    // Scene & Root
    SceneDef,
    VideoDef,
  ],
  componentGroups: COMPONENT_GROUPS,
});

// Sanity assertion that library matches all SUPPORTED_COMPONENTS
for (const name of SUPPORTED_COMPONENTS) {
  if (!kintaxLibrary.components[name]) {
    throw new Error(`kintaxLibrary missing component: ${name}`);
  }
}
