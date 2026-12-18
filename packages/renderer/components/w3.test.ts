import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang";
import { evaluateAuditBoxes, type AuditBox } from "../core/audit";
import { StageClockProvider } from "../core/clock";
import { PRESETS } from "../presets";
import { computeCalloutGeometry } from "./Callout";
import { formatCodeLinesForAspect } from "./CodeBlock";
import { computeGridCardTiming } from "./Layouts";
import { computeMetricCounterValue } from "./MetricCounter";
import { getTransitionStyles } from "./Scene";
import { Stage } from "./Stage";

function fakeEl(overrides?: Partial<{
  contains: (other: Element) => boolean;
  closest: (sel: string) => Element | null;
}>): Element {
  return {
    contains: overrides?.contains ?? (() => false),
    closest: overrides?.closest ?? (() => null),
  } as unknown as Element;
}

test("NodeFlow renders arrowheads on every horizontal (16:9) and vertical (9:16) connector", () => {
  const buildFlow = (aspect: "16:9" | "9:16") => `
    root = Video("${aspect}", "katana-crimson", [s1])
    s1 = Scene(3, [
      NodeFlow([
        { label: "Prompt", icon: "spark" },
        { label: "Compile", icon: "code" },
        { label: "Encode", icon: "layers" }
      ], { beamStyle: "pulse" })
    ])
  `;

  const html169 = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: compileOpenUI(buildFlow("16:9")),
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  const horizMatches = html169.match(/data-connector-arrow="horizontal"/g) ?? [];
  assert.equal(horizMatches.length, 2);

  const html916 = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: compileOpenUI(buildFlow("9:16")),
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  const vertMatches = html916.match(/data-connector-arrow="vertical"/g) ?? [];
  assert.equal(vertMatches.length, 2);
});

test("MetricCounter counts for at most 0.8s and holds at target value thereafter", () => {
  const mid = computeMetricCounterValue(0, 1000, 2.5, 0.4, 0);
  assert.ok(mid > 0 && mid < 1000);

  const at08 = computeMetricCounterValue(0, 1000, 2.5, 0.8, 0);
  const at15 = computeMetricCounterValue(0, 1000, 2.5, 1.5, 0);
  assert.equal(at08, 1000);
  assert.equal(at15, 1000);
});

test("BentoGrid/PosterGrid cards enter together with content and finish by 0.7s", () => {
  for (const count of [2, 3, 4]) {
    for (let idx = 0; idx < count; idx++) {
      const { cardDelay, cardDuration } = computeGridCardTiming(
        idx,
        count,
        0.25,
        0,
        0.7
      );
      assert.ok(
        cardDelay + cardDuration <= 0.7001,
        `count=${count} idx=${idx} exceeded 0.7s: ${cardDelay + cardDuration}`
      );
    }
  }
});

test("DeviceFrame sizes to content (data-sized-to-content=true) when wrapping children", () => {
  const tl = compileOpenUI(`
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(3, [
      DeviceFrame("browser", [CodeBlock("npm run build", "bash")], { title: "cli" })
    ])
  `);
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes('data-sized-to-content="true"'));
});

test("CodeBlock preserves lines verbatim in 16:9 and breaks before pipe | in 9:16", () => {
  const cmd = "curl -fsSL https://kintax.studio/install.sh | bash -s -- --yes";
  assert.deepEqual(formatCodeLinesForAspect(cmd, false), [cmd]);

  const portraitLines = formatCodeLinesForAspect(cmd, true, 36);
  assert.ok(portraitLines.length >= 2);
  assert.ok(
    portraitLines.some((l) => l.trimStart().startsWith("| ")),
    `expected broken line starting with '| ', got: ${JSON.stringify(portraitLines)}`
  );
});

test("Presets and non-cut transitions use 0.25-0.45s pacing and prevent near-blank transition frames", () => {
  for (const preset of PRESETS) {
    const tl = compileOpenUI(preset.source);
    for (const s of tl.scenes) {
      if (s.transition !== "cut") {
        assert.ok(
          s.transitionDuration >= 0.25 && s.transitionDuration <= 0.45,
          `Preset ${preset.id} scene ${s.id} transitionDuration=${s.transitionDuration} outside [0.25, 0.45]`
        );
      }
    }
  }

  for (const transition of ["fade", "zoom-punch", "morph-blur", "flash-slam"] as const) {
    for (const p of [0.05, 0.2, 0.5, 0.8]) {
      const outS = getTransitionStyles(transition, p, "outgoing");
      const inS = getTransitionStyles(transition, p, "incoming");
      const combinedAlpha = 1 - (1 - outS.opacity) * (1 - inS.opacity);
      assert.ok(
        combinedAlpha >= 0.8,
        `Near-blank risk for ${transition} at p=${p}: combinedAlpha=${combinedAlpha}`
      );
    }
  }
});

