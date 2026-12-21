import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import type { CameraNode } from "../../lang/types";
import { StageClockProvider } from "../core/clock";
import {
  clampCameraViewport,
  computeDampedFollowState,
  computeDeadZoneOffset,
  computeSpotlightStyle,
  sampleCameraKeyframes,
} from "./camera";
import {
  computeMorphTransform,
  computeOutgoingMorphTransform,
  findSharedMorphIds,
} from "./morph";
import {
  computeClipCropStyle,
  computeClipMaskStyle,
  computeClipPipStyle,
  computeClipTime,
} from "./video";
import { Stage } from "../components/Stage";
import { computeCameraTransform, sampleActiveCursorBounds } from "../components/Camera";
import { getTransitionStyles } from "../components/Scene";

function renderStage(source: string, t: number): string {
  const tl = compileOpenUI(source);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  return renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
}

/* ============================================================================
 * 1. Camera v2 — Keyframes, Viewport Clamping, Follow, DeadZone & Spotlight
 * ========================================================================== */

test("clampCameraViewport never reveals stage edges", () => {
  assert.deepEqual(clampCameraViewport(12, -8, 1), { tx: 0, ty: 0 });
  assert.deepEqual(clampCameraViewport(12, -8, 0.85), { tx: 0, ty: 0 });

  // At zoom 1.5, max pan is ±50 * 0.5 = ±25
  assert.deepEqual(clampCameraViewport(40, -40, 1.5), { tx: 25, ty: -25 });
  assert.deepEqual(clampCameraViewport(10, -12, 1.5), { tx: 10, ty: -12 });

  // At zoom 2.0, max pan is ±50
  assert.deepEqual(clampCameraViewport(-99, 75, 2), { tx: -50, ty: 50 });
});

test("sampleCameraKeyframes interpolates deterministically and inherits partial fields", () => {
  const kfs = [
    { at: 0, x: 0, y: 0, zoom: 1.0, rotate: 0, ease: "linear" as const },
    { at: 2, x: 10, zoom: 1.4, ease: "linear" as const },
    { at: 4, y: -6, zoom: 1.8, rotate: 3, blur: 4, ease: "linear" as const },
  ];

  const t0 = sampleCameraKeyframes(kfs, 0)!;
  assert.equal(t0.zoom, 1);
  assert.equal(t0.x, 0);

  const t1 = sampleCameraKeyframes(kfs, 1)!;
  assert.equal(t1.x, 5);
  assert.equal(t1.y, 0);
  assert.equal(t1.zoom, 1.2);

  // Mid second segment inherits x=10 from keyframe 2
  const t3 = sampleCameraKeyframes(kfs, 3)!;
  assert.equal(t3.x, 10);
  assert.equal(t3.y, -3);
  assert.equal(t3.zoom, 1.6);
  assert.equal(t3.rotate, 1.5);
  assert.equal(t3.blur, 2);

  // Clamped outside bounds
  assert.equal(sampleCameraKeyframes(kfs, -1)!.zoom, 1);
  assert.equal(sampleCameraKeyframes(kfs, 10)!.zoom, 1.8);
});

test("computeDeadZoneOffset ignores small jitter and ramps smoothly outside", () => {
  assert.equal(computeDeadZoneOffset(5, 0.08), 0);
  assert.equal(computeDeadZoneOffset(-7.9, 0.08), 0);
  assert.equal(computeDeadZoneOffset(12, 0.08), 4);
  assert.equal(computeDeadZoneOffset(-12, 0.08), -4);
});

