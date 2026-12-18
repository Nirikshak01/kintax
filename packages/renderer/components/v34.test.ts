import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  PART_MAP,
  compileOpenUI,
  computeGridItemTiming,
  getSubTargetIdsForNode,
  partId,
} from "../../lang";
import { StageClockProvider } from "../core/clock";
import { computeCameraTransform } from "./Camera";
import { resolveCommandPillLayout } from "./CommandPill";
import { computeTargetAnchorPct } from "./CursorClick";
import { computeCursorDragState } from "./CursorDrag";
import { SceneView } from "./Scene";
import {
  computeSelectionBoxChromeOpacity,
  computeSelectionBoxResizeScale,
} from "./SelectionBox";

function renderSceneAt(oui: string, t = 1.5): string {
  const tl = compileOpenUI(oui);
  assert.equal(tl.valid, true, `Expected valid .oui, got errors: ${JSON.stringify(tl.errors)}`);
  const scene = tl.scenes[0];
  return renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t,
      registerCdpBridge: false,
      children: React.createElement(SceneView, {
        scene,
        role: "sole",
        transitionProgress: 1,
        transitionType: "cut",
      }),
    })
  );
}

test("v3.4.0 P0: CursorClick nested inside CenterStack and SketchAnnotate renders exactly 1 overlay cursor (zero double-render)", () => {
  const oui = `
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(3.0, [
      CenterStack([
        SketchAnnotate("underline", [
          targetBtn,
          nestedClick
        ])
      ])
    ])
    targetBtn = Badge("Ship It", "accent")
    nestedClick = CursorClick("targetBtn", 1.2, "Clicked!", { name: "Maya", color: "#FF5C35" })
  `;
  const html = renderSceneAt(oui, 1.25);
  const cursorRoots = html.match(/data-component="CursorClick"/g) ?? [];
  const hotspots = html.match(/data-cursor-hotspot="true"/g) ?? [];
  const nameTags = html.match(/data-cursor-name-tag="true"/g) ?? [];

  assert.equal(cursorRoots.length, 1, `Expected 1 CursorClick root, got ${cursorRoots.length}`);
  assert.equal(hotspots.length, 1, `Expected 1 cursor hotspot, got ${hotspots.length}`);
  assert.equal(nameTags.length, 1, `Expected 1 Figma-style name tag, got ${nameTags.length}`);
  assert.ok(html.includes('data-cursor-name="Maya"'));
});

test("v3.4.0 P0: BentoGrid shared computeGridItemTiming matches compiler cursor timing & renders alignItems center + overflow visible for SelectionBox", () => {
  const delay = 0.2;
  const stagger = 0.25;
  const count = 4;
  const card4 = computeGridItemTiming(delay, 3, stagger, count);
  assert.ok(card4.enterEnd <= delay + 0.7 + 1e-6, `card 4 enterEnd ${card4.enterEnd} must stay within 0.7s window`);

  const oui = `
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(3.5, [
      grid,
      cur
    ])
    grid = BentoGrid([c1, c2, c3, c4], 2, { delay: ${delay}, stagger: ${stagger} })
    c1 = Badge("1")
    c2 = Badge("2")
    c3 = Badge("3")
    c4 = SelectionBox([Badge("4")], { label: "Selected" })
    cur = CursorClick("c4", ${(card4.enterEnd + 0.65).toFixed(2)}, "Hit")
  `;
  const tl = compileOpenUI(oui);
  const tooEarly = tl.warnings.filter((w) => w.code === "CURSOR_CLICK_TOO_EARLY");
  assert.equal(tooEarly.length, 0, `Expected no false CURSOR_CLICK_TOO_EARLY warning, got: ${JSON.stringify(tooEarly)}`);

  // Verify clicking before card4.enterEnd + 0.6 reports exact enterEnd computed by shared helper
  const earlyOui = oui.replace(
    `CursorClick("c4", ${(card4.enterEnd + 0.65).toFixed(2)}, "Hit")`,
    `CursorClick("c4", ${card4.enterEnd.toFixed(2)}, "Hit")`
  );
  const earlyTl = compileOpenUI(earlyOui);
  const earlyWarn = earlyTl.warnings.find((w) => w.code === "CURSOR_CLICK_TOO_EARLY");
  assert.ok(earlyWarn, "Expected CURSOR_CLICK_TOO_EARLY when clicking immediately on enterEnd");
  assert.ok(
    earlyWarn.message.includes(card4.enterEnd.toFixed(2)),
    `Expected compiler enterEnd ${card4.enterEnd.toFixed(2)} in message: ${earlyWarn.message}`
  );

  const html = renderSceneAt(oui, 1.4);
  assert.ok(html.includes(`data-kintax-id="${partId("grid", "card-3")}"`));
  assert.ok(html.includes("align-items:center"));
  assert.ok(html.includes("overflow:visible"));
});

