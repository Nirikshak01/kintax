import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileAst, isRule5Valid, parseOpenUIWithCore } from "../lang";
import { PRESETS } from "./presets";

test("all 12 showcase presets pass Rule 5 and compile with zero errors and zero warnings", () => {
  assert.equal(PRESETS.length, 12);

  const examplePath = resolve(process.cwd(), "examples/agent-live-workflow.oui");
  const exampleSource = readFileSync(examplePath, "utf8").trim();
  const sixth = PRESETS[5];
  assert.equal(sixth.id, "agent-live-workflow");
  assert.equal(sixth.name, "Live Agent Workflow");
  assert.equal(sixth.source.trim(), exampleSource);

  const v3ExamplePath = resolve(process.cwd(), "examples/v3-showcase.oui");
  const v3ExampleSource = readFileSync(v3ExamplePath, "utf8").trim();
  const seventh = PRESETS[6];
  assert.equal(seventh.id, "v3-showcase");
  assert.equal(seventh.name, "Kintax v3.0 Showcase");
  assert.equal(seventh.source.trim(), v3ExampleSource);

  const v34ExamplePath = resolve(process.cwd(), "examples/v34-motion-reel.oui");
  const v34ExampleSource = readFileSync(v34ExamplePath, "utf8").trim();
  const eighth = PRESETS[7];
  assert.equal(eighth.id, "v34-motion-reel");
  assert.equal(eighth.name, "v3.4 Motion Reel");
  assert.equal(eighth.source.trim(), v34ExampleSource);

  const v342ExamplePath = resolve(process.cwd(), "examples/v342-director-cut.oui");
  const v342ExampleSource = readFileSync(v342ExamplePath, "utf8").trim();
  const ninth = PRESETS[8];
  assert.equal(ninth.id, "v342-director-cut");
  assert.equal(ninth.name, "v3.4.2 Director Cut");
  assert.equal(ninth.source.trim(), v342ExampleSource);

  const v344ExamplePath = resolve(process.cwd(), "examples/v344-neon-spatial.oui");
  const v344ExampleSource = readFileSync(v344ExamplePath, "utf8").trim();
  const tenth = PRESETS[9];
  assert.equal(tenth.id, "v344-neon-spatial");
  assert.equal(tenth.name, "v3.4.4 Glass & 3D Lab");
  assert.equal(tenth.source.trim(), v344ExampleSource);

  const v346ExamplePath = resolve(process.cwd(), "examples/v346-kinetic-editor.oui");
  const v346ExampleSource = readFileSync(v346ExamplePath, "utf8").trim();
  const eleventh = PRESETS[10];
  assert.equal(eleventh.id, "v346-kinetic-editor");
  assert.equal(eleventh.name, "v3.4.6 Kinetic & Editor");
  assert.equal(eleventh.source.trim(), v346ExampleSource);

  const v348ExamplePath = resolve(process.cwd(), "examples/v348-director-cut.oui");
  const v348ExampleSource = readFileSync(v348ExamplePath, "utf8").trim();
  const twelfth = PRESETS[11];
  assert.equal(twelfth.id, "v348-director-cut");
  assert.equal(twelfth.name, "v3.4.8 Director Cut");
  assert.equal(twelfth.source.trim(), v348ExampleSource);

  for (const preset of PRESETS) {
    const { coreResult, program } = parseOpenUIWithCore(preset.source);
    assert.ok(coreResult.root !== null, `Preset ${preset.id} has null root`);
    assert.deepEqual(
      coreResult.meta.errors,
      [],
      `Preset ${preset.id} had parser errors: ${JSON.stringify(coreResult.meta.errors)}`
    );
    assert.deepEqual(
      coreResult.meta.unresolved,
      [],
      `Preset ${preset.id} had unresolved refs: ${JSON.stringify(coreResult.meta.unresolved)}`
    );
    assert.equal(isRule5Valid(coreResult), true, `Preset ${preset.id} failed Rule 5`);

    const tl = compileAst(program);
    assert.equal(tl.valid, true, `Preset ${preset.id} compiled valid=false`);
    assert.deepEqual(
      tl.errors,
      [],
      `Preset ${preset.id} had compiler errors: ${JSON.stringify(tl.errors)}`
    );
    assert.deepEqual(
      tl.warnings,
      [],
      `Preset ${preset.id} had compiler warnings: ${JSON.stringify(tl.warnings)}`
    );
    assert.equal(tl.theme, preset.theme);
    assert.equal(tl.aspect, preset.defaultAspect);
    assert.ok(tl.scenes.length >= 3);
    assert.ok(tl.duration > 8);
    assert.ok(tl.audioCues.length >= 3);
    assert.ok(tl.bgm);
  }
});
