import test from "node:test";
import assert from "node:assert/strict";
import { VALID_ENTER_ANIMS, VALID_THEMES } from "../../lang/types";
import {
  clamp,
  computeBeatPulse,
  easeInOutQuint,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  getEnterStyle,
  getImpactShake,
  getScrambleText,
  getTypewriterText,
  getVelocityBlur,
  lerp,
  linear,
  remap,
  seededRandom,
  spring,
  stagger,
} from "./physics";
import { computeContrastRatio, getTheme } from "./themes";
import { getAspectDimensions } from "./clock";
import {
  computeCollisions,
  computeCursorHitTest,
  computeRectBoundsFlags,
} from "./inspect";
import { getOpenUISchemaCatalog } from "../../lang/prompt";

test("spring solver starts at 0 before delay, moves smoothly, and settles to 1", () => {
  assert.equal(spring(0, { preset: "snappy", delay: 0.2 }), 0);
  assert.equal(spring(0.2, { preset: "snappy", delay: 0.2 }), 0);

  const mid = spring(0.35, { preset: "snappy", delay: 0.2 });
  assert.ok(mid > 0 && mid < 1.2);

  // Bouncy should overshoot 1 before settling
  const bouncySamples = Array.from({ length: 40 }, (_, i) =>
    spring(i * 0.02, { preset: "bouncy" })
  );
  assert.ok(Math.max(...bouncySamples) > 1.05);
  assert.equal(spring(3.0, { preset: "bouncy" }), 1);

  // Critically damped & overdamped settle monotonically <= 1
  const crit = spring(0.2, { stiffness: 100, damping: 20, mass: 1 });
  assert.ok(crit > 0 && crit <= 1);
  const over = spring(0.2, { stiffness: 100, damping: 35, mass: 1 });
  assert.ok(over > 0 && over <= 1);
  assert.equal(spring(5, { stiffness: 100, damping: 35, mass: 1 }), 1);
});

test("easings and math helpers are bounded and deterministic", () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(lerp(10, 20, 0.5), 15);
  assert.equal(remap(5, 0, 10, 100, 200, linear), 150);
  assert.equal(stagger(2, 5, 0.15), 0.3);

  for (const fn of [easeOutExpo, easeInOutQuint, easeOutCubic, linear]) {
    assert.equal(fn(0), 0);
    assert.equal(fn(1), 1);
  }
  assert.ok(easeOutBack(0.7) > 1);
  assert.equal(easeOutBack(1), 1);

  const r1 = seededRandom("kintax-v2");
  const r2 = seededRandom("kintax-v2");
  assert.deepEqual(
    [r1(), r1(), r1()],
    [r2(), r2(), r2()]
  );
});

test("getEnterStyle returns deterministic CSS properties for every EnterAnim", () => {
  for (const anim of VALID_ENTER_ANIMS) {
    const before = getEnterStyle(anim, 0.1, 0.3, 0.6);
    assert.equal(before.opacity, 0);

    const mid = getEnterStyle(anim, 0.5, 0.3, 0.6);
    assert.ok(mid.opacity >= 0 && mid.opacity <= 1);
    assert.equal(typeof mid.transform, "string");
    assert.equal(typeof mid.filter, "string");
    assert.equal(typeof mid.clipPath, "string");

    const settled = getEnterStyle(anim, 4.0, 0.3, 0.6);
    assert.equal(settled.opacity, 1);
    assert.equal(settled.filter, "none");
    assert.equal(settled.clipPath, "none");
  }
});

test("typewriter and scramble text helpers are pure functions of t", () => {
  assert.equal(getTypewriterText("Hello", 0.1, 0.2, 0.5), "");
  assert.equal(getTypewriterText("Hello", 1.0, 0.2, 0.5), "Hello");

  const s1 = getScrambleText("KINTAX", 0.4, 0.2, 0.6, "seed-1");
  const s2 = getScrambleText("KINTAX", 0.4, 0.2, 0.6, "seed-1");
  assert.equal(s1, s2);
  assert.equal(s1.length, 6);
  assert.equal(getScrambleText("KINTAX", 1.2, 0.2, 0.6, "seed-1"), "KINTAX");
});