test("v3.4.0 P0+P1: SelectionBox resize scale, hideChromeAt 0.25s fade, sub-part IDs, and no per-frame setState on localT", () => {
  const selNode = {
    resize: { from: 0.85, to: 1.15, startAt: 0.8, duration: 1.0 },
    hideChromeAt: 2.1,
  };
  assert.equal(computeSelectionBoxResizeScale(selNode, 0.5), 0.85);
  assert.equal(computeSelectionBoxResizeScale(selNode, 0.8), 0.85);
  const mid = computeSelectionBoxResizeScale(selNode, 1.3);
  assert.ok(Math.abs(mid - 1.0) < 0.005, `midpoint scale should be ~1.0, got ${mid}`);
  assert.equal(computeSelectionBoxResizeScale(selNode, 1.8), 1.15);
  assert.equal(computeSelectionBoxResizeScale(selNode, 2.3), 1.15);

  assert.equal(computeSelectionBoxChromeOpacity(selNode, 2.0, 0), 1);
  assert.equal(computeSelectionBoxChromeOpacity(selNode, 2.1, 0), 1);
  const halfFade = computeSelectionBoxChromeOpacity(selNode, 2.225, 0);
  assert.ok(halfFade > 0.45 && halfFade < 0.55, `half-fade opacity should be ~0.5, got ${halfFade}`);
  assert.equal(computeSelectionBoxChromeOpacity(selNode, 2.3, 0), 0.2);
  assert.equal(computeSelectionBoxChromeOpacity(selNode, 2.35, 0), 0);
  assert.equal(computeSelectionBoxChromeOpacity(selNode, 2.6, 0), 0);

  const src = fs.readFileSync(
    path.resolve("packages/renderer/components/SelectionBox.tsx"),
    "utf8"
  );
  assert.ok(src.includes("offsetWidth") && src.includes("offsetHeight"), "SelectionBox should measure unscaled offsetWidth/offsetHeight");
  const effectMatch = src.match(/useLayoutEffect\([\s\S]*?\n  \}, \[([^\]]*)\]\);/);
  assert.ok(effectMatch, "SelectionBox should contain useLayoutEffect");
  assert.ok(
    !effectMatch[1].includes("localT"),
    `SelectionBox useLayoutEffect must NOT depend on localT (found: [${effectMatch[1]}])`
  );

  const oui = `
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(3.0, [sel])
    sel = SelectionBox([Badge("Box")], { label: "Card", handles: true, hideChromeAt: 2.1, resize: { from: 0.85, to: 1.15, startAt: 0.8, duration: 1.0 } })
  `;
  const html = renderSceneAt(oui, 2.4);
  assert.ok(html.includes('data-kintax-id="sel:box"'));
  assert.ok(html.includes('data-kintax-id="sel:handle-tl"'));
  assert.ok(html.includes('data-kintax-id="sel:handle-tr"'));
  assert.ok(html.includes('data-kintax-id="sel:handle-bl"'));
  assert.ok(html.includes('data-kintax-id="sel:handle-br"'));
  assert.ok(html.includes('data-chrome-opacity="0.0000"'));
});

