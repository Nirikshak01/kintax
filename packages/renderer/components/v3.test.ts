import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI, isKnownIconName, normalizeIconName } from "../../lang";
import { StageClockProvider } from "../core/clock";
import { computeCalloutGeometry, computeCalloutProgress } from "./Callout";
import { computeCommandPillFontCqmin, computeCommandPillState } from "./CommandPill";
import { computeAutoFitFontSize } from "./context";
import { shouldSuppressCursorLabel } from "./CursorClick";
import { computeDepthStackLayers } from "./DepthStack";
import { computeIconAnimTransform, resolveIconComponent } from "./Icon";
import { getVariantTypography } from "./KineticText";
import { computeMediaBgTransform } from "./MediaBg";
import { computePromptBoxState } from "./PromptBox";
import { getRichTextFontSize, parseRichTextTokens } from "./RichText";
import { Stage } from "./Stage";

function renderAt(source: string, t: number, assets: Record<string, string> = {}): string {
  const tl = compileOpenUI(source);
  return renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t,
      assets,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
}

test("Icon resolves Lucide names/aliases and renders graceful fallback glyph for unknown icons", () => {
  assert.equal(normalizeIconName("CheckCircle"), "check-circle");
  assert.equal(normalizeIconName("spark"), "sparkles");
  assert.equal(isKnownIconName("terminal"), true);
  assert.equal(isKnownIconName("unknown-xyz-glyph"), false);
  assert.ok(resolveIconComponent("terminal") !== null);
  assert.ok(resolveIconComponent("sparkles") !== null);
  assert.ok(resolveIconComponent("check-circle") !== null);
  assert.equal(resolveIconComponent("unknown-xyz-glyph"), null);

  assert.notEqual(computeIconAnimTransform("spin", 0.5, 0), computeIconAnimTransform("spin", 1.5, 0));

  const src = `
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(3, [
      CenterStack([
        Icon("terminal", { size: 42, bg: "#111827", shape: "circle", anim: "pulse" }),
        Icon("nonexistent-glyph")
      ])
    ])
  `;
  const htmlMid = renderAt(src, 1.0);
  assert.ok(htmlMid.includes('data-component="Icon"'));
  assert.ok(htmlMid.includes('data-icon-known="true"'));
  assert.ok(htmlMid.includes('data-icon-known="false"'));
  assert.ok(htmlMid.includes('data-icon-fallback="true"'));
});

test("RichText parses **bold**, *italic-serif*, {{highlight}}, ~~strike~~, [box] deterministically", () => {
  const tokens = parseRichTextTokens("Ship **fast**, *craft* {{better}}, ~~slow~~ [now]");
  assert.deepEqual(
    tokens.map((t) => [t.kind, t.text]),
    [
      ["text", "Ship "],
      ["bold", "fast"],
      ["text", ", "],
      ["italic-serif", "craft"],
      ["text", " "],
      ["highlight", "better"],
      ["text", ", "],
      ["strike", "slow"],
      ["text", " "],
      ["box", "now"],
    ]
  );

  const src = `
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(3, [
      RichText("**Bold** *Serif* {{Accent}} ~~Old~~ [Box]", { size: "lg", wordStagger: 0.05 })
    ])
  `;
  const html0 = renderAt(src, 0);
  const htmlEnd = renderAt(src, 2.5);
  assert.ok(html0.includes('data-component="RichText"'));
  assert.ok(htmlEnd.includes('data-rich-token="bold"'));
  assert.ok(htmlEnd.includes('data-rich-token="italic-serif"'));
  assert.ok(htmlEnd.includes('data-rich-token="highlight"'));
  assert.ok(htmlEnd.includes('data-rich-token="strike"'));
  assert.ok(htmlEnd.includes('data-rich-token="box"'));
});

