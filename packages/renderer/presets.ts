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
    source: `root = Video(
  aspect="9:16",
  theme="editorial-light",
  fps=30,
  title="Editorial Cutout",
  bgm="warm-analog-pulse",
  subtitles=subs,
  scenes=[s1, s2, s3]
)

subs = SubtitleTrack(
  style="karaoke",
  position="bottom",
  cues=[
    { text: "Stop building motion timelines by hand.", start: 0.2s, end: 3.1s, highlight: "by hand" },
    { text: "Write semantic scenes once and reflow everywhere.", start: 3.3s, end: 6.4s, highlight: "reflow" },
    { text: "Pure time functions at sixty frames per second.", start: 6.6s, end: 9.6s, highlight: "Pure time" }
  ]
)

s1 = Scene(
  duration=3.5s,
  transition="cut",
  sfx="paper-whoosh",
  children=[
    Camera(motion="push-in", intensity=0.45),
    Backdrop(variant="paper-grain", vignette=false),
    CenterStack(
      gap="md",
      children=[
        Badge("ISSUE 04 · MOTION SYSTEMS", tone="neutral", enter="spring-scale", delay=0.05s),
        SketchAnnotate(
          shape="underline",
          color="#D97757",
          delay=0.35s,
          children=[
            KineticText(
              "Craft motion that feels human.",
              variant="hero",
              highlight="feels human",
              highlightStyle="marker",
              enter="mask-rise",
              delay=0.15s
            )
          ]
        ),
        KineticText(
          "Zero keyframe math. Auto-responsive from widescreen to vertical.",
          variant="subtitle",
          enter="fade-blur",
          delay=0.45s
        )
      ]
    )
  ]
)

s2 = Scene(
  duration=3.8s,
  transition="wipe-up",
  transitionDuration=500ms,
  sfx="shutter-soft",
  children=[
    Camera(motion="ken-burns", intensity=0.35),
    Backdrop(variant="swiss-grid", vignette=false),
    Split(
      ratio="50-50",
      direction="auto",
      gap="md",
      left=[
        MediaCutout(
          query="minimalist ceramic studio travertine desk",
          src="/src/assets/images/editorial_cutout_studio_1797432696738.jpg",
          alt="Studio ceramic vessel and linen notebook",
          shape="polaroid",
          caption="Tactile Still Life · 35mm",
          tilt=-2.5,
          kenBurns=true,
          enter="pop-tilt",
          delay=0.15s,
          sfx="polaroid-snap"
        )
      ],
      right=[
        CenterStack(
          gap="sm",
          align="start",
          children=[
            Badge("CONTAINER QUERIES", tone="accent", enter="spring-scale", delay=0.2s),
            KineticText(
              "One script. Every aspect ratio.",
              variant="title",
              align="left",
              enter="spring-up",
              delay=0.3s
            ),
            SketchAnnotate(
              shape="circle",
              label="Auto-reflow",
              delay=0.55s,
              children=[
                MetricCounter(from=0, to=100, suffix="%", label="Deterministic f(t)", delay=0.4s)
              ]
            )
          ]
        )
      ]
    )
  ]
)

s3 = Scene(
  duration=3.4s,
  transition="morph-blur",
  transitionDuration=450ms,
  sfx="chime-warm",
  children=[
    Backdrop(variant="paper-grain"),
    CenterStack(
      gap="md",
      children=[
        KineticText("Kintax v2", variant="hero", enter="spring-scale", delay=0.1s),
        SketchAnnotate(
          shape="squiggle",
          delay=0.35s,
          children=[
            KineticText("Editorial motion at code speed.", variant="subtitle", delay=0.25s)
          ]
        ),
        Ticker(items=["16:9 CINEMA", "9:16 REELS", "1:1 SQUARE", "PURE SVG"], speed=1.1, variant="minimal", delay=0.4s)
      ]
    )
  ]
)`,
  },
  {
    id: "midnight-saas-launch",
    name: "Midnight SaaS Launch",
    theme: "midnight-saas",
    defaultAspect: "16:9",
    description:
      "Dark high-contrast SaaS launch reel with glowing revenue metrics, animated cubic-Bezier area chart, BentoGrid KPIs, and CSS 3D terminal.",
    source: `root = Video(
  aspect="16:9",
  theme="midnight-saas",
  fps=30,
  title="Midnight SaaS Launch",
  bgm="deep-synth-pulse",
  subtitles=subs,
  scenes=[s1, s2, s3]
)

subs = SubtitleTrack(
  style="pill",
  position="bottom",
  cues=[
    { text: "Meet deterministic telemetry for modern teams.", start: 0.3s, end: 3.2s, highlight: "deterministic" },
    { text: "Track revenue velocity with zero frame drops.", start: 3.5s, end: 6.7s, highlight: "revenue velocity" },
    { text: "Deploy your render pipeline in one command.", start: 7.0s, end: 9.8s, highlight: "one command" }
  ]
)

s1 = Scene(
  duration=3.6s,
  transition="cut",
  sfx="sub-drop",
  children=[
    Camera(motion="push-in", intensity=0.35, rackBlurFrom=5, rackBlurTo=0),
    Backdrop(variant="mesh-glow", patternOpacity=0.4),
    GlowOrb(color="#22D3EE", secondaryColor="#10B981", size="lg", placement="center", intensity=0.55),
    CenterStack(
      gap="md",
      children=[
        Badge("RELEASE 2.4 · LIVE ENGINE", tone="accent", pulse=true, enter="spring-scale", delay=0.05s),
        KineticText(
          "Ship revenue intelligence at 60fps.",
          variant="hero",
          highlight="60fps",
          highlightStyle="glow",
          enter="fade-blur",
          delay=0.15s
        ),
        MetricCounter(
          from=0,
          to=15240,
          prefix="$",
          delta="+142% MRR",
          trendTone="up",
          label="Monthly Recurring Revenue",
          delay=0.35s,
          duration=1.2s,
          sfx="counter-tick"
        )
      ]
    )
  ]
)

s2 = Scene(
  duration=4.0s,
  transition="zoom-punch",
  transitionDuration=450ms,
  sfx="whoosh-tech",
  children=[
    Backdrop(variant="swiss-grid", vignette=true),
    GlowOrb(color="#10B981", size="md", placement="top-right", intensity=0.35),
    BentoGrid(
      columns=2,
      gap="md",
      stagger=0.18s,
      children=[
        Chart(
          type="area",
          title="Revenue Velocity (Q1 - Q4)",
          data=[
            { label: "Q1", value: 28 },
            { label: "Q2", value: 54 },
            { label: "Q3", value: 89 },
            { label: "Q4", value: 142 }
          ],
          duration=1.2s
        ),
        Chart(
          type="ring",
          title="SLA Uptime",
          data=[{ label: "Reliability", value: 99 }],
          duration=1.1s
        )
      ]
    )
  ]
)

s3 = Scene(
  duration=3.6s,
  transition="iris",
  transitionDuration=500ms,
  sfx="click-confirm",
  children=[
    Backdrop(variant="radial-spot"),
    Split(
      ratio="40-60",
      direction="auto",
      gap="md",
      left=[
        CenterStack(
          gap="sm",
          align="start",
          children=[
            Badge("ZERO CONFIG CLI", tone="success", delay=0.1s),
            KineticText(
              "One script. Pixel-exact MP4.",
              variant="title",
              align="left",
              enter="spring-up",
              delay=0.2s
            )
          ]
        )
      ],
      right=[
        DeviceFrame(
          device="browser",
          title="kintax.studio/launch",
          theme="dark",
          delay=0.25s,
          children=[
            CodeBlock(
              "const timeline = compileOpenUI(script);\nawait renderHeadless(timeline, { fps: 60 });",
              language="ts",
              filename="render.ts",
              highlightLines=[2],
              typing=true,
              duration=1.4s
            )
          ]
        )
      ]
    )
  ]
)`,
  },
  {
    id: "koto-01-spec",
    name: "KOTO-01 Spec Sheet",
    theme: "nothing-mono",
    defaultAspect: "1:1",
    description:
      "Swiss/Nothing dot-matrix hardware spec reel with dual-track Ticker ribbons, PosterGrid hardware macro shots, and scramble typography.",
    source: `root = Video(
  aspect="1:1",
  theme="nothing-mono",
  fps=30,
  title="KOTO-01 Spec Sheet",
  bgm="modular-clock-120",
  scenes=[s1, s2, s3]
)

s1 = Scene(
  duration=3.5s,
  transition="cut",
  sfx="relay-click",
  children=[
    Camera(motion="pull-out", intensity=0.4),
    Backdrop(variant="dot-grid"),
    CenterStack(
      gap="md",
      children=[
        Ticker(
          items=["KOTO-01", "ANODIZED 6061", "96KHZ DAC", "SIGNAL RED"],
          variant="ribbon",
          speed=1.3
        ),
        KineticText(
          "KOTO-01",
          variant="hero",
          enter="scramble",
          duration=1.0s,
          delay=0.15s
        ),
        KineticText(
          "PRECISION TACTILE AUDIO INTERFACE",
          variant="eyebrow",
          enter="fade-blur",
          delay=0.35s
        ),
        Badge("BATCH 01 · SERIALIZED", tone="outline", pulse=true, delay=0.5s)
      ]
    )
  ]
)

s2 = Scene(
  duration=3.8s,
  transition="iris",
  transitionDuration=500ms,
  sfx="servo-whir",
  children=[
    Backdrop(variant="dot-grid"),
    PosterGrid(
      columns=2,
      gap="md",
      tilt=2,
      stagger=0.18s,
      children=[
        MediaCutout(
          query="minimalist industrial audio controller hardware",
          src="/src/assets/images/koto_hardware_device_1797432696458.jpg",
          alt="KOTO-01 top-down studio chassis",
          shape="card",
          frame="border",
          kenBurns=true,
          sfx="tap-crisp"
        ),
        MediaCutout(
          query="brushed titanium mechanical dial acoustic grille",
          src="/src/assets/images/koto_poster_detail_1797432696352.jpg",
          alt="Brushed titanium rotary encoder detail",
          shape="card",
          frame="border",
          kenBurns=true,
          sfx="tap-crisp"
        )
      ]
    )
  ]
)

s3 = Scene(
  duration=3.5s,
  transition="wipe-up",
  transitionDuration=450ms,
  sfx="bell-mono",
  children=[
    Backdrop(variant="scanlines"),
    CenterStack(
      gap="md",
      children=[
        Split(
          ratio="50-50",
          direction="auto",
          gap="md",
          left=[
            MetricCounter(from=0, to=96, suffix="kHz", label="24-Bit Studio DAC", delay=0.15s)
          ],
          right=[
            MetricCounter(from=0, to=0.4, decimals=1, suffix="ms", label="Roundtrip Latency", delay=0.25s)
          ]
        ),
        SketchAnnotate(
          shape="box",
          color="#FF3B30",
          delay=0.45s,
          children=[
            KineticText("Engineered in pure aluminum.", variant="title", enter="mask-rise", delay=0.25s)
          ]
        ),
        Ticker(
          items=["SHIPPING Q2", "LIMITED RUN", "KOTO LABS"],
          variant="bar",
          direction="right",
          speed=1.0,
          delay=0.4s
        )
      ]
    )
  ]
)`,
  },
];
