export * from "./types";
export { tokenize, parseOpenUI, type Token } from "./parser";
export { compileAst, compileOpenUI } from "./compiler";
export { getOpenUISystemPrompt, type OpenUIPromptOptions } from "./prompt";

/**
 * Verification Sample 1: Complete 9:16 multi-scene OpenUI Lang v2 script
 * with Camera, Backdrop, KineticText highlight, sfx cues, and MediaCutout.
 */
export const SAMPLE_COMPLETE_OUI = `root = Video(
  aspect="9:16",
  theme="editorial-light",
  fps=30,
  bgm="upbeat-editorial-pulse",
  scenes=[s1, s2]
)

s1 = Scene(
  duration=3.5s,
  transition="cut",
  sfx="whoosh-soft",
  children=[
    Camera(motion="push-in", intensity=0.4),
    Backdrop(variant="grid", vignette=true),
    GlowOrb(color="#FF5A36", size="lg", placement="top-right"),
    CenterStack(
      gap="md",
      children=[
        Badge("KINTAX V2", tone="accent", enter="spring-scale", sfx="pop-crisp"),
        KineticText(
          "Stop working hard on timelines",
          variant="hero",
          highlight="working hard",
          enter="spring-up",
          delay=0.3s
        ),
        MediaCutout(
          query="minimalist studio desk workspace",
          shape="rounded",
          frame="shadow",
          delay=0.6s,
          sfx="shutter-click"
        )
      ]
    )
  ]
)

s2 = Scene(
  duration=4s,
  transition="wipe-up",
  transitionDuration=500ms,
  sfx="riser-hit",
  children=[
    Backdrop(variant="paper"),
    Split(
      ratio="60-40",
      direction="auto",
      left=[
        MetricCounter(value=10, suffix="x", label="Faster Motion Shipping", delay=0.2s),
        Chart(type="bar", data=[25, 52, 84, 100], delay=0.4s)
      ],
      right=[
        SketchAnnotate(
          shape="circle",
          label="Pure Time f(t)",
          children=[Badge("DETERMINISTIC", tone="neutral")]
        )
      ]
    )
  ]
)`;

/**
 * Verification Sample 2: Broken syntax OpenUI Lang v2 script
 * Tests parser recovery, forbidden coordinate detection, and non-crashing compilation.
 */
export const SAMPLE_BROKEN_OUI = `root = Video(aspect="16:9", theme="midnight-saas", scenes=[s1, s2, missingScene])
broken === syntax line should recover
s1 = Scene(duration=3s, children=[
  KineticText("Valid First Scene", x=120, delay=200ms),
  UnknownWidget("ignored")
])
s2 = Scene(duration=-2s, transition="invalid-wipe", ???, children=[
  Badge("Recovered Second Scene")
])`;

/**
 * Verification Sample 3: Mid-stream partial OpenUI Lang v2 script
 * Simulates an LLM mid-generation inside s2's unclosed KineticText string/call.
 */
export const SAMPLE_STREAMING_PARTIAL_OUI = `root = Video(aspect="9:16", theme="poster-pop", scenes=[s1, s2])

s1 = Scene(
  duration=3s,
  sfx="whoosh-in",
  children=[
    Backdrop(variant="halftone"),
    CenterStack([
      Badge("LIVE STREAM"),
      KineticText("Scene One Ready", delay=0.2s)
    ])
  ]
)

s2 = Scene(
  duration=3.5s,
  transition="morph-blur",
  children=[
    KineticText("Still typing this headl`;