test("computeDampedFollowState tracks target deterministically and clamps viewport", () => {
  const camNode: Pick<
    CameraNode,
    | "follow"
    | "followZoom"
    | "followFrom"
    | "followDuration"
    | "followEasing"
    | "ease"
    | "deadZone"
    | "damping"
  > = {
    follow: "hero",
    followZoom: 1.65,
    followFrom: 0,
    followDuration: 1,
    ease: "linear",
    deadZone: 0.08,
    damping: 0.85,
  };

  const bounds = { cx: 80, cy: 20, w: 20, h: 16 };
  const r1 = computeDampedFollowState(camNode, 1.0, 3.0, bounds);
  const r2 = computeDampedFollowState(camNode, 1.0, 3.0, bounds);
  assert.deepEqual(r1, r2);
  assert.equal(r1.scaleFactor, 1.65);
  // Target is right/top -> camera pans left (tx < 0) and down (ty > 0)
  assert.ok(r1.tx < 0);
  assert.ok(r1.ty > 0);
  const maxPan = 50 * (1.65 - 1);
  assert.ok(Math.abs(r1.tx) <= maxPan + 0.01);
  assert.ok(Math.abs(r1.ty) <= maxPan + 0.01);

  // Damped sampling produces smooth intermediate pan
  const sampleMoved = (t: number) => ({
    cx: t < 0.5 ? 25 : 75,
    cy: 50,
    w: 12,
    h: 12,
  });
  const sAt = computeDampedFollowState(camNode, 0.55, 3.0, null, sampleMoved);
  assert.ok(Number.isFinite(sAt.tx));
  assert.ok(sAt.tx > -maxPan && sAt.tx < maxPan);
});

test("computeSpotlightStyle creates radial dim overlay only when enabled", () => {
  assert.equal(computeSpotlightStyle({ cx: 50, cy: 50, w: 20, h: 20 }, 0.5, false), null);
  assert.equal(computeSpotlightStyle(null, 0.5, true), null);

  const style = computeSpotlightStyle({ cx: 70, cy: 35, w: 22, h: 18 }, 0.65, true);
  assert.ok(style);
  assert.ok(String(style.background).includes("radial-gradient"));
  assert.ok(String(style.background).includes("70.00% 35.00%"));
  assert.ok(String(style.background).includes("0.650"));
});

test("Camera v2 compiles follow='cursor', keyframes, damping, deadZone, and spotlight", () => {
  const src = `
    root = Video("16:9", "linear-obsidian", [s1])
    cam1 = Camera("static", 0.5, {
      follow: "cursor",
      followZoom: 1.65,
      deadZone: 0.06,
      damping: 0.82,
      spotlight: true,
      spotlightDim: 0.55,
      keyframes: [
        { at: 0, zoom: 1.0, x: 0, y: 0 },
        { at: 2, zoom: 1.3, x: -4, y: 2, ease: "cubic" }
      ]
    })
    btn = Badge("Click me", "accent")
    cur = CursorClick("btn", 1.5, "Done", { from: "bottom-left" })
    s1 = Scene(4.0, [cam1, btn, cur])
  `;
  const tl = compileOpenUI(src);
  assert.equal(tl.errors.length, 0);
  // follow="cursor" must NOT trigger CAMERA_FOLLOW_TARGET_NOT_FOUND
  assert.equal(
    tl.warnings.some((w) => w.code === "CAMERA_FOLLOW_TARGET_NOT_FOUND"),
    false
  );
  const cam = tl.scenes[0].camera!;
  assert.equal(cam.follow, "cursor");
  assert.equal(cam.followZoom, 1.65);
  assert.equal(cam.deadZone, 0.06);
  assert.equal(cam.damping, 0.82);
  assert.equal(cam.spotlight, true);
  assert.equal(cam.spotlightDim, 0.55);
  assert.equal(cam.keyframes?.length, 2);

  const html = renderStage(src, 1.2);
  assert.ok(html.includes('data-camera-follow="cursor"'));
  assert.ok(html.includes('data-camera-keyframes="2"'));
  assert.ok(html.includes('data-camera-spotlight="true"'));
  assert.ok(html.includes('data-camera-spotlight-overlay="true"'));

  // Deterministic cursor sampling
  const cursors = [
    {
      node: tl.scenes[0].children.find((c) => c.kind === "CursorClick")!,
      parentDelay: 0,
    },
  ];
  const cursorAt1 = sampleActiveCursorBounds(cursors as any, 1.0);
  assert.ok(cursorAt1);
  const tx = computeCameraTransform(cam, 1.0, 4.0, null, {
    targetBounds: cursorAt1,
  });
  assert.ok(tx.scale >= 1);
  assert.ok(Number.isFinite(tx.tx) && Number.isFinite(tx.ty));
});

