import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang";
import type {
  ChatBubbleNode,
  CursorClickNode,
  NodeFlowNode,
  VectorStageNode,
} from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import { computeAudioWaveLevels } from "./AudioWave";
import { computeChatBubbleState } from "./ChatBubble";
import { computeCompareSplitRatio } from "./CompareSplit";
import { computeCursorClickState } from "./CursorClick";
import { computeNodeFlowState } from "./NodeFlow";
import { buildSketchPaths, hashStringToSeed } from "./SketchAnnotate";
import { Stage } from "./Stage";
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

test("Batch 2 OpenUI Lang v2 extended props compile cleanly", () => {
  const script = `
    root = Video(aspect="16:9", theme="midnight-saas", scenes=[s1])
    s1 = Scene(
      duration=5s,
      children=[
        GlowOrb(color="#22D3EE", size="lg", placement="center"),
        Split(
          ratio="50-50",
          left=[
            MediaCutout(
              query="sleek titanium phone",
              style="cutout",
              kenBurns=true,
              blurFrom=6,
              blurTo=0,
              tilt=-3
            ),
            MetricCounter(from=0, to=142, prefix="+", suffix="%", delta="+38% QoQ", label="Velocity")
          ],
          right=[
            DeviceFrame(
              device="terminal",
              title="kintax-cli",
              children=[
                CodeBlock("npx kintax render intro.oui", language="bash", highlightLines=[1])
              ]
            ),
            Chart(type="ring", data=[{ label: "Coverage", value: 92 }]),
            SketchAnnotate(shape="squiggle", label="Verified", children=[Badge("PURE SVG")])
          ]
        )
      ]
    )
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.scenes.length, 1);
  assert.equal(tl.imageAssets.length, 1);
  assert.equal(tl.imageAssets[0].query, "sleek titanium phone");
});

test("VideoClip compiles trimStart, fit, muted, blur, dim, and rounded deterministically", () => {
  const script = `
    root = Video(aspect="9:16", theme="editorial-light", scenes=[s1])
    s1 = Scene(
      duration=4s,
      children=[
        VideoClip(src="/footage/demo.mp4", trimStart=2.5s, fit="contain", muted=false, blur=4, dim=0.35, rounded=false),
        CenterStack([KineticText("Hook Over Footage", variant="hero")])
      ]
    )
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.scenes.length, 1);
  const clip = tl.scenes[0].children.find((c) => c.kind === "VideoClip");
  assert.ok(clip && clip.kind === "VideoClip");
  assert.equal(clip.src, "/footage/demo.mp4");
  assert.equal(clip.trimStart, 2.5);
  assert.equal(clip.fit, "contain");
  assert.equal(clip.muted, false);
  assert.equal(clip.blur, 4);
  assert.equal(clip.dim, 0.35);
  assert.equal(clip.rounded, false);
});

test("CursorClick deterministic curved Bezier trajectory, scale dip, and dual ripples", () => {
  const node: CursorClickNode = {
    id: "cur_1",
    kind: "CursorClick",
    from: "bottom-right",
    to: "center",
    clickAt: 0.8,
    style: "pointer",
    label: "Deploy",
    enter: "none",
    delay: 0.1,
    duration: 0.5,
  };

  const pre = computeCursorClickState(node, 0.05);
  assert.equal(pre.visible, false);
  assert.equal(pre.clicked, false);

  const midA = computeCursorClickState(node, 0.5);
  const midB = computeCursorClickState(node, 0.5);
  assert.deepEqual(midA, midB);
  assert.equal(midA.visible, true);
  assert.equal(midA.clicked, false);
  assert.ok(midA.xPct > 50 && midA.xPct < 82);
  assert.ok(Number.isFinite(midA.yPct));

  const postClick = computeCursorClickState(node, 1.01);
  assert.equal(postClick.clicked, true);
  assert.ok(postClick.scale < 1, "expected click scale dip < 1");
  assert.ok(postClick.ripple1Opacity > 0);
  assert.ok(postClick.ripple2Opacity > 0);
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
    root = Video(aspect="${aspect}", theme="katana-crimson", scenes=[s1, s2, s3])
    s1 = Scene(
      duration=3.5s,
      children=[
        CenterStack([
          NodeFlow(
            nodes=[{ label: "Script", sublabel: ".oui", icon: "code" }, { label: "Compile", icon: "zap" }, { label: "Encode", icon: "layers" }],
            beamStyle="pulse"
          ),
          TimelineUI(
            title="MASTER EDIT",
            tracks=[{ label: "Camera", start: 0.1, end: 0.9, keyframes: [0.2, 0.7] }]
          )
        ]),
        CursorClick(from="bottom-right", to="center", clickAt=0.6s, style="pointer", label="Render")
      ]
    )
    s2 = Scene(
      duration=3.5s,
      transition="whip-left",
      children=[
        BentoGrid(
          columns=2,
          children=[
            VectorStage(preset="bezier-editor", label="EASING"),
            VectorStage(preset="wireframe-cube", label="3D CSS"),
            AudioWave(style="bars", bars=16, label="SYNTH"),
            ChatBubble(prompt="Generate intro", reply="Ready in 1.2s", typing=true)
          ]
        )
      ]
    )
    s3 = Scene(
      duration=3s,
      transition="wipe-up",
      children=[
        CompareSplit(
          leftLabel="BEFORE",
          rightLabel="AFTER",
          sweepFrom=0.2,
          sweepTo=0.8,
          left=[Badge("LEGACY")],
          right=[KineticText("KINTAX V2.5", variant="hero")]
        )
      ]
    )
  `;

  for (const aspect of ["16:9", "9:16"] as const) {
    const tl = compileOpenUI(buildScript(aspect));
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