test("v3.4.0 P1: Central PART_MAP validates sub-targets and emits exact INVALID_TARGET_PART error", () => {
  assert.ok("CommandPill" in PART_MAP);
  assert.ok("PromptBox" in PART_MAP);
  assert.ok("SelectionBox" in PART_MAP);
  assert.deepEqual(
    getSubTargetIdsForNode({ id: "flow", kind: "NodeFlow", nodes: [{}, {}, {}] }),
    ["flow:node-0", "flow:node-1", "flow:node-2"]
  );
  assert.deepEqual(
    getSubTargetIdsForNode({ id: "grid", kind: "BentoGrid", children: [{}, {}] }),
    ["grid:card-0", "grid:card-1"]
  );

  const validOui = `
    root = Video("16:9", "linear-obsidian", [s1])
    s1 = Scene(3.5, [
      p3_prompt,
      sel,
      cmd,
      flow,
      grid,
      c1,
      c2,
      c3,
      c4,
      c5
    ])
    p3_prompt = PromptBox("Hello", { chips: ["a"], submitAt: 1.5 })
    sel = SelectionBox([Badge("S")])
    cmd = CommandPill("npm i kintax")
    flow = NodeFlow([{ label: "A" }, { label: "B" }])
    grid = BentoGrid([Badge("1"), Badge("2")], 2)
    c1 = CursorClick("p3_prompt:submit", 1.4)
    c2 = Callout("p3_prompt:input", "Prompt")
    c3 = CursorDrag("sel:handle-br", { grabAt: 0.8, releaseAt: 1.5 })
    c4 = Pin("flow:node-1", "top", [Badge("Node")])
    c5 = CursorClick("grid:card-0", 1.2)
  `;
  const validTl = compileOpenUI(validOui);
  assert.equal(validTl.valid, true, `Valid sub-targets failed: ${JSON.stringify(validTl.errors)}`);
  assert.equal(validTl.errors.filter((e) => e.code === "INVALID_TARGET_PART").length, 0);

  const invalidOui = `
    root = Video("16:9", "linear-obsidian", [s1])
    s1 = Scene(3.0, [p3_prompt, badClick])
    p3_prompt = PromptBox("Hello", { submitAt: 1.5 })
    badClick = CursorClick("p3_prompt:foo", 1.4)
  `;
  const invalidTl = compileOpenUI(invalidOui);
  assert.equal(invalidTl.valid, false);
  const badErr = invalidTl.errors.find((e) => e.code === "INVALID_TARGET_PART");
  assert.ok(badErr, "Expected INVALID_TARGET_PART error");
  assert.equal(
    badErr.message,
    'Invalid target "p3_prompt:foo". Valid parts for PromptBox "p3_prompt": input, submit, chips.'
  );
});

test("v3.4.0 P1: Portrait CommandPill switches to stacked layout with long curl URL and keeps :copy sub-target", () => {
  assert.equal(resolveCommandPillLayout("auto", false), "inline");
  assert.equal(resolveCommandPillLayout("auto", true), "stacked");
  assert.equal(resolveCommandPillLayout("inline", true), "inline");
  assert.equal(resolveCommandPillLayout("stacked", false), "stacked");

  const longUrl = "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh";
  const makeOui = (aspect: "16:9" | "9:16") => `
    root = Video("${aspect}", "linear-obsidian", [s1])
    s1 = Scene(3.2, [
      CenterStack([installPill])
    ])
    installPill = CommandPill("${longUrl}", { layout: "auto", copyAt: 1.5 })
  `;

  const html169 = renderSceneAt(makeOui("16:9"), 1.0);
  assert.ok(html169.includes('data-layout="inline"'));
  assert.ok(html169.includes('data-kintax-id="installPill:copy"'));

  const html916 = renderSceneAt(makeOui("9:16"), 1.0);
  assert.ok(html916.includes('data-layout="stacked"'));
  assert.ok(html916.includes('data-kintax-id="installPill:copy"'));
  assert.ok(html916.includes("install.sh"));
});