/* ============================================================================
 * 2. Shared-Element Morph Engine (morphId + FLIP)
 * ========================================================================== */

test("computeMorphTransform computes deterministic FLIP deltas, radius, and crossfade", () => {
  const from = { x: 100, y: 100, width: 120, height: 60, borderRadius: 30 };
  const to = { x: 400, y: 200, width: 360, height: 180, borderRadius: 12 };

  const start = computeMorphTransform(from, to, 0);
  // Center of from is (160, 130); center of to is (580, 290) -> delta (-420, -160)
  assert.equal(start.translateX, -420);
  assert.equal(start.translateY, -160);
  assert.ok(Math.abs(start.scaleX - 1 / 3) < 0.001);
  assert.ok(Math.abs(start.scaleY - 1 / 3) < 0.001);
  assert.equal(start.borderRadius, 30);
  assert.equal(start.outgoingOpacity, 1);
  assert.equal(start.incomingOpacity, 0);

  const mid = computeMorphTransform(from, to, 0.5);
  assert.equal(mid.translateX, -210);
  assert.equal(mid.translateY, -80);
  assert.equal(mid.borderRadius, 21);

  const end = computeMorphTransform(from, to, 1);
  assert.equal(end.translateX, 0);
  assert.equal(end.translateY, 0);
  assert.equal(end.scaleX, 1);
  assert.equal(end.scaleY, 1);
  assert.equal(end.borderRadius, 12);
  assert.equal(end.transform, "none");
  assert.equal(end.outgoingOpacity, 0);
  assert.equal(end.incomingOpacity, 1);

  const outMid = computeOutgoingMorphTransform(from, to, 0.5);
  assert.equal(outMid.translateX, 210);
  assert.equal(outMid.translateY, 80);
});

test("findSharedMorphIds detects matching morphIds across consecutive scenes and Stage wires them", () => {
  const src = `
    root = Video("9:16", "linear-obsidian", [s1, s2])
    cardA = Badge("Plan a day", "neutral", { morphId: "hero-card" })
    onlyA = KineticText("Only in A", "body")
    cardB = Badge("Completed", "success", { morphId: "hero-card" })
    onlyB = KineticText("Only in B", "body")
    s1 = Scene(2.0, [cardA, onlyA])
    s2 = Scene(2.0, [cardB, onlyB], { transition: "shared-morph", transitionDuration: 0.4 })
  `;
  const tl = compileOpenUI(src);
  assert.equal(tl.errors.length, 0);
  assert.deepEqual(findSharedMorphIds(tl.scenes[0], tl.scenes[1]), ["hero-card"]);

  // Verify mid-transition styles and Stage marker
  const html = renderStage(src, 1.8);
  assert.ok(html.includes('data-shared-morph="true"'));
  assert.ok(html.includes('data-morph-id="hero-card"'));

  const outMid = getTransitionStyles("shared-morph", 0.5, "outgoing");
  const inMid = getTransitionStyles("shared-morph", 0.5, "incoming");
  assert.equal(outMid.opacity, 0.93);
  assert.equal(inMid.opacity, 0.5);
});

/* ============================================================================
 * 3. Pro VideoClip v2 — Speed Ramp Integral, Freeze Frame, Crop, Mask & PiP
 * ========================================================================== */

