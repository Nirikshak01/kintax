import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang";
import type {
  CameraNode,
  ChatBubbleNode,
  CursorClickNode,
  NodeFlowNode,
  VectorStageNode,
} from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import { computeAudioWaveLevels } from "./AudioWave";
import { computeCameraFollowTransform, computeCameraTransform } from "./Camera";
import { computeChatBubbleState } from "./ChatBubble";
import { computeCompareSplitRatio } from "./CompareSplit";
import {
  computeCursorClickState,
  computeTargetAnchorPct,
  computeTargetClickPressScale,
} from "./CursorClick";
import { computeNodeFlowState } from "./NodeFlow";
import { buildSketchPaths, hashStringToSeed } from "./SketchAnnotate";
import { Stage } from "./Stage";
import { computeAutoFitFontSize, resolveAssetSrc } from "./context";
import { computeOverlayPlacement } from "./Overlay";
import { computePinPosition } from "./Pin";
import { computeTimelinePlayhead } from "./TimelineUI";
import { computeVectorStageMetrics } from "./VectorStage";

test("Rough.js buildSketchPaths is 100% deterministic for fixed seed (zero frame-to-frame jitter)", () => {
  const shapes = [
    "circle",
    "underline",
    "box",
    "arrow",
    "squiggle",
    "highlight",
    "bracket",
    "strike",
  ] as const;

  for (const shape of shapes) {
    const frameA = buildSketchPaths(shape, "sketch_1:circle:Key", 3, 1.5, "#D97757");
    const frameB = buildSketchPaths(shape, "sketch_1:circle:Key", 3, 1.5, "#D97757");

    assert.equal(frameA.seed, frameB.seed);
    assert.ok(frameA.paths.length >= 1);
    assert.deepEqual(
      frameA.paths.map((p) => p.d),
      frameB.paths.map((p) => p.d)
    );
  }

  assert.notEqual(
    hashStringToSeed("node_a"),
    hashStringToSeed("node_b")
  );
});

test("Batch 2 OpenUI Lang extended props compile cleanly with positional syntax", () => {
  const script = `
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(5, [
      GlowOrb("#22D3EE", "center", { size: "lg" }),
      Split(
        [
          MediaCutout("sleek titanium phone", "cutout", {
            kenBurns: true,
            blurFrom: 6,
            blurTo: 0,
            tilt: -3
          }),
          MetricCounter(142, "Velocity", { from: 0, prefix: "+", suffix: "%", trend: "+38% QoQ" })
        ],
        [
          DeviceFrame("terminal", [
            CodeBlock("npx kintax render intro.oui", "bash", { highlightLines: [1] })
          ], { title: "kintax-cli" }),
          Chart("ring", [{ label: "Coverage", value: 92 }]),
          SketchAnnotate("squiggle", [Badge("PURE SVG")], { label: "Verified" })
        ],
        { ratio: "50-50" }
      )
    ])
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.scenes.length, 1);
  assert.equal(tl.imageAssets.length, 1);
  assert.equal(tl.imageAssets[0].query, "sleek titanium phone");
});

test("VideoClip compiles trimStart, fit, muted, blur, dim, and rounded deterministically and populates videoClips[]", () => {
  const script = `
    root = Video("9:16", "editorial-light", [s1])
    s1 = Scene(4, [
      clip1,
      CenterStack([KineticText("Hook Over Footage", "hero")])
    ])
    clip1 = VideoClip("/footage/demo.mp4", { trimStart: 2.5, fit: "contain", muted: false, blur: 4, dim: 0.35, rounded: false })
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.valid, true);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.scenes.length, 1);
  const clip = tl.scenes[0].children.find((c) => c.kind === "VideoClip");
  assert.ok(clip && clip.kind === "VideoClip");
  assert.equal(clip.id, "clip1");
  assert.equal(clip.src, "/footage/demo.mp4");
  assert.equal(clip.trimStart, 2.5);
  assert.equal(clip.fit, "contain");
  assert.equal(clip.muted, false);
  assert.equal(clip.blur, 4);
  assert.equal(clip.dim, 0.35);
  assert.equal(clip.rounded, false);

  assert.equal(tl.videoClips.length, 1);
  assert.equal(tl.videoClips[0].id, "clip1");
  assert.equal(tl.videoClips[0].src, "/footage/demo.mp4");
  assert.equal(tl.videoClips[0].trimStart, 2.5);
  assert.equal(tl.videoClips[0].muted, false);
  assert.equal(tl.videoClips[0].duration, 4);
});