test("CommandPill swaps Copy -> Copied! at copyAt and exposes :copy targetable sub-id", () => {
  const pillNode = {
    id: "installCmd",
    kind: "CommandPill" as const,
    command: "curl -fsSL https://kintax.studio/install.sh | sh",
    copyLabel: "Copy",
    copiedLabel: "Copied!",
    copyAt: 1.5,
    prefix: "$",
    pillTheme: "dark" as const,
    delay: 0,
    duration: 0.5,
    enter: "spring-up" as const,
  };

  assert.equal(computeCommandPillState(pillNode, 0.8).isCopied, false);
  const atClick = computeCommandPillState(pillNode, 1.56);
  assert.equal(atClick.isCopied, true);
  assert.ok(atClick.buttonScale < 1);
  assert.equal(computeCommandPillState(pillNode, 2.5).isCopied, true);

  const src = `
    root = Video("16:9", "editorial-light", [s1])
    s1 = Scene(3.5, [
      CenterStack([installCmd]),
      CursorClick("installCmd", 1.8, "Done")
    ])
    installCmd = CommandPill("npm i kintax", { copyAt: 1.8 })
  `;
  const htmlBefore = renderAt(src, 0.5);
  const htmlAfter = renderAt(src, 2.2);
  assert.ok(htmlBefore.includes('data-kintax-id="installCmd"'));
  assert.ok(htmlBefore.includes('data-kintax-id="installCmd:copy"'));
  assert.ok(htmlBefore.includes('data-copied="false"'));
  assert.ok(htmlBefore.includes(">Copy<"));
  assert.ok(htmlAfter.includes('data-copied="true"'));
  assert.ok(htmlAfter.includes(">Copied!<"));
});

test("PromptBox types deterministically, highlights chips, and triggers submit state at submitAt", () => {
  const src = `
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(4, [
      PromptBox("Generate a {{launch}} reel @kintax", { submitAt: 2.0, chips: ["16:9", "60fps"], buttonLabel: "Run" })
    ])
  `;
  const tl = compileOpenUI(src);
  const promptNode = tl.scenes[0].children[0];
  assert.equal(promptNode.kind, "PromptBox");
  if (promptNode.kind === "PromptBox") {
    const s0 = computePromptBoxState(promptNode, 0, 0);
    const sMid = computePromptBoxState(promptNode, 0.5, 0);
    const sSub = computePromptBoxState(promptNode, 2.05, 0);
    assert.equal(s0.isSubmitted, false);
    assert.ok(sMid.visibleText.length > 0);
    assert.equal(sSub.isSubmitted, true);
    assert.equal(sSub.typingDone, true);
  }

  const htmlMid = renderAt(src, 0.8);
  const htmlEnd = renderAt(src, 2.5);
  assert.ok(htmlMid.includes('data-component="PromptBox"'));
  assert.ok(htmlMid.includes('data-submitted="false"'));
  assert.ok(htmlEnd.includes('data-submitted="true"'));
  assert.ok(htmlEnd.includes('data-prompt-chip="16:9"'));
  assert.ok(htmlEnd.includes('data-prompt-inline-chip="true"'));
});

