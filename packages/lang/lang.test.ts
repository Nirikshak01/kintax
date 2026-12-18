import test from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_PROMPT_EXAMPLE,
  compileAst,
  compileOpenUI,
  createOpenUIStreamParser,
  getOpenUISystemPrompt,
  isRule5Valid,
  kintaxLibrary,
  parseOpenUI,
  parseOpenUIWithCore,
  SAMPLE_BROKEN_OUI,
  SAMPLE_COMPLETE_OUI,
  SAMPLE_STREAMING_PARTIAL_OUI,
  SUPPORTED_COMPONENTS,
} from "./index";

test("SAMPLE_COMPLETE_OUI passes Rule 5 validation and compiles with transition overlap, statement IDs, SFX cues, and image assets", () => {
  const { coreResult, program } = parseOpenUIWithCore(SAMPLE_COMPLETE_OUI);
  assert.ok(coreResult.root !== null);
  assert.equal(coreResult.meta.errors.length, 0);
  assert.equal(coreResult.meta.unresolved.length, 0);
  assert.equal(isRule5Valid(coreResult), true);

  const timeline = compileAst(program);
  assert.equal(timeline.errors.length, 0);
  assert.equal(timeline.warnings.length, 0);
  assert.equal(timeline.valid, true);
  assert.equal(timeline.hasRoot, true);
  assert.deepEqual(timeline.unresolved, []);
  assert.equal(timeline.isStreamingPartial, false);
  assert.equal(timeline.aspect, "9:16");
  assert.equal(timeline.theme, "editorial-light");
  assert.equal(timeline.fps, 30);
  assert.equal(timeline.bgm, "upbeat-editorial-pulse");
  assert.equal(timeline.bgmVolume, 0.35);

  assert.equal(timeline.scenes.length, 2);

  // Scene 1: 0s -> 3.5s
  const s1 = timeline.scenes[0];
  assert.equal(s1.id, "s1");
  assert.equal(s1.startTime, 0);
  assert.equal(s1.endTime, 3.5);
  assert.equal(s1.camera?.motion, "push-in");
  assert.equal(s1.backdrop?.variant, "grid");

  // Element IDs derive from OpenUI statement assignments
  const stack = s1.children.find((c) => c.kind === "CenterStack");
  assert.ok(stack && stack.kind === "CenterStack");
  assert.equal(stack.children[0].id, "heroBadge");
  assert.equal(stack.children[1].id, "heroHeadline");
  assert.equal(stack.children[2].id, "heroCutout");

  // Scene 2: overlaps by 0.5s transitionDuration => starts at 3.0s, ends at 7.0s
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

test("Statement assignment assigns explicit component IDs (copyBtn = Badge('Copy'))", () => {
  const script = `
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(2.5, [
      CenterStack([copyBtn])
    ])
    copyBtn = Badge("Copy", "accent")
  `;
  const tl = compileOpenUI(script);
  assert.equal(tl.valid, true);
  const stack = tl.scenes[0].children[0];
  assert.equal(stack.kind, "CenterStack");
  if (stack.kind === "CenterStack") {
    assert.equal(stack.children[0].id, "copyBtn");
  }
});

test("SAMPLE_BROKEN_OUI fails Rule 5 without throwing and reports structured diagnostics", () => {
  const { coreResult, program } = parseOpenUIWithCore(SAMPLE_BROKEN_OUI);
  assert.equal(isRule5Valid(coreResult), false);
  assert.ok(coreResult.meta.errors.length > 0);
  assert.ok(coreResult.meta.unresolved.includes("missingScene"));

  const timeline = compileAst(program);
  assert.equal(timeline.valid, false);
  assert.equal(timeline.aspect, "16:9");
  assert.equal(timeline.theme, "midnight-saas");
  assert.equal(timeline.scenes.length, 2);

  // Clamped negative duration on s2
  assert.equal(timeline.scenes[1].duration, 0.5);
  // Invalid transition was pruned by schema validation and defaults to "cut"
  assert.equal(timeline.scenes[1].transition, "cut");

  const errorCodes = new Set(timeline.errors.map((e) => e.code));
  assert.ok(errorCodes.has("FORBIDDEN_COORDINATE_PROP"));
  assert.ok(errorCodes.has("UNKNOWN_COMPONENT"));
  assert.ok(errorCodes.has("TYPE_MISMATCH"));
  assert.ok(errorCodes.has("UNRESOLVED_REFERENCE"));
  assert.ok(errorCodes.has("INVALID_SCENE_DURATION"));
});

test("Streaming parser handles partial scripts and renders placeholder scenes for unresolved scene refs", () => {
  const session = createOpenUIStreamParser();
  const partialBundle = session.set(SAMPLE_STREAMING_PARTIAL_OUI, false);
  const partialTimeline = compileAst(partialBundle.program);

  assert.equal(partialTimeline.isStreamingPartial, true);
  assert.equal(partialTimeline.aspect, "9:16");
  assert.equal(partialTimeline.theme, "poster-pop");
  assert.ok(partialTimeline.scenes.length >= 1);
  assert.equal(partialTimeline.scenes[0].id, "s1");

  // Unresolved scene ref while streaming renders a placeholder scene; when complete, Rule 5 flags it
  const pendingSource = `root = Video("16:9", "editorial-light", [s1, s2])\ns1 = Scene(2.4, [Badge("Ready")])`;
  const streamSession = createOpenUIStreamParser();
  const streamingBundle = streamSession.set(pendingSource, false);
  const streamingTl = compileAst(streamingBundle.program);
  assert.equal(streamingTl.scenes.length, 2);
  assert.equal(streamingTl.scenes[0].isPlaceholder, undefined);
  assert.equal(streamingTl.scenes[1].id, "s2");
  assert.equal(streamingTl.scenes[1].isPlaceholder, true);

  const finalBundle = streamSession.set(pendingSource, true);
  const finalTl = compileAst(finalBundle.program);
  assert.equal(finalTl.valid, false);
  assert.deepEqual(finalTl.unresolved, ["s2"]);
  assert.ok(finalTl.errors.some((e) => e.code === "UNRESOLVED_REFERENCE"));
});

test("Character-by-character streaming simulation never throws across entire SAMPLE_COMPLETE_OUI", () => {
  const session = createOpenUIStreamParser();
  for (let i = 0; i <= SAMPLE_COMPLETE_OUI.length; i += 5) {
    const slice = SAMPLE_COMPLETE_OUI.slice(0, i);
    const bundle = session.set(slice, i === SAMPLE_COMPLETE_OUI.length);
    const tl = compileAst(bundle.program);
    assert.ok(Array.isArray(tl.scenes));
    assert.ok(tl.duration >= 0);
  }
  const doneBundle = session.set(SAMPLE_COMPLETE_OUI, true);
  const doneTl = compileAst(doneBundle.program);
  assert.equal(doneTl.valid, true);
  assert.equal(doneTl.scenes.length, 2);
});

test("All library components compile cleanly and extract subtitles & videoClips", () => {
  const script = `
    root = Video("1:1", "nothing-mono", [s1], {
      fps: 60,
      bgm: "modular-clock",
      bgmVolume: 0.35,
      subtitles: subs
    })
    subs = SubtitleTrack([{ text: "Hello world", start: 0, end: 2, highlight: "world" }], "karaoke")
    s1 = Scene(5, [
      Camera("ken-burns", 0.6),
      Backdrop("dots"),
      GlowOrb("#D71921", "center"),
      CenterStack([
        specBadge,
        monoTitle,
        ribbon,
        retroPhoto,
        accMetric,
        splitDonut,
        phoneMock,
        codeCard,
        SketchAnnotate("box", [KineticText("Pinned", "caption")]),
        broll
      ]),
      BentoGrid([
        Badge("One", "neutral", { sfx: "tick-1" }),
        Badge("Two", "neutral", { sfx: "tick-2" })
      ], 2, { stagger: 0.2 }),
      PosterGrid([
        MediaCutout(null, "card", { src: "https://example.com/a.png" }),
        MediaCutout(null, "card", { src: "https://example.com/b.png" })
      ], 2, { tilt: 3 }),
      Split([Badge("L")], [Badge("R")], { ratio: "50-50" })
    ])
    specBadge = Badge("SPEC", "outline")
    monoTitle = KineticText("Nothing Mono", "mono", { enter: "scramble" })
    ribbon = Ticker(["ALPHA", "BETA", "GAMMA"], "bar", { speed: 1.5 })
    retroPhoto = MediaCutout("retro hardware", "polaroid", { frame: "sticker" })
    accMetric = MetricCounter(99.4, "Accuracy", { suffix: "%", decimals: 1 })
    splitDonut = Chart("donut", [{ label: "A", value: 60 }, { label: "B", value: 40 }])
    phoneMock = DeviceFrame("phone", [Badge("INSIDE")], { title: "Preview" })
    codeCard = CodeBlock("const x = t * 60;", "ts", { typing: true })
    broll = VideoClip("https://example.com/clip.mp4", { trimStart: 1.2, fit: "cover", dim: 0.3, blur: 2, rounded: true })
  `;

  const { coreResult, program } = parseOpenUIWithCore(script);
  assert.equal(isRule5Valid(coreResult), true);

  const tl = compileAst(program);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.aspect, "1:1");
  assert.equal(tl.theme, "nothing-mono");
  assert.equal(tl.fps, 60);
  assert.equal(tl.bgm, "modular-clock");
  assert.equal(tl.bgmVolume, 0.35);
  assert.ok(tl.subtitles);
  assert.equal(tl.subtitles.id, "subs");
  assert.equal(tl.subtitles.cues.length, 1);

  const s1 = tl.scenes[0];
  assert.equal(s1.camera?.motion, "ken-burns");
  assert.equal(s1.backdrop?.variant, "dots");
  assert.equal(tl.imageAssets.length, 3);
  assert.equal(tl.videoClips.length, 1);
  assert.equal(tl.videoClips[0].id, "broll");
  assert.equal(tl.videoClips[0].src, "https://example.com/clip.mp4");
  assert.equal(tl.videoClips[0].trimStart, 1.2);

  // BentoGrid stagger: 0s -> tick-1, 0.2s -> tick-2
  assert.deepEqual(
    tl.audioCues.map((c) => ({ time: c.time, sfx: c.sfx })),
    [
      { time: 0, sfx: "tick-1" },
      { time: 0.2, sfx: "tick-2" },
    ]
  );

  // Verify SUPPORTED_COMPONENTS registry length (40 semantic components)
  assert.equal(SUPPORTED_COMPONENTS.length, 40);
  assert.equal(Object.keys(kintaxLibrary.components).length, 40);
});

test("Circular references are caught safely without infinite recursion", () => {
  const circular = `
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(3, [a])
    a = CenterStack([b])
    b = CenterStack([a])
  `;
  const tl = compileOpenUI(circular);
  assert.equal(tl.valid, false);
  assert.ok(tl.errors.some((e) => e.code === "CIRCULAR_REFERENCE"));
  assert.equal(tl.scenes.length, 1);
});

test("getOpenUISystemPrompt uses kintaxLibrary.prompt(), covers all 40 components, and passes Rule 5 on its canonical example", () => {
  const prompt = getOpenUISystemPrompt("whoosh-fast, pop-ui, sub-slam");

  assert.ok(prompt.includes("whoosh-fast, pop-ui, sub-slam"));
  for (const comp of SUPPORTED_COMPONENTS) {
    assert.ok(prompt.includes(comp), `Prompt missing component: ${comp}`);
  }
  assert.ok(prompt.includes("katana-crimson"));
  assert.ok(prompt.includes("apple-keynote"));
  assert.ok(prompt.includes("postFx"));
  assert.ok(prompt.includes("shakeIntensity"));

  const { coreResult, program } = parseOpenUIWithCore(CANONICAL_PROMPT_EXAMPLE);
  assert.equal(isRule5Valid(coreResult), true);
  const compiled = compileAst(program);
  assert.equal(compiled.valid, true);
  assert.equal(compiled.errors.length, 0);
  assert.equal(compiled.warnings.length, 0);
  assert.equal(compiled.scenes.length, 2);

  // Also ensure parseOpenUI accepts pre-computed coreResult
  const parsedFromCore = parseOpenUI(CANONICAL_PROMPT_EXAMPLE, { coreResult });
  assert.equal(parsedFromCore.hasRoot, true);
});

test("OpenUI Lang v2.5.1 positional syntax compiles all 7 Phase 3 components, themes, transitions, enter anims, postFx, and fast 0.4s scenes cleanly", () => {
  const v25Script = `
    root = Video("16:9", "katana-crimson", [s1, s2, s3, s4, s5, s6], {
      fps: 60,
      postFx: { bloom: 0.45, chromatic: 0.2, grain: 0.04, vignette: 0.35, letterbox: true }
    })
    s1 = Scene(0.4, [
      Camera("whip-zoom", 0.8, { shakeAt: 0.1, shakeIntensity: 0.85, shakeDuration: 0.25 }),
      Backdrop("perspective-grid"),
      CenterStack([
        KineticText("KATANA", "poster-slam", { enter: "slam-blur", viewfinder: true, bloom: true }),
        KineticText("VELOCITY", "outline-stroke", { enter: "stretch-x" })
      ])
    ], { transition: "flash-slam", transitionDuration: 0.2, flashColor: "#FF2A3B" })
    s2 = Scene(2.5, [
      Backdrop("bokeh-particles"),
      flow2,
      cur2
    ], { transition: "whip-left", transitionDuration: 0.18 })
    flow2 = NodeFlow(
      [{ label: "Prompt", sublabel: "OpenUI" }, { label: "Compile", sublabel: "AST" }, { label: "Render", sublabel: "60fps" }],
      { direction: "horizontal", beamStyle: "pulse", activeIndex: 1 }
    )
    cur2 = CursorClick("flow2", 1.5, "Launch", { from: "bottom-left", style: "pointer" })
    s3 = Scene(2.5, [
      Backdrop("spotlight-sweep"),
      TimelineUI(
        [{ label: "Camera", start: 0, end: 0.8, keyframes: [0.1, 0.5] }],
        "Keyframes",
        { playheadSpeed: 1.2 }
      ),
      VectorStage("bezier-editor", "Ease", { speed: 1.4, intensity: 0.9, enter: "flip-3d" })
    ], { transition: "whip-right" })
    s4 = Scene(2.0, [
      Backdrop("flash-strobe"),
      AudioWave("bars", "Master", { bars: 24, intensity: 0.85, enter: "glitch-cut" }),
      ChatBubble("Build a launch reel", "Compiling 6 scenes...", { typing: true, theme: "dark" })
    ], { transition: "whip-up" })
    s5 = Scene(2.2, [
      CompareSplit(
        [Badge("LEGACY")],
        [Badge("KINTAX v2.5", "accent")],
        { leftLabel: "Before", rightLabel: "After", sweepFrom: 0.2, sweepTo: 0.8 }
      )
    ], { transition: "split-curtain" })
    s6 = Scene(1.5, [
      KineticText("DONE", "hero")
    ], { transition: "shutter-slice" })
  `;

  const { coreResult, program } = parseOpenUIWithCore(v25Script);
  assert.equal(isRule5Valid(coreResult), true);

  const tl = compileAst(program);
  assert.equal(tl.valid, true);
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
  assert.equal(
    compileOpenUI(`root = Video("16:9", "apple-keynote", [s1])\ns1 = Scene(1, [Badge("OS")])`).theme,
    "apple-keynote"
  );
  assert.equal(
    compileOpenUI(`root = Video("16:9", "cyber-terminal", [s1])\ns1 = Scene(1, [Badge("SYS")])`).theme,
    "cyber-terminal"
  );
});

test("W2: CursorClick(target, clickAt, label) validates same-scene targets, early clicks, fallback opts, and clickAt SFX", () => {
  const validScript = `
    root = Video("16:9", "midnight-saas", [s1, s2])
    s1 = Scene(1.5, [Badge("Intro")])
    s2 = Scene(3.0, [stack, cur])
    stack = CenterStack([copyBtn])
    copyBtn = Badge("Copy")
    cur = CursorClick("copyBtn", 1.8, "Copied!", { sfx: "pop-crisp" })
  `;
  const validTl = compileOpenUI(validScript);
  assert.equal(validTl.valid, true);
  assert.equal(validTl.errors.length, 0);
  assert.equal(validTl.warnings.length, 0);
  const curNode = validTl.scenes[1].children.find((c) => c.kind === "CursorClick");
  assert.ok(curNode && curNode.kind === "CursorClick");
  assert.equal(curNode.target, "copyBtn");
  assert.equal(curNode.clickAt, 1.8);
  assert.equal(curNode.label, "Copied!");
  // Click SFX fires at sceneStartTime (1.5) + clickAt (1.8) = 3.3s
  assert.equal(validTl.audioCues.length, 1);
  assert.equal(validTl.audioCues[0].time, 3.3);
  assert.equal(validTl.audioCues[0].sfx, "pop-crisp");

  // Target in wrong scene or missing -> CURSOR_TARGET_NOT_FOUND warning
  const missingTargetTl = compileOpenUI(`
    root = Video("16:9", "editorial-light", [s1, s2])
    s1 = Scene(2.0, [copyBtn])
    copyBtn = Badge("Copy")
    s2 = Scene(3.0, [Badge("Next"), cur])
    cur = CursorClick("copyBtn", 1.8, "Copied!")
  `);
  assert.ok(
    missingTargetTl.warnings.some((w) => w.code === "CURSOR_TARGET_NOT_FOUND"),
    "Expected CURSOR_TARGET_NOT_FOUND warning when target is in a different scene"
  );

  // Click earlier than 0.6s after target finished entering -> CURSOR_CLICK_TOO_EARLY warning
  const earlyClickTl = compileOpenUI(`
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(2.5, [copyBtn, cur])
    copyBtn = Badge("Copy")
    cur = CursorClick("copyBtn", 0.5, "Too fast")
  `);
  assert.ok(
    earlyClickTl.warnings.some((w) => w.code === "CURSOR_CLICK_TOO_EARLY"),
    "Expected CURSOR_CLICK_TOO_EARLY warning when clickAt < enterEnd + 0.6s"
  );

  // Fallback from/to in opts when no target is provided
  const fallbackTl = compileOpenUI(`
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(2.5, [Badge("Hello"), cur])
    cur = CursorClick(null, 1.4, "Corner", { from: "top-left", to: "bottom-right" })
  `);
  assert.equal(fallbackTl.errors.length, 0);
  assert.equal(fallbackTl.warnings.length, 0);
  const fbNode = fallbackTl.scenes[0].children.find((c) => c.kind === "CursorClick");
  assert.ok(fbNode && fbNode.kind === "CursorClick");
  assert.equal(fbNode.target, undefined);
  assert.equal(fbNode.from, "top-left");
  assert.equal(fbNode.to, "bottom-right");
});

test("Phase 2 precision layout primitives (Overlay, Pin, SafeZone) and Camera(follow) compile & validate cleanly", () => {
  const script = `
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(4, [
      Camera("static", 0.5, { follow: "heroCard", followZoom: 1.45, followFrom: 0.4, followDuration: 0.8 }),
      MediaCutout("studio desk", "full-bleed", { mode: "background" }),
      SafeZone([
        heroCard,
        VectorStage("radar", "SCAN", { labelPosition: "outside-bottom", labelGap: 2.0 })
      ], { justify: "center", align: "center", gap: "lg" }),
      Overlay([Badge("LIVE HUD")], { space: "screen", anchor: "top-right", x: 94, y: 6, zIndex: 40 }),
      Pin("heroCard", "bottom-right", [Badge("PINNED")], { gap: 10, align: "end", offsetX: 4, offsetY: -2 })
    ], { padding: "none" })
    heroCard = KineticText("Precision Launch", "hero")
  `;
  const tl = compileOpenUI(script);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.warnings.length, 0);
  const s1 = tl.scenes[0];
  assert.equal(s1.camera?.follow, "heroCard");
  assert.equal(s1.camera?.followZoom, 1.45);
  assert.ok(s1.children.some((c) => c.kind === "Overlay" && c.space === "screen"));
  assert.ok(s1.children.some((c) => c.kind === "Pin" && c.target === "heroCard" && c.edge === "bottom-right"));
  assert.ok(s1.children.some((c) => c.kind === "SafeZone" && c.justify === "center"));

  // Missing Pin / Callout / Camera follow target emits warning
  const missingTl = compileOpenUI(`
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(3, [
      Camera("static", 0.5, { follow: "ghostId" }),
      Pin("ghostId", "top", [Badge("Lost")]),
      Callout("ghostId", "Lost Callout")
    ])
  `);
  assert.ok(missingTl.warnings.some((w) => w.code === "PIN_TARGET_NOT_FOUND"));
  assert.ok(missingTl.warnings.some((w) => w.code === "CALLOUT_TARGET_NOT_FOUND"));
  assert.ok(missingTl.warnings.some((w) => w.code === "CAMERA_FOLLOW_TARGET_NOT_FOUND"));
});