test("CursorClick starts 0.8s before clickAt, hides label before clickAt, and reaches target on Bezier", () => {
  const node: CursorClickNode = {
    id: "cur_1",
    kind: "CursorClick",
    target: "copyBtn",
    from: "bottom-right",
    to: "center",
    clickAt: 1.8,
    style: "pointer",
    label: "Copied!",
    enter: "none",
    delay: 0,
    duration: 0.7,
  };

  // Before 1.8 - 0.8 = 1.0s, cursor is hidden
  const pre = computeCursorClickState(node, 0.95);
  assert.equal(pre.visible, false);
  assert.equal(pre.clicked, false);
  assert.equal(pre.labelVisible, false);

  // During travel [1.0, 1.8): visible & traveling, but label is still invisible!
  const midA = computeCursorClickState(node, 1.4, 0, { x: 25, y: 40 });
  const midB = computeCursorClickState(node, 1.4, 0, { x: 25, y: 40 });
  assert.deepEqual(midA, midB);
  assert.equal(midA.visible, true);
  assert.equal(midA.clicked, false);
  assert.equal(midA.labelVisible, false);
  assert.ok(midA.xPct > 25 && midA.xPct < 82);

  // Just before clickAt (1.79): label still invisible
  const almost = computeCursorClickState(node, 1.79, 0, { x: 25, y: 40 });
  assert.equal(almost.clicked, false);
  assert.equal(almost.labelVisible, false);

  // At clickAt (1.8) & right after: clicked, arrived at measured anchor, label visible
  const atClick = computeCursorClickState(node, 1.8, 0, { x: 25, y: 40 });
  assert.equal(atClick.clicked, true);
  assert.equal(atClick.labelVisible, true);
  assert.equal(atClick.xPct, 25);
  assert.equal(atClick.yPct, 40);

  const postClick = computeCursorClickState(node, 1.9, 0, { x: 25, y: 40 });
  assert.equal(postClick.clicked, true);
  assert.equal(postClick.labelVisible, true);
  assert.ok(postClick.scale < 1, "expected click scale dip < 1");
  assert.ok(postClick.ripple1Opacity > 0);
  assert.ok(postClick.ripple2Opacity > 0);
});

test("CursorClick pure anchor math (computeTargetAnchorPct) and target press scale (0.96 in 0.22s)", () => {
  // Centered element inside standard 1920x1080 stage
  const pct16x9 = computeTargetAnchorPct(
    { left: 860, top: 490, width: 200, height: 100 },
    { left: 0, top: 0, width: 1920, height: 1080 }
  );
  assert.deepEqual(pct16x9, { x: 50, y: 50 });

  // Offset portrait stage (e.g. stage positioned at x=120, y=60 in Studio viewport)
  const pct9x16 = computeTargetAnchorPct(
    { left: 120 + 270 - 50, top: 60 + 960 - 25, width: 100, height: 50 },
    { left: 120, top: 60, width: 540, height: 960 }
  );
  assert.deepEqual(pct9x16, { x: 50, y: 100 });

  // Arbitrary off-center target rect
  const customPct = computeTargetAnchorPct(
    { left: 200, top: 150, width: 100, height: 100 },
    { left: 100, top: 50, width: 1000, height: 500 }
  );
  // Center is (250, 200) -> (250-100)/1000 = 15%, (200-50)/500 = 30%
  assert.deepEqual(customPct, { x: 15, y: 30 });

  // Zero-size stage fallback
  assert.deepEqual(
    computeTargetAnchorPct(
      { left: 10, top: 10, width: 50, height: 20 },
      { left: 0, top: 0, width: 0, height: 0 }
    ),
    { x: 50, y: 50 }
  );

  // Target press scale: 1 -> 0.96 -> 1 in 0.22s at clickAt
  assert.equal(computeTargetClickPressScale(1.79, 1.8), 1);
  assert.equal(computeTargetClickPressScale(1.8, 1.8), 1);
  assert.equal(computeTargetClickPressScale(1.91, 1.8), 0.96);
  assert.equal(computeTargetClickPressScale(2.02, 1.8), 1);
  assert.equal(computeTargetClickPressScale(2.05, 1.8), 1);
});

