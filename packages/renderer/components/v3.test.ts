import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI, isKnownIconName, normalizeIconName } from "../../lang";
import { StageClockProvider } from "../core/clock";
import { computeCalloutGeometry, computeCalloutProgress } from "./Callout";
import { computeCommandPillState } from "./CommandPill";
import { computeDepthStackLayers } from "./DepthStack";
import { computeIconAnimTransform, resolveIconComponent } from "./Icon";
import { computeMediaBgTransform } from "./MediaBg";
import { computePromptBoxState } from "./PromptBox";
import { parseRichTextTokens } from "./RichText";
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
