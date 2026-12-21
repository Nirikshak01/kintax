import type { AspectRatio, ThemeName } from "../lang/types";

export interface PresetDefinition {
  id: string;
  name: string;
  theme: ThemeName;
  defaultAspect: AspectRatio;
  description: string;
  source: string;
}

export const PRESET_ASSET_MAP: Record<string, string> = {
  "minimalist ceramic studio travertine desk":
    "/src/assets/images/editorial_cutout_studio_1797432696738.jpg",
  "minimalist industrial audio controller hardware":
    "/src/assets/images/koto_hardware_device_1797432696458.jpg",
  "brushed titanium mechanical dial acoustic grille":
    "/src/assets/images/koto_poster_detail_1797432696352.jpg",
};

export const PRESETS: PresetDefinition[] = [
  {
    id: "editorial-cutout",
    name: "Editorial Cutout",
    theme: "editorial-light",
    defaultAspect: "9:16",
    description:
      "Pinterest-grade editorial reel with kinetic serif typography, Rough.js hand-drawn accents, polaroid cutout, and karaoke captions.",
    source: `root = Video("9:16", "editorial-light", [s1, s2, s3], {
  fps: 30,
  title: "Editorial Cutout",
  bgm: "warm-analog-pulse",
  subtitles: subs
})

subs = SubtitleTrack([
  { text: "Stop building motion timelines by hand.", start: 0.2, end: 3.1, highlight: "by hand" },
  { text: "Write semantic scenes once and reflow everywhere.", start: 3.3, end: 6.4, highlight: "reflow" },
  { text: "Pure time functions at sixty frames per second.", start: 6.6, end: 9.6, highlight: "Pure time" }
], "karaoke", { position: "bottom" })

s1 = Scene(3.5, [
  Camera("push-in", 0.45),
  Backdrop("paper-grain", { vignette: false }),
  CenterStack([
    issueBadge,
    SketchAnnotate("underline", [heroTitle], { color: "#D97757", delay: 0.35 }),
    heroSubtitle
  ], { gap: "md" })
], { transition: "cut", sfx: "paper-whoosh" })

issueBadge = Badge("ISSUE 04 · MOTION SYSTEMS", "neutral", { enter: "spring-scale", delay: 0.05 })
heroTitle = KineticText("Craft motion that feels human.", "hero", {
  highlight: "feels human",
  highlightStyle: "marker",
  enter: "mask-rise",
  delay: 0.15
})
heroSubtitle = KineticText(
  "Zero keyframe math. Auto-responsive from widescreen to vertical.",
  "subtitle",
  { enter: "fade-blur", delay: 0.45 }
)

s2 = Scene(3.8, [
  Camera("ken-burns", 0.35),
  Backdrop("swiss-grid", { vignette: false }),
  Split(
    [studioPolaroid],
    [
      CenterStack([
        cqBadge,
        splitTitle,
        SketchAnnotate("circle", [detMetric], { label: "Auto-reflow", delay: 0.55 })
      ], { gap: "sm", align: "start" })
    ],
    { ratio: "50-50", direction: "auto", gap: "md" }
  )
], { transition: "wipe-up", transitionDuration: 0.42, sfx: "shutter-soft" })

studioPolaroid = MediaCutout("minimalist ceramic studio travertine desk", "polaroid", {
  src: "/src/assets/images/editorial_cutout_studio_1797432696738.jpg",
  alt: "Studio ceramic vessel and linen notebook",
  caption: "Tactile Still Life · 35mm",
  tilt: -2.5,
  kenBurns: true,
  enter: "pop-tilt",
  delay: 0.15,
  sfx: "polaroid-snap"
})
cqBadge = Badge("CONTAINER QUERIES", "accent", { enter: "spring-scale", delay: 0.2 })
splitTitle = KineticText("One script. Every aspect ratio.", "title", {
  align: "left",
  enter: "spring-up",
  delay: 0.3
})
detMetric = MetricCounter(100, "Deterministic f(t)", { from: 0, suffix: "%", delay: 0.4 })

s3 = Scene(3.4, [
  Backdrop("paper-grain"),
  CenterStack([
    outroTitle,
    SketchAnnotate("squiggle", [outroSub], { delay: 0.35 }),
    outroTicker
  ], { gap: "md" })
], { transition: "morph-blur", transitionDuration: 0.42, sfx: "chime-warm" })

outroTitle = KineticText("Kintax v2", "hero", { enter: "spring-scale", delay: 0.1 })
outroSub = KineticText("Editorial motion at code speed.", "subtitle", { delay: 0.25 })
outroTicker = Ticker(["16:9 CINEMA", "9:16 REELS", "1:1 SQUARE", "PURE SVG"], "minimal", {
  speed: 1.1,
  delay: 0.4
})`,
  },
  {
    id: "midnight-saas-launch",
    name: "Midnight SaaS Launch",
    theme: "midnight-saas",
    defaultAspect: "16:9",
    description:
      "Dark high-contrast SaaS launch reel with glowing revenue metrics, animated cubic-Bezier area chart, BentoGrid KPIs, and CSS 3D terminal.",
    source: `root = Video("16:9", "midnight-saas", [s1, s2, s3], {
  fps: 30,
  title: "Midnight SaaS Launch",
  bgm: "deep-synth-pulse",
  subtitles: subs
})

subs = SubtitleTrack([
  { text: "Meet deterministic telemetry for modern teams.", start: 0.3, end: 3.2, highlight: "deterministic" },
  { text: "Track revenue velocity with zero frame drops.", start: 3.5, end: 6.7, highlight: "revenue velocity" },
  { text: "Deploy your render pipeline in one command.", start: 7.0, end: 9.8, highlight: "one command" }
], "pill", { position: "bottom" })

s1 = Scene(3.6, [
  Camera("push-in", 0.35, { rackBlurFrom: 5, rackBlurTo: 0 }),
  Backdrop("mesh-glow", { patternOpacity: 0.4 }),
  GlowOrb("#22D3EE", "center", { secondaryColor: "#10B981", size: "lg", intensity: 0.55 }),
  CenterStack([releaseBadge, saasHero, mrrMetric], { gap: "md" })
], { transition: "cut", sfx: "sub-drop" })

releaseBadge = Badge("RELEASE 2.4 · LIVE ENGINE", "accent", {
  pulse: true,
  enter: "spring-scale",
  delay: 0.05
})
saasHero = KineticText("Ship revenue intelligence at 60fps.", "hero", {
  highlight: "60fps",
  highlightStyle: "glow",
  enter: "fade-blur",
  delay: 0.15
})
mrrMetric = MetricCounter(15240, "Monthly Recurring Revenue", {
  from: 0,
  prefix: "$",
  trend: "+142% MRR",
  trendTone: "up",
  delay: 0.35,
  duration: 1.2,
  sfx: "counter-tick"
})

s2 = Scene(4.0, [
  Backdrop("swiss-grid", { vignette: true }),
  GlowOrb("#10B981", "top-right", { size: "md", intensity: 0.35 }),
  BentoGrid([velocityChart, slaChart], 2, { gap: "md", stagger: 0.18 })
], { transition: "zoom-punch", transitionDuration: 0.42, sfx: "whoosh-tech" })

velocityChart = Chart("area", [
  { label: "Q1", value: 28 },
  { label: "Q2", value: 54 },
  { label: "Q3", value: 89 },
  { label: "Q4", value: 142 }
], { title: "Revenue Velocity (Q1 - Q4)", duration: 1.2 })
slaChart = Chart("ring", [{ label: "Reliability", value: 99 }], {
  title: "SLA Uptime",
  duration: 1.1
})

s3 = Scene(3.6, [
  Backdrop("radial-spot"),
  Split(
    [CenterStack([cliBadge, cliTitle], { gap: "sm", align: "start" })],
    [launchBrowser],
    { ratio: "30-70", direction: "auto", gap: "md" }
  )
], { transition: "iris", transitionDuration: 0.42, sfx: "click-confirm" })

cliBadge = Badge("ZERO CONFIG CLI", "success", { delay: 0.1 })
cliTitle = KineticText("One script. Pixel-exact MP4.", "title", {
  align: "left",
  enter: "spring-up",
  delay: 0.2
})
launchBrowser = DeviceFrame("browser", [renderCode], {
  title: "kintax.studio/launch",
  theme: "dark",
  delay: 0.25
})
renderCode = CodeBlock(
  "const timeline = compileOpenUI(script);\nawait renderHeadless(timeline, { fps: 60 });",
  "ts",
  { filename: "render.ts", highlightLines: [2], typing: true, duration: 1.4 }
)`,
  },
  {
    id: "koto-01-spec",
    name: "KOTO-01 Spec Sheet",
    theme: "nothing-mono",
    defaultAspect: "1:1",
    description:
      "Swiss/Nothing dot-matrix hardware spec reel with dual-track Ticker ribbons, PosterGrid hardware macro shots, and scramble typography.",
    source: `root = Video("1:1", "nothing-mono", [s1, s2, s3], {
  fps: 30,
  title: "KOTO-01 Spec Sheet",
  bgm: "modular-clock-120"
})

s1 = Scene(3.5, [
  Camera("pull-out", 0.4),
  Backdrop("dot-grid"),
  CenterStack([specRibbon, kotoHero, kotoEyebrow, batchBadge], { gap: "md" })
], { transition: "cut", sfx: "relay-click" })

specRibbon = Ticker(["KOTO-01", "ANODIZED 6061", "96KHZ DAC", "SIGNAL RED"], "ribbon", {
  speed: 1.3
})
kotoHero = KineticText("KOTO-01", "hero", {
  enter: "scramble",
  duration: 1.0,
  delay: 0.15
})
kotoEyebrow = KineticText("PRECISION TACTILE AUDIO INTERFACE", "eyebrow", {
  enter: "fade-blur",
  delay: 0.35
})
batchBadge = Badge("BATCH 01 · SERIALIZED", "outline", { pulse: true, delay: 0.5 })

s2 = Scene(3.8, [
  Backdrop("dot-grid"),
  PosterGrid([chassisPhoto, encoderPhoto], 2, { gap: "md", tilt: 2, stagger: 0.18 })
], { transition: "iris", transitionDuration: 0.42, sfx: "servo-whir" })

chassisPhoto = MediaCutout("minimalist industrial audio controller hardware", "card", {
  src: "/src/assets/images/koto_hardware_device_1797432696458.jpg",
  alt: "KOTO-01 top-down studio chassis",
  frame: "border",
  kenBurns: true,
  sfx: "tap-crisp"
})
encoderPhoto = MediaCutout("brushed titanium mechanical dial acoustic grille", "card", {
  src: "/src/assets/images/koto_poster_detail_1797432696352.jpg",
  alt: "Brushed titanium rotary encoder detail",
  frame: "border",
  kenBurns: true,
  sfx: "tap-crisp"
})

s3 = Scene(3.5, [
  Backdrop("scanlines"),
  CenterStack([
    Split([dacMetric], [latencyMetric], { ratio: "50-50", direction: "auto", gap: "md" }),
    SketchAnnotate("box", [kotoOutro], { color: "#FF3B30", delay: 0.45 }),
    footerTicker
  ], { gap: "md" })
], { transition: "wipe-up", transitionDuration: 0.42, sfx: "bell-mono" })

dacMetric = MetricCounter(96, "24-Bit Studio DAC", { from: 0, suffix: "kHz", delay: 0.15 })
latencyMetric = MetricCounter(0.4, "Roundtrip Latency", { from: 0, decimals: 1, suffix: "ms", delay: 0.25 })
kotoOutro = KineticText("Engineered in pure aluminum.", "title", {
  enter: "mask-rise",
  delay: 0.25
})
footerTicker = Ticker(["SHIPPING Q2", "LIMITED RUN", "KOTO LABS"], "bar", {
  direction: "right",
  speed: 1.0,
  delay: 0.4
})`,
  },
  {
    id: "katana-kinetic-hype",
    name: "Katana Kinetic Hype",
    theme: "katana-crimson",
    defaultAspect: "16:9",
    description:
      "High-velocity brutalist crimson reel with whip directional blur cuts, flash-slam impact shakes, perspective grids, NodeFlow, TimelineUI, and VectorStage.",
    source: `root = Video("16:9", "katana-crimson", [s1, s2, s3, s4, s5, s6], {
  fps: 60,
  title: "Katana Kinetic Hype",
  bgm: "hyper-katana-drive",
  postFx: { bloom: 0.45, grain: 0.14, vignette: 0.4, letterbox: true }
})

s1 = Scene(1.1, [
  Camera("whip-zoom", 0.75, { shakeAt: 0.18, shakeIntensity: 0.6, shakeDuration: 0.28 }),
  Backdrop("perspective-grid"),
  CenterStack([engineBadge, katanaTitle], { gap: "sm" })
], { transition: "cut", sfx: "sub-drop" })

engineBadge = Badge("KINTAX V2.5 · KINETIC ENGINE", "accent", { pulse: true, delay: 0.04 })
katanaTitle = KineticText("KATANA VELOCITY", "poster-slam", {
  enter: "stretch-x",
  viewfinder: true,
  bloom: true,
  delay: 0.08
})

s2 = Scene(1.8, [
  Camera("push-in", 0.5, { shakeAt: 0.12, shakeIntensity: 0.55, shakeDuration: 0.22 }),
  Backdrop("bokeh-particles"),
  CenterStack([directorChat], { gap: "md" })
], { transition: "flash-slam", transitionDuration: 0.26, flashColor: "#FF2A3B", sfx: "riser-hit" })

directorChat = ChatBubble("One prompt.", "Directing 6 scenes at 60fps.", {
  sender: "Director",
  assistant: "Kintax v2.5",
  typing: true,
  theme: "dark",
  delay: 0.08
})

s3 = Scene(2.0, [
  Backdrop("spotlight-sweep"),
  CenterStack([zeroHeading, pipelineFlow], { gap: "md" })
], { transition: "whip-left", transitionDuration: 0.26, sfx: "whoosh-tech" })

zeroHeading = KineticText("ZERO KEYFRAMES", "outline-stroke", {
  enter: "slam-blur",
  bloom: true,
  delay: 0.05
})
pipelineFlow = NodeFlow([
  { label: "Agent", sublabel: "Prompt", icon: "spark" },
  { label: "MCP", sublabel: "Validate", icon: "zap" },
  { label: "OpenUI", sublabel: ".oui AST", icon: "code" },
  { label: "FFmpeg", sublabel: "1080p MP4", icon: "layers" }
], { beamStyle: "pulse", delay: 0.15 })

s4 = Scene(2.1, [
  Backdrop("perspective-grid"),
  CenterStack([masterBus], { gap: "md" }),
  lockCursor
], { transition: "whip-up", transitionDuration: 0.26, sfx: "click-confirm" })

masterBus = TimelineUI([
  { label: "Camera Shake", start: 0.05, end: 0.85, keyframes: [0.15, 0.45, 0.78] },
  { label: "Whip Motion", start: 0.2, end: 0.95, keyframes: [0.25, 0.65] }
], "KATANA MASTER BUS", { playheadSpeed: 1.4, delay: 0.08 })
lockCursor = CursorClick("masterBus", 1.5, "Lock Beat", {
  from: "bottom-right",
  style: "crosshair",
  sfx: "pop-crisp"
})

s5 = Scene(1.9, [
  Backdrop("bokeh-particles"),
  BentoGrid([bezierStage, starburstStage], 2, { gap: "md", stagger: 0.1 })
], { transition: "shutter-slice", transitionDuration: 0.28, sfx: "servo-whir" })

bezierStage = VectorStage("bezier-editor", "EASING CURVE", { speed: 1.4, enter: "flip-3d" })
starburstStage = VectorStage("starburst", "IMPACT CORE", { speed: 1.3, enter: "spring-scale" })

s6 = Scene(1.4, [
  Camera("pull-out", 0.6, { shakeAt: 0.12, shakeIntensity: 0.6, shakeDuration: 0.25 }),
  Backdrop("flash-strobe"),
  CenterStack([shipTitle, finalRibbon], { gap: "sm" })
], { transition: "flash-slam", transitionDuration: 0.26, flashColor: "#FF2A3B", sfx: "bass-drop" })

shipTitle = KineticText("SHIP FASTER", "poster-slam", {
  enter: "slam-blur",
  viewfinder: true,
  bloom: true,
  delay: 0.05
})
finalRibbon = Ticker(["60FPS", "DETERMINISTIC", "ZERO DISK", "OPENUI V2.5"], "ribbon", {
  speed: 1.5,
  delay: 0.15
})`,
  },
  {
    id: "ai-product-keynote",
    name: "AI Product Keynote",
    theme: "apple-keynote",
    defaultAspect: "16:9",
    description:
      "Precision titanium Apple Keynote showcase with CompareSplit reveal, CSS 3D wireframe-cube, oscilloscope AudioWave, DeviceFrame, and rack-focus optics.",
    source: `root = Video("16:9", "apple-keynote", [s1, s2, s3, s4, s5], {
  fps: 30,
  title: "AI Product Keynote",
  bgm: "titanium-keynote-pad",
  postFx: { bloom: 0.25, vignette: 0.25, grain: 0.02 }
})

s1 = Scene(2.8, [
  Camera("push-in", 0.35, { rackBlurFrom: 6, rackBlurTo: 0 }),
  Backdrop("radial-spot"),
  GlowOrb("#0A84FF", "center", { secondaryColor: "#BF5AF2", size: "lg", intensity: 0.45 }),
  CenterStack([keynoteBadge, keynoteHero, keynoteSub], { gap: "md" })
], { transition: "cut", sfx: "chime-warm" })

keynoteBadge = Badge("KEYNOTE · PRO ENGINE", "accent", { delay: 0.05 })
keynoteHero = KineticText("Intelligence in every frame.", "hero", {
  highlight: "every frame",
  highlightStyle: "glow",
  enter: "mask-rise",
  delay: 0.15
})
keynoteSub = KineticText(
  "Pure titanium precision powered by deterministic f(t).",
  "subtitle",
  { enter: "fade-blur", delay: 0.4 }
)

s2 = Scene(3.2, [
  Camera("static", 0.5, { rackBlurFrom: 4, rackBlurTo: 0 }),
  Backdrop("mesh-glow", { patternOpacity: 0.3 }),
  CenterStack([compareBadge, workflowCompare], { gap: "sm" })
], { transition: "split-curtain", transitionDuration: 0.45, sfx: "whoosh-soft" })

compareBadge = Badge("WORKFLOW COMPARISON", "neutral", { delay: 0.05 })
workflowCompare = CompareSplit(
  [legacyMetric],
  [openuiMetric],
  { leftLabel: "Manual Keyframes", rightLabel: "OpenUI Lang", sweepFrom: 0.22, sweepTo: 0.82 }
)
legacyMetric = MetricCounter(420, "Fragile Timing Math", { from: 0, suffix: " lines" })
openuiMetric = MetricCounter(18, "Semantic Motion Script", { from: 0, suffix: " lines" })

s3 = Scene(3.0, [
  Camera("ken-burns", 0.3, { rackBlurFrom: 3, rackBlurTo: 0 }),
  Backdrop("bokeh-particles", { patternOpacity: 0.35 }),
  Split(
    [cubeStage],
    [CenterStack([webglBadge, scaleHeading, syncWave], { gap: "sm", align: "start" })],
    { ratio: "50-50", direction: "auto", gap: "md" }
  )
], { transition: "morph-blur", transitionDuration: 0.45, sfx: "whoosh-tech" })

cubeStage = VectorStage("wireframe-cube", "CSS 3D GEOMETRY", {
  speed: 1.1,
  enter: "spring-scale",
  delay: 0.1
})
webglBadge = Badge("ZERO WEBGL", "accent", { delay: 0.15 })
scaleHeading = KineticText("Hardware-crisp at any scale.", "title", {
  align: "left",
  enter: "spring-up",
  delay: 0.25
})
syncWave = AudioWave("oscilloscope", "ACOUSTIC SYNC ENGINE", {
  bars: 24,
  intensity: 0.8,
  delay: 0.35
})

s4 = Scene(3.2, [
  Camera("push-in", 0.25, { rackBlurFrom: 4, rackBlurTo: 0 }),
  Backdrop("swiss-grid", { patternOpacity: 0.22 }),
  keynoteBrowser,
  exportCursor
], { transition: "iris", transitionDuration: 0.45, sfx: "click-confirm" })

keynoteBrowser = DeviceFrame("browser", [keynoteCode], {
  title: "kintax.studio/render",
  theme: "dark",
  delay: 0.12
})
keynoteCode = CodeBlock(
  'root = Video("16:9", "apple-keynote", [s1])\ns1 = Scene(3, [...], { transition: "split-curtain" })',
  "ts",
  { filename: "keynote.oui", highlightLines: [1, 2], typing: true, duration: 1.4 }
)
exportCursor = CursorClick("keynoteBrowser", 1.5, "Export 60fps", {
  from: "bottom-right",
  style: "pointer",
  sfx: "pop-crisp"
})

s5 = Scene(2.6, [
  Backdrop("radial-spot"),
  CenterStack([outroHero, outroWave], { gap: "md" })
], { transition: "fade", transitionDuration: 0.4, sfx: "chime-warm" })

outroHero = KineticText("Kintax v2.5", "hero", { enter: "spring-scale", delay: 0.1 })
outroWave = AudioWave("radial", "READY FOR PRODUCTION", {
  bars: 28,
  intensity: 0.75,
  delay: 0.25
})`,
  },
  {
    id: "agent-live-workflow",
    name: "Live Agent Workflow",
    theme: "cyber-terminal",
    defaultAspect: "16:9",
    description:
      "Dark cyber-terminal workflow showcasing ChatBubble prompt-to-reply, CompareSplit code comparison, 5-stage NodeFlow pipeline, and interactive terminal install Copy click.",
    source: `root = Video("16:9", "cyber-terminal", [s1, s2, s3, s4], {
  fps: 30,
  title: "Live Agent Workflow",
  bgm: "deep-synth-pulse",
  postFx: { bloom: 0.22, vignette: 0.25, grain: 0.03 }
})

s1 = Scene(3.1, [
  Camera("push-in", 0.3),
  Backdrop("dot-grid"),
  GlowOrb("#10FF88", "center", { size: "lg", intensity: 0.32 }),
  CenterStack([s1Badge, agentChat], { gap: "md" })
], { transition: "cut", sfx: "sub-drop" })

s1Badge = Badge("AGENT WORKFLOW · @openuidev/lang-core", "accent", { enter: "spring-scale", delay: 0.05 })
agentChat = ChatBubble("Ship a dark 12s launch reel.", "Compiling 4 deterministic scenes.", {
  sender: "Developer",
  assistant: "Kintax Agent",
  typing: true,
  theme: "dark",
  delay: 0.1
})

s2 = Scene(3.4, [
  Backdrop("swiss-grid", { vignette: true }),
  CenterStack([cmpBadge, codeCompare, linesMetric], { gap: "sm" })
], { transition: "wipe-up", transitionDuration: 0.4, sfx: "whoosh-tech" })

cmpBadge = Badge("KEYFRAMES VS OPENUI LANG", "neutral", { enter: "spring-scale", delay: 0.05 })
codeCompare = CompareSplit([keyframeCode], [openuiCode], {
  leftLabel: "Keyframes",
  rightLabel: "OpenUI Lang",
  sweepFrom: 0.2,
  sweepTo: 0.78,
  delay: 0.12
})
keyframeCode = CodeBlock("@keyframes rise {\\n  0% { opacity: 0; }\\n  100% { opacity: 1; }\\n}", "css", { filename: "motion.css", typing: false })
openuiCode = CodeBlock("s1 = Scene(3.1, [\\n  ChatBubble(...)\\n])", "ts", { filename: "reel.oui", typing: false })
linesMetric = MetricCounter(64, "Lines for This 4-Scene Video", { from: 0, suffix: " lines", delay: 0.25 })

s3 = Scene(3.2, [
  Backdrop("perspective-grid"),
  CenterStack([pipeBadge, renderPipe], { gap: "md" })
], { transition: "morph-blur", transitionDuration: 0.4, sfx: "servo-whir" })

pipeBadge = Badge("ZERO-DISK RENDER PIPELINE", "accent", { enter: "spring-scale", delay: 0.05 })
renderPipe = NodeFlow([
  { label: "OpenUI Lang", sublabel: ".oui AST", icon: "code" },
  { label: "Kintax", sublabel: "f(t) Stage", icon: "spark" },
  { label: "Chromium", sublabel: "CDP Seek", icon: "zap" },
  { label: "FFmpeg", sublabel: "image2pipe", icon: "layers" },
  { label: "MP4", sublabel: "1080p", icon: "layers" }
], { beamStyle: "pulse", delay: 0.12 })

s4 = Scene(3.5, [
  Backdrop("scanlines"),
  CenterStack([installTerm], { gap: "md" }),
  copyCursor
], { transition: "iris", transitionDuration: 0.4, sfx: "click-confirm" })

installTerm = DeviceFrame("terminal", [installCode, copyBtn], { title: "zsh — install", theme: "dark", delay: 0.1 })
installCode = CodeBlock("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", "bash", { typing: false, showLineNumbers: false })
copyBtn = Badge("Copy", "accent", { enter: "spring-scale", delay: 0.2 })
copyCursor = CursorClick("copyBtn", 1.5, "Copied!", { from: "bottom-right", style: "pointer", sfx: "pop-crisp" })`,
  },
  {
    id: "v3-showcase",
    name: "Kintax v3.0 Showcase",
    theme: "linear-obsidian",
    defaultAspect: "16:9",
    description:
      "Flagship v3.0 showcase with RichText + SelectionBox, PromptBox + Callout + Camera(follow), VectorStage outside-bottom + Pin + LogoRow + AudioCue, and DepthStack + CommandPill Copy click.",
    source: `root = Video("16:9", "linear-obsidian", [s1, s2, s3, s4], {
  fps: 30,
  title: "Kintax v3.0 Showcase",
  bgm: "titanium-keynote-pad",
  bgmVolume: 0.28,
  postFx: { bloom: 0.22, vignette: 0.25, grain: 0.02 }
})

s1 = Scene(3.8, [
  Camera("push-in", 0.3),
  Backdrop("mesh-glow", { patternOpacity: 0.35 }),
  GlowOrb("#5E6AD2", "center", { size: "lg", intensity: 0.35 }),
  CenterStack([s1Badge, heroSelection, subRich], { gap: "md" })
], { transition: "cut", effects: ["laser-sweep"], sfx: "sub-drop" })

s1Badge = Badge("KINTAX V3.0 · ZERO-HACK ENGINE", "accent", { enter: "spring-scale", delay: 0.05 })
heroSelection = SelectionBox([heroRich], {
  label: "f(t) Engine",
  color: "#5E6AD2",
  showDimensions: true,
  delay: 0.18
})
heroRich = RichText("**Direct** *cinematic* motion.", {
  size: "xl",
  align: "center",
  delay: 0.08
})
subRich = RichText("Write {{positional}} OpenUI Lang once — reflow **16:9** & *9:16*.", {
  size: "md",
  align: "center",
  delay: 0.35
})

s2 = Scene(4.0, [
  Camera("push-in", 0.25, {
    follow: "promptBox",
    followZoom: 1.06,
    followFrom: 1.1,
    followDuration: 1.0,
    followEasing: "ease-in-out"
  }),
  Backdrop("swiss-grid", { vignette: true }),
  CenterStack([s2Badge, promptBox], { gap: "md" }),
  featureCallout
], { transition: "wipe-up", transitionDuration: 0.35, sfx: "whoosh-tech" })

s2Badge = Badge("PROMPT -> ASSET:// + VOICEOVER", "neutral", { enter: "spring-scale", delay: 0.05 })
promptBox = PromptBox("Create a 15s product launch reel with voiceover and Monid logos", {
  submitAt: 2.2,
  chips: ["Monid", "Edge-TTS", "Auto-Reflow"],
  buttonLabel: "Direct",
  theme: "dark",
  delay: 0.1
})
featureCallout = Callout("promptBox", "Live Monid + TTS", {
  edge: "bottom-right",
  dx: -320,
  dy: 52,
  delay: 0.45
})

s3 = Scene(3.8, [
  Backdrop("dot-grid"),
  Split(
    [stageVector],
    [CenterStack([s3Badge, sparkIcon, toolLogos], { gap: "sm", align: "start" })],
    { ratio: "50-50", direction: "auto", gap: "md" }
  ),
  pinBadge,
  cuePop1,
  cuePop2
], { transition: "morph-blur", transitionDuration: 0.35, sfx: "shutter-soft" })

stageVector = VectorStage("orbit-rings", "ZERO-HACK STAGE", {
  labelPosition: "outside-bottom",
  labelGap: 10,
  speed: 1.2,
  delay: 0.1
})
pinBadge = Pin("stageVector", "top", [pinnedTag], { gap: 8, align: "center", delay: 0.35 })
pinnedTag = Badge("PINNED", "accent", { enter: "spring-scale" })
s3Badge = Badge("40 MODULES · 14 THEMES", "neutral", { enter: "spring-scale", delay: 0.08 })
sparkIcon = Icon("sparkles", {
  shape: "circle",
  bg: "#5E6AD2",
  color: "#FFFFFF",
  size: 26,
  anim: "pulse",
  delay: 0.18
})
toolLogos = LogoRow([
  { name: "code", label: "OpenUI" },
  { name: "sparkles", label: "Monid" },
  { name: "mic", label: "Edge-TTS" },
  { name: "layers", label: "FFmpeg" }
], { style: "pill", size: 20, stagger: 0.08, delay: 0.25 })
cuePop1 = AudioCue(0.35, "pop-crisp", { volume: 0.85 })
cuePop2 = AudioCue(0.95, "pop-crisp", { volume: 0.85 })

s4 = Scene(4.0, [
  Backdrop("radial-spot"),
  CenterStack([depthTitle, installPill], { gap: "lg" }),
  copyPointer
], { transition: "iris", transitionDuration: 0.35, sfx: "click-confirm" })

depthTitle = DepthStack(["ZERO HACKS", "ONE SCRIPT", "KINTAX V3"], {
  copies: 4,
  depth: 0.38,
  speed: 0.9,
  accentLast: true,
  delay: 0.08
})
installPill = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", {
  copyLabel: "Copy",
  copiedLabel: "Copied!",
  prefix: "$",
  theme: "dark",
  delay: 0.25
})
copyPointer = CursorClick("installPill:copy", 1.8, "Copied!", {
  from: "bottom-right",
  style: "pointer",
  sfx: "pop-crisp"
})`,
  },
  {
    id: "v34-motion-reel",
    name: "v3.4 Motion Reel",
    theme: "linear-obsidian",
    defaultAspect: "16:9",
    description:
      "Flagship v3.4.0 motion showcase featuring whip-zoom camera shake, stretch-x slam, frosted glass surfaces, live SelectionBox drag-resize with chrome fade, parallel named cursors, idle motion, exitAt, effectRamp, and all 4 new Pro effects.",
    source: `root = Video("16:9", "linear-obsidian", [s1, s2, s3, s4], {
  fps: 60,
  title: "v3.4 Motion Reel",
  bgm: "hyper-katana-drive",
  bgmVolume: 0.3,
  postFx: { bloom: 0.28, vignette: 0.28, grain: 0.04, effects: ["vignette-pulse"], effectRamp: "in" }
})

s1 = Scene(3.4, [
  Camera("whip-zoom", 0.6, { shakeAt: 0.18, shakeIntensity: 0.55, shakeDuration: 0.24 }),
  Backdrop("mesh-glow", { patternOpacity: 0.4 }),
  GlowOrb("#5E6AD2", "center", { secondaryColor: "#22D3EE", size: "lg", intensity: 0.48 }),
  CenterStack([reelBadge, reelHero, reelSub], { gap: "md" })
], { transition: "cut", effects: ["light-leak"], effectRamp: "in", sfx: "sub-drop" })

reelBadge = Badge("KINTAX v3.4.0 · MOTION REEL", "accent", { enter: "spring-scale", idle: "pulse", exitAt: 2.75, exit: "blur-out", delay: 0.04 })
reelHero = KineticText("PURE MOTION", "poster-slam", { enter: "stretch-x", idle: "breathe", bloom: true, viewfinder: true, delay: 0.08 })
reelSub = KineticText("Glass surfaces, live resize, and deterministic ramps.", "subtitle", { enter: "fade-blur", exitAt: 2.7, exit: "slide-down", delay: 0.32 })

s2 = Scene(4.2, [
  Camera("push-in", 0.32),
  Backdrop("swiss-grid", { vignette: true }),
  CenterStack([canvasBox, resizeNote], { gap: "md" }),
  mayaDrag,
  alexApprove
], { transition: "whip-left", transitionDuration: 0.32, effects: ["chromatic-aberration"], effectRamp: "out", sfx: "whoosh-tech" })

canvasBox = SelectionBox([canvasCard], {
  label: "Hero Surface",
  color: "#5E6AD2",
  showDimensions: true,
  resize: { from: 0.78, to: 1.0, startAt: 1.2, duration: 0.85 },
  hideChromeAt: 2.65,
  delay: 0.1
})
canvasCard = PromptBox("Direct a 60fps launch reel with glass cards and ramps", {
  surface: "glass",
  idle: "float",
  chips: ["v3.4", "Glass", "Ramps"],
  buttonLabel: "Render",
  submitAt: 2.45,
  theme: "dark",
  delay: 0.05
})
resizeNote = Badge("Live Resize + Auto-Fade", "neutral", { enter: "spring-scale", delay: 0.25 })
mayaDrag = CursorDrag("canvasBox:handle-br", {
  startAt: 1.15,
  duration: 0.9,
  dx: 120,
  dy: 64,
  name: "Maya",
  color: "#22D3EE"
})
alexApprove = CursorClick("resizeNote", 2.9, "Approved", {
  from: "bottom-left",
  name: "Alex",
  color: "#D97757",
  sfx: "pop-crisp"
})

s3 = Scene(3.6, [
  Camera("ken-burns", 0.3),
  Backdrop("perspective-grid"),
  BentoGrid([metricFps, metricFx], 2, { gap: "md", stagger: 0.14, surface: "glass" })
], { transition: "morph-blur", transitionDuration: 0.35, effects: ["crt-scanlines"], effectRamp: "in", sfx: "servo-whir" })

metricFps = MetricCounter(60, "Locked Frame Rate", { from: 0, suffix: " fps", idle: "breathe", delay: 0.1 })
metricFx = MetricCounter(11, "Pro Scene Effects", { from: 0, suffix: " FX", idle: "float", delay: 0.24 })

s4 = Scene(3.4, [
  Backdrop("radial-spot"),
  GlowOrb("#10B981", "center", { size: "md", intensity: 0.35 }),
  CenterStack([outroBadge, cmdPill], { gap: "lg" }),
  samCopy
], { transition: "iris", transitionDuration: 0.35, effects: ["light-leak"], effectRamp: "out", sfx: "click-confirm" })

outroBadge = Badge("SHIP IN ONE COMMAND", "success", { enter: "spring-scale", idle: "pulse", delay: 0.05 })
cmdPill = CommandPill("kintax render v34-motion-reel.oui -o reel.mp4", {
  surface: "glass",
  copyLabel: "Copy",
  copiedLabel: "Copied!",
  copyAt: 1.85,
  prefix: "$",
  theme: "dark",
  delay: 0.12
})
samCopy = CursorClick("cmdPill:copy", 1.85, "Copied!", {
  from: "bottom-right",
  name: "Sam",
  color: "#10B981",
  sfx: "pop-crisp"
})`,
  },
  {
    id: "v342-director-cut",
    name: "v3.4.2 Director Cut",
    theme: "retro-synth",
    defaultAspect: "16:9",
    description:
      "New v3.4.2 Director Core reel combining closed-loop Split/NodeFlow, SelectionBox drag-resize with named cursors, frosted glass KPI cards, verified manifest SFX/BGM, 5 distinct transitions, and long-URL CommandPill single-line fit.",
    source: `root = Video("16:9", "retro-synth", [s1, s2, s3, s4, s5], {
  fps: 60,
  title: "v3.4.2 Director Cut",
  bgm: "neon_laser_horizon",
  bgmVolume: 0.28,
  postFx: { bloom: 0.24, vignette: 0.26, grain: 0.03, effects: ["vignette-pulse"], effectRamp: "in" }
})

s1 = Scene(2.8, [
  Camera("whip-zoom", 0.55, { shakeAt: 0.16, shakeIntensity: 0.5, shakeDuration: 0.22 }),
  Backdrop("perspective-grid", { patternOpacity: 0.48 }),
  GlowOrb("#F43F5E", "center", { secondaryColor: "#22D3EE", size: "lg", intensity: 0.45 }),
  CenterStack([dirBadge, dirHero, dirSub], { gap: "md" })
], { transition: "cut", effects: ["light-leak"], effectRamp: "in", sfx: "impact_hit_punch" })

dirBadge = Badge("KINTAX v3.4.2 · DIRECTOR CUT", "accent", { enter: "spring-scale", idle: "pulse", exitAt: 2.25, exit: "blur-out", delay: 0.05 })
dirHero = KineticText("DIRECT. VERIFY. SHIP.", "poster-slam", { enter: "stretch-x", bloom: true, viewfinder: true, delay: 0.08 })
dirSub = KineticText("Every frame locked to pure math.", "subtitle", { enter: "fade-blur", exitAt: 2.2, exit: "slide-down", delay: 0.28 })

s2 = Scene(3.4, [
  Backdrop("swiss-grid", { vignette: true }),
  Split(
    [CenterStack([loopBadge, loopCode], { gap: "sm", align: "start" })],
    [pipeFlow],
    { ratio: "50-50", direction: "auto", gap: "md" }
  ),
  pipeCallout
], { transition: "diagonal-slash", transitionDuration: 0.34, effects: ["chromatic-aberration"], effectRamp: "out", sfx: "whoosh_crisp_short" })

loopBadge = Badge("CLOSED LOOP", "accent", { enter: "spring-scale", delay: 0.06 })
loopCode = CodeBlock("kintax validate reel.oui --json\\nkintax still reel.oui --at 1.5 --annotate", "bash", { typing: true, surface: "glass", delay: 0.12 })
pipeFlow = NodeFlow([
  { label: "Direct", sublabel: "Shot list", icon: "sparkles" },
  { label: "Verify", sublabel: "96 tests", icon: "search" },
  { label: "Render", sublabel: "-14 LUFS", icon: "film" }
], { direction: "vertical", beamStyle: "pulse", activeIndex: 1, delay: 0.18 })
pipeCallout = Callout("pipeFlow:node-1", "Verified before export", { edge: "top-right", dx: 40, dy: -32, delay: 0.85 })

s3 = Scene(4.0, [
  Camera("push-in", 0.3),
  Backdrop("dot-grid", { vignette: true }),
  CenterStack([heroBox, statusPill], { gap: "md" }),
  mayaDrag,
  alexCheck
], { transition: "page-flip-3d", transitionDuration: 0.36, effects: ["crt-scanlines"], effectRamp: "in", sfx: "transition_soft_slide" })

heroBox = SelectionBox([promptCard], {
  label: "Director Stage",
  color: "#22D3EE",
  showDimensions: true,
  resize: { from: 0.8, to: 1.0, startAt: 1.15, duration: 0.85 },
  hideChromeAt: 2.55,
  delay: 0.08
})
promptCard = PromptBox("Ship a v3.4.2 launch reel with verified audio", {
  surface: "glass",
  idle: "float",
  chips: ["v3.4.2", "22 FX", "CI Gate"],
  buttonLabel: "Direct",
  submitAt: 2.35,
  theme: "dark",
  delay: 0.05
})
statusPill = Badge("Audit Clean", "success", { enter: "spring-scale", delay: 0.2 })
mayaDrag = CursorDrag("heroBox:handle-br", {
  from: "bottom-right",
  grabAt: 1.15,
  releaseAt: 2.0,
  exitTo: "top-right",
  name: "Maya",
  color: "#22D3EE",
  style: "pointer"
})
alexCheck = CursorClick("statusPill", 2.9, "Approved", {
  from: "bottom-left",
  name: "Alex",
  color: "#D97757",
  sfx: "ui_pop_button"
})

s4 = Scene(3.0, [
  Backdrop("mesh-glow", { patternOpacity: 0.38 }),
  proofGrid
], { transition: "flash-slam", transitionDuration: 0.28, sfx: "notif_bell_ding" })

proofGrid = BentoGrid([mTests, mTrans, mFx], 3, { gap: "md", stagger: 0.1, surface: "glass" })
mTests = MetricCounter(96, "Tests Passing", { from: 0, delay: 0.0 })
mTrans = MetricCounter(22, "Transitions Audited", { from: 0, delay: 0.0 })
mFx = MetricCounter(11, "Pro FX Layers", { from: 0, delay: 0.0 })

s5 = Scene(3.4, [
  Backdrop("radial-spot"),
  GlowOrb("#10B981", "center", { size: "md", intensity: 0.32 }),
  CenterStack([ctaHead, installCmd], { gap: "lg" }),
  samCopy
], { transition: "iris", transitionDuration: 0.38, sfx: "dsp_success_chord" })

ctaHead = KineticText("Install in one line", "title", { enter: "mask-rise", delay: 0.08 })
installCmd = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", {
  layout: "auto",
  surface: "glass",
  copyLabel: "Copy",
  copiedLabel: "Copied!",
  copyAt: 1.85,
  prefix: "$",
  theme: "dark",
  delay: 0.12
})
samCopy = CursorClick("installCmd:copy", 1.85, "Copied!", {
  from: "bottom-right",
  name: "Sam",
  color: "#10B981",
  sfx: "ui_click_crisp"
})`,
  },
  {
    id: "v344-neon-spatial",
    name: "v3.4.4 Neon & 3D Lab",
    theme: "apple-keynote",
    defaultAspect: "16:9",
    description:
      "Clean Apple Keynote glass and 3D spatial showcase exercising all 8 Batch A and 6 Batch B components, Camera v2 keyframes/follow/spotlight, shared-morph continuity, and autoSfx micro-foley.",
    source: `// Kintax v3.4.4 — Glass & 3D Spatial Lab (Apple Keynote aesthetic · Batch A + Batch B + Camera v2 + shared-morph)

root = Video("16:9", "apple-keynote", [s1, s2, s3, s4, s5, s6], {
  fps: 60,
  title: "v3.4.4 Neon & 3D Lab",
  bgm: "inspired",
  bgmVolume: 0.24,
  autoSfx: true,
  autoSfxIntensity: 0.55,
  postFx: { vignette: 0.14, grain: 0.015 }
})

s1 = Scene(3.8, [
  Camera("push-in", 0.24, {
    keyframes: [
      { at: 0.0, zoom: 0.98, x: 0, y: 0, ease: "ease-in-out" },
      { at: 1.5, zoom: 1.03, x: 0, y: -0.6, ease: "cubic" },
      { at: 3.4, zoom: 1.0, x: 0, y: 0, ease: "ease-in-out" }
    ]
  }),
  Backdrop("radial-spot", { vignette: true }),
  spark,
  CenterStack([heroBadge, glassHero, glowPrompt, beam], { gap: "md" })
], { transition: "cut", effects: ["lens-vignette-breathe"], effectRamp: "in", autoSfx: true })

beam = HorizonBeam("horizontal", { colors: ["#3B82F6", "#93C5FD", "#60A5FA"], sweepSpeed: 0.9, bloom: 0.42 })
spark = SparkleMorph("bottom-left", "top-right", { morphAt: 0.95, morphTarget: "pill", morphLabel: "Ready", color: "#FFFFFF", trailColor: "#3B82F6" })
heroBadge = Badge("KINTAX v3.4.4 · GLASS & 3D LAB", "neutral", { enter: "blur-zoom-in", delay: 0.05 })
glassHero = NeonBorderBox([heroTitle], {
  colors: ["#60A5FA", "#3B82F6", "#93C5FD", "#475569"],
  speed: 0.65,
  glowIntensity: 0.48,
  traceDuration: 0.65,
  radius: 22,
  morphId: "v344-morph-card",
  enter: "fade-blur",
  delay: 0.08
})
heroTitle = KineticText("Spatial Glass Motion", "title", { enter: "mask-rise", delay: 0.12 })
glowPrompt = AIGlowPrompt("Direct a clean 60fps product launch reel", {
  typingStart: 0.2,
  cps: 26,
  glowColor: "#3B82F6",
  showToolbar: true,
  pills: ["Glass", "3D Stage", "Camera v2"],
  enter: "spring-up",
  delay: 0.18
})

s2 = Scene(3.9, [
  Backdrop("dot-grid", { vignette: true }),
  Split(
    [checksCard],
    [CenterStack([actionBar, morphCta], { gap: "md" })],
    { ratio: "50-50", direction: "auto", gap: "lg" }
  )
], { transition: "shared-morph", transitionDuration: 0.42, effects: ["liquid-glass"], effectRamp: "in", autoSfx: true })

checksCard = ChecklistCard([
  { label: "Plan a day", checkAt: 0.45 },
  { label: "Review glass optics", checkAt: 1.05 },
  { label: "Export 60fps master", checkAt: 1.65 }
], { title: "Today", theme: "dark", enter: "spring-up", delay: 0.08 })
actionBar = ContextActionBar([
  { id: "complete", icon: "CheckSquare", label: "Complete", accent: "#3B82F6" },
  { id: "edit", icon: "Pencil", label: "Edit", accent: "#60A5FA" },
  { id: "remove", icon: "X", label: "Remove", accent: "#94A3B8" }
], { hoverId: "complete", hoverAt: 1.25, clickAt: 2.0, enter: "spring-up", delay: 0.16 })
morphCta = CTABanner("Kintax Pro", "Get your studio subscription", {
  icon: "Sparkles",
  gradient: "linear-gradient(135deg, #2563EB 0%, #3B82F6 55%, #60A5FA 100%)",
  shimmerSpeed: 0.9,
  sparkleCount: 4,
  flipInAt: 0.2,
  morphId: "v344-morph-card"
})

s3 = Scene(4.0, [
  Backdrop("radial-spot", { vignette: false }),
  CenterStack([tiltStage], { gap: "md" })
], { transition: "morph-blur", transitionDuration: 0.44, effects: ["film-halation"], effectRamp: "out", autoSfx: true })

tiltStage = TiltStage3D([glassWrapper], {
  rotateX: 6,
  rotateY: -8,
  perspective: 1200,
  animateTilt: true,
  enter: "blur-zoom-in",
  delay: 0.08
})
glassWrapper = GlassCard([orbitRing], {
  blur: 22,
  specularAngle: 130,
  tint: "rgba(18, 22, 32, 0.56)",
  borderOpacity: 0.2,
  noiseOpacity: 0.025
})
orbitRing = OrbitCarousel([
  { title: "TYPE", color: "#111827", label: "01" },
  { title: "GLASS", color: "#2563EB", label: "02" },
  { title: "GRID", color: "#F1F5F9", label: "03" },
  { title: "ORBIT", color: "#1E293B", label: "04" },
  { title: "DEPTH", color: "#334155", label: "05" },
  { title: "FLOW", color: "#0F172A", label: "06" }
], { centerTitle: "Push", rpm: 8, focalAngle: 0, minScale: 0.28, maxScale: 1.18 })

s4 = Scene(4.1, [
  Camera("static", 0.2, {
    follow: "cursor",
    followZoom: 1.1,
    deadZone: 0.08,
    damping: 0.28,
    spotlight: true,
    spotlightDim: 0.3
  }),
  Backdrop("swiss-grid", { vignette: true }),
  Split([cylDrum], [fxInspector], { ratio: "60-40", direction: "auto", gap: "lg" }),
  inspClick
], { transition: "card-push", transitionDuration: 0.42, effects: ["vignette-pulse"], effectRamp: "in", autoSfx: true })

cylDrum = CylinderCarousel([
  { title: "Glass Rim", subtitle: "Subtle optics", color: "#0F172A", label: "01" },
  { title: "Depth Blur", subtitle: "Rack focus", color: "#1E293B", label: "02" },
  { title: "Follow Cam", subtitle: "Smooth spring", color: "#2563EB", label: "03" },
  { title: "Spotlight", subtitle: "Focus dim", color: "#334155", label: "04" }
], { radius: 220, tiltX: -5, rpm: 7, perspective: 1100, specularLight: true })
fxInspector = InspectorPanel("Optics", [
  {
    label: "Glass Surface",
    controls: [
      { type: "slider", label: "Blur", value: 12, animateTo: 24, at: 0.65, min: 0, max: 40, unit: "px" },
      { type: "toggle", label: "Specular", value: false, animateTo: true, at: 1.35 },
      { type: "select", label: "Ease", value: "linear", animateTo: "spring", at: 1.9 }
    ]
  }
], { theme: "dark", delay: 0.1 })
inspClick = CursorClick("fxInspector", 2.1, "Applied", { from: "bottom-right", name: "Maya", color: "#3B82F6" })

s5 = Scene(3.8, [
  Camera("ken-burns", 0.22),
  Backdrop("radial-spot", { vignette: true }),
  CenterStack([depthBack, fanDeck], { gap: "md" })
], { transition: "wipe-left", transitionDuration: 0.42, effects: ["lens-vignette-breathe"], effectRamp: "out", autoSfx: true })

depthBack = ParallaxLayer([depthCaption], -0.35, { strength: 30 })
depthCaption = KineticText("Layered Depth & Card Fan", "subtitle", { enter: "fade-blur", delay: 0.08 })
fanDeck = CardFan3D([
  { title: "Back", subtitle: "Ambient layer", color: "#0F172A", label: "01" },
  { title: "Stage", subtitle: "Focal plane", color: "#1E293B", label: "02" },
  { title: "Glass", subtitle: "Interactive UI", color: "#2563EB", label: "03" },
  { title: "Front", subtitle: "Cursor focus", color: "#334155", label: "04" }
], { spreadDeg: 14, activeIndex: 1, switchAt: [1.1, 2.2] })

s6 = Scene(3.5, [
  Backdrop("radial-spot", { vignette: true }),
  CenterStack([outroHead, outroCta], { gap: "lg" })
], { transition: "page-flip-3d", transitionDuration: 0.44, effects: ["film-halation"], effectRamp: "in", sfx: "chime_warm" })

outroHead = KineticText("14 Spatial Modules. Zero Noise.", "title", { enter: "mask-rise", delay: 0.08 })
outroCta = CTABanner("Explore v3.4.6 Next", "Swiss typography & editorial tools", {
  icon: "ArrowRight",
  gradient: "linear-gradient(135deg, #2563EB 0%, #3B82F6 60%, #60A5FA 100%)",
  shimmerSpeed: 0.9,
  sparkleCount: 4,
  flipInAt: 0.16
})`,
  },
  {
    id: "v346-kinetic-editor",
    name: "v3.4.6 Kinetic & Editor",
    theme: "swiss-minimal",
    defaultAspect: "16:9",
    description:
      "Clean light Swiss Minimal editorial typography and pro video editor pack covering all 8 Batch C and 10 Batch D components with smooth transitions and clean-pill captions.",
    source: `// Kintax v3.4.6 — Clean Swiss Editorial & Pro Editor Pack (Light studio aesthetic · Batch C + Batch D)

root = Video("16:9", "swiss-minimal", [s1, s2, s3, s4, s5, s6], {
  fps: 60,
  title: "v3.4.6 Kinetic & Editor",
  bgm: "digital_lemonade",
  bgmVolume: 0.22,
  autoSfx: true,
  autoSfxIntensity: 0.5,
  postFx: { vignette: 0.08, grain: 0.015 }
})

s1 = Scene(3.8, [
  Camera("push-in", 0.18),
  Backdrop("paper-grain", { vignette: false }),
  CenterStack([hookHead, varTitle, waveLine], { gap: "md" }),
  wmBadge,
  ribbon
], { transition: "cut", effects: ["lens-vignette-breathe"], effectRamp: "in", autoSfx: true })

hookHead = HookBanner("NEW IN v3.4.6", "Clean editorial typography & pro video blocks", { badge: "EDITION 02", emphasis: "clean", enter: "fade-blur", delay: 0.05 })
varTitle = VariableType("SWISS MOTION", {
  weightFrom: 400,
  weightTo: 800,
  widthFrom: 90,
  widthTo: 108,
  slantFrom: -4,
  slantTo: 0,
  waveDelay: 0.06,
  mode: "char",
  enter: "split-line-rise",
  delay: 0.1
})
waveLine = WaveText("QUIET PRECISION • DETERMINISTIC F(T) • STUDIO GRADE •", {
  amplitude: 8,
  frequency: 1.8,
  speed: 1.1,
  fontSize: 22,
  color: "#475569"
})
wmBadge = WatermarkBadge("Kintax v3.4.6", { icon: "Sparkles", position: "top-right", opacity: 0.65 })
ribbon = ProgressRibbon({
  position: "bottom",
  thickness: 4,
  showTimestamp: true,
  chapters: [
    { label: "Intro", start: 0, end: 3.8 },
    { label: "Grid", start: 3.8, end: 7.2 },
    { label: "Score", start: 7.2, end: 10.6 },
    { label: "Edit", start: 10.6, end: 14.2 },
    { label: "Proof", start: 14.2, end: 17.6 },
    { label: "Outro", start: 17.6, end: 21.0 }
  ]
})

s2 = Scene(3.8, [
  Backdrop("swiss-grid", { vignette: false }),
  swissFrame,
  wmBadge,
  ribbon
], { transition: "swiss-grid-wipe", transitionDuration: 0.42, effects: ["vignette-pulse"], effectRamp: "in", autoSfx: true })

swissFrame = SwissGridFrame([echoPoster, maskReveal], {
  columns: 2,
  rows: 1,
  hairlineOpacity: 0.22,
  indexLabels: true,
  cornerMeta: ["INDEX 02", "SWISS GRID", "v3.4.6", "EDITORIAL"]
})
echoPoster = EchoTypeStack("FORM", {
  copies: 4,
  offsetY: 14,
  gradientColors: ["#0F172A", "#2563EB", "#64748B"],
  stagger: 0.07,
  outlineAlternating: true,
  enter: "card-deal",
  delay: 0.1
})
maskReveal = MaskRevealText("Every frame lands clean.", "split-center", {
  lineStagger: 0.12,
  highlightWord: "clean.",
  color: "#0F172A",
  enter: "mask-circle-open",
  delay: 0.14
})

s3 = Scene(3.8, [
  Backdrop("dot-grid", { vignette: false }),
  staggerGrid,
  trailOrbit,
  wmBadge,
  ribbon
], { transition: "morph-blur", transitionDuration: 0.42, effects: ["lens-vignette-breathe"], effectRamp: "out", autoSfx: true })

staggerGrid = StaggeredGridMask([odoCard], {
  cols: 4,
  rows: 3,
  pattern: "diagonal",
  enter: "ripple-in",
  delay: 0.08
})
odoCard = CenterStack([odoLabel, odoCounter], { gap: "sm" })
odoLabel = Badge("DETERMINISTIC ACCURACY", "neutral", { enter: "fade-blur", delay: 0.12 })
odoCounter = KineticCounter(100, {
  from: 0,
  suffix: "%",
  decimals: 0,
  rollDuration: 1.4,
  staggerDigits: 0.07,
  color: "#0F172A"
})
trailOrbit = MotionTrailShape("capsule", "orbit", { color: "#2563EB", count: 3, blurLength: 6 })

s4 = Scene(4.0, [
  Backdrop("paper-grain", { patternOpacity: 0.12 }),
  CenterStack([chapterCard, splitClips], { gap: "md" }),
  pipCam,
  lowerSpeaker,
  wmBadge,
  ribbon
], { transition: "wipe-up", transitionDuration: 0.42, effects: ["film-halation"], effectRamp: "in", autoSfx: true })

chapterCard = ChapterCard("04", "Editorial Video Suite", {
  subtitle: "Split comparisons, speaker cards & clean captions",
  durationLabel: "03:40",
  style: "minimal",
  enter: "split-line-rise",
  delay: 0.06
})
splitClips = SplitScreenClip([leftSide, rightSide], "left-right", {
  ratio: 0.5,
  dividerStyle: "line",
  topLabel: "DRAFT",
  bottomLabel: "MASTER",
  enter: "card-deal",
  delay: 0.14
})
leftSide = MetricCounter(30, "Draft FPS", { from: 0, suffix: " fps", delay: 0.2 })
rightSide = MetricCounter(60, "Master FPS", { from: 0, suffix: " fps", delay: 0.28 })
pipCam = PiPFrame("minimalist industrial audio controller hardware", {
  shape: "squircle",
  corner: "bottom-right",
  borderGlow: false,
  speakingWave: true,
  enter: "ripple-in",
  delay: 0.2
})
lowerSpeaker = LowerThird("Aarav Patel", "Motion Systems", {
  accentColor: "#2563EB",
  style: "glass",
  align: "left",
  enter: "fade-blur",
  delay: 0.18
})

s5 = Scene(3.8, [
  Backdrop("paper-grain", { patternOpacity: 0.08 }),
  CenterStack([socialRow, loaderGrid], { gap: "md" }),
  wordCaps,
  wmBadge,
  ribbon
], { transition: "card-push", transitionDuration: 0.42, effects: ["lens-vignette-breathe"], effectRamp: "in", autoSfx: true })

socialRow = Split([socialX], [socialPH], { ratio: "50-50", direction: "auto", gap: "md" })
socialX = SocialProofCard("x", "Riya Verma", "Zero messy timelines. Clean Swiss grids and smooth motion on every aspect ratio.", {
  handle: "@riyaverma",
  metric: "14.2K views",
  rating: 5,
  enter: "card-deal",
  delay: 0.1
})
socialPH = SocialProofCard("producthunt", "Kintax v3.4.6", "Editorial typography and modern frosted cards rendered at 60fps.", {
  handle: "#1 Product of the Day",
  metric: "942 upvotes",
  rating: 5,
  enter: "card-deal",
  delay: 0.2
})
loaderGrid = BentoGrid([ld1, ld2, ld3, ld4, ld5, ld6], 6, { gap: "sm", stagger: 0.06, surface: "glass" })
ld1 = MicroLoader("ring-arc", { size: 38, color: "#0F172A", speed: 1.0 })
ld2 = MicroLoader("dots-orbit", { size: 38, color: "#2563EB", speed: 1.0 })
ld3 = MicroLoader("radar-ping", { size: 38, color: "#475569", speed: 0.9 })
ld4 = MicroLoader("signal-bars", { size: 38, color: "#0F172A", speed: 1.1 })
ld5 = MicroLoader("check-draw", { size: 38, color: "#2563EB", speed: 0.9 })
ld6 = MicroLoader("spark-spin", { size: 38, color: "#64748B", speed: 1.0 })
wordCaps = WordHighlightCaptions([
  { text: "Clean", start: 0.2, end: 0.7 },
  { text: "editorial", start: 0.7, end: 1.25 },
  { text: "captions", start: 1.25, end: 1.85, emphasis: true },
  { text: "that", start: 1.85, end: 2.2 },
  { text: "breathe.", start: 2.2, end: 2.9, emphasis: true }
], "clean-pill", { maxWordsPerLine: 5, position: "bottom" })

s6 = Scene(3.4, [
  Backdrop("swiss-grid", { vignette: false }),
  CenterStack([endMask, endOdo], { gap: "md" }),
  wmBadge,
  ribbon
], { transition: "wipe-left", transitionDuration: 0.42, effects: ["lens-vignette-breathe"], effectRamp: "out", sfx: "chime_warm" })

endMask = MaskRevealText("18 Editorial Blocks Ready", "box-wipe", {
  highlightWord: "Ready",
  color: "#0F172A",
  enter: "mask-circle-open",
  delay: 0.08
})
endOdo = KineticCounter(73, {
  from: 41,
  prefix: "Library: ",
  suffix: " blocks",
  rollDuration: 1.2,
  color: "#2563EB"
})`,
  },
  {
    id: "v347-director-cut",
    name: "v3.4.7 Director Cut",
    theme: "linear-obsidian",
    defaultAspect: "16:9",
    description:
      "Flagship 37-second v3.4.7 Director Cut styled in calm Linear Obsidian frosted glass, unifying Camera v2 follow/spotlight, shared-morph, Swiss grids, clean-pill captions, and autoSfx.",
    source: `// Kintax v3.4.7 — Flagship Director's Cut (Clean Linear Obsidian glass aesthetic · 5 scenes · 37s)

spark = SparkleMorph("bottom-left", "center", { morphAt: 1.0, morphTarget: "pill", morphLabel: "Director Ready", color: "#FFFFFF", trailColor: "#3B82F6" })
beam = HorizonBeam("horizontal", { colors: ["#3B82F6", "#93C5FD", "#60A5FA"], sweepSpeed: 0.85, bloom: 0.4 })
heroBadge = Badge("KINTAX v3.4.7 · DIRECTOR CUT", "neutral", { enter: "blur-zoom-in", delay: 0.05 })
promptHero = AIGlowPrompt("Direct a calm, modern 60fps launch reel", { typingStart: 0.18, cps: 24, glowColor: "#3B82F6", pills: ["Auto SFX", "Glass", "f(t)"] })
neonTitle = KineticText("Pure Motion. Zero Noise.", "title", { enter: "mask-rise" })
neonWrap = NeonBorderBox([neonTitle], { colors: ["#60A5FA", "#3B82F6", "#93C5FD", "#475569"], speed: 0.6, glowIntensity: 0.45, traceDuration: 0.65, radius: 22, morphId: "hero-card" })

s1 = Scene(7.5, [
  Camera("push-in", 0.24),
  Backdrop("radial-spot", { vignette: true }),
  spark,
  CenterStack([heroBadge, neonWrap, promptHero, beam], { gap: "md" })
], { effects: ["lens-vignette-breathe"], effectRamp: "in", autoSfx: true })

checks = ChecklistCard([
  { label: "Pure f(t) determinism", checkAt: 0.5 },
  { label: "73 clean studio components", checkAt: 1.2 },
  { label: "Subtle auto-foley SFX", checkAt: 1.9 }
], { title: "Release Gate", theme: "dark" })
actionBar = ContextActionBar([
  { id: "edit", icon: "Pencil", label: "Edit", accent: "#60A5FA" },
  { id: "preview", icon: "Play", label: "Preview", accent: "#3B82F6" },
  { id: "ship", icon: "CheckSquare", label: "Complete", accent: "#3B82F6" }
], { hoverId: "ship", hoverAt: 1.4, clickAt: 2.2 })
cta = CTABanner("Kintax Pro Studio", "Deterministic 60fps glass motion", {
  icon: "Sparkles",
  gradient: "linear-gradient(135deg, #2563EB 0%, #3B82F6 55%, #60A5FA 100%)",
  shimmerSpeed: 0.85,
  sparkleCount: 4,
  morphId: "hero-card"
})

s2 = Scene(7.5, [
  Backdrop("dot-grid", { vignette: true }),
  Split(
    [checks],
    [CenterStack([actionBar, cta], { gap: "md" })],
    { ratio: "50-50", direction: "auto", gap: "lg" }
  )
], { transition: "shared-morph", transitionDuration: 0.44, effects: ["liquid-glass"], autoSfx: true })

cyl = CylinderCarousel([
  { title: "Camera v2", subtitle: "Follow & focus", color: "#111827", label: "01" },
  { title: "Shared Morph", subtitle: "Continuous UI", color: "#2563EB", label: "02" },
  { title: "Glass Optics", subtitle: "Subtle depth", color: "#1E293B", label: "03" },
  { title: "Auto Foley", subtitle: "Synced cues", color: "#334155", label: "04" }
], { radius: 225, tiltX: -5, rpm: 7, perspective: 1100, specularLight: true })
insp = InspectorPanel("Scene FX", [
  { label: "Optics", controls: [
    { type: "slider", label: "Frost", value: 14, animateTo: 24, at: 0.65, min: 0, max: 40, unit: "px" },
    { type: "toggle", label: "Glass Rim", value: false, animateTo: true, at: 1.4 }
  ] }
], { theme: "dark" })
cur = CursorClick("insp", 2.2, "Applied", { from: "bottom-right", name: "Arjun", color: "#3B82F6" })

s3 = Scene(8.0, [
  Camera("static", 0.2, { follow: "cursor", followZoom: 1.1, deadZone: 0.08, damping: 0.28, spotlight: true, spotlightDim: 0.3 }),
  Backdrop("radial-spot", { vignette: true }),
  Split([cyl], [insp], { ratio: "60-40", direction: "auto", gap: "lg" }),
  cur
], { transition: "swiss-grid-wipe", transitionDuration: 0.44, effects: ["lens-vignette-breathe"] })

orbit = OrbitCarousel([
  { title: "TYPE", color: "#111827", label: "01" },
  { title: "FLOW", color: "#2563EB", label: "02" },
  { title: "GRID", color: "#F1F5F9", label: "03" },
  { title: "SYNC", color: "#1E293B", label: "04" },
  { title: "CUT", color: "#334155", label: "05" }
], { centerTitle: "Push", rpm: 8, focalAngle: 0, minScale: 0.28, maxScale: 1.18 })
vtype = VariableType("PRECISION", { mode: "char", weightFrom: 400, weightTo: 800, widthFrom: 90, widthTo: 110 })
trail = MotionTrailShape("pill", "orbit", { color: "#3B82F6", count: 3, blurLength: 6 })
swiss = SwissGridFrame([vtype, trail], { columns: 2, hairlineOpacity: 0.2, indexLabels: true, cornerMeta: ["INDEX 04", "SWISS", "v3.4.7", "KINTAX"] })

s4 = Scene(8.0, [
  Backdrop("swiss-grid", { vignette: true }),
  Split([orbit], [swiss], { ratio: "60-40", direction: "auto", gap: "lg" })
], { transition: "morph-blur", transitionDuration: 0.44, effects: ["film-halation"] })

loaderA = MicroLoader("ring-arc", { size: 42, color: "#E2E8F0", speed: 1.0 })
loaderB = MicroLoader("radar-ping", { size: 42, color: "#3B82F6", speed: 0.9 })
loaderC = MicroLoader("check-draw", { size: 42, color: "#60A5FA", speed: 0.9 })
loaderBar = BentoGrid([loaderA, loaderB, loaderC], 3, { gap: "md", stagger: 0.08, surface: "glass" })
lower = LowerThird("Kintax Engine", "v3.4.7 Director Cut", { style: "glass", accentColor: "#3B82F6" })
captions = WordHighlightCaptions([
  { text: "Every", start: 0.2, end: 0.7 },
  { text: "single", start: 0.7, end: 1.2 },
  { text: "frame", start: 1.2, end: 1.8, emphasis: true },
  { text: "locked.", start: 1.8, end: 2.6, emphasis: true }
], "clean-pill", { maxWordsPerLine: 4, position: "bottom" })
ribbon = ProgressRibbon({ position: "bottom", thickness: 4, showTimestamp: true, chapters: [
  { label: "Intro", start: 0, end: 7.5 },
  { label: "UI", start: 7.5, end: 14.6 },
  { label: "3D", start: 14.6, end: 22.2 },
  { label: "Orbit", start: 22.2, end: 29.8 },
  { label: "Finale", start: 29.8, end: 37.0 }
] })

s5 = Scene(7.6, [
  Backdrop("radial-spot", { vignette: true }),
  CenterStack([loaderBar, lower], { gap: "lg" }),
  captions,
  ribbon
], { transition: "card-push", transitionDuration: 0.44, effects: ["lens-vignette-breathe"] })

root = Video("16:9", "linear-obsidian", [s1, s2, s3, s4, s5], {
  fps: 60,
  title: "Kintax v3.4.7 Director Cut",
  bgm: "3_am_west_end",
  bgmVolume: 0.24,
  autoSfx: true,
  autoSfxIntensity: 0.55
})`,
  },
];