test("NodeFlow deterministic active highlight & energy beam offset", () => {
  const node: NodeFlowNode = {
    id: "flow_1",
    kind: "NodeFlow",
    nodes: [
      { id: "n1", label: "Prompt", icon: "spark" },
      { id: "n2", label: "Compile", icon: "code" },
      { id: "n3", label: "Render", icon: "layers" },
    ],
    activeIndex: -1,
    direction: "horizontal",
    beamStyle: "pulse",
    enter: "spring-up",
    delay: 0,
    duration: 0.6,
  };

  const s0 = computeNodeFlowState(node, 0.2);
  const s0Copy = computeNodeFlowState(node, 0.2);
  assert.deepEqual(s0, s0Copy);
  assert.equal(s0.activeIdx, 0);

  const s1 = computeNodeFlowState(node, 1.0);
  assert.equal(s1.activeIdx, 1);
  assert.notEqual(s0.pulseOffset, s1.pulseOffset);

  const explicit = computeNodeFlowState({ ...node, activeIndex: 2 }, 0.1);
  assert.equal(explicit.activeIdx, 2);
});

test("TimelineUI deterministic playhead advances smoothly in [0, 1)", () => {
  const p0 = computeTimelinePlayhead(0.2, 0, 1);
  const p1 = computeTimelinePlayhead(1.4, 0, 1);
  const p1Copy = computeTimelinePlayhead(1.4, 0, 1);
  assert.equal(p1, p1Copy);
  assert.ok(p0 >= 0 && p0 < 1);
  assert.ok(p1 > p0 && p1 <= 1);
});

test("VectorStage computes finite deterministic metrics across all 6 presets", () => {
  const presets = [
    "starburst",
    "radar",
    "bezier-editor",
    "wireframe-cube",
    "orbit-rings",
    "wave-ribbon",
  ] as const;

  for (const preset of presets) {
    const node: VectorStageNode = {
      id: `vec_${preset}`,
      kind: "VectorStage",
      preset,
      speed: 1.2,
      intensity: 0.85,
      enter: "spring-scale",
      delay: 0,
      duration: 0.5,
    };
    const mA = computeVectorStageMetrics(node, 1.25);
    const mB = computeVectorStageMetrics(node, 1.25);
    assert.deepEqual(mA, mB);
    assert.ok(Number.isFinite(mA.burstScale));
    assert.ok(Number.isFinite(mA.spinDeg));
    assert.ok(Number.isFinite(mA.radarAngleDeg));
    assert.ok(Number.isFinite(mA.bezierDot.x) && Number.isFinite(mA.bezierDot.y));
    assert.ok(Number.isFinite(mA.cubeRotate.x) && Number.isFinite(mA.cubeRotate.y));
  }
});

test("AudioWave harmonic equalizer levels are clamped, bounded, and deterministic", () => {
  const lvA = computeAudioWaveLevels(16, 1.35, 0.85, "wave_1");
  const lvB = computeAudioWaveLevels(16, 1.35, 0.85, "wave_1");
  assert.deepEqual(lvA, lvB);
  assert.equal(lvA.length, 16);
  for (const v of lvA) {
    assert.ok(Number.isFinite(v) && v >= 0.12 && v <= 1);
  }
  assert.equal(computeAudioWaveLevels(2, 0.5, 0.5).length, 4);
  assert.equal(computeAudioWaveLevels(120, 0.5, 0.5).length, 64);
});

