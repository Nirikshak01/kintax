import test from "node:test";
import assert from "node:assert/strict";
import { compileOpenUI } from "../../lang";
import { VALID_TRANSITIONS } from "../../lang/types";
import { getScrambleText } from "../core/physics";
import { getTransitionStyles } from "./Scene";
import { resolveActiveScenes } from "./Stage";

test("resolveActiveScenes renders both outgoing and incoming during transition and eliminates ghost after p===1", () => {
  const tl = compileOpenUI(`
    root = Video(aspect="9:16", scenes=[s1, s2, s3])
    s1 = Scene(duration=3s, children=[KineticText("First")])
    s2 = Scene(duration=4s, transition="wipe-up", transitionDuration=0.5s, children=[KineticText("Second")])
    s3 = Scene(duration=3s, transition="cut", children=[KineticText("Third")])
  `);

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

test("getTransitionStyles covers all 8 transitions and clears opacity/clip/blur/transform at p===1", () => {
  for (const transition of VALID_TRANSITIONS) {
    const midIn = getTransitionStyles(transition, 0.5, "incoming");
    assert.ok(midIn.opacity >= 0 && midIn.opacity <= 1);

    const midOut = getTransitionStyles(transition, 0.5, "outgoing");
    assert.ok(midOut.opacity >= 0 && midOut.opacity <= 1);

    const doneIn = getTransitionStyles(transition, 1, "incoming");
    assert.equal(doneIn.opacity, 1);
    assert.equal(doneIn.transform, "none");
    assert.equal(doneIn.filter, "none");
    assert.equal(doneIn.clipPath, "none");
    assert.equal(doneIn.maskImage, "none");
  }

  // Verify blinds builds a 4-strip linear-gradient mask at p=0.5
  const blindsMid = getTransitionStyles("blinds", 0.5, "incoming");
  assert.ok(blindsMid.maskImage.startsWith("linear-gradient(to bottom,"));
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