test("Phase 3 (v3.0) 10 universal components pass official @openuidev/lang-core Rule 5, compile cleanly, and emit AudioCue & validation warnings", () => {
  const script = `
    root = Video("16:9", "midnight-saas", [s1, s2])
    s1 = Scene(4.0, [
      bgMedia,
      CenterStack([
        heroIcon,
        logos,
        cmdPill,
        richHeadline,
        promptBox,
        selBox,
        depthTunnel
      ]),
      calloutNote,
      cur,
      cue1,
      cue2
    ], { padding: "none" })
    bgMedia = MediaBg("asset://bg/studio-dark", { opacity: 0.35, blur: 4, tint: "rgba(10,12,20,0.4)", fit: "cover", kenBurns: "zoom-in" })
    heroIcon = Icon("terminal", { size: 48, color: "#D97757", bg: "#1E293B", shape: "circle", anim: "pulse" })
    logos = LogoRow([{ src: "/logos/claude.png", label: "Claude", rounded: true }, { src: "/logos/codex.svg", label: "Codex" }], { size: 44, gap: 24, style: "pill", stagger: 0.08 })
    cmdPill = CommandPill("curl -fsSL https://kintax.studio/install.sh | sh", { copyLabel: "Copy", copiedLabel: "Copied!", copyAt: 2.2, prefix: "$", theme: "dark" })
    richHeadline = RichText("**Build** *cinematic* {{videos}} ~~slowly~~ [fast]", { align: "center", size: "lg", wordStagger: 0.04 })
    promptBox = PromptBox("Make a {{launch}} video @kintax", { submitAt: 2.4, chips: ["16:9", "60fps"], buttonLabel: "Generate" })
    selBox = SelectionBox([Badge("LAYER 01", "accent")], { color: "#38BDF8", label: "Hero Frame", handles: true, showDimensions: true, dimensions: "1080 × 1920" })
    depthTunnel = DepthStack(["LAYERS.", "KEYFRAMES.", "NO CODE."], { copies: 5, depth: 1.0, speed: 1.2, accentLast: true })
    calloutNote = Callout("cmdPill", "Auto-targets :copy", { edge: "top-right", dx: 90, dy: -60, color: "#38BDF8" })
    cur = CursorClick("cmdPill", 2.1, "Copied!", { from: "bottom-right" })
    cue1 = AudioCue(0.4, "whoosh-tech", { volume: 0.7, duckGroup: "none" })
    cue2 = AudioCue(1.8, "asset://sfx/pop-crisp", { volume: 0.85, duckGroup: "vo" })

    s2 = Scene(2.5, [
      MediaBg("https://example.com/demo.mp4", { trimStart: 1.5, kenBurns: "pan", muted: true }),
      Icon("check-circle", { anim: "bounce" })
    ])
  `;

  const { coreResult, program } = parseOpenUIWithCore(script);
  assert.equal(isRule5Valid(coreResult), true);

  const tl = compileAst(program);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.warnings.length, 0);

  // AudioCue metadata sorted deterministically by global timestamp
  assert.deepEqual(
    tl.audioCues.map((c) => ({ time: c.time, sfx: c.sfx, volume: c.volume, duckGroup: c.duckGroup })),
    [
      { time: 0.4, sfx: "whoosh-tech", volume: 0.7, duckGroup: "none" },
      { time: 1.8, sfx: "asset://sfx/pop-crisp", volume: 0.85, duckGroup: "vo" },
    ]
  );

  // Image assets extracted from MediaBg (image) + LogoRow items; video MediaBg extracted into videoClips
  assert.ok(tl.imageAssets.some((a) => a.src === "asset://bg/studio-dark"));
  assert.ok(tl.imageAssets.some((a) => a.src === "/logos/claude.png"));
  assert.ok(tl.videoClips.some((v) => v.src === "https://example.com/demo.mp4" && v.trimStart === 1.5));

  // Unknown Icon emits UNKNOWN_ICON warning without failing compilation
  const unknownIconTl = compileOpenUI(`
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(2, [Icon("definitely-not-a-lucide-icon")])
  `);
  assert.equal(unknownIconTl.valid, true);
  assert.ok(unknownIconTl.warnings.some((w) => w.code === "UNKNOWN_ICON"));
});

