import test from "node:test";
import assert from "node:assert/strict";
import {
  compileOpenUI,
  getOpenUISystemPrompt,
  parseOpenUI,
  SAMPLE_BROKEN_OUI,
  SAMPLE_COMPLETE_OUI,
  SAMPLE_STREAMING_PARTIAL_OUI,
  SUPPORTED_COMPONENTS,
} from "./index";

test("SAMPLE_COMPLETE_OUI compiles cleanly with transition overlap, SFX cues, and image assets", () => {
  const timeline = compileOpenUI(SAMPLE_COMPLETE_OUI);

  assert.equal(timeline.errors.length, 0);
  assert.equal(timeline.isStreamingPartial, false);
  assert.equal(timeline.aspect, "9:16");
  assert.equal(timeline.theme, "editorial-light");
  assert.equal(timeline.fps, 30);
  assert.equal(timeline.bgm, "upbeat-editorial-pulse");

  assert.equal(timeline.scenes.length, 2);

  // Scene 1: 0s -> 3.5s
  const s1 = timeline.scenes[0];
  assert.equal(s1.id, "s1");
  assert.equal(s1.startTime, 0);
  assert.equal(s1.endTime, 3.5);
  assert.equal(s1.camera?.motion, "push-in");
  assert.equal(s1.backdrop?.variant, "grid");

  // Scene 2: overlaps by 500ms (0.5s) transitionDuration => starts at 3.0s, ends at 7.0s
  const s2 = timeline.scenes[1];
  assert.equal(s2.id, "s2");
  assert.equal(s2.transition, "wipe-up");
  assert.equal(s2.transitionDuration, 0.5);
  assert.equal(s2.startTime, 3.0);
  assert.equal(s2.endTime, 7.0);
  assert.equal(timeline.duration, 7.0);

  // Image assets extracted from MediaCutout
  assert.equal(timeline.imageAssets.length, 1);
  assert.equal(timeline.imageAssets[0].query, "minimalist studio desk workspace");
  assert.equal(timeline.imageAssets[0].sceneId, "s1");

  // Audio cues collected with exact global timestamps
  assert.deepEqual(
    timeline.audioCues.map((c) => ({ time: c.time, sfx: c.sfx })),
    [
      { time: 0, sfx: "whoosh-soft" },
      { time: 0, sfx: "pop-crisp" },
      { time: 0.6, sfx: "shutter-click" },
      { time: 3.0, sfx: "riser-hit" },
    ]
  );
});

test("SAMPLE_BROKEN_OUI recovers without throwing and reports structured diagnostics", () => {
  const timeline = compileOpenUI(SAMPLE_BROKEN_OUI);

  assert.equal(timeline.aspect, "16:9");
  assert.equal(timeline.theme, "midnight-saas");
  assert.equal(timeline.scenes.length, 2);

  // Clamped negative duration on s2
  assert.equal(timeline.scenes[1].duration, 0.5);
  // Invalid transition falls back to "cut"
  assert.equal(timeline.scenes[1].transition, "cut");

  const errorCodes = new Set(timeline.errors.map((e) => e.code));
  assert.ok(errorCodes.has("FORBIDDEN_COORDINATE_PROP"));
  assert.ok(errorCodes.has("UNKNOWN_COMPONENT"));
  assert.ok(errorCodes.has("UNRESOLVED_REFERENCE"));
  assert.ok(errorCodes.has("INVALID_SCENE_DURATION"));

  const warningCodes = new Set(timeline.warnings.map((w) => w.code));
  assert.ok(warningCodes.has("INVALID_ENUM_VALUE"));
});

test("SAMPLE_STREAMING_PARTIAL_OUI ignores unfinished trailing scene and remains playable", () => {
  const parsed = parseOpenUI(SAMPLE_STREAMING_PARTIAL_OUI);
  assert.equal(parsed.isStreamingPartial, true);
  assert.ok(parsed.droppedTrailingFragment?.startsWith("s2 = Scene("));

  const timeline = compileOpenUI(SAMPLE_STREAMING_PARTIAL_OUI);
  assert.equal(timeline.isStreamingPartial, true);
  assert.equal(timeline.aspect, "9:16");
  assert.equal(timeline.theme, "poster-pop");
  assert.equal(timeline.scenes.length, 1);
  assert.equal(timeline.scenes[0].id, "s1");
  assert.equal(timeline.duration, 3.0);
  assert.equal(timeline.errors.length, 0);
});

test("Character-by-character streaming simulation never throws across entire SAMPLE_COMPLETE_OUI", () => {
  for (let i = 0; i <= SAMPLE_COMPLETE_OUI.length; i++) {
    const slice = SAMPLE_COMPLETE_OUI.slice(0, i);
    const tl = compileOpenUI(slice);
    assert.ok(Array.isArray(tl.scenes));
    assert.ok(tl.duration >= 0);
  }
});

