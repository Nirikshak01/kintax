import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import {
  VALID_EFFECT_RAMPS,
  VALID_EXIT_ANIMS,
  VALID_IDLE_ANIMS,
  VALID_SCENE_EFFECTS,
  VALID_SURFACE_STYLES,
  compileOpenUI,
} from "../../lang";
import {
  ProEffectsLayer,
  computeEffectRampMultiplier,
  computeGlitchBurstChromaticPx,
} from "./ProEffectsLayer";
import { Stage } from "./Stage";
import { StageClockProvider } from "../core/clock";
import { computeExitStyle, computeIdleMotion, getSurfaceStyle } from "./surface";

test("v3.4 Phase B enums expose exit/surface/idle/effectRamp and 11 pro scene effects", () => {
  assert.deepEqual(VALID_EXIT_ANIMS, ["fade", "scale-out", "slide-down", "blur-out"]);
  assert.deepEqual(VALID_SURFACE_STYLES, ["solid", "glass", "outline"]);
  assert.deepEqual(VALID_IDLE_ANIMS, ["none", "float", "pulse", "breathe"]);
  assert.deepEqual(VALID_EFFECT_RAMPS, ["none", "in", "out"]);
  assert.equal(VALID_SCENE_EFFECTS.length, 23);
  assert.ok(VALID_SCENE_EFFECTS.includes("chromatic-aberration"));
  assert.ok(VALID_SCENE_EFFECTS.includes("light-leak"));
  assert.ok(VALID_SCENE_EFFECTS.includes("crt-scanlines"));
  assert.ok(VALID_SCENE_EFFECTS.includes("vignette-pulse"));
});

test("computeExitStyle and computeIdleMotion produce deterministic f(t) styles", () => {
  const before = computeExitStyle(1.0, 2.0, "blur-out", 0.4);
  assert.equal(before.active, false);
  assert.equal(before.opacity, 1);

  const mid = computeExitStyle(2.2, 2.0, "blur-out", 0.4);
  assert.equal(mid.active, true);
  assert.equal(mid.opacity, 0.5);
  assert.ok(mid.filter?.includes("blur("));

  const end = computeExitStyle(2.4, 2.0, "slide-down", 0.4);
  assert.equal(end.opacity, 0);
  assert.equal(end.pointerEvents, "none");
  assert.ok(end.transform?.includes("28"));

  const preIdle = computeIdleMotion("float", 0.4, 0.6);
  assert.equal(preIdle.active, false);
  const inIdle = computeIdleMotion("float", 1.2, 0.6);
  assert.equal(inIdle.active, true);
  assert.ok(inIdle.transform?.includes("translate3d("));
  const breathe = computeIdleMotion("breathe", 1.4, 0.6);
  assert.ok(breathe.opacity >= 0.92 && breathe.opacity <= 1);
});

test("getSurfaceStyle returns crisp frosted glass CSS and outline variant", () => {
  const glassDark = getSurfaceStyle("glass", true);
  assert.equal(glassDark.backdropFilter, "blur(18px) saturate(150%)");
  assert.match(String(glassDark.border), /rgba\(255,255,255,0\.16\)/);

  const outline = getSurfaceStyle("outline", false);
  assert.equal(outline.background, "transparent");
  assert.deepEqual(getSurfaceStyle("solid", true), {});
});

test("ProEffectsLayer renders all 4 new effects and applies effectRamp multiplier", () => {
  assert.equal(computeEffectRampMultiplier("none", 1, 4), 1);
  assert.equal(computeEffectRampMultiplier("in", 1, 4), 0.25);
  assert.equal(computeEffectRampMultiplier("out", 1, 4), 0.75);

  const chromaIn = computeGlitchBurstChromaticPx(["chromatic-aberration"], 1, "in", 4);
  const chromaFull = computeGlitchBurstChromaticPx(["chromatic-aberration"], 4, "in", 4);
  assert.ok(chromaIn > 0 && chromaFull > chromaIn);

  const html = renderToStaticMarkup(
    React.createElement(ProEffectsLayer, {
      effects: ["chromatic-aberration", "light-leak", "crt-scanlines", "vignette-pulse"],
      effectRamp: "in",
      t: 2.0,
      duration: 4.0,
      scope: "scene",
    })
  );
  assert.ok(html.includes('data-pro-effect="chromatic-aberration"'));
  assert.ok(html.includes('data-pro-effect="light-leak"'));
  assert.ok(html.includes('data-pro-effect="crt-scanlines"'));
  assert.ok(html.includes('data-pro-effect="vignette-pulse"'));
  assert.ok(html.includes('data-ramp-multiplier="0.5000"'));
});

test("Stage renders surface:glass, idle, exitAt attributes and keeps annotate overlay off by default", () => {
  const source = `root = Video("16:9", "linear-obsidian", [s1], {
  fps: 60,
  title: "Phase B Smoke",
  postFx: { effects: ["vignette-pulse"], effectRamp: "out" }
})
s1 = Scene(4.0, [
  Backdrop("mesh-glow"),
  CenterStack([box, pill, chat, grid], { gap: "md" })
], { transition: "cut", effects: ["light-leak", "crt-scanlines"], effectRamp: "in" })
box = PromptBox("Hello", { surface: "glass", idle: "float", exitAt: 2.0, exit: "blur-out", delay: 0.05 })
pill = CommandPill("kintax render a.oui", { surface: "glass", delay: 0.05 })
chat = ChatBubble("Hi", "Yo", { surface: "glass", delay: 0.05 })
grid = BentoGrid([Badge("A", "accent")], 1, { surface: "glass", delay: 0.05 })`;
  const tl = compileOpenUI(source);
  assert.equal(tl.valid, true);
  assert.deepEqual(tl.errors, []);
  assert.equal(tl.postFx?.effectRamp, "out");
  assert.equal(tl.scenes[0].effectRamp, "in");

  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 2.2,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes('data-surface="glass"'));
  assert.ok(html.includes('data-idle="float"'));
  assert.ok(html.includes('data-exit-active="true"'));
  assert.equal(html.includes('data-annotate-overlay="true"'), false);
});

test("all fenced openui recipes in SKILL.md compile cleanly with zero errors", () => {
  const md = readFileSync(resolve(process.cwd(), "SKILL.md"), "utf8");
  const matches = [...md.matchAll(/```openui\n([\s\S]*?)```/g)];
  assert.ok(matches.length >= 6, `expected >= 6 SKILL.md recipes, got ${matches.length}`);
  for (let i = 0; i < matches.length; i++) {
    const tl = compileOpenUI(matches[i][1]);
    assert.equal(tl.valid, true, `SKILL.md recipe #${i + 1} invalid: ${JSON.stringify(tl.errors)}`);
    assert.deepEqual(tl.errors, [], `SKILL.md recipe #${i + 1} had errors`);
  }
});