test("computeClipTime handles constant speed, speedRamp integral, freeze frame, and trimEnd", () => {
  // Constant speed 2x from trimStart 1.0
  assert.deepEqual(computeClipTime(1.5, { trimStart: 1.0, speed: 2 }), {
    time: 4.0,
    freezeActive: false,
  });

  // trimEnd clamps playback
  assert.deepEqual(
    computeClipTime(5.0, { trimStart: 1.0, speed: 2, trimEnd: 6.5 }),
    { time: 6.5, freezeActive: false }
  );

  // Piecewise-linear speedRamp: [0s -> 1x, 2s -> 3x]
  // Integral over [0, 2] = trapezoid area 0.5 * (1 + 3) * 2 = 4.0
  // Integral over [0, 3] = 4.0 + 3 * 1 = 7.0
  const ramp = [
    { at: 0, speed: 1 },
    { at: 2, speed: 3 },
  ];
  assert.equal(computeClipTime(2.0, { trimStart: 10, speedRamp: ramp }).time, 14);
  assert.equal(computeClipTime(3.0, { trimStart: 10, speedRamp: ramp }).time, 17);
  // Midpoint [0, 1]: speed at 1s is 2 -> area 0.5 * (1 + 2) * 1 = 1.5
  assert.equal(computeClipTime(1.0, { trimStart: 0, speedRamp: ramp }).time, 1.5);

  // Freeze frame at 2.0s for 1.0s pauses then resumes smoothly
  const freezeOpts = { trimStart: 0, speed: 1, freezeAt: 2.0, freezeDuration: 1.0 };
  assert.deepEqual(computeClipTime(1.5, freezeOpts), { time: 1.5, freezeActive: false });
  assert.deepEqual(computeClipTime(2.4, freezeOpts), { time: 2.0, freezeActive: true });
  assert.deepEqual(computeClipTime(3.5, freezeOpts), { time: 2.5, freezeActive: false });
});

test("VideoClip v2 compiles and renders maskShape, crop, pip, speedRamp, freezeAt, and data-kintax-video-time", () => {
  const src = `
    root = Video("16:9", "midnight-saas", [s1])
    clip = VideoClip("/demo.mp4", {
      trimStart: 1.5,
      trimEnd: 8.0,
      speed: 1.5,
      speedRamp: [{ at: 0, speed: 1 }, { at: 2, speed: 2 }],
      freezeAt: 3.0,
      freezeDuration: 1.0,
      crop: { x: 10, y: 10, w: 80, h: 80 },
      maskShape: "squircle",
      pip: "bottom-right",
      pipScale: 0.3,
      muted: false,
      volume: 0.75
    })
    s1 = Scene(5.0, [clip])
  `;
  const tl = compileOpenUI(src);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.videoClips.length, 1);
  const clipRef = tl.videoClips[0];
  assert.equal(clipRef.trimStart, 1.5);
  assert.equal(clipRef.trimEnd, 8.0);
  assert.equal(clipRef.speed, 1.5);
  assert.equal(clipRef.speedRamp?.length, 2);
  assert.equal(clipRef.freezeAt, 3.0);
  assert.equal(clipRef.freezeDuration, 1.0);
  assert.equal(clipRef.maskShape, "squircle");
  assert.equal(clipRef.pip, "bottom-right");
  assert.equal(clipRef.pipScale, 0.3);
  assert.equal(clipRef.muted, false);
  assert.equal(clipRef.volume, 0.75);

  const html = renderStage(src, 2.0);
  // At t=2.0s with ramp [0->1, 2->2], integral=3.0 + trimStart 1.5 = 4.5000
  assert.ok(html.includes('data-kintax-video-time="4.5000"'));
  assert.ok(html.includes('data-mask-shape="squircle"'));
  assert.ok(html.includes('data-pip="bottom-right"'));
  assert.ok(html.includes('data-freeze-active="false"'));

  const htmlFrozen = renderStage(src, 3.5);
  assert.ok(htmlFrozen.includes('data-freeze-active="true"'));
  assert.ok(htmlFrozen.includes('data-kintax-video-time="'));

  // Offline poster fallback displays FREEZE FRAME badge when asset URI is unresolved
  const offlineSrc = src.replace('"/demo.mp4"', '"asset://missing_demo"');
  const htmlOfflineFrozen = renderStage(offlineSrc, 3.5);
  assert.ok(htmlOfflineFrozen.includes("FREEZE FRAME"));

  // Helper unit checks
  const cropCss = computeClipCropStyle({ x: 10, y: 10, w: 80, h: 80 });
  assert.ok(String(cropCss.clipPath).includes("inset(10.00% 10.00% 10.00% 10.00%)"));
  assert.equal(computeClipMaskStyle("circle").borderRadius, "9999px");
  assert.equal(computeClipMaskStyle("phone").aspectRatio, "9 / 19.5");
  const pipCss = computeClipPipStyle("top-left", 0.25, false);
  assert.equal(pipCss?.position, "absolute");
  assert.equal(pipCss?.top, "4.2cqh");
});