test("All 19 OpenUI Lang v2 components parse and compile cleanly", () => {
  const script = `
    root = Video(
      aspect="1:1",
      theme="nothing-mono",
      fps=60,
      subtitles=SubtitleTrack(cues=[{ text: "Hello world", start: 0s, end: 2s, highlight: "world" }], style="karaoke"),
      scenes=[s1]
    )
    s1 = Scene(
      duration=5s,
      children=[
        Camera(motion="ken-burns", intensity=0.6),
        Backdrop(variant="dots"),
        GlowOrb(color="#D71921", placement="center"),
        CenterStack([
          Badge("SPEC", tone="outline"),
          KineticText("Nothing Mono", variant="mono", enter="scramble"),
          Ticker(items=["ALPHA", "BETA", "GAMMA"], speed=1.5),
          MediaCutout(query="retro hardware", shape="polaroid", frame="sticker"),
          MetricCounter(value=99.4, label="Accuracy", suffix="%", decimals=1),
          Chart(type="donut", data=[{ label: "A", value: 60 }, { label: "B", value: 40 }]),
          DeviceFrame(device="phone", title="Preview", children=[Badge("INSIDE")]),
          CodeBlock("const x = t * 60;", language="ts", typing=true),
          SketchAnnotate(shape="box", children=[KineticText("Pinned", variant="caption")]),
          VideoClip(src="https://example.com/clip.mp4", trimStart=1.2s, fit="cover", dim=0.3, blur=2, rounded=true)
        ]),
        BentoGrid(columns=2, stagger=0.2s, children=[
          Badge("One", sfx="tick-1"),
          Badge("Two", sfx="tick-2")
        ]),
        PosterGrid(columns=2, tilt=3, children=[
          MediaCutout(src="https://example.com/a.png"),
          MediaCutout(src="https://example.com/b.png")
        ]),
        Split(ratio="50-50", left=[Badge("L")], right=[Badge("R")])
      ]
    )
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.aspect, "1:1");
  assert.equal(tl.theme, "nothing-mono");
  assert.equal(tl.fps, 60);
  assert.ok(tl.subtitles);
  assert.equal(tl.subtitles.cues.length, 1);

  const s1 = tl.scenes[0];
  assert.equal(s1.camera?.motion, "ken-burns");
  assert.equal(s1.backdrop?.variant, "dots");
  assert.equal(tl.imageAssets.length, 3);

  // BentoGrid stagger: 0s -> tick-1, 0.2s -> tick-2
  assert.deepEqual(
    tl.audioCues.map((c) => ({ time: c.time, sfx: c.sfx })),
    [
      { time: 0, sfx: "tick-1" },
      { time: 0.2, sfx: "tick-2" },
    ]
  );

  // Verify SUPPORTED_COMPONENTS registry length (27 semantic components in v2.5)
  assert.equal(SUPPORTED_COMPONENTS.length, 27);
});

test("Circular references are caught safely without infinite recursion", () => {
  const circular = `
    root = Video(scenes=[s1])
    s1 = Scene(duration=3s, children=[a])
    a = CenterStack([b])
    b = CenterStack([a])
  `;
  const tl = compileOpenUI(circular);
  assert.ok(tl.errors.some((e) => e.code === "CIRCULAR_REFERENCE"));
  assert.equal(tl.scenes.length, 1);
});

test("getOpenUISystemPrompt is compact (~750-1050 tokens), covers all 27 components, and includes a valid compilable example", () => {
  const prompt = getOpenUISystemPrompt("whoosh-fast, pop-ui, sub-slam");

  assert.ok(prompt.includes("whoosh-fast, pop-ui, sub-slam"));
  for (const comp of SUPPORTED_COMPONENTS) {
    assert.ok(prompt.includes(comp), `Prompt missing component: ${comp}`);
  }
  assert.ok(prompt.includes("katana-crimson"));
  assert.ok(prompt.includes("apple-keynote"));
  assert.ok(prompt.includes("postFx"));
  assert.ok(prompt.includes("shakeIntensity"));

  // Approximate token check (~4 chars/token; keep concise <= 1050 tokens)
  const approxTokens = Math.ceil(prompt.length / 4);
  assert.ok(
    approxTokens >= 450 && approxTokens <= 1050,
    `Unexpected prompt token estimate: ${approxTokens} (${prompt.length} chars)`
  );

  // Extract canonical EXAMPLE section and confirm it compiles with 0 errors and 0 warnings
  const exampleMarker = "EXAMPLE:\n";
  const idx = prompt.indexOf(exampleMarker);
  assert.ok(idx !== -1);
  const exampleScript = prompt.slice(idx + exampleMarker.length).trim();
  const compiled = compileOpenUI(exampleScript);
  assert.equal(compiled.errors.length, 0);
  assert.equal(compiled.warnings.length, 0);
  assert.equal(compiled.scenes.length, 2);
});

test("OpenUI Lang v2.5 compiles all 7 new components, themes, transitions, enter anims, postFx, and fast 0.4s scenes cleanly", () => {
  const v25Script = `
    root = Video(
      aspect="16:9",
      theme="katana-crimson",
      fps=60,
      postFx={ bloom: 0.45, chromatic: 0.2, grain: 0.04, vignette: 0.35, letterbox: true },
      scenes=[s1, s2, s3, s4, s5, s6]
    )
    s1 = Scene(
      duration=0.4s,
      transition="flash-slam",
      transitionDuration=0.2s,
      flashColor="#FF2A3B",
      children=[
        Camera(motion="whip-zoom", intensity=0.8, shakeAt=0.1s, shakeIntensity=0.85, shakeDuration=0.25s),
        Backdrop(variant="perspective-grid"),
        CenterStack([
          KineticText("KATANA", variant="poster-slam", enter="slam-blur", viewfinder=true, bloom=true),
          KineticText("VELOCITY", variant="outline-stroke", enter="stretch-x")
        ])
      ]
    )
    s2 = Scene(
      duration=2.5s,
      transition="whip-left",
      transitionDuration=0.18s,
      children=[
        Backdrop(variant="bokeh-particles"),
        CursorClick(from="bottom-left", to="center", clickAt=0.6s, label="Launch", style="pointer"),
        NodeFlow(
          nodes=[{ label: "Prompt", sublabel: "OpenUI" }, { label: "Compile", sublabel: "AST" }, { label: "Render", sublabel: "60fps" }],
          direction="horizontal",
          beamStyle="pulse",
          activeIndex=1
        )
      ]
    )
    s3 = Scene(
      duration=2.5s,
      transition="whip-right",
      children=[
        Backdrop(variant="spotlight-sweep"),
        TimelineUI(
          title="Keyframes",
          playheadSpeed=1.2,
          tracks=[{ label: "Camera", start: 0, end: 0.8, keyframes: [0.1, 0.5] }]
        ),
        VectorStage(preset="bezier-editor", speed=1.4, label="Ease", intensity=0.9, enter="flip-3d")
      ]
    )
    s4 = Scene(
      duration=2.0s,
      transition="whip-up",
      children=[
        Backdrop(variant="flash-strobe"),
        AudioWave(style="bars", bars=24, intensity=0.85, label="Master", enter="glitch-cut"),
        ChatBubble(prompt="Build a launch reel", reply="Compiling 6 scenes...", typing=true, bubbleTheme="dark")
      ]
    )
    s5 = Scene(
      duration=2.2s,
      transition="split-curtain",
      children=[
        CompareSplit(
          leftLabel="Before",
          rightLabel="After",
          sweepFrom=0.2,
          sweepTo=0.8,
          left=[Badge("LEGACY")],
          right=[Badge("KINTAX v2.5", tone="accent")]
        )
      ]
    )
    s6 = Scene(
      duration=1.5s,
      transition="shutter-slice",
      children=[KineticText("DONE", variant="hero")]
    )
  `;

  const tl = compileOpenUI(v25Script);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.warnings.length, 0);
  assert.equal(tl.theme, "katana-crimson");
  assert.deepEqual(tl.postFx, {
    bloom: 0.45,
    chromatic: 0.2,
    grain: 0.04,
    vignette: 0.35,
    letterbox: true,
  });
  assert.equal(tl.scenes.length, 6);

  const s1 = tl.scenes[0];
  assert.equal(s1.duration, 0.4);
  assert.equal(s1.flashColor, "#FF2A3B");
  assert.equal(s1.camera?.motion, "whip-zoom");
  assert.equal(s1.camera?.shakeAt, 0.1);
  assert.equal(s1.camera?.shakeIntensity, 0.85);
  assert.equal(s1.camera?.shakeDuration, 0.25);
  assert.equal(s1.backdrop?.variant, "perspective-grid");

  // Verify Apple Keynote & Cyber Terminal themes compile cleanly too
  assert.equal(compileOpenUI(`root = Video(theme="apple-keynote", scenes=[s1])\ns1 = Scene(duration=1s, children=[Badge("OS")])`).theme, "apple-keynote");
  assert.equal(compileOpenUI(`root = Video(theme="cyber-terminal", scenes=[s1])\ns1 = Scene(duration=1s, children=[Badge("SYS")])`).theme, "cyber-terminal");
});