test("DepthStack, SelectionBox, LogoRow, Callout, MediaBg, and AudioCue render deterministically at t=0 / mid / end", () => {
  const src = `
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(4, [
      bg,
      SafeZone([
        logos,
        SelectionBox([titleBox], { label: "Frame 01", handles: true, dimensions: "960 × 240" }),
        tunnel
      ]),
      callout,
      AudioCue(0.25, "whoosh-soft", { volume: 0.6, duckGroup: "vo" })
    ], { padding: "none" })
    bg = MediaBg("asset://bg/hero", { opacity: 0.4, blur: 6, tint: "#0A0C12", fit: "cover", kenBurns: "zoom-in" })
    logos = LogoRow([{ src: "asset://logo/a", label: "Alpha" }, { src: "asset://logo/b", label: "Beta" }], { style: "pill", stagger: 0.1 })
    titleBox = KineticText("v3.0 Studio", "title")
    tunnel = DepthStack(["LAYERS.", "KEYFRAMES.", "NO CODE."], { copies: 4, speed: 1.5 })
    callout = Callout("titleBox", "Spring-driven", { edge: "top-right", dx: 80, dy: -40 })
  `;

  const assetMap = {
    "asset://bg/hero": "data:image/png;base64,iVBORw0KGgo=",
    "asset://logo/a": "data:image/png;base64,iVBORw0KGgo=",
    "asset://logo/b": "data:image/png;base64,iVBORw0KGgo=",
  };

  // Pure helper assertions for DepthStack, Callout, and MediaBg
  const tl = compileOpenUI(src);
  assert.equal(tl.audioCues.length, 1);
  assert.equal(tl.audioCues[0].time, 0.25);
  assert.equal(tl.audioCues[0].sfx, "whoosh-soft");
  assert.equal(tl.audioCues[0].duckGroup, "vo");

  const safeZone = tl.scenes[0].children.find((c) => c.kind === "SafeZone");
  assert.ok(safeZone && safeZone.kind === "SafeZone");
  const depthNode = safeZone.children.find((c) => c.kind === "DepthStack");
  assert.ok(depthNode && depthNode.kind === "DepthStack");
  const layers0 = computeDepthStackLayers(depthNode, 0, 0);
  const layersMid = computeDepthStackLayers(depthNode, 0.8, 0);
  assert.equal(layers0.length, 4);
  assert.ok(layersMid[3].isFocal && layersMid[3].opacity > layers0[3].opacity);

  const calloutGeom = computeCalloutGeometry(
    { left: 400, top: 300, width: 200, height: 80 },
    { left: 0, top: 0, width: 1920, height: 1080 },
    { edge: "top-right", dx: 80, dy: -40, stageLogicalW: 1920, stageLogicalH: 1080 }
  );
  assert.ok(calloutGeom.pathLength > 0);
  assert.ok(calloutGeom.pathD.startsWith("M 600.0 300.0"));
  assert.equal(computeCalloutProgress(0, 0.5, 0.6).lineDraw, 0);
  assert.equal(computeCalloutProgress(2.0, 0, 0.6).pillOpacity, 1);

  assert.notEqual(
    computeMediaBgTransform("zoom-in", 0, 0, 4),
    computeMediaBgTransform("zoom-in", 4, 0, 4)
  );

  // SSR across t=0, mid, end — zero DOM nodes for AudioCue, valid markup for all visual components
  for (const t of [0, 1.5, 3.8]) {
    const html = renderAt(src, t, assetMap);
    assert.ok(html.includes('data-component="MediaBg"'));
    assert.ok(html.includes('data-component="LogoRow"'));
    assert.ok(html.includes('data-component="SelectionBox"'));
    assert.ok(html.includes('data-selection-handle="tl"'));
    assert.ok(html.includes('data-selection-dimensions="true"'));
    assert.ok(html.includes('data-component="DepthStack"'));
    assert.ok(html.includes('data-component="Callout"'));
    assert.ok(html.includes('data-callout-pill="true"'));
    assert.equal(html.includes('data-component="AudioCue"'), false);
  }
});

