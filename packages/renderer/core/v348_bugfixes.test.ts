import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compileOpenUI } from "../../lang/compiler";
import { StageClockProvider } from "./clock";
import { Stage } from "../components/Stage";

test("v3.4.8 bugfix: duplicate named cursors never overlap simultaneously", () => {
  const tl = compileOpenUI(`
a = Badge("One", "accent")
b = Badge("Two", "neutral")
c1 = CursorClick("a", 1.0, "First", { name: "Maya" })
c2 = CursorClick("b", 1.2, "Second", { name: "Maya" })
s1 = Scene(3.0, [CenterStack([a, b]), c1, c2])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 1.05,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  const cursorNodes = html.match(/data-component="CursorClick"/g) ?? [];
  assert.equal(cursorNodes.length, 1, `Expected at most 1 visible Maya cursor, got ${cursorNodes.length}`);
  assert.ok(html.includes('data-cursor-target="b"'));
  assert.ok(!html.includes('data-cursor-target="a"'));
});

test("v3.4.8 bugfix: CylinderCarousel and CardFan3D hide back faces by default (no mirrored text)", () => {
  const tl = compileOpenUI(`
cyl = CylinderCarousel([{ title: "Front" }, { title: "Back" }], { radius: 220 })
fan = CardFan3D([{ title: "A" }, { title: "B" }])
s1 = Scene(3.0, [cyl, fan])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  const cylNode = tl.scenes[0].children.find((c) => c.kind === "CylinderCarousel");
  assert.ok(cylNode && cylNode.kind === "CylinderCarousel");
  assert.equal(cylNode.showBackface, false);
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 1.0,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes("backface-visibility:hidden"));
  assert.ok(!html.includes("backface-visibility:visible"));
});

test("v3.4.8 bugfix: WordHighlightCaptions at bottom reserves scene safeBottom padding", () => {
  const tl = compileOpenUI(`
tag = Badge("MOTION", "accent")
caps = WordHighlightCaptions([
  { text: "Clean", start: 0.1, end: 0.8 },
  { text: "cuts.", start: 0.8, end: 1.6 }
], "clean-pill", { position: "bottom" })
s1 = Scene(3.0, [CenterStack([tag]), caps])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  const html = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline: tl,
      t: 0.5,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(html.includes('data-scene-has-captions="true"'));
  assert.ok(html.includes("max(14.5cqh"));
});

test("v3.4.8 bugfix: InspectorPanel slider knob and value move together synced to CursorDrag", () => {
  const tl = compileOpenUI(`
insp = InspectorPanel("Optics", [
  {
    label: "Surface",
    controls: [
      { type: "slider", label: "Frost", value: 10, animateTo: 30, at: 0.5, min: 0, max: 40, unit: "px" }
    ]
  }
], { delay: 0 })
drag = CursorDrag("insp", { grabAt: 1.0, releaseAt: 2.0, dx: 8, name: "Maya" })
s1 = Scene(3.5, [insp, drag])
root = Video("16:9", "editorial-light", [s1])
`);
  assert.equal(tl.errors.length, 0, JSON.stringify(tl.errors));
  const renderAt = (t: number) =>
    renderToStaticMarkup(
      React.createElement(StageClockProvider, {
        timeline: tl,
        t,
        registerCdpBridge: false,
        children: React.createElement(Stage),
      })
    );
  const startHtml = renderAt(0.95);
  const midHtml = renderAt(1.5);
  const endHtml = renderAt(2.1);

  assert.ok(startHtml.includes('data-drag-synced="true"'));
  assert.ok(startHtml.includes('data-slider-value="10px"'));
  assert.ok(startHtml.includes('data-knob-pct="25.00"'));
  assert.ok(midHtml.includes('data-slider-value="20px"'));
  assert.ok(midHtml.includes('data-knob-pct="50.00"'));
  assert.ok(endHtml.includes('data-slider-value="30px"'));
  assert.ok(endHtml.includes('data-knob-pct="75.00"'));
});

test("v3.4.8 bugfix: examples v344 and v346 compile cleanly with zero errors", () => {
  for (const file of ["v344-neon-spatial.oui", "v346-kinetic-editor.oui"]) {
    const src = fs.readFileSync(path.join(process.cwd(), "examples", file), "utf8");
    const tl = compileOpenUI(src);
    assert.equal(tl.errors.length, 0, `${file} errors: ${JSON.stringify(tl.errors)}`);
  }
});