test("Phase 4 themes, per-scene bgAsset/accent, transitions, Pro effects, bpm, and kinetic motion presets compile via @openuidev/lang-core", () => {
  const newThemes = [
    "linear-obsidian",
    "swiss-minimal",
    "editorial-serif",
    "bold-ad-pop",
    "luxury-gold",
    "blueprint-tech",
    "retro-synth",
  ] as const;

  for (const t of newThemes) {
    const { coreResult, program } = parseOpenUIWithCore(`
      root = Video("16:9", "${t}", [s1], { bpm: 128 })
      s1 = Scene(2.0, [KineticText("Theme Check", "hero", { enter: "letter-stretch" })])
    `);
    assert.equal(isRule5Valid(coreResult), true, `Theme ${t} failed Rule 5`);
    const tl = compileAst(program);
    assert.equal(tl.valid, true);
    assert.equal(tl.theme, t);
    assert.equal(tl.bpm, 128);
  }

  const proScript = `
    root = Video("16:9", "linear-obsidian", [s1, s2, s3, s4, s5, s6, s7, s8, s9], {
      fps: 30,
      bpm: 132,
      postFx: { bloom: 0.3, effects: ["halftone-dots", "laser-sweep"] }
    })
    s1 = Scene(2.0, [
      CenterStack([
        KineticText("STRETCH", "hero", { enter: "letter-stretch" }),
        RichText("Word **Pop** {{Sync}}", { enter: "word-stagger-pop" })
      ])
    ], {
      bgAsset: "asset://bg/grid-dark",
      accent: "#F43F5E",
      effects: ["duotone-grade", "depth-of-field-blur"]
    })
    s2 = Scene(2.0, [
      CenterStack([
        flowA,
        KineticText("BEAT", "poster-slam", { enter: "beat-pulse" })
      ])
    ], { transition: "zoom-punch-in", transitionDuration: 0.35, effects: ["rgb-glitch-burst"] })
    flowA = NodeFlow([{ label: "In" }, { label: "Out" }], { enter: "svg-draw-on" })
    s3 = Scene(2.0, [Badge("OUT")], { transition: "zoom-punch-out", transitionDuration: 0.35, effects: ["diagonal-wipe-mask"] })
    s4 = Scene(2.0, [Badge("CRASH")], { transition: "crash-zoom-blur", transitionDuration: 0.35, effects: ["circle-iris-mask"] })
    s5 = Scene(2.0, [Badge("SLASH")], { transition: "diagonal-slash", transitionDuration: 0.35 })
    s6 = Scene(2.0, [Badge("GLITCH")], { transition: "rgb-glitch-cut", transitionDuration: 0.3 })
    s7 = Scene(2.0, [Badge("FLIP")], { transition: "page-flip-3d", transitionDuration: 0.4 })
    s8 = Scene(2.0, [Badge("PUSH")], { transition: "card-push", transitionDuration: 0.35 })
    s9 = Scene(2.0, [Badge("DOWN")], { transition: "whip-down", transitionDuration: 0.3 })
  `;

  const { coreResult, program } = parseOpenUIWithCore(proScript);
  assert.equal(isRule5Valid(coreResult), true);
  const tl = compileAst(program);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.warnings.length, 0);
  assert.equal(tl.bpm, 132);
  assert.deepEqual(tl.postFx?.effects, ["halftone-dots", "laser-sweep"]);
  assert.equal(tl.scenes[0].bgAsset, "asset://bg/grid-dark");
  assert.equal(tl.scenes[0].accent, "#F43F5E");
  assert.deepEqual(tl.scenes[0].effects, ["duotone-grade", "depth-of-field-blur"]);
  assert.ok(tl.imageAssets.some((a) => a.src === "asset://bg/grid-dark"));
});

