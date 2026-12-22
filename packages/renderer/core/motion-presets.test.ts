import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import { VALID_MOTION_PRESETS, VALID_TRANSITIONS } from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import { MOTION_PRESETS, getEnterStyle, resolveMotionPreset } from "./physics";
import { getTransitionStyles } from "../components/Scene";
import { Stage, resolveActiveScenes, resolvePreloadScene } from "../components/Stage";

test("MOTION_PRESETS defines calm, snappy, and bouncy with distinct physics", () => {
  assert.deepEqual(VALID_MOTION_PRESETS, ["calm", "snappy", "bouncy"]);
  for (const preset of VALID_MOTION_PRESETS) {
    const cfg = resolveMotionPreset(preset);
    assert.ok(cfg, `Missing config for ${preset}`);
    assert.ok(cfg.durationScale > 0);
    assert.ok(cfg.staggerScale > 0);
  }
  assert.equal(resolveMotionPreset(undefined), undefined);

  assert.ok(MOTION_PRESETS.calm.durationScale > MOTION_PRESETS.bouncy.durationScale);
  assert.ok(MOTION_PRESETS.bouncy.durationScale > MOTION_PRESETS.snappy.durationScale);
  assert.ok(MOTION_PRESETS.calm.staggerScale > MOTION_PRESETS.snappy.staggerScale);

  const tSample = 0.16;
  const calm = getEnterStyle("spring-up", tSample, 0, 0.6, 120, "calm");
  const snappy = getEnterStyle("spring-up", tSample, 0, 0.6, 120, "snappy");
  const bouncy = getEnterStyle("spring-up", tSample, 0, 0.6, 120, "bouncy");
  assert.notEqual(calm.transform, snappy.transform);
  assert.notEqual(bouncy.transform, calm.transform);

  // Determinism check
  assert.deepEqual(
    getEnterStyle("spring-up", tSample, 0, 0.6, 120, "bouncy"),
    bouncy
  );
});

test("Video motion preset propagates through Stage SSR cleanly", () => {
  const mk = (motion: string) => `
t1 = KineticText("Hello Motion", "headline", { enter: "spring-up", stagger: "word" })
s1 = Scene(3.0, [t1])
root = Video("16:9", "editorial-light", [s1], { motion: "${motion}" })
`;
  const outputs = VALID_MOTION_PRESETS.map((motion) => {
    const tl = compileOpenUI(mk(motion));
    assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
    assert.equal(tl.motion, motion);
    return renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: 0.22,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
  });

  assert.notEqual(outputs[0], outputs[1], "calm and snappy should differ");
  assert.notEqual(outputs[1], outputs[2], "snappy and bouncy should differ");
});

test("All 32 transitions pass 0/25/50/75/100% audit in 16:9 and 9:16 with no NaN or blank frames", () => {
  const samples = [0, 0.25, 0.5, 0.75, 1];
  for (const tr of VALID_TRANSITIONS) {
    for (const p of samples) {
      const inc = getTransitionStyles(tr, p, "incoming");
      const out = getTransitionStyles(tr, p, "outgoing");
      for (const st of [inc, out]) {
        assert.ok(Number.isFinite(st.opacity), `${tr}@${p} non-finite opacity`);
        assert.ok(st.opacity >= 0 && st.opacity <= 1, `${tr}@${p} opacity out of [0,1]`);
        for (const [k, v] of Object.entries(st)) {
          if (typeof v === "string") {
            assert.ok(!v.includes("NaN"), `${tr}@${p} ${k} contains NaN: ${v}`);
            assert.ok(!v.includes("undefined"), `${tr}@${p} ${k} contains undefined: ${v}`);
          }
        }
      }
      if (p < 1) {
        const combinedAlpha = 1 - (1 - out.opacity) * (1 - inc.opacity);
        assert.ok(combinedAlpha >= 0.8, `${tr}@${p} near-blank alpha=${combinedAlpha}`);
      } else {
        assert.equal(inc.opacity, 1);
        assert.equal(inc.transform, "none");
        assert.equal(inc.filter, "none");
        assert.equal(inc.clipPath, "none");
        assert.equal(inc.maskImage, "none");
      }
    }

    // Glitch transitions should settle cleanly before final frame
    if (tr === "rgb-glitch-cut" || tr === "glitch-slices") {
      const nearEnd = getTransitionStyles(tr, 0.92, "incoming");
      assert.equal(nearEnd.filter, "none", `${tr} should clear filter by p=0.92`);
      assert.equal(nearEnd.clipPath, "none", `${tr} should clear clipPath by p=0.92`);
    }
  }

  // Render spot check across both 16:9 and 9:16 mid-transition
  for (const aspect of ["16:9", "9:16"] as const) {
    const tl = compileOpenUI(`
a = KineticText("One", "headline")
b = KineticText("Two", "headline")
s1 = Scene(2.0, [a])
s2 = Scene(2.0, [b], { transition: "page-flip-3d", transitionDuration: 0.5 })
root = Video("${aspect}", "editorial-light", [s1, s2])
`);
    assert.equal(tl.errors.length, 0);
    const html = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t: 1.75,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.ok(html.includes(`data-aspect="${aspect}"`));
    assert.ok(html.includes('data-scene-role="outgoing"'));
    assert.ok(html.includes('data-scene-role="incoming"'));
  }
});

