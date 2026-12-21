import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import { kintaxLibrary } from "../../lang/library";
import { getOpenUISchemaCatalog } from "../../lang/prompt";
import { SUPPORTED_COMPONENTS } from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import { computeEchoLayerState } from "./EchoTypeStack";
import { computeOdometerValue } from "./KineticCounter";
import { computeMaskRevealProgress } from "./MaskRevealText";
import { MICRO_LOADER_VARIANTS } from "./MicroLoader";
import { sampleMotionTrailPoint } from "./MotionTrailShape";
import { Stage } from "./Stage";
import { computeGridMaskTileOrder } from "./StaggeredGridMask";
import { computeVariableTypeStyle } from "./VariableType";
import { buildWavePath } from "./WaveText";
import { computeActiveWordIndex } from "./WordHighlightCaptions";

const PHASE_2B_COMPONENTS = [
  // Batch C (8)
  "VariableType",
  "EchoTypeStack",
  "WaveText",
  "MaskRevealText",
  "MotionTrailShape",
  "SwissGridFrame",
  "KineticCounter",
  "StaggeredGridMask",
  // Batch D (10)
  "MicroLoader",
  "LowerThird",
  "ChapterCard",
  "HookBanner",
  "WordHighlightCaptions",
  "ProgressRibbon",
  "PiPFrame",
  "SplitScreenClip",
  "SocialProofCard",
  "WatermarkBadge",
] as const;

test("Phase 2B registers exactly 73 components across types, library, and schema catalog", () => {
  assert.equal(SUPPORTED_COMPONENTS.length, 73);
  assert.equal(Object.keys(kintaxLibrary.components).length, 73);
  const catalog = getOpenUISchemaCatalog();
  assert.equal(catalog.componentCount, 73);
  assert.equal(catalog.components.length, 73);
  for (const name of PHASE_2B_COMPONENTS) {
    assert.ok(SUPPORTED_COMPONENTS.includes(name), `Missing in SUPPORTED_COMPONENTS: ${name}`);
    assert.ok(kintaxLibrary.components[name], `Missing in kintaxLibrary: ${name}`);
  }
});

test("Batch C pure f(t) helpers are strictly deterministic and well-bounded", () => {
  const vt0 = computeVariableTypeStyle(0, 0.2, {
    weightFrom: 300,
    weightTo: 900,
    widthFrom: 75,
    widthTo: 125,
    slantFrom: 0,
    slantTo: -8,
    waveDelay: 0.28,
  });
  const vt1 = computeVariableTypeStyle(2, 0.8, {
    weightFrom: 300,
    weightTo: 900,
    widthFrom: 75,
    widthTo: 125,
    slantFrom: 0,
    slantTo: -8,
    waveDelay: 0.28,
  });
  assert.ok(vt0.weight >= 300 && vt0.weight <= 900);
  assert.ok(vt1.width >= 75 && vt1.width <= 125);
  assert.notEqual(vt0.weight, vt1.weight);

  const echo0 = computeEchoLayerState(0, 5, 0, 22, 0.08);
  const echoMid = computeEchoLayerState(0, 5, 0.6, 22, 0.08);
  const echoBack = computeEchoLayerState(4, 5, 0.6, 22, 0.08);
  assert.equal(echo0.progress, 0);
  assert.ok(echoMid.opacity > echoBack.opacity);

  const wavePath = buildWavePath(1000, 100, 24, 1.5, 0.4, 24);
  assert.ok(wavePath.startsWith("M0.0,"));
  assert.equal(wavePath.split("L").length - 1, 24);

  assert.equal(computeMaskRevealProgress(0, 1, 0.12, 0.55), 0);
  assert.equal(computeMaskRevealProgress(1.5, 1, 0.12, 0.55), 1);

  for (const path of ["arc", "orbit", "wave", "bounce"] as const) {
    const pA = sampleMotionTrailPoint(path, 0.1);
    const pB = sampleMotionTrailPoint(path, 0.4);
    assert.ok(Number.isFinite(pA.x) && Number.isFinite(pA.y));
    assert.ok(pA.x !== pB.x || pA.y !== pB.y);
  }

  assert.equal(computeOdometerValue(0, 1000, 0, 1.2, 0), "0");
  assert.equal(computeOdometerValue(0, 1000, 2.0, 1.2, 0), "1000");
  const midOdo = Number(computeOdometerValue(0, 1000, 0.4, 1.2, 1));
  assert.ok(midOdo > 0 && midOdo < 1000);

  for (const pattern of ["diagonal", "rows", "spiral", "random-det"] as const) {
    const dA = computeGridMaskTileOrder(0, 0, 4, 6, pattern, 1);
    const dB = computeGridMaskTileOrder(3, 5, 4, 6, pattern, 1);
    assert.ok(dA >= 0 && dA <= 1);
    assert.ok(dB >= 0 && dB <= 1);
  }
});

test("WordHighlightCaptions active word lookup and MicroLoader 30-variant registry", () => {
  const words = [
    { text: "Make", start: 0.0, end: 0.4 },
    { text: "every", start: 0.4, end: 0.8 },
    { text: "frame", start: 0.8, end: 1.3 },
    { text: "count", start: 1.3, end: 1.8 },
  ];
  assert.equal(computeActiveWordIndex(words, 0.2), 0);
  assert.equal(computeActiveWordIndex(words, 0.9), 2);
  assert.equal(computeActiveWordIndex(words, 2.5), -1);

  assert.equal(MICRO_LOADER_VARIANTS.length, 30);
  assert.equal(new Set(MICRO_LOADER_VARIANTS).size, 30);
});