test("v3.0.0 schema & compiler fixes: KineticText kicker + size, CommandPill fit, LogoRow { name }, and examples/v3-showcase.oui", async () => {
  const script = `
    root = Video("16:9", "linear-obsidian", [s1])
    s1 = Scene(4.0, [
      CenterStack([
        kick,
        heroCustom,
        pillWrap,
        pillDefault,
        nameLogos
      ])
    ])
    kick = KineticText("INTRODUCING KINTAX", "kicker")
    heroCustom = KineticText("BIGGER", "hero", { size: 96 })
    pillWrap = CommandPill("curl -fsSL https://kintax.studio/install.sh | sh", { fit: "wrap" })
    pillDefault = CommandPill("curl -fsSL https://kintax.studio/install.sh | sh")
    nameLogos = LogoRow([
      { name: "code", label: "OpenUI" },
      { name: "sparkles", label: "Monid" },
      { src: "/logos/claude.png", label: "Claude" }
    ], { style: "pill" })
  `;
  const { coreResult, program } = parseOpenUIWithCore(script);
  assert.equal(isRule5Valid(coreResult), true);

  const tl = compileAst(program);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.warnings.length, 0);

  const stack = tl.scenes[0].children[0];
  assert.equal(stack.kind, "CenterStack");
  if (stack.kind === "CenterStack") {
    const [k, h, pw, pd, lr] = stack.children;
    assert.equal(k.kind, "KineticText");
    if (k.kind === "KineticText") assert.equal(k.variant, "kicker");
    assert.equal(h.kind, "KineticText");
    if (h.kind === "KineticText") assert.equal(h.size, 96);
    assert.equal(pw.kind, "CommandPill");
    if (pw.kind === "CommandPill") assert.equal(pw.fit, "wrap");
    assert.equal(pd.kind, "CommandPill");
    if (pd.kind === "CommandPill") assert.equal(pd.fit, "shrink");
    assert.equal(lr.kind, "LogoRow");
    if (lr.kind === "LogoRow") {
      assert.equal(lr.items[0].name, "code");
      assert.equal(lr.items[0].src, undefined);
      assert.equal(lr.items[2].src, "/logos/claude.png");
    }
  }
  // Only external/asset:// src images should be extracted as imageAssets (Lucide icons skip extraction)
  assert.equal(tl.imageAssets.length, 1);
  assert.equal(tl.imageAssets[0].src, "/logos/claude.png");

  // Also compile examples/v3-showcase.oui cleanly with 0 errors and 0 warnings
  const fs = await import("node:fs");
  const path = await import("node:path");
  const showcasePath = path.resolve(process.cwd(), "examples/v3-showcase.oui");
  const showcaseSource = fs.readFileSync(showcasePath, "utf8");
  const showcaseCore = parseOpenUIWithCore(showcaseSource);
  assert.equal(isRule5Valid(showcaseCore.coreResult), true);
  const showcaseTl = compileAst(showcaseCore.program);
  assert.equal(showcaseTl.valid, true);
  assert.equal(showcaseTl.errors.length, 0);
  assert.equal(showcaseTl.warnings.length, 0);
  assert.equal(showcaseTl.scenes.length, 4);
});

