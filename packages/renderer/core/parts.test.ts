import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import {
  COMPONENT_PARTS_MAP,
  VALID_BASE_CONTROL_OPTIONS,
  VALID_PART_STYLE_OPTIONS,
  buildScopedPartsCss,
} from "../../lang/parts";
import { SUPPORTED_COMPONENTS } from "../../lang/types";
import { StageClockProvider } from "./clock";
import { Stage } from "../components/Stage";

test("COMPONENT_PARTS_MAP covers all 73 supported components", () => {
  for (const name of SUPPORTED_COMPONENTS) {
    const parts = COMPONENT_PARTS_MAP[name];
    assert.ok(Array.isArray(parts) && parts.length > 0, `Missing parts list for ${name}`);
  }
  assert.equal(Object.keys(COMPONENT_PARTS_MAP).length, SUPPORTED_COMPONENTS.length);
  assert.ok(VALID_PART_STYLE_OPTIONS.includes("show"));
  assert.ok(VALID_PART_STYLE_OPTIONS.includes("background"));
  assert.ok(VALID_PART_STYLE_OPTIONS.includes("border"));
  assert.ok(VALID_PART_STYLE_OPTIONS.includes("shadow"));
  assert.ok(VALID_PART_STYLE_OPTIONS.includes("variant"));
  assert.ok(VALID_BASE_CONTROL_OPTIONS.includes("parts"));
  assert.ok(VALID_BASE_CONTROL_OPTIONS.includes("enter"));
  assert.ok(VALID_BASE_CONTROL_OPTIONS.includes("exit"));
  assert.ok(VALID_BASE_CONTROL_OPTIONS.includes("position"));
});

test("Unknown part and option names emit clear compiler errors", () => {
  const badPart = compileOpenUI(`
p = PromptBox("Hello", { parts: { banana: false } })
s1 = Scene(3.0, [p])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.ok(badPart.errors.some((e) => e.code === "UNKNOWN_PART"));
  const partErr = badPart.errors.find((e) => e.code === "UNKNOWN_PART")!;
  assert.match(partErr.message, /banana/);
  assert.match(partErr.message, /Valid parts:/);

  const badOpt = compileOpenUI(`
p = PromptBox("Hello", { parts: { submit: { sparkleMagic: true } } })
s1 = Scene(3.0, [p])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.ok(badOpt.errors.some((e) => e.code === "UNKNOWN_PART_OPTION"));
  const optErr = badOpt.errors.find((e) => e.code === "UNKNOWN_PART_OPTION")!;
  assert.match(optErr.message, /sparkleMagic/);
  assert.match(optErr.message, /Valid options:/);
});

test("PromptBox supports icon-only submit button via parts and preserves defaults", () => {
  const defaultTl = compileOpenUI(`
p = PromptBox("Build a reel", { buttonLabel: "Generate" })
s1 = Scene(3.0, [p])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(defaultTl.errors.length, 0);
  const defaultHtml = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: defaultTl,
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(defaultHtml.includes("Generate"));
  assert.ok(!defaultHtml.includes("data-parts-style"));
  assert.ok(!defaultHtml.includes("data-has-parts"));

  const iconTl = compileOpenUI(`
p = PromptBox("Build a reel", {
  buttonLabel: "Generate",
  parts: {
    submit: { variant: "icon", icon: "send" },
    chips: false
  }
})
s1 = Scene(3.0, [p])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(iconTl.errors.length, 0, JSON.stringify(iconTl.errors));
  const iconHtml = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: iconTl,
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(iconHtml.includes('data-submit-variant="icon"'));
  assert.ok(!iconHtml.includes(">Generate<"));
  assert.ok(!iconHtml.includes('data-prompt-chips="true"'));
});

test("OrbitCarousel hides card box/background/border/shadow cleanly via parts", () => {
  const tl = compileOpenUI(`
orb = OrbitCarousel([{ title: "A" }, { title: "B" }], {
  centerTitle: "Core",
  parts: {
    box: false,
    background: false,
    border: false,
    shadow: false
  }
})
s1 = Scene(3.0, [orb])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes("data-parts-style="));
  assert.ok(html.includes("background-color:transparent"));
  assert.ok(html.includes("border:none"));
  assert.ok(html.includes("box-shadow:none"));
});

test("buildScopedPartsCss handles universal box/background/border/shadow/button/label/icon", () => {
  const css = buildScopedPartsCss("hero_1", {
    box: { show: false },
    background: { show: false },
    border: { show: false },
    shadow: { show: false },
    button: { show: false },
    label: { show: false },
    icon: { color: "#FF0000" },
  });
  assert.ok(css.includes('[data-kintax-id="hero_1"]'));
  assert.ok(css.includes("background:transparent !important"));
  assert.ok(css.includes("border:none !important"));
  assert.ok(css.includes("box-shadow:none !important"));
  assert.ok(css.includes("color:#FF0000 !important"));
});

test("Universal base control options (color, opacity, position) compile cleanly", () => {
  const tl = compileOpenUI(`
t1 = KineticText("Moved", "headline", {
  color: "#112233",
  opacity: 0.85,
  position: { x: 12, y: -8, scale: 1.05, zIndex: 5 },
  enter: "spring-up",
  exit: "fade",
  exitAt: 2.0
})
s1 = Scene(3.0, [t1])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes("translate3d(12px, -8px, 0) scale(1.05)"));
  assert.ok(html.includes("opacity:0.85"));
  assert.ok(html.includes("z-index:5"));
});