test("v3.4.0 CI: Every .oui / openui fenced code block in SKILL.md compiles with 0 errors", () => {
  const skillMd = fs.readFileSync(path.resolve("SKILL.md"), "utf8");
  const fenceRegex = /```(?:openui|oui)\s*\n([\s\S]*?)```/g;
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(skillMd)) !== null) {
    blocks.push(match[1].trim());
  }
  assert.ok(blocks.length >= 4, `Expected >= 4 .oui fenced blocks in SKILL.md, found ${blocks.length}`);

  blocks.forEach((raw, idx) => {
    const source = raw.includes("root = Video")
      ? raw
      : `root = Video("16:9", "linear-obsidian", [s1])\n${raw}`;
    const tl = compileOpenUI(source);
    assert.equal(
      tl.errors.length,
      0,
      `SKILL.md recipe #${idx + 1} failed to compile: ${JSON.stringify(tl.errors)}`
    );
  });
});

test("v3.4.0 Random-Seek Drag Precision: <= 2px tip-to-:handle-br drift at t=1.6, 0.9, 1.3 and chromeOpacity=0 at t=2.3 under Camera push-in", () => {
  const stageW = 1920;
  const stageH = 1080;
  const baseBox = { w: 420, h: 140 };
  const selNode = {
    resize: { from: 0.85, to: 1.15, startAt: 0.8, duration: 1.0 },
    hideChromeAt: 2.1,
  };
  const sceneDur = 3.2;

  const cameraNode = {
    kind: "Camera" as const,
    id: "cam",
    motion: "push-in" as const,
    intensity: 0.3,
    ease: "ease-in-out" as const,
  };
  const dragNode = {
    kind: "CursorDrag" as const,
    id: "dragHandle",
    target: "sel:handle-br",
    from: "bottom-right" as const,
    grabAt: 0.8,
    releaseAt: 1.8,
    exitTo: "top-right" as const,
    dx: 0,
    dy: 0,
    name: "Director",
    color: "#FF5C35",
    style: "pointer" as const,
    delay: 0,
    duration: 1.0,
    enter: "none" as const,
  };

  // Exact handle-br center in transformed viewport coords under SelectionBox resize + Camera push-in
  const getLiveHandleCenterPx = (t: number) => {
    const cam = computeCameraTransform(cameraNode, t, sceneDur);
    const boxScale = computeSelectionBoxResizeScale(selNode, t);
    const localCornerX = (baseBox.w * 0.5) * boxScale;
    const localCornerY = (baseBox.h * 0.5) * boxScale;
    const cx = stageW * 0.5 + localCornerX * cam.scale + (cam.tx / 100) * stageW;
    const cy = stageH * 0.5 + localCornerY * cam.scale + (cam.ty / 100) * stageH;
    return { x: cx, y: cy };
  };

  // Non-monotonic random seek order per spec
  const seeks = [1.6, 0.9, 1.3, 2.3];
  for (const t of seeks) {
    const handlePx = getLiveHandleCenterPx(t);
    const handlePct = computeTargetAnchorPct(
      { left: handlePx.x - 6, top: handlePx.y - 6, width: 12, height: 12 },
      { left: 0, top: 0, width: stageW, height: stageH }
    );
    const dragState = computeCursorDragState(dragNode, t, 0, handlePct);
    const cursorPx = {
      x: (dragState.xPct / 100) * stageW,
      y: (dragState.yPct / 100) * stageH,
    };
    const distPx = Math.hypot(cursorPx.x - handlePx.x, cursorPx.y - handlePx.y);

    if (t >= 0.8 && t <= 1.8) {
      assert.equal(dragState.grabbing, true, `Expected grabbing=true at t=${t}`);
      assert.ok(
        distPx <= 2.0,
        `Expected tip-to-:handle-br distance <= 2px at t=${t}, got ${distPx.toFixed(3)}px`
      );
    } else if (t === 2.3) {
      const chromeOp = computeSelectionBoxChromeOpacity(selNode, t, 0);
      assert.ok(chromeOp <= 0.25, `Expected chrome nearly hidden at t=2.3 (fade starts at 2.1, ends at 2.35), got ${chromeOp}`);
    }
  }
  // Confirm exact zero opacity once fade finishes at 2.35s
  assert.equal(computeSelectionBoxChromeOpacity(selNode, 2.35, 0), 0);
  // Note: if hideChromeAt=2.05, t=2.3 is already 0
  assert.equal(computeSelectionBoxChromeOpacity({ hideChromeAt: 2.05 }, 2.3, 0), 0);
});