test("v3.0.1 compiler fixes: transition='cut' enforces zero overlap, LogoRow warns UNKNOWN_ICON & preserves string icons, prompt uses manifest IDs", () => {
  const cutTl = compileOpenUI(`
    root = Video("16:9", "linear-obsidian", [s1, s2])
    s1 = Scene(2.0, [KineticText("Scene One", "title")])
    s2 = Scene(2.0, [KineticText("Scene Two", "title")], { transition: "cut", transitionDuration: 0.5 })
  `);
  assert.equal(cutTl.valid, true);
  assert.equal(cutTl.scenes[1].transition, "cut");
  assert.equal(cutTl.scenes[1].transitionDuration, 0);
  assert.equal(cutTl.scenes[1].startTime, 2.0);
  assert.equal(cutTl.duration, 4.0);

  const logoWarnTl = compileOpenUI(`
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(2.0, [
      LogoRow(["code", "not-a-real-icon", { name: "also-missing", label: "Bad" }])
    ])
  `);
  assert.equal(logoWarnTl.valid, true);
  const unknownWarns = logoWarnTl.warnings.filter((w) => w.code === "UNKNOWN_ICON");
  assert.equal(unknownWarns.length, 2);
  const logoNode = logoWarnTl.scenes[0].children[0];
  assert.equal(logoNode.kind, "LogoRow");
  if (logoNode.kind === "LogoRow") {
    assert.equal(logoNode.items[0].name, "code");
    assert.equal(logoNode.items[0].src, undefined);
  }

  const defaultPrompt = getOpenUISystemPrompt();
  assert.ok(defaultPrompt.includes("whoosh_crisp_short"));
  assert.ok(defaultPrompt.includes("digital_lemonade"));
  assert.ok(defaultPrompt.includes("0..100"));
  assert.ok(defaultPrompt.includes("0..1"));
});

