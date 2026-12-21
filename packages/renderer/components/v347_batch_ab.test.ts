import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import { kintaxLibrary } from "../../lang/library";
import { SUPPORTED_COMPONENTS } from "../../lang/types";
import { getOpenUISchemaCatalog } from "../../lang/prompt";
import { StageClockProvider } from "../core/clock";
import { Stage } from "./Stage";
import { computeNeonBorderState } from "./NeonBorderBox";
import { computeAIGlowPromptState } from "./AIGlowPrompt";
import { computeSparkleMorphState } from "./SparkleMorph";
import { computeOrbitCarouselItem } from "./OrbitCarousel";
import { computeCylinderCardState } from "./CylinderCarousel";
import { computeInspectorControlProgress } from "./InspectorPanel";
import { computeCardFanActiveIndex } from "./CardFan3D";
import { computeParallaxOffset } from "./ParallaxLayer";
import { computeTiltStageAngles } from "./TiltStage3D";

const PHASE_2A_COMPONENTS = [
  // Batch A (8)
  "NeonBorderBox",
  "AIGlowPrompt",
  "SparkleMorph",
  "HorizonBeam",
  "ChecklistCard",
  "ContextActionBar",
  "CTABanner",
  "GlassCard",
  // Batch B (6)
  "OrbitCarousel",
  "CylinderCarousel",
  "InspectorPanel",
  "CardFan3D",
  "ParallaxLayer",
  "TiltStage3D",
] as const;

test("Phase 2A registers all 14 Batch A/B components across types, library, and schema catalog", () => {
  assert.ok(SUPPORTED_COMPONENTS.length >= 55);
  const catalog = getOpenUISchemaCatalog();
  assert.ok(catalog.componentCount >= 55);
  for (const name of PHASE_2A_COMPONENTS) {
    assert.ok(SUPPORTED_COMPONENTS.includes(name), `Missing in SUPPORTED_COMPONENTS: ${name}`);
    assert.ok(kintaxLibrary.components[name], `Missing in kintaxLibrary: ${name}`);
  }
});

test("Batch A pure f(t) helpers are strictly deterministic and progress accurately", () => {
  const neon0 = computeNeonBorderState({ delay: 0, speed: 1, traceDuration: 0.65, glowIntensity: 0.8 }, 0);
  const neonMid = computeNeonBorderState({ delay: 0, speed: 1, traceDuration: 0.65, glowIntensity: 0.8 }, 0.35);
  const neonEnd = computeNeonBorderState({ delay: 0, speed: 1, traceDuration: 0.65, glowIntensity: 0.8 }, 1.2);
  assert.equal(neon0.traceProgress, 0);
  assert.equal(neonMid.isTracing, true);
  assert.ok(neonMid.angleDeg > neon0.angleDeg);
  assert.equal(neonEnd.traceProgress, 1);
  assert.equal(neonEnd.isTracing, false);

  const promptEarly = computeAIGlowPromptState({ prompt: "Ship Kintax 3.4.7", typingStart: 0.2, cps: 20, delay: 0 }, 0.1);
  const promptLater = computeAIGlowPromptState({ prompt: "Ship Kintax 3.4.7", typingStart: 0.2, cps: 20, delay: 0 }, 0.7);
  assert.equal(promptEarly.charCount, 0);
  assert.ok(promptLater.charCount > 0 && promptLater.typed.startsWith("Ship"));

  const sparkStart = computeSparkleMorphState({ from: "bottom-left", to: "center", delay: 0, duration: 0.8 }, 0);
  const sparkMid = computeSparkleMorphState({ from: "bottom-left", to: "center", delay: 0, duration: 0.8 }, 0.4);
  const sparkMorph = computeSparkleMorphState({ from: "bottom-left", to: "center", delay: 0, duration: 0.8 }, 1.2);
  assert.ok(sparkMid.trail.length > 0);
  assert.ok(sparkMorph.morphProgress > 0.9);
  assert.notEqual(sparkStart.xPct, sparkMorph.xPct);
});