test("all 14 curated themes have complete tokens, valid contrast ratios, and aspect dimensions resolve cleanly", () => {
  assert.equal(VALID_THEMES.length, 14);
  const newPhase4Themes = new Set([
    "linear-obsidian",
    "swiss-minimal",
    "editorial-serif",
    "bold-ad-pop",
    "luxury-gold",
    "blueprint-tech",
    "retro-synth",
  ]);
  for (const name of VALID_THEMES) {
    const t = getTheme(name);
    assert.equal(t.name, name);
    assert.ok(t.colors.bg.length > 0);
    assert.ok(t.colors.bgElevated.length > 0);
    assert.ok(t.colors.ink.length > 0);
    assert.ok(t.colors.accent.length > 0);
    assert.ok(t.colors.accentInk.length > 0);
    assert.ok(t.colors.secondary.length > 0);
    assert.ok(t.cssVars && typeof t.cssVars === "object");
    assert.ok(t.fonts.googleFontsUrl.startsWith("https://"));

    const inkBgContrast = computeContrastRatio(t.colors.ink, t.colors.bg);
    assert.ok(
      inkBgContrast >= 4.5,
      `Theme ${name} ink/bg contrast ${inkBgContrast} < 4.5`
    );
    const accentContrast = computeContrastRatio(t.colors.accentInk, t.colors.accent);
    const minAccent = newPhase4Themes.has(name) ? 4.5 : 3.0;
    assert.ok(
      accentContrast >= minAccent,
      `Theme ${name} accentInk/accent contrast ${accentContrast} < ${minAccent}`
    );
  }

  const bp0 = computeBeatPulse(0, 120);
  const bpMid = computeBeatPulse(0.25, 120);
  const bpNext = computeBeatPulse(0.5, 120);
  assert.equal(bp0.pulseStrength, 1);
  assert.equal(bpNext.pulseStrength, 1);
  assert.ok(bpMid.pulseStrength < bp0.pulseStrength);

  assert.deepEqual(getAspectDimensions("16:9"), { width: 1920, height: 1080 });
  assert.deepEqual(getAspectDimensions("9:16"), { width: 1080, height: 1920 });
  assert.deepEqual(getAspectDimensions("1:1"), { width: 1080, height: 1080 });
});

test("getImpactShake is deterministic, zero outside [shakeAt, shakeAt + duration], and active inside window", () => {
  assert.deepEqual(getImpactShake(0.2, undefined, 0.8, 0.35), { x: 0, y: 0, rotDeg: 0 });
  assert.deepEqual(getImpactShake(0.4, 0.5, 0.8, 0.35), { x: 0, y: 0, rotDeg: 0 });
  assert.deepEqual(getImpactShake(0.9, 0.5, 0.8, 0.35), { x: 0, y: 0, rotDeg: 0 });
  assert.deepEqual(getImpactShake(0.55, 0.5, 0, 0.35), { x: 0, y: 0, rotDeg: 0 });

  const s1 = getImpactShake(0.56, 0.5, 0.8, 0.35);
  const s2 = getImpactShake(0.56, 0.5, 0.8, 0.35);
  assert.deepEqual(s1, s2);
  assert.ok(Math.abs(s1.x) > 0 || Math.abs(s1.y) > 0);
});

test("getVelocityBlur returns exact 0 at p=0 and p=1 and peaks cleanly at p=0.5", () => {
  assert.equal(getVelocityBlur(0), 0);
  assert.equal(getVelocityBlur(1), 0);
  assert.equal(getVelocityBlur(-0.2), 0);
  assert.equal(getVelocityBlur(1.5), 0);

  const low = getVelocityBlur(0.1);
  const mid = getVelocityBlur(0.5);
  const high = getVelocityBlur(0.9);
  assert.ok(mid > low && mid > high);
  assert.ok(mid > 0 && mid <= 28);

  const fastMid = getVelocityBlur(0.5, 0.42);
  assert.ok(fastMid > 0 && fastMid <= 28);
});

test("computeCollisions computes overlapPx and overlapArea while skipping ancestors and opposite CompareSplit panes", () => {
  const collisions = computeCollisions([
    {
      id: "stack",
      x: 100,
      y: 100,
      width: 500,
      height: 400,
      isAncestor: (idx) => idx >= 1,
    },
    { id: "title", x: 120, y: 120, width: 300, height: 80 },
    { id: "badge", x: 400, y: 160, width: 120, height: 50 },
    {
      id: "leftCode",
      x: 200,
      y: 300,
      width: 400,
      height: 200,
      compareSplitId: "split_1",
      comparePane: "left",
    },
    {
      id: "rightCode",
      x: 200,
      y: 300,
      width: 400,
      height: 200,
      compareSplitId: "split_1",
      comparePane: "right",
    },
  ]);

  assert.equal(collisions.length, 1);
  assert.equal(collisions[0].a, "title");
  assert.equal(collisions[0].b, "badge");
  assert.equal(collisions[0].overlapPx, 20);
  assert.equal(collisions[0].overlapArea, 800);
});

