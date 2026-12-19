import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang";
import { VALID_SCENE_EFFECTS, VALID_THEMES, VALID_TRANSITIONS } from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import { computeCommandPillFontCqmin } from "./CommandPill";
import { shouldFlipCursorTagLeft } from "./CursorClick";
import { computeGlitchBurstChromaticPx, computeProEffectWrapperStyle } from "./ProEffectsLayer";
import { getTransitionStyles } from "./Scene";
import { Stage } from "./Stage";

function renderStage(source: string, t: number, assets: Record<string, string> = {}): string {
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

test("All 14 themes SSR-render cleanly with zero errors", () => {
  for (const theme of VALID_THEMES) {
    const html = renderStage(
      `
        root = Video("16:9", "${theme}", [s1])
        s1 = Scene(2.5, [
          Backdrop("grid"),
          CenterStack([
            Badge("THEME", "accent"),
            KineticText("${theme}", "hero")
          ])
        ])
      `,
      0.8
    );
    assert.ok(html.includes(`data-theme="${theme}"`));
    assert.ok(html.includes(theme));
  }
});

test("Scene bgAsset, accent override, all 7 Pro effects, and 4 kinetic motion presets render deterministically", () => {
  const src = `
    root = Video("16:9", "linear-obsidian", [s1, s2], {
      bpm: 128,
      postFx: { effects: ["laser-sweep", "halftone-dots"] }
    })
    s1 = Scene(3.0, [
      CenterStack([
        KineticText("PRO MOTION", "hero", { enter: "letter-stretch" }),
        RichText("Beat **Synced** {{Pulse}}", { enter: "beat-pulse" }),
        RichText("Word *Pop* Reveal", { enter: "word-stagger-pop" }),
        flow1
      ])
    ], {
      bgAsset: "asset://bg/obsidian-wave",
      accent: "#38BDF8",
      effects: ["duotone-grade", "depth-of-field-blur", "rgb-glitch-burst", "diagonal-wipe-mask"]
    })
    flow1 = NodeFlow([{ label: "Input" }, { label: "Render" }], { enter: "svg-draw-on" })
    s2 = Scene(2.5, [
      KineticText("NEXT", "title")
    ], {
      transition: "diagonal-slash",
      transitionDuration: 0.35,
      effects: ["circle-iris-mask"]
    })
  `;

  const html = renderStage(src, 0.3, {
    "asset://bg/obsidian-wave": "data:image/png;base64,iVBORw0KGgo=",
  });
  assert.ok(html.includes('data-scene-bg-asset="true"'));
  assert.ok(html.includes("--kx-accent:#38BDF8"));
  assert.ok(html.includes('data-pro-effect="laser-sweep"'));
  assert.ok(html.includes('data-pro-effect="halftone-dots"'));
  assert.ok(html.includes('data-pro-effect="duotone-grade"'));
  assert.ok(html.includes('data-pro-effect="depth-of-field-blur"'));
  assert.ok(html.includes('data-pro-effect="rgb-glitch-burst"'));
  assert.ok(html.includes('data-pro-effect="diagonal-wipe-mask"'));

  const htmlS2 = renderStage(src, 2.75);
  assert.ok(htmlS2.includes('data-scene-role="incoming"'));

  // Helper unit checks for all 7 effects
  for (const eff of VALID_SCENE_EFFECTS) {
    const s = computeProEffectWrapperStyle([eff], 0.15, 2.0);
    assert.equal(typeof s, "object");
  }
  const burstSamples = Array.from({ length: 30 }, (_, i) =>
    computeGlitchBurstChromaticPx(["rgb-glitch-burst"], i * 0.06)
  );
  assert.ok(burstSamples.some((v) => v > 0));
  assert.ok(burstSamples.some((v) => v === 0));
});

test("All 22 transitions SSR-render mid-transition without errors", () => {
  assert.equal(VALID_TRANSITIONS.length, 22);
  for (const tr of VALID_TRANSITIONS) {
    const sampleT = tr === "cut" ? 2.0 : 1.8;
    const html = renderStage(
      `
        root = Video("16:9", "swiss-minimal", [s1, s2])
        s1 = Scene(2.0, [KineticText("One", "title")])
        s2 = Scene(2.0, [KineticText("Two", "title")], { transition: "${tr}", transitionDuration: 0.4 })
      `,
      sampleT
    );
    assert.ok(html.includes('data-scene-id="s2"'), `Expected s2 at t=${sampleT} for transition=${tr}`);

    for (const role of ["incoming", "outgoing"] as const) {
      const mid = getTransitionStyles(tr, 0.5, role);
      assert.ok(Number.isFinite(mid.opacity) && mid.opacity >= 0 && mid.opacity <= 1, `Bad opacity for ${tr}/${role}`);
      const done = getTransitionStyles(tr, 1, role);
      assert.equal(done.opacity, 1, `Expected neutral opacity at p=1 for ${tr}/${role}`);
      assert.equal(done.transform, "none", `Expected neutral transform at p=1 for ${tr}/${role}`);
      assert.equal(done.filter, "none", `Expected neutral filter at p=1 for ${tr}/${role}`);
      assert.equal(done.clipPath, "none", `Expected neutral clipPath at p=1 for ${tr}/${role}`);
      assert.equal(done.maskImage, "none", `Expected neutral maskImage at p=1 for ${tr}/${role}`);
    }
    const sole = getTransitionStyles(tr, 0.3, "sole");
    assert.equal(sole.opacity, 1);
    assert.equal(sole.transform, "none");
  }
});

test("9:16 cursor name pill auto-flips to the left when x > 78%", () => {
  assert.equal(shouldFlipCursorTagLeft(78, "9:16"), false);
  assert.equal(shouldFlipCursorTagLeft(78.1, "9:16"), true);
  assert.equal(shouldFlipCursorTagLeft(82, "9:16"), true);
  assert.equal(shouldFlipCursorTagLeft(90, "16:9"), false);
  assert.equal(shouldFlipCursorTagLeft(90, "1:1"), false);

  const portraitHtml = renderStage(
    `
      root = Video("9:16", "midnight-saas", [s1])
      s1 = Scene(3.0, [
        CenterStack([Badge("TARGET")]),
        CursorClick("center", 2.5, "Tap", { from: "bottom-right", name: "Maya", color: "#22D3EE" })
      ])
    `,
    1.75
  );
  assert.ok(portraitHtml.includes('data-cursor-name-tag="true"'));
  assert.ok(portraitHtml.includes('data-flipped="true"'), "Expected right-edge 9:16 cursor name tag to flip left");
  assert.ok(portraitHtml.includes("right:1.9cqmin"), "Expected flipped cursor tag to anchor on right:1.9cqmin");

  const landscapeHtml = renderStage(
    `
      root = Video("16:9", "midnight-saas", [s1])
      s1 = Scene(3.0, [
        CenterStack([Badge("TARGET")]),
        CursorClick("center", 2.5, "Tap", { from: "bottom-right", name: "Maya", color: "#22D3EE" })
      ])
    `,
    1.75
  );
  assert.ok(landscapeHtml.includes('data-cursor-name-tag="true"'));
  assert.ok(!landscapeHtml.includes('data-flipped="true"'), "Expected 16:9 cursor name tag to stay unflipped");
});

test("CommandPill auto-shrinks and keeps 61-95 char commands single-line in 16:9", () => {
  const shortCmd = "npm i kintax";
  const medLongCmd = "kintax render launch-video.oui --fps 60 --crf 18 -o out/launch.mp4";
  const longCmd = "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh";

  assert.ok(computeCommandPillFontCqmin(shortCmd, false, "shrink") > computeCommandPillFontCqmin(medLongCmd, false, "shrink"));
  assert.ok(computeCommandPillFontCqmin(medLongCmd, false, "shrink") > computeCommandPillFontCqmin(longCmd, false, "shrink"));
  assert.ok(computeCommandPillFontCqmin(longCmd, false, "shrink") * 10.8 >= 26);

  const html16 = renderStage(
    `
      root = Video("16:9", "cyber-terminal", [s1])
      s1 = Scene(3.0, [
        CenterStack([CommandPill("${longCmd}", { layout: "auto" })])
      ])
    `,
    1.0
  );
  assert.ok(html16.includes('data-long-shrink="true"'));
  assert.ok(html16.includes("max-width:min(94cqw, 100%)"));
  assert.ok(html16.includes("white-space:nowrap"));

  const html916 = renderStage(
    `
      root = Video("9:16", "cyber-terminal", [s1])
      s1 = Scene(3.0, [
        CenterStack([CommandPill("${longCmd}", { layout: "auto" })])
      ])
    `,
    1.0
  );
  assert.ok(html916.includes('data-layout="stacked"'));
  assert.ok(!html916.includes("white-space:nowrap;overflow-wrap:normal"));
});