test("Preview mode removes heavy CSS/SVG blur filters while final render preserves them", () => {
  for (const tr of VALID_TRANSITIONS) {
    for (const p of [0.25, 0.5, 0.75]) {
      for (const role of ["incoming", "outgoing"] as const) {
        const fast = getTransitionStyles(tr, p, role, { preview: true });
        assert.equal(
          fast.filter,
          "none",
          `Preview mode should strip heavy filter for ${tr} (${role}@${p}), got: ${fast.filter}`
        );
      }
    }
  }
  // Final render preserves high-quality filters
  assert.equal(getTransitionStyles("whip-left", 0.5, "incoming", { preview: false }).filter, "url(#kx-blur-x)");
  assert.equal(getTransitionStyles("whip-up", 0.5, "incoming", { preview: false }).filter, "url(#kx-blur-y)");
  assert.ok(getTransitionStyles("morph-blur", 0.5, "incoming", { preview: false }).filter.startsWith("blur("));
  assert.ok(getTransitionStyles("crash-zoom-blur", 0.5, "incoming", { preview: false }).filter.startsWith("blur("));

  // No edge gap on card-push outgoing, wipe defaults, or glitch jitter
  assert.ok(!getTransitionStyles("card-push", 0.5, "outgoing").transform.includes("-100%"));
  assert.equal(getTransitionStyles("wipe-up", 0.5, "outgoing").transform, "none");
  assert.equal(getTransitionStyles("iris", 0.5, "outgoing").transform, "none");
  assert.ok(getTransitionStyles("rgb-glitch-cut", 0.4, "incoming").transform.includes("scale(1.06)"));
  assert.equal(getTransitionStyles("blinds", 0.998, "incoming").maskImage, "none");
  assert.equal(getTransitionStyles("shutter-slice", 0.998, "incoming").maskImage, "none");

  // Preload scene mounts before transition starts without polluting active scene list
  const tl = compileOpenUI(`
a = KineticText("One", "headline")
b = KineticText("Two", "headline")
s1 = Scene(2.0, [a])
s2 = Scene(2.0, [b], { transition: "whip-left", transitionDuration: 0.35 })
root = Video("16:9", "editorial-light", [s1, s2])
`);
  assert.equal(tl.errors.length, 0);
  const s2Start = tl.scenes[1].startTime;
  const before = resolveActiveScenes(tl.scenes, s2Start - 0.3);
  assert.equal(before.length, 1);
  assert.equal(resolvePreloadScene(tl.scenes, s2Start - 0.3, before)?.id, tl.scenes[1].id);
  assert.equal(resolvePreloadScene(tl.scenes, s2Start - 1.2, before), null);

  const previewHtml = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: s2Start - 0.25,
      registerCdpBridge: false,
      previewMode: true,
      children: React.createElement(Stage),
    })
  );
  assert.ok(previewHtml.includes('data-preview-mode="true"'));
  assert.ok(previewHtml.includes('data-scene-role="preload"'));
  assert.ok(previewHtml.includes('visibility:hidden'));
});