test("computeCursorHitTest and computeRectBoundsFlags evaluate geometry accurately", () => {
  const target = { x: 400, y: 300, width: 120, height: 48 };
  assert.equal(computeCursorHitTest({ x: 460, y: 324 }, target), true);
  assert.equal(computeCursorHitTest({ x: 521, y: 324 }, target, 2), true);
  assert.equal(computeCursorHitTest({ x: 540, y: 324 }, target, 2), false);
  assert.equal(computeCursorHitTest({ x: 10, y: 10 }, null), false);

  const stage = { width: 1920, height: 1080 };
  const safe = computeRectBoundsFlags(
    { x: 200, y: 150, width: 600, height: 200 },
    stage
  );
  assert.deepEqual(safe, {
    clippedByStage: false,
    inSafeArea: true,
    inCaptionZone: false,
  });

  const captionClip = computeRectBoundsFlags(
    { x: 200, y: 880, width: 800, height: 120 },
    stage
  );
  assert.equal(captionClip.clippedByStage, false);
  assert.equal(captionClip.inSafeArea, true);
  assert.equal(captionClip.inCaptionZone, true);

  const subCaption = computeRectBoundsFlags(
    { x: 200, y: 940, width: 800, height: 80 },
    stage,
    true
  );
  assert.equal(subCaption.inCaptionZone, false);

  const offstage = computeRectBoundsFlags(
    { x: -20, y: 100, width: 200, height: 50 },
    stage
  );
  assert.equal(offstage.clippedByStage, true);
  assert.equal(offstage.inSafeArea, false);
});

test("getOpenUISchemaCatalog includes all 41 components and version metadata", () => {
  const cat = getOpenUISchemaCatalog();
  assert.equal(cat.componentCount, 41);
  assert.equal(cat.components.length, 41);
  assert.equal(cat.schemaVersion, "3.4.0");
  assert.ok(cat.minVersion.length > 0);
  assert.ok(cat.themes.includes("cyber-terminal"));
});

test("evaluateAuditBoxes flags TEXT_TOO_SMALL (< 26px general and < 44px hero/title/xl on 1080p) while accepting compliant sizes", async () => {
  const { evaluateAuditBoxes } = await import("./audit");
  const fakeNode = {
    contains: () => false,
    closest: () => null,
  } as unknown as Element;

  const stageRect = { left: 0, top: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 };

  const res = evaluateAuditBoxes({
    sceneId: "s1",
    stageRect,
    hasBottomCaptions: false,
    boxes: [
      {
        id: "collapsedRich",
        label: "Tiny rich",
        rect: { left: 400, top: 200, right: 600, bottom: 230, width: 200, height: 30 },
        isText: true,
        component: "RichText",
        fontPx: 15.6,
        textRole: "normal",
        el: fakeNode,
      },
      {
        id: "collapsedHero",
        label: "Small hero",
        rect: { left: 400, top: 300, right: 700, bottom: 350, width: 300, height: 50 },
        isText: true,
        component: "KineticText",
        fontPx: 32,
        textRole: "hero",
        el: fakeNode,
      },
      {
        id: "goodHero",
        label: "Real hero",
        rect: { left: 400, top: 450, right: 900, bottom: 560, width: 500, height: 110 },
        isText: true,
        component: "KineticText",
        fontPx: 92,
        textRole: "hero",
        el: fakeNode,
      },
      {
        id: "goodBadge",
        label: "Badge",
        rect: { left: 400, top: 620, right: 600, bottom: 660, width: 200, height: 40 },
        isText: true,
        component: "Badge",
        fontPx: 28,
        textRole: "normal",
        el: fakeNode,
      },
    ],
  });

  const smallIssues = res.issues.filter((i) => i.type === "TEXT_TOO_SMALL");
  assert.equal(smallIssues.length, 2);
  assert.ok(smallIssues.some((i) => i.ids.includes("collapsedRich")));
  assert.ok(smallIssues.some((i) => i.ids.includes("collapsedHero")));
  assert.equal(smallIssues.some((i) => i.ids.includes("goodHero")), false);
  assert.equal(smallIssues.some((i) => i.ids.includes("goodBadge")), false);
});