test("All 30 MicroLoader variants compile and render non-empty SVG markup", () => {
  for (const variant of MICRO_LOADER_VARIANTS) {
    const src = `
loader = MicroLoader("${variant}", { size: 48, strokeWidth: 2.5 })
s1 = Scene(2, [loader], { transition: "fade" })
root = Video("16:9", "midnight-saas", [s1])
`;
    const tl = compileOpenUI(src);
    assert.equal(tl.errors.length, 0, `MicroLoader ${variant} errors: ${JSON.stringify(tl.errors)}`);
    const html = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: 0.45,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.ok(html.includes(`data-component="MicroLoader"`), `Missing wrapper for ${variant}`);
    assert.ok(html.includes(`data-variant="${variant}"`), `Missing variant attr for ${variant}`);
    assert.ok(html.includes("<svg"), `Missing SVG for ${variant}`);
  }
});

test("All 18 Phase 2B components compile cleanly and render deterministically", () => {
  const source = `
vt = VariableType("KINTAX", { mode: "char", weightFrom: 300, weightTo: 900, widthFrom: 80, widthTo: 120 })
echo = EchoTypeStack("MOTION", { copies: 5, offsetY: 18, outlineAlternating: true })
wave = WaveText("FLOW STATE 60FPS", { amplitude: 22, frequency: 1.8, speed: 1.5 })
mask = MaskRevealText("Built for\nprecision", "line-up", { highlightWord: "precision" })
trail = MotionTrailShape("pill", "arc", { count: 3, blurLength: 8 })
gridTextA = KineticText("SWISS", "headline")
gridTextB = KineticText("01 / 04", "caption")
swiss = SwissGridFrame([gridTextA, gridTextB], { columns: 2, showRuleLines: true, cornerMarks: true })
counter = KineticCounter(1480, { from: 0, prefix: "$", suffix: "+", rollDuration: 1.2 })
staggerInner = KineticText("REVEAL", "title")
stagger = StaggeredGridMask([staggerInner], { cols: 6, rows: 4, pattern: "diagonal" })

s1 = Scene(3.0, [vt, echo, wave, mask], { transition: "fade" })
s2 = Scene(3.0, [trail, swiss, counter, stagger], { transition: "wipe-left" })

loader = MicroLoader("ring-arc", { size: 56, label: "Rendering" })
lower = LowerThird("Aarav Patel", "Creative Director", { style: "broadcast", accentBar: true })
chapter = ChapterCard("01", "Deterministic Motion", { subtitle: "Pure f(t) pipeline" })
hook = HookBanner("WAIT FOR THIS", "Every frame stays locked", { style: "neon" })
captions = WordHighlightCaptions([{ text: "Zero", start: 0.0, end: 0.5 }, { text: "frame", start: 0.5, end: 1.0 }, { text: "drift", start: 1.0, end: 1.6 }], "hormozi", { maxWordsPerLine: 4 })
ribbon = ProgressRibbon({ position: "top", thickness: 5, showTimestamp: true, chapters: [{ label: "Intro", start: 0, end: 3 }, { label: "Core", start: 3, end: 6 }, { label: "Overlay", start: 6, end: 9 }, { label: "Outro", start: 9, end: 12 }] })
pip = PiPFrame("https://example.com/cam.mp4", { corner: "bottom-right", shape: "circle", size: 22 })
splitLeft = KineticText("BEFORE", "headline")
splitRight = KineticText("AFTER", "headline")
split = SplitScreenClip([splitLeft, splitRight], "left-right", { dividerLabel: "VS" })
proof = SocialProofCard("x", "Maya Lin", "Fastest deterministic video engine we tried.", { handle: "@mayalin", verified: true, metric: "2.4K likes" })
mark = WatermarkBadge("KINTAX", { corner: "top-right", opacity: 0.5 })

s3 = Scene(3.0, [loader, lower, chapter, hook, captions, ribbon], { transition: "fade" })
s4 = Scene(3.0, [pip, split, proof, mark], { transition: "zoom-punch" })

root = Video("16:9", "midnight-saas", [s1, s2, s3, s4], { title: "Phase 2B Test" })
`;

  const timeline = compileOpenUI(source);
  assert.equal(timeline.errors.length, 0, JSON.stringify(timeline.errors));
  assert.equal(timeline.valid, true);
  assert.equal(timeline.scenes.length, 4);

  const sampleTimes = [0, 1.2, 2.5, 4.2, 7.2, 10.2];
  for (const t of sampleTimes) {
    const htmlA = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    const htmlB = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.equal(htmlA, htmlB, `Non-deterministic SSR output at t=${t}`);
    assert.ok(htmlA.length > 200);
  }

  const s1Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 1.2, registerCdpBridge: false, children: React.createElement(Stage) })
  );
  const s2Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 4.2, registerCdpBridge: false, children: React.createElement(Stage) })
  );
  const s3Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 7.2, registerCdpBridge: false, children: React.createElement(Stage) })
  );
  const s4Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 10.2, registerCdpBridge: false, children: React.createElement(Stage) })
  );

  for (const comp of ["VariableType", "EchoTypeStack", "WaveText", "MaskRevealText"]) {
    assert.ok(s1Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
  for (const comp of ["MotionTrailShape", "SwissGridFrame", "KineticCounter", "StaggeredGridMask"]) {
    assert.ok(s2Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
  for (const comp of ["MicroLoader", "LowerThird", "ChapterCard", "HookBanner", "WordHighlightCaptions", "ProgressRibbon"]) {
    assert.ok(s3Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
  for (const comp of ["PiPFrame", "SplitScreenClip", "SocialProofCard", "WatermarkBadge"]) {
    assert.ok(s4Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
});