test("v3.0.0 typography floors prevent KineticText & RichText collapse and guard fit-content containers", () => {
  // KineticText variants map to explicit cqmin floors (8.5+, 5.8+, 3.4+, 2.6+) & numeric px
  assert.ok(getVariantTypography("hero", false).fontSize.includes("8.6cqmin"));
  assert.ok(getVariantTypography("title", false).fontSize.includes("5.85cqmin"));
  assert.ok(getVariantTypography("subtitle", false).fontSize.includes("3.45cqmin"));
  assert.ok(getVariantTypography("kicker", false).fontSize.includes("2.6cqmin"));
  assert.ok(getVariantTypography("hero", false, 96).fontSize.includes("8.8889cqmin"));

  // RichText explicit cqmin sizes (never smaller than Badge 2.6cqmin / ~28px)
  assert.ok(getRichTextFontSize("xl").includes("6.3cqmin"));
  assert.ok(getRichTextFontSize("lg").includes("4.45cqmin"));
  assert.ok(getRichTextFontSize("md").includes("3.15cqmin"));
  assert.ok(getRichTextFontSize("sm").includes("2.6cqmin"));
  assert.ok(getRichTextFontSize(88).includes("8.1481cqmin"));

  // useAutoFitText guard: fit-content flex child MUST NOT shrink when maxAvailableWidth has headroom
  const noFalseShrink = computeAutoFitFontSize({
    basePx: 92,
    clientWidth: 420,
    scrollWidth: 424,
    clientHeight: 110,
    scrollHeight: 110,
    floorPx: 28,
    maxAvailableWidth: 1440,
    checkHeightOverflow: false,
  });
  assert.equal(noFalseShrink, null);
});

test("CommandPill defaults to fit=shrink (>= 26px at 1080p) and CursorClick suppresses duplicate Copied! tooltip", () => {
  const longCmd =
    "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh";
  assert.ok(computeCommandPillFontCqmin(longCmd, true, "shrink") * 10.8 >= 26);
  assert.ok(computeCommandPillFontCqmin(longCmd, false, "shrink") * 10.8 >= 26);

  assert.equal(
    shouldSuppressCursorLabel({
      label: "Copied!",
      target: "installPill:copy",
      targetIsCopyControl: true,
    }),
    true
  );
  assert.equal(
    shouldSuppressCursorLabel({
      label: undefined,
      target: "installPill",
      targetIsCopyControl: true,
    }),
    true
  );
  assert.equal(
    shouldSuppressCursorLabel({
      label: "Custom Note",
      target: "installPill:copy",
      targetIsCopyControl: true,
      targetHandlesLabel: false,
    }),
    false
  );
});

test("LogoRow renders { name } Lucide icons and SelectionBox reserves margins; v3-showcase.oui SSR-renders in 16:9 & 9:16", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const showcasePath = path.resolve(process.cwd(), "examples/v3-showcase.oui");
  const showcaseSource = fs.readFileSync(showcasePath, "utf8");

  for (const aspect of ["16:9", "9:16"] as const) {
    const tl = compileOpenUI(showcaseSource.replace('Video("16:9"', `Video("${aspect}"`));
    assert.equal(tl.valid, true);

    // Scene 1: SelectionBox reserves top & bottom margins for label + WxH pill
    const htmlS1 = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: 1.5,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.ok(htmlS1.includes('data-component="SelectionBox"'));
    assert.ok(htmlS1.includes("margin-top:clamp(10px, 3.8cqmin, 46px)"));
    assert.ok(htmlS1.includes('data-size="xl"'));

    // Scene 3: LogoRow { name } entries resolve via Lucide SVG icons (data-logo-icon)
    const htmlS3 = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: tl.scenes[2].startTime + 1.5,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.ok(htmlS3.includes('data-logo-icon="code"'));
    assert.ok(htmlS3.includes('data-logo-icon="sparkles"'));

    // Scene 4: CommandPill fit=shrink & CursorClick Copied! deduplicated
    const htmlS4 = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: tl.scenes[3].startTime + 2.2,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.ok(htmlS4.includes('data-component="CommandPill"'));
    assert.ok(htmlS4.includes('data-fit="shrink"'));
    assert.ok(htmlS4.includes('data-copied="true"'));
    assert.equal(htmlS4.includes('data-cursor-label="true"'), false);
  }
});