test("evaluateAuditBoxes detects clipping, safe-area violations, text overlaps, and caption-zone overlap while ignoring parent/child & CompareSplit panes", () => {
  const stageRect = { left: 0, top: 0, right: 1080, bottom: 1920, width: 1080, height: 1920 };
  const parentEl = fakeEl();
  const childEl = fakeEl();
  parentEl.contains = (other: Element) => other === childEl;

  const cmpEl = fakeEl();
  const paneL = fakeEl();
  const paneR = fakeEl();
  const cmpLeftText = fakeEl({
    closest: (s: string) =>
      s === '[data-component="CompareSplit"]'
        ? cmpEl
        : s === "[data-compare-pane]"
          ? paneL
          : null,
  });
  const cmpRightText = fakeEl({
    closest: (s: string) =>
      s === '[data-component="CompareSplit"]'
        ? cmpEl
        : s === "[data-compare-pane]"
          ? paneR
          : null,
  });

  const boxes: AuditBox[] = [
    {
      id: "hero",
      label: "Clipped Header",
      rect: { left: 10, top: 200, right: 900, bottom: 260, width: 890, height: 60 },
      isText: true,
      el: parentEl,
    },
    {
      id: "heroChild",
      label: "Inner span",
      rect: { left: 80, top: 200, right: 300, bottom: 250, width: 220, height: 50 },
      isText: true,
      el: childEl,
    },
    {
      id: "subA",
      label: "Box A",
      rect: { left: 100, top: 400, right: 500, bottom: 480, width: 400, height: 80 },
      isText: true,
      el: fakeEl(),
    },
    {
      id: "subB",
      label: "Box B",
      rect: { left: 300, top: 420, right: 700, bottom: 500, width: 400, height: 80 },
      isText: true,
      el: fakeEl(),
    },
    {
      id: "lowFooter",
      label: "Bottom Card",
      rect: { left: 100, top: 1580, right: 900, bottom: 1710, width: 800, height: 130 },
      isText: true,
      el: fakeEl(),
    },
    {
      id: "leftMetric",
      label: "Before",
      rect: { left: 200, top: 700, right: 500, bottom: 780, width: 300, height: 80 },
      isText: true,
      el: cmpLeftText,
    },
    {
      id: "rightMetric",
      label: "After",
      rect: { left: 200, top: 700, right: 500, bottom: 780, width: 300, height: 80 },
      isText: true,
      el: cmpRightText,
    },
  ];

  const res = evaluateAuditBoxes({
    sceneId: "s1",
    stageRect,
    hasBottomCaptions: true,
    boxes,
  });

  const types = new Set(res.issues.map((i) => i.type));
  assert.ok(types.has("text-clipped"));
  assert.ok(types.has("text-overlap"));
  assert.ok(types.has("caption-zone-overlap"));
  // Parent/child (hero & heroChild) and CompareSplit opposite panes should NOT produce overlap issues
  assert.equal(
    res.issues.some(
      (i) =>
        i.type === "text-overlap" &&
        ((i.ids.includes("hero") && i.ids.includes("heroChild")) ||
          (i.ids.includes("leftMetric") && i.ids.includes("rightMetric")))
    ),
    false
  );
});

test("Camera ken-burns bounds zoom and pan by intensity to stay within 6% stage safe area", async () => {
  const { computeCameraTransform } = await import("./Camera");
  const tf = computeCameraTransform(
    {
      id: "cam1",
      kind: "Camera",
      motion: "ken-burns",
      intensity: 0.35,
      ease: "ease-in-out",
    },
    3.5,
    3.5
  );
  assert.ok(tf.scale <= 1.04, `expected ken-burns scale <= 1.04 at intensity 0.35, got ${tf.scale}`);
  assert.ok(Math.abs(tf.tx) <= 1.0, `expected ken-burns tx <= 1.0cqw at intensity 0.35, got ${tf.tx}`);
});

test("Split enforces minmax(0, 1fr) + overflow:hidden panes and wraps CodeBlock without sibling collision in 16:9 & 9:16", () => {
  for (const aspect of ["16:9", "9:16"] as const) {
    const tl = compileOpenUI(`
      root = Video("${aspect}", "linear-obsidian", [s1])
      s1 = Scene(3.5, [
        Split(
          [CodeBlock("const url = 'https://very-long-domain.example.com/api/v3/stream/render?token=abcdef1234567890';", "ts")],
          [KineticText("Right Pane", "title")],
          { ratio: "50-50", direction: "auto" }
        )
      ])
    `);
    const html = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: 1.0,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.ok(html.includes('data-split-pane="left"'));
    assert.ok(html.includes("min-width:0"));
    assert.ok(html.includes("overflow:hidden"));
    assert.ok(html.includes("white-space:pre-wrap"));
  }
});

test("Callout maps dx/dy 1:1, clamps pill inside 6% stage safe area, and auto-flips left placement on 9:16 edge", () => {
  // Exact 1:1 positive/negative dx & dy mapping when in safe bounds
  const mapped = computeCalloutGeometry(
    { left: 400, top: 400, width: 280, height: 120 },
    { left: 0, top: 0, width: 1080, height: 1920 },
    { edge: "bottom-right", dx: -320, dy: 52, stageLogicalW: 1080, stageLogicalH: 1920, pillWidth: 240 }
  );
  // 400 + 280 - 320 = 360; 400 + 120 + 52 = 572
  assert.equal(mapped.endX, 360);
  assert.equal(mapped.endY, 572);
  assert.ok(mapped.pillLeftPct >= 6 && mapped.pillRightPct <= 94);

  // Near-left target with top-left edge in 9:16 must auto-flip rightward instead of clipping x < 6%
  const leftEdge = computeCalloutGeometry(
    { left: 90, top: 300, width: 400, height: 100 },
    { left: 0, top: 0, width: 1080, height: 1920 },
    { edge: "top-left", dx: -60, dy: -40, stageLogicalW: 1080, stageLogicalH: 1920, pillWidth: 240 }
  );
  assert.equal(leftEdge.flippedHorizontal, true);
  assert.equal(leftEdge.pillTransform, "translate(0%, -50%)");
  assert.ok(leftEdge.pillLeftPct >= 6, `expected pillLeftPct >= 6, got ${leftEdge.pillLeftPct}`);
  assert.ok(leftEdge.pillRightPct <= 94, `expected pillRightPct <= 94, got ${leftEdge.pillRightPct}`);
});