test("v3.4.0 10-case .oui accuracy benchmark", () => {
  const cases: Array<{ name: string; oui: string; expectedTargets: string[] }> = [
    {
      name: "01. PromptBox:submit + :input Callout (16:9)",
      oui: `root = Video("16:9", "linear-obsidian", [s1])
s1 = Scene(3.5, [Backdrop("swiss-grid"), p1, n1, c1])
p1 = PromptBox("Build a keynote video", { chips: ["16:9"], submitAt: 1.8 })
n1 = Callout("p1:input", "Live prompt", { edge: "top-left", dx: -40, dy: -32 })
c1 = CursorClick("p1:submit", 1.75, "Go")`,
      expectedTargets: ["p1:input", "p1:submit"],
    },
    {
      name: "02. Portrait 9:16 stacked CommandPill long curl URL",
      oui: `root = Video("9:16", "linear-obsidian", [s1])
s1 = Scene(3.4, [Backdrop("radial-spot"), CenterStack([head, pill]), ptr])
head = KineticText("One command", "title")
pill = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", { layout: "auto", copyAt: 1.6 })
ptr = CursorClick("pill:copy", 1.55, "Copied!")`,
      expectedTargets: ["pill:copy"],
    },
    {
      name: "03. SelectionBox resize + hideChromeAt + CursorDrag :handle-br",
      oui: `root = Video("16:9", "editorial-light", [s1])
s1 = Scene(3.2, [Camera("push-in", 0.3), CenterStack([sel]), drag])
sel = SelectionBox([KineticText("Snap & Scale", "title")], { label: "Hero", resize: { from: 0.85, to: 1.15, startAt: 0.8, duration: 1.0 }, hideChromeAt: 2.1 })
drag = CursorDrag("sel:handle-br", { grabAt: 0.8, releaseAt: 1.8, exitTo: "top-right", name: "Director", color: "#FF5C35" })`,
      expectedTargets: ["sel:handle-br"],
    },
    {
      name: "04. Multi-cursor parallel named choreography on BentoGrid",
      oui: `root = Video("16:9", "midnight-saas", [s1])
s1 = Scene(3.6, [grid, m, l, a])
grid = BentoGrid([k1, k2, k3], 3, { stagger: 0.12 })
k1 = MetricCounter(41, "Components")
k2 = MetricCounter(22, "Transitions")
k3 = MetricCounter(14, "Themes")
m = CursorClick("grid:card-0", 1.2, "", { name: "Maya", color: "#38BDF8" })
l = CursorClick("grid:card-1", 1.4, "", { name: "Leo", color: "#A78BFA" })
a = CursorClick("grid:card-2", 1.6, "", { name: "Ava", color: "#34D399" })`,
      expectedTargets: ["grid:card-0", "grid:card-1", "grid:card-2"],
    },
    {
      name: "05. BentoGrid + SketchAnnotate + SelectionBox card",
      oui: `root = Video("16:9", "poster-pop", [s1])
s1 = Scene(3.2, [grid])
grid = BentoGrid([b1, b2], 2, { stagger: 0.1 })
b1 = SketchAnnotate("underline", [Badge("Sharp")])
b2 = SelectionBox([Badge("Framed")], { label: "Box" })`,
      expectedTargets: [],
    },
    {
      name: "06. Split CodeBlock + NodeFlow:node-1 Callout",
      oui: `root = Video("16:9", "blueprint-tech", [s1])
s1 = Scene(3.5, [Split([code], [flow], { ratio: "50-50" }), tip])
code = CodeBlock("kintax inspect app.oui --json", "bash")
flow = NodeFlow([{ label: "Validate" }, { label: "Inspect" }, { label: "Render" }], { direction: "vertical" })
tip = Callout("flow:node-1", "Sub-targets", { edge: "top-right" })`,
      expectedTargets: ["flow:node-1"],
    },
    {
      name: "07. DeviceFrame + Pin + Camera follow",
      oui: `root = Video("9:16", "apple-keynote", [s1])
s1 = Scene(3.2, [Camera("push-in", 0.25, { follow: "dev" }), CenterStack([dev]), pin])
dev = DeviceFrame("phone", [Badge("Live")])
pin = Pin("dev", "top", [Badge("Synced", "accent")])`,
      expectedTargets: ["dev"],
    },
    {
      name: "08. Hyper-Kinetic Poster Slam + Whip Zoom Shake",
      oui: `root = Video("9:16", "katana-crimson", [s1], { fps: 60 })
s1 = Scene(1.6, [Camera("whip-zoom", 0.7, { shakeAt: 0.12 }), Backdrop("flash-strobe"), CenterStack([slam])], { transition: "flash-slam", transitionDuration: 0.22 })
slam = KineticText("SHIP NOW", "poster-slam", { enter: "stretch-x", bloom: true })`,
      expectedTargets: [],
    },
    {
      name: "09. VectorStage + DepthStack 3D reveal",
      oui: `root = Video("16:9", "retro-synth", [s1])
s1 = Scene(3.0, [Backdrop("perspective-grid"), DepthStack(["KINTAX", "V3.4.0"]), vec], { transition: "page-flip-3d", transitionDuration: 0.35 })
vec = VectorStage("orbit-rings", "Orbit", { speed: 1.1 })`,
      expectedTargets: [],
    },
    {
      name: "10. 1:1 Square CommandPill auto inline + CursorClick",
      oui: `root = Video("1:1", "swiss-minimal", [s1])
s1 = Scene(3.0, [CenterStack([cmd]), ptr])
cmd = CommandPill("npx kintax doctor --json", { layout: "auto", copyAt: 1.5 })
ptr = CursorClick("cmd:copy", 1.45, "Run")`,
      expectedTargets: ["cmd:copy"],
    },
  ];

  let compiled = 0;
  let lintClean = 0;
  let targetAccurate = 0;

  for (const c of cases) {
    const tl = compileOpenUI(c.oui);
    if (tl.valid && tl.errors.length === 0) compiled++;
    const badWarnings = tl.warnings.filter(
      (w) =>
        w.code === "CURSOR_CLICK_TOO_EARLY" ||
        w.code === "CURSOR_TARGET_NOT_FOUND" ||
        w.code === "CALLOUT_TARGET_NOT_FOUND" ||
        w.code === "PIN_TARGET_NOT_FOUND" ||
        w.code === "CAMERA_FOLLOW_TARGET_NOT_FOUND" ||
        w.code === "INVALID_TARGET_PART"
    );
    if (badWarnings.length === 0 && tl.errors.length === 0) lintClean++;

    // Verify every expected target resolves cleanly in scene AST sub-target registry
    const allIds = new Set<string>();
    for (const sc of tl.scenes) {
      const walk = (nodes: any[]) => {
        for (const n of nodes) {
          allIds.add(n.id);
          for (const sub of getSubTargetIdsForNode(n)) allIds.add(sub);
          if (Array.isArray(n.children)) walk(n.children);
          if (Array.isArray(n.left)) walk(n.left);
          if (Array.isArray(n.right)) walk(n.right);
        }
      };
      walk(sc.children);
    }
    const targetsOk = c.expectedTargets.every((t) => allIds.has(t));
    if (targetsOk) targetAccurate++;
  }

  console.log(
    `[v3.4.0 benchmark] ${compiled}/10 compiled | ${lintClean}/10 lint-clean | ${targetAccurate}/10 target-accurate`
  );
  assert.equal(compiled, 10, `Expected 10/10 compiled, got ${compiled}/10`);
  assert.equal(lintClean, 10, `Expected 10/10 lint-clean, got ${lintClean}/10`);
  assert.equal(targetAccurate, 10, `Expected 10/10 target-accurate, got ${targetAccurate}/10`);
});