test("Batch B pure f(t) helpers handle orbital focal scaling, 3D cylinder, inspector, fan, parallax, and tilt", () => {
  // OrbitCarousel: card at focalAngle (0°) scales dramatically larger & higher zIndex than opposite card (180°)
  const focalCard = computeOrbitCarouselItem(0, 12, 0, 8, 0, 0.2, 1.3, 36);
  const oppositeCard = computeOrbitCarouselItem(6, 12, 0, 8, 0, 0.2, 1.3, 36);
  assert.equal(focalCard.proximity, 1);
  assert.equal(oppositeCard.proximity, 0);
  assert.ok(focalCard.scale > oppositeCard.scale * 4);
  assert.ok(focalCard.zIndex > oppositeCard.zIndex);

  // CylinderCarousel: front card faces camera with full opacity, rear recedes
  const cylFront = computeCylinderCardState(0, 6, 0, 6);
  const cylBack = computeCylinderCardState(3, 6, 0, 6);
  assert.equal(cylFront.facing, 1);
  assert.equal(cylBack.facing, -1);
  assert.ok(cylFront.opacity > cylBack.opacity);
  assert.ok(cylFront.zIndex > cylBack.zIndex);

  // InspectorPanel control interpolation
  assert.equal(computeInspectorControlProgress({ at: 0.5, animateTo: 90 }, 0.2), 0);
  assert.equal(computeInspectorControlProgress({ at: 0.5, animateTo: 90 }, 1.2), 1);

  // CardFan3D switching
  assert.equal(computeCardFanActiveIndex(0, 3, [1.0, 2.0], 0.2), 0);
  assert.ok(computeCardFanActiveIndex(0, 3, [1.0, 2.0], 1.6) > 0.95);

  // ParallaxLayer scales with depth
  const pBack = computeParallaxOffset(-0.6, 1, 2.5, 4);
  const pFront = computeParallaxOffset(0.6, 1, 2.5, 4);
  assert.equal(pBack.xPct, -pFront.xPct);

  // TiltStage3D animated vs static
  const tStatic = computeTiltStageAngles(12, -14, 0, false, 1.5);
  assert.deepEqual(tStatic, { rx: 12, ry: -14, rz: 0 });
  const tAnim = computeTiltStageAngles(12, -14, 0, true, 1.5);
  assert.notEqual(tAnim.rx, 12);
});