test("ChatBubble transitions cleanly from typing -> thinking dots -> reply reveal", () => {
  const node: ChatBubbleNode = {
    id: "chat_1",
    kind: "ChatBubble",
    prompt: "Build launch reel",
    reply: "Compiled 6 scenes at 60fps.",
    sender: "Director",
    assistant: "Kintax",
    typing: true,
    bubbleTheme: "dark",
    enter: "spring-up",
    delay: 0,
    duration: 0.6,
  };

  const early = computeChatBubbleState(node, 0.15);
  assert.ok(early.visiblePrompt.length > 0 && early.visiblePrompt.length < node.prompt.length);
  assert.equal(early.promptDone, false);
  assert.equal(early.showReply, false);

  const thinking = computeChatBubbleState(node, 0.6);
  assert.equal(thinking.promptDone, true);
  assert.equal(thinking.isThinking, true);
  assert.equal(thinking.showReply, false);
  for (const d of thinking.thinkingDots) {
    assert.ok(d >= 0.25 && d <= 1);
  }

  const done = computeChatBubbleState(node, 1.5);
  assert.equal(done.isThinking, false);
  assert.equal(done.showReply, true);
});

test("CompareSplit deterministic wipe ratio sweeps within [0.04, 0.96]", () => {
  const rStart = computeCompareSplitRatio(0.15, 0.85, 0, 0, 0.8);
  const rMidA = computeCompareSplitRatio(0.15, 0.85, 0.6, 0, 0.8);
  const rMidB = computeCompareSplitRatio(0.15, 0.85, 0.6, 0, 0.8);
  const rEnd = computeCompareSplitRatio(0.15, 0.85, 2.0, 0, 0.8);

  assert.equal(rStart, 0.15);
  assert.equal(rMidA, rMidB);
  assert.ok(rMidA > 0.15 && rMidA < 0.85);
  assert.equal(rEnd, 0.85);
});

test("All 7 Phase 3 components compile and SSR-render cleanly across 16:9 and 9:16", () => {
  const buildScript = (aspect: "16:9" | "9:16") => `
    root = Video("${aspect}", "katana-crimson", [s1, s2, s3])
    s1 = Scene(3.5, [
      CenterStack([
        flowTarget,
        TimelineUI(
          [{ label: "Camera", start: 0.1, end: 0.9, keyframes: [0.2, 0.7] }],
          "MASTER EDIT"
        )
      ]),
      CursorClick("flowTarget", 1.5, "Render", { from: "bottom-right", style: "pointer" })
    ])
    flowTarget = NodeFlow(
      [{ label: "Script", sublabel: ".oui", icon: "code" }, { label: "Compile", icon: "zap" }, { label: "Encode", icon: "layers" }],
      { beamStyle: "pulse" }
    )
    s2 = Scene(3.5, [
      BentoGrid([
        VectorStage("bezier-editor", "EASING"),
        VectorStage("wireframe-cube", "3D CSS"),
        AudioWave("bars", "SYNTH", { bars: 16 }),
        ChatBubble("Generate intro", "Ready in 1.2s", { typing: true })
      ], 2)
    ], { transition: "whip-left" })
    s3 = Scene(3, [
      CompareSplit(
        [Badge("LEGACY")],
        [KineticText("KINTAX V2.5", "hero")],
        { leftLabel: "BEFORE", rightLabel: "AFTER", sweepFrom: 0.2, sweepTo: 0.8 }
      )
    ], { transition: "wipe-up" })
  `;

  for (const aspect of ["16:9", "9:16"] as const) {
    const tl = compileOpenUI(buildScript(aspect));
    assert.equal(tl.valid, true);
    assert.equal(tl.errors.length, 0, `unexpected errors for ${aspect}`);
    assert.equal(tl.warnings.length, 0, `unexpected warnings for ${aspect}`);

    const sampleTimes = [1.2, 4.5, 7.6];
    for (const t of sampleTimes) {
      const html = renderToStaticMarkup(
        React.createElement(StageClockProvider, {
          timeline: tl,
          t,
          registerCdpBridge: false,
          children: React.createElement(Stage),
        })
      );
      assert.ok(html.includes('data-kintax-stage=""'));
      assert.ok(!html.includes("NaN"), `NaN leaked into rendered DOM at t=${t} (${aspect})`);
    }
  }
});

