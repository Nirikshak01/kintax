import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import { getOpenUISchemaCatalog, getOpenUISystemPrompt } from "../../lang/prompt";
import {
  SUPPORTED_COMPONENTS,
  VALID_ENTER_ANIMS,
  VALID_SCENE_EFFECTS,
  VALID_TRANSITIONS,
} from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import { getEnterStyle } from "../core/physics";
import {
  ProEffectsLayer,
  computeEffectRampMultiplier,
  computeProEffectWrapperStyle,
} from "./ProEffectsLayer";
import { getTransitionStyles } from "./Scene";
import { Stage } from "./Stage";

test("Phase 3A schema exposes 73 components, 23 effects, 32 transitions, and 28 enter animations", () => {
  assert.equal(SUPPORTED_COMPONENTS.length, 73);
  assert.equal(VALID_SCENE_EFFECTS.length, 23);
  assert.equal(VALID_TRANSITIONS.length, 32);
  assert.equal(VALID_ENTER_ANIMS.length, 28);

  const catalog = getOpenUISchemaCatalog();
  assert.equal(catalog.componentCount, 73);
  assert.equal(catalog.sceneEffects.length, 23);
  assert.equal(catalog.transitions.length, 32);
  assert.equal(catalog.enterAnims.length, 28);

  const prompt = getOpenUISystemPrompt();
  assert.ok(prompt.includes("73 components"));
  assert.ok(prompt.includes("23 SceneEffects"));
  assert.ok(prompt.includes("32 transitions"));
  assert.ok(prompt.includes("28 enter animations"));
  assert.ok(prompt.includes("autoSfx"));
});

test("All 23 SceneEffects render deterministically and respect effectRamp", () => {
  for (const eff of VALID_SCENE_EFFECTS) {
    const htmlA = renderToStaticMarkup(
      React.createElement(ProEffectsLayer, {
        effects: [eff],
        effectRamp: "in",
        t: 0.75,
        duration: 2.0,
        scope: "scene",
      })
    );
    const htmlB = renderToStaticMarkup(
      React.createElement(ProEffectsLayer, {
        effects: [eff],
        effectRamp: "in",
        t: 0.75,
        duration: 2.0,
        scope: "scene",
      })
    );
    assert.equal(htmlA, htmlB, `Non-deterministic effect output for ${eff}`);
    assert.ok(htmlA.includes(`data-pro-effect="${eff}"`), `Missing DOM node for effect ${eff}`);
  }

  assert.equal(computeEffectRampMultiplier("in", 0.5, 2.0), 0.25);
  assert.equal(computeEffectRampMultiplier("out", 0.5, 2.0), 0.75);
  const weaveStyle = computeProEffectWrapperStyle(["film-gate-weave", "split-tone-grade"], 0.4, 2.0);
  assert.ok(typeof weaveStyle.transform === "string" && weaveStyle.transform.includes("translate3d"));
  assert.ok(typeof weaveStyle.filter === "string" && weaveStyle.filter.includes("contrast"));
});

test("All 32 transitions and 28 enter animations are pure f(t) and settle cleanly", () => {
  for (const tr of VALID_TRANSITIONS) {
    const midIn = getTransitionStyles(tr, 0.45, "incoming");
    const midOut = getTransitionStyles(tr, 0.45, "outgoing");
    const settled = getTransitionStyles(tr, 1.0, "incoming");
    assert.ok(Number.isFinite(midIn.opacity), `Invalid incoming opacity for ${tr}`);
    assert.ok(Number.isFinite(midOut.opacity), `Invalid outgoing opacity for ${tr}`);
    assert.equal(settled.opacity, 1, `Transition ${tr} failed to settle opacity`);
    assert.equal(settled.transform, "none", `Transition ${tr} failed to settle transform`);
    assert.equal(settled.clipPath, "none", `Transition ${tr} failed to settle clipPath`);
  }

  for (const anim of VALID_ENTER_ANIMS) {
    const pre = getEnterStyle(anim, -0.1, 0, 0.6, 120);
    const mid = getEnterStyle(anim, 0.22, 0, 0.6, 120);
    const end = getEnterStyle(anim, 2.0, 0, 0.6, 120);
    assert.ok(Number.isFinite(pre.opacity), `Invalid pre opacity for ${anim}`);
    assert.ok(Number.isFinite(mid.opacity), `Invalid mid opacity for ${anim}`);
    assert.ok(end.opacity > 0.99, `Enter anim ${anim} failed to settle visible`);
  }
});

test("autoSfx emits deterministic micro-foley cues and deduplicates within 80ms", () => {
  const src = `
prompt = AIGlowPrompt("Launch Kintax", { typingStart: 0.1, cps: 24 })
spark = SparkleMorph("bottom-left", "center", { morphAt: 0.9, morphTarget: "pill", morphLabel: "Go" })
neon = NeonBorderBox([KineticText("GLOW", "headline", { enter: "glow-type" })], { colors: ["#00F5FF", "#FF3CAC"] })
checks = ChecklistCard([{ label: "Step 1", checkAt: 0.5 }], { title: "Tasks" })
bar = ContextActionBar([{ id: "ok", icon: "Check", label: "OK" }], { hoverId: "ok", hoverAt: 1.2, clickAt: 1.7 })
cur = CursorClick("bar", 2.0, "Click")

s1 = Scene(3.0, [prompt, spark, neon, checks, bar, cur], { sfx: "custom_intro", sfxDelay: 0 })
s2 = Scene(2.5, [KineticText("NEXT", "title")], { transition: "flash-slam" })
s3 = Scene(2.5, [KineticText("SWIPE", "title")], { transition: "swiss-grid-wipe" })
root = Video("16:9", "midnight-saas", [s1, s2, s3], { autoSfx: true, autoSfxIntensity: 0.8 })
`;

  const tl = compileOpenUI(src);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  assert.equal(tl.autoSfx, true);

  const sfxNames = new Set(tl.audioCues.map((c) => c.sfx));
  assert.ok(sfxNames.has("custom_intro"));
  assert.ok(sfxNames.has("key_tick_crisp"));
  assert.ok(sfxNames.has("ui_hover_soft"));
  assert.ok(sfxNames.has("shutter_snap"));
  assert.ok(sfxNames.has("neon_hum_rise"));
  assert.ok(sfxNames.has("sub_boom_clean"));
  assert.ok(sfxNames.has("whoosh_air_fast"));

  // Explicit cue at t=0 must prevent auto duplicate at t=0
  const cuesAtZero = tl.audioCues.filter((c) => Math.abs(c.time) < 0.08);
  assert.equal(cuesAtZero.length, 1);
  assert.equal(cuesAtZero[0].sfx, "custom_intro");
});

test("examples/v347-director-cut.oui compiles cleanly and renders deterministically", () => {
  const source = readFileSync(resolve("examples/v347-director-cut.oui"), "utf-8");
  const tl = compileOpenUI(source);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  assert.equal(tl.valid, true);
  assert.equal(tl.scenes.length, 5);
  assert.ok(tl.audioCues.length >= 8, `Expected autoSfx cues, got ${tl.audioCues.length}`);

  for (const t of [0.8, 6.2, 11.5, 17.0, 23.0]) {
    const htmlA = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    const htmlB = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.equal(htmlA, htmlB, `Non-deterministic director cut render at t=${t}`);
    assert.ok(htmlA.length > 200);
  }
});