test("All 14 Phase 2A components compile cleanly and render deterministically at t=0, t=1.5, t=3.0", () => {
  const source = `
neonTitle = KineticText("NEON CORE", "title")
neonBox = NeonBorderBox([neonTitle], { colors: ["#FF3CAC", "#2B86C5", "#00F5FF"], speed: 1.2, glowIntensity: 0.85, traceDuration: 0.7, radius: 24 })
aiPrompt = AIGlowPrompt("Build a 3D product reveal", { typingStart: 0.1, cps: 24, pills: ["Auto", "4K"] })
spark = SparkleMorph("bottom-left", "center", { morphAt: 0.9, morphTarget: "pill", morphLabel: "Ready" })
beam = HorizonBeam("horizontal", { colors: ["#2563EB", "#EC4899"], sweepSpeed: 1.4, bloom: 0.8 })
checks = ChecklistCard([{ label: "Plan scene", checkAt: 0.3 }, { label: "Ship 60fps", strikeAt: 1.1 }], { title: "Checklist", theme: "dark" })
bar = ContextActionBar([{ id: "edit", icon: "Pencil", label: "Edit" }, { id: "share", icon: "Share2", label: "Share" }], { hoverId: "edit", hoverAt: 0.4, clickAt: 1.2 })
cta = CTABanner("Upgrade to Pro", "Deterministic 4K", { icon: "Sparkles", shimmerSpeed: 1.2, sparkleCount: 6, flipInAt: 0.1 })
glassText = KineticText("FROSTED", "headline")
glass = GlassCard([glassText], { blur: 20, specularAngle: 120, borderOpacity: 0.25, noiseOpacity: 0.05 })

s1 = Scene(3.5, [neonBox, aiPrompt, spark, beam], { transition: "fade" })
s2 = Scene(3.5, [checks, bar, cta, glass], { transition: "wipe-left" })

orbit = OrbitCarousel([{ title: "OH", color: "#E11D48" }, { title: "PUSH", color: "#111827" }, { title: "YES", color: "#2563EB" }, { title: "04", color: "#D9F99D" }], { centerTitle: "Push", rpm: 10, focalAngle: 0, minScale: 0.2, maxScale: 1.25 })
cyl = CylinderCarousel([{ title: "Alpha", label: "01" }, { title: "Beta", label: "02" }, { title: "Gamma", label: "03" }, { title: "Delta", label: "04" }], { radius: 240, tiltX: -8, rpm: 8, specularLight: true })
insp = InspectorPanel("Properties", [{ label: "Transform", controls: [{ type: "slider", label: "Scale", value: 80, animateTo: 120, at: 0.5, min: 50, max: 150, unit: "%" }, { type: "toggle", label: "Blur", value: false, animateTo: true, at: 0.8 }, { type: "color", label: "Tint", value: "#38BDF8", animateTo: "#F43F5E", at: 1.0 }, { type: "select", label: "Ease", value: "linear", animateTo: "spring", at: 0.9 }, { type: "number", label: "FPS", value: 30, animateTo: 60, at: 0.7 }] }], { theme: "dark" })
fan = CardFan3D([{ title: "Design", subtitle: "Grid" }, { title: "Motion", subtitle: "Spring" }, { title: "Export", subtitle: "4K" }], { spreadDeg: 12, activeIndex: 0, switchAt: [1.0, 2.0] })
pText = KineticText("DEPTH", "title")
pLayer = ParallaxLayer([pText], 0.5, { strength: 1.2 })
tText = KineticText("ISO 3D", "headline")
tilt = TiltStage3D([tText], { rotateX: 14, rotateY: -12, perspective: 1100, animateTilt: true })

s3 = Scene(3.5, [orbit, cyl], { transition: "fade" })
s4 = Scene(3.5, [insp, fan, pLayer, tilt], { transition: "zoom-punch" })

root = Video("16:9", "midnight-saas", [s1, s2, s3, s4], { title: "Phase 2A Test" })
`;

  const timeline = compileOpenUI(source);
  assert.equal(timeline.errors.length, 0, JSON.stringify(timeline.errors));
  assert.equal(timeline.valid, true);
  assert.equal(timeline.scenes.length, 4);

  // Sample across all 4 scenes at multiple timestamps and confirm identical repeat renders
  const sampleTimes = [0, 1.5, 3.0, 4.0, 5.5, 7.5, 9.0, 11.0, 12.5];
  for (const t of sampleTimes) {
    const htmlA = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    const htmlB = renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
    assert.equal(htmlA, htmlB, `Non-deterministic SSR output at t=${t}`);
    assert.ok(htmlA.length > 200);
  }

  // Assert every Phase 2A component's data-component attribute renders
  const s1Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 1.5, registerCdpBridge: false, children: React.createElement(Stage) })
  );
  const s2Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 5.0, registerCdpBridge: false, children: React.createElement(Stage) })
  );
  const s3Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 8.5, registerCdpBridge: false, children: React.createElement(Stage) })
  );
  const s4Html = renderToStaticMarkup(
    React.createElement(StageClockProvider, { timeline, t: 12.0, registerCdpBridge: false, children: React.createElement(Stage) })
  );

  for (const comp of ["NeonBorderBox", "AIGlowPrompt", "SparkleMorph", "HorizonBeam"]) {
    assert.ok(s1Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
  for (const comp of ["ChecklistCard", "ContextActionBar", "CTABanner", "GlassCard"]) {
    assert.ok(s2Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
  for (const comp of ["OrbitCarousel", "CylinderCarousel"]) {
    assert.ok(s3Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
  for (const comp of ["InspectorPanel", "CardFan3D", "ParallaxLayer", "TiltStage3D"]) {
    assert.ok(s4Html.includes(`data-component="${comp}"`), `Missing rendered ${comp}`);
  }
});