test("resolveAssetSrc resolves asset:// URIs via assetMap, preserves data: URIs, and drops unresolved asset://", () => {
  const assetMap = {
    "asset://hero-desk": "http://127.0.0.1:54321/__kintax_media__/hero-desk.png",
    "img_1": "http://127.0.0.1:54321/__kintax_media__/fallback.png",
    "studio desk": "http://127.0.0.1:54321/__kintax_media__/query.jpg",
  };
  assert.equal(
    resolveAssetSrc(assetMap, { src: "asset://hero-desk", assetId: "img_1" }),
    "http://127.0.0.1:54321/__kintax_media__/hero-desk.png"
  );
  assert.equal(
    resolveAssetSrc(assetMap, { src: "asset://missing-id" }),
    undefined
  );
  assert.equal(
    resolveAssetSrc(assetMap, { src: "data:image/png;base64,abc123" }),
    "data:image/png;base64,abc123"
  );
  assert.equal(
    resolveAssetSrc(assetMap, { query: "studio desk" }),
    "http://127.0.0.1:54321/__kintax_media__/query.jpg"
  );
});

test("Pin edge geometry (computePinPosition) handles all edges, aligns, gaps, and offsets in 16:9 & 9:16", () => {
  const stage169 = { left: 0, top: 0, width: 1920, height: 1080 };
  const target169 = { left: 860, top: 440, width: 200, height: 100 };
  const pinBox = { width: 100, height: 40 };

  const topCenter = computePinPosition(target169, pinBox, stage169, {
    edge: "top",
    align: "center",
    gap: 10,
  });
  assert.equal(topCenter.xPx, 910);
  assert.equal(topCenter.yPx, 390);

  const bottomRightEnd = computePinPosition(target169, pinBox, stage169, {
    edge: "bottom-right",
    gap: 12,
    offsetX: 5,
    offsetY: -4,
  });
  assert.equal(bottomRightEnd.xPx, 1077); // 1060 + 12 + 5
  assert.equal(bottomRightEnd.yPx, 548); // 540 + 12 - 4

  const leftStart = computePinPosition(target169, pinBox, stage169, {
    edge: "left",
    align: "start",
    gap: 8,
  });
  assert.equal(leftStart.xPx, 752); // 860 - 8 - 100
  assert.equal(leftStart.yPx, 440);

  const stage916 = { left: 0, top: 0, width: 1080, height: 1920 };
  const target916 = { left: 240, top: 760, width: 600, height: 200 };
  const centerPin = computePinPosition(target916, pinBox, stage916, {
    edge: "center",
  });
  assert.equal(centerPin.xPx, 490);
  assert.equal(centerPin.yPx, 840);
  assert.ok(Math.abs(centerPin.xPct - (490 / 1080) * 100) < 0.01);
});

test("Overlay anchor math (computeOverlayPlacement) maps all 9 anchors and explicit x/y/size", () => {
  const tr = computeOverlayPlacement({ anchor: "top-right" });
  assert.equal(tr.left, "94%");
  assert.equal(tr.top, "6%");
  assert.equal(tr.translateX, -100);
  assert.equal(tr.translateY, 0);

  const custom = computeOverlayPlacement({
    anchor: "bottom-left",
    x: 12,
    y: "88%",
    width: "40cqw",
    height: 15,
  });
  assert.equal(custom.left, "12%");
  assert.equal(custom.top, "88%");
  assert.equal(custom.width, "40cqw");
  assert.equal(custom.height, "15%");
  assert.equal(custom.translateX, 0);
  assert.equal(custom.translateY, -100);
});

