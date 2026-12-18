import test from "node:test";
import assert from "node:assert/strict";
import { compileOpenUI } from "../../lang";
import { VALID_TRANSITIONS } from "../../lang/types";
import { getScrambleText } from "../core/physics";
import { computeCameraTransform } from "./Camera";
import { getVariantTypography } from "./KineticText";
import { getTransitionStyles } from "./Scene";
import { resolveActiveScenes } from "./Stage";

test("resolveActiveScenes renders both outgoing and incoming during transition and eliminates ghost after p===1", () => {
  const tl = compileOpenUI(`
    root = Video("9:16", "editorial-light", [s1, s2, s3])
    s1 = Scene(3, [KineticText("First")])
    s2 = Scene(4, [KineticText("Second")], { transition: "wipe-up", transitionDuration: 0.5 })
    s3 = Scene(3, [KineticText("Third")], { transition: "cut" })
  `);

  assert.equal(tl.valid, true);

  // Before transition: only s1
  const at1 = resolveActiveScenes(tl.scenes, 1.0);
  assert.equal(at1.length, 1);
  assert.equal(at1[0].scene.id, "s1");
  assert.equal(at1[0].role, "sole");

  // Mid-transition [2.5, 3.0): both s1 (outgoing) and s2 (incoming) at p = 0.5
  const at275 = resolveActiveScenes(tl.scenes, 2.75);
  assert.equal(at275.length, 2);
  assert.equal(at275[0].scene.id, "s1");
  assert.equal(at275[0].role, "outgoing");
  assert.equal(at275[1].scene.id, "s2");
  assert.equal(at275[1].role, "incoming");
  assert.equal(at275[1].transitionProgress, 0.5);
  assert.equal(at275[1].transitionType, "wipe-up");

  // Exact end of transition (t === 3.0, p === 1): ONLY s2 as "sole", zero ghost s1!
  const at3 = resolveActiveScenes(tl.scenes, 3.0);
  assert.equal(at3.length, 1);
  assert.equal(at3[0].scene.id, "s2");
  assert.equal(at3[0].role, "sole");

  // Hard cut into s3 at t = 6.5 (since s2 runs 2.5 -> 6.5): only s3
  const at65 = resolveActiveScenes(tl.scenes, 6.5);
  assert.equal(at65.length, 1);
  assert.equal(at65[0].scene.id, "s3");
  assert.equal(at65[0].role, "sole");
});

test("getTransitionStyles covers all 22 transitions with zero ghosting at p=0 and p=1 and zero near-blank frames", () => {
  for (const transition of VALID_TRANSITIONS) {
    const startOut = getTransitionStyles(transition, 0, "outgoing");
    assert.equal(startOut.filter, "none");

    for (const p of [0.05, 0.2, 0.5, 0.8]) {
      const midIn = getTransitionStyles(transition, p, "incoming");
      const midOut = getTransitionStyles(transition, p, "outgoing");
      assert.ok(midIn.opacity >= 0 && midIn.opacity <= 1);
      assert.ok(midOut.opacity >= 0 && midOut.opacity <= 1);
      const combinedAlpha = 1 - (1 - midOut.opacity) * (1 - midIn.opacity);
      assert.ok(
        combinedAlpha >= 0.8,
        `Near-blank frame for ${transition} at p=${p}: combinedAlpha=${combinedAlpha}`
      );
    }

    const doneIn = getTransitionStyles(transition, 1, "incoming");
    assert.equal(doneIn.opacity, 1);
    assert.equal(doneIn.transform, "none");
    assert.equal(doneIn.filter, "none");
    assert.equal(doneIn.clipPath, "none");
    assert.equal(doneIn.maskImage, "none");

    const doneOut = getTransitionStyles(transition, 1, "outgoing");
    assert.equal(doneOut.opacity, 1);
    assert.equal(doneOut.transform, "none");
    assert.equal(doneOut.filter, "none");
    assert.equal(doneOut.clipPath, "none");
    assert.equal(doneOut.maskImage, "none");
  }

  // Verify blinds builds a 4-strip linear-gradient mask at p=0.5
  const blindsMid = getTransitionStyles("blinds", 0.5, "incoming");
  assert.ok(blindsMid.maskImage.startsWith("linear-gradient(to bottom,"));

  // Verify directional velocity SVG filter bindings & angled shutter-slice / split-curtain / diagonal-slash
  assert.equal(getTransitionStyles("whip-left", 0.5, "incoming").filter, "url(#kx-blur-x)");
  assert.equal(getTransitionStyles("whip-right", 0.5, "outgoing").filter, "url(#kx-blur-x)");
  assert.equal(getTransitionStyles("whip-up", 0.5, "incoming").filter, "url(#kx-blur-y)");
  assert.equal(getTransitionStyles("whip-down", 0.5, "incoming").filter, "url(#kx-blur-y)");
  assert.ok(getTransitionStyles("split-curtain", 0.5, "incoming").clipPath.startsWith("inset(0 "));
  assert.ok(getTransitionStyles("diagonal-slash", 0.5, "incoming").clipPath.startsWith("polygon("));
  assert.ok(getTransitionStyles("shutter-slice", 0.5, "incoming").maskImage.startsWith("linear-gradient(112deg,"));
});

test("Camera computeCameraTransform applies deterministic impact shake and whip-zoom", () => {
  const cam = {
    kind: "Camera" as const,
    id: "cam_1",
    motion: "whip-zoom" as const,
    intensity: 0.8,
    shakeAt: 0.4,
    shakeIntensity: 0.75,
    shakeDuration: 0.35,
    ease: "ease-in-out" as const,
  };

  const beforeShake = computeCameraTransform(cam, 0.1, 2.0);
  assert.equal(beforeShake.shakeActive, false);
  assert.ok(beforeShake.scale > 1.0 && beforeShake.scale <= 1.38);

  const duringA = computeCameraTransform(cam, 0.48, 2.0);
  const duringB = computeCameraTransform(cam, 0.48, 2.0);
  assert.equal(duringA.shakeActive, true);
  assert.deepEqual(duringA, duringB);

  const afterShake = computeCameraTransform(cam, 1.2, 2.0);
  assert.equal(afterShake.shakeActive, false);
});

test("KineticText getVariantTypography returns poster-slam and outline-stroke tokens for 16:9 and 9:16", () => {
  const slamLand = getVariantTypography("poster-slam", false);
  const slamPort = getVariantTypography("poster-slam", true);
  assert.equal(slamLand.textTransform, "uppercase");
  assert.equal(slamLand.lineHeight, 0.9);
  assert.ok(slamPort.fontSize.includes("cqw"));

  const outline = getVariantTypography("outline-stroke", false);
  assert.equal(outline.textTransform, "uppercase");
  assert.equal(outline.fontWeight, 900);
});

test("getScrambleText guarantees clean target string by 65% of reveal duration", () => {
  const target = "Deterministic Motion Engine";
  // At 50% of 1.0s duration, still scrambling
  const at50 = getScrambleText(target, 0.5, 0, 1.0, "test-id");
  assert.notEqual(at50, target);
  assert.equal(at50.length, target.length);

  // At 65% of 1.0s duration, 100% cleanly resolved
  const at65 = getScrambleText(target, 0.65, 0, 1.0, "test-id");
  assert.equal(at65, target);

  // At 80%, still exact target string
  const at80 = getScrambleText(target, 0.8, 0, 1.0, "test-id");
  assert.equal(at80, target);
});