test("v3.0.1 engine fixes: useAutoFitText preserves inline fontSize, CSS/NodeFlow/CodeBlock/Backdrop/Overlay behave cleanly, and audit flags visual overlaps", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");

  // 1. context.tsx must never wipe declared inline fontSize via el.style.fontSize = ""
  const contextSrc = fs.readFileSync(
    path.resolve(process.cwd(), "packages/renderer/components/context.tsx"),
    "utf8"
  );
  assert.equal(contextSrc.includes('el.style.fontSize = ""'), false);
  assert.ok(contextSrc.includes("dataset.baseFontSize"));

  // 2. stage.css defines realistic floors, portrait Split cap, and compact thumbnail reset
  const stageCss = fs.readFileSync(
    path.resolve(process.cwd(), "packages/renderer/core/stage.css"),
    "utf8"
  );
  assert.ok(stageCss.includes("--kx-text-hero: clamp(48px"));
  assert.ok(stageCss.includes("--kx-text-body: clamp(18px"));
  assert.ok(stageCss.includes("max-height: 43cqh"));
  assert.ok(stageCss.includes("@container kintax-stage (max-width: 520px)"));

  // 3. KineticText, RichText, NodeFlow, CodeBlock, Backdrop, and Screen Overlay SSR assertions
  const tl = compileOpenUI(`
    root = Video("16:9", "midnight-saas", [s1])
    s1 = Scene(3.5, [
      Backdrop("aurora", { patternOpacity: 0.4 }),
      Split(
        [
          KineticText("Engine V3", "hero"),
          RichText("Subhead **bold**", { size: "lg" }),
          CodeBlock("const veryLongCommandLine = 'hello_world_without_spaces_or_pipes';", "ts")
        ],
        [
          NodeFlow([{ id: "n1", label: "One" }, { id: "n2", label: "Two" }], { direction: "vertical" })
        ],
        { ratio: "50-50" }
      ),
      Overlay([Badge("HUD", "accent")], { space: "screen", anchor: "top-right", x: 94, y: 6 })
    ])
  `);
  assert.equal(tl.valid, true);
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 1.5,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );

  assert.ok(html.includes("data-base-font-size="));
  assert.ok(html.includes("width:100%"));
  assert.equal(html.includes("54cqw"), false);
  assert.ok(html.includes("white-space:pre-wrap"));
  assert.ok(html.includes("overflow-wrap:anywhere"));
  assert.ok(html.includes('data-backdrop-variant="aurora"'));
  assert.ok(html.includes('class="kx-pattern-aurora"'));
  const overlayIdx = html.indexOf('data-component="Overlay"');
  assert.ok(overlayIdx > -1);
  assert.equal(html.slice(overlayIdx, overlayIdx + 120).includes('data-audit-ignore="true"'), false);

  // 4. evaluateAuditBoxes flags overlapping non-text visual modules (e.g. DeviceFrame vs Chart)
  const { evaluateAuditBoxes } = await import("../core/audit");
  const phoneEl = {
    contains: () => false,
    closest: () => null,
  } as unknown as Element;
  const chartEl = {
    contains: () => false,
    closest: () => null,
  } as unknown as Element;
  const overlapReport = evaluateAuditBoxes({
    sceneId: "s1",
    stageRect: { left: 0, top: 0, right: 1080, bottom: 1920, width: 1080, height: 1920 },
    hasBottomCaptions: false,
    boxes: [
      {
        id: "phone",
        label: "DeviceFrame",
        component: "DeviceFrame",
        rect: { left: 100, top: 120, right: 520, bottom: 720, width: 420, height: 600 },
        isText: false,
        el: phoneEl,
      },
      {
        id: "chart",
        label: "Chart",
        component: "Chart",
        rect: { left: 320, top: 300, right: 720, bottom: 620, width: 400, height: 320 },
        isText: false,
        el: chartEl,
      },
    ],
  });
  assert.ok(
    overlapReport.issues.some((iss) => iss.type === "text-overlap" && iss.ids.includes("phone") && iss.ids.includes("chart")),
    `Expected audit to flag non-text sibling overlap, got: ${JSON.stringify(overlapReport.issues)}`
  );
});