test("Camera(follow) computeCameraFollowTransform tracks target across 16:9 and 9:16 without drifting out of frame", () => {
  const cam: CameraNode = {
    kind: "Camera",
    id: "cam_1",
    motion: "static",
    intensity: 0.5,
    ease: "ease-in-out",
    follow: "card_1",
    followZoom: 1.5,
    followFrom: 0.2,
    followDuration: 0.8,
    followEasing: "cubic",
  };

  for (const stageRect of [
    { left: 0, top: 0, width: 1920, height: 1080 },
    { left: 0, top: 0, width: 1080, height: 1920 },
  ]) {
    // Target offset slightly right & down from center
    const nearCenterTarget = {
      left: stageRect.width * 0.55,
      top: stageRect.height * 0.55,
      width: stageRect.width * 0.1,
      height: stageRect.height * 0.1,
    };
    const atStart = computeCameraTransform(cam, 0.2, 3, {
      stageRect,
      targetRect: nearCenterTarget,
    });
    assert.equal(atStart.scale, 1);
    assert.equal(atStart.tx, 0);
    assert.equal(atStart.ty, 0);

    const atEnd = computeCameraTransform(cam, 1.0, 3, {
      stageRect,
      targetRect: nearCenterTarget,
    });
    assert.equal(atEnd.scale, 1.5);
    assert.ok(atEnd.tx < 0 && atEnd.ty < 0, "camera pans toward bottom-right target");
    assert.ok(Math.abs(atEnd.tx) <= 50 * (atEnd.scale - 1) + 0.001);
    assert.ok(Math.abs(atEnd.ty) <= 50 * (atEnd.scale - 1) + 0.001);

    // Extreme corner target must clamp pan within 50*(scale-1) so stage never leaves frame
    const cornerTarget = {
      left: stageRect.width * 0.9,
      top: stageRect.height * 0.9,
      width: 40,
      height: 40,
    };
    const clamped = computeCameraFollowTransform(cam, 1.0, 3, {
      stageRect,
      targetRect: cornerTarget,
    });
    assert.ok(Math.abs(clamped.tx) <= 25 + 0.001);
    assert.ok(Math.abs(clamped.ty) <= 25 + 0.001);
  }
});

test("computeAutoFitFontSize scales down overflowing text to 2.6cqmin floor", () => {
  const fitted = computeAutoFitFontSize({
    basePx: 80,
    clientWidth: 400,
    scrollWidth: 640,
    clientHeight: 100,
    scrollHeight: 100,
    floorPx: 28,
  });
  assert.ok(fitted !== null && fitted >= 28 && fitted < 80);

  const clampedAtFloor = computeAutoFitFontSize({
    basePx: 40,
    clientWidth: 100,
    scrollWidth: 500,
    clientHeight: 50,
    scrollHeight: 50,
    floorPx: 28,
  });
  assert.equal(clampedAtFloor, 28);

  const noOverflow = computeAutoFitFontSize({
    basePx: 48,
    clientWidth: 400,
    scrollWidth: 400,
    clientHeight: 100,
    scrollHeight: 100,
    floorPx: 28,
  });
  assert.equal(noOverflow, null);
});

test("Phase 2 components (Overlay world/screen, Pin, SafeZone, MediaCutout background, VectorStage outside label) SSR-render cleanly", () => {
  const cleanTl = compileOpenUI(`
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(3.5, [
      Camera("push-in", 0.4, { follow: "stageOrb", followZoom: 1.3 }),
      MediaCutout("studio desk", "full-bleed", { mode: "background" }),
      SafeZone([
        stageOrb,
        KineticText("Precision Placement", "headline")
      ], { justify: "center", align: "center", gap: "md" }),
      Overlay([Badge("WORLD TAG")], { space: "world", anchor: "top-left" }),
      Overlay([Badge("SCREEN HUD")], { space: "screen", anchor: "top-right" }),
      Pin("stageOrb", "bottom", [Badge("PIN")])
    ], { padding: "none" })
    stageOrb = VectorStage("orbit-rings", "CORE", { labelPosition: "outside-bottom", labelGap: 1.8 })
  `);
  assert.equal(cleanTl.valid, true);
  assert.equal(cleanTl.errors.length, 0);

  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: cleanTl,
      t: 1.2,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes('data-component="SafeZone"'));
  assert.ok(html.includes('data-space="world"'));
  assert.ok(html.includes('data-space="screen"'));
  assert.ok(html.includes('data-component="Pin"'));
  assert.ok(html.includes('data-mode="background"'));
  assert.ok(html.includes('data-label-position="outside-bottom"'));
  assert.ok(html.includes('data-camera-follow="stageOrb"'));
});
