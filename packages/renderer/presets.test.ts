import test from "node:test";
import assert from "node:assert/strict";
import { compileOpenUI } from "../lang";
import { PRESETS } from "./presets";

test("all 5 showcase presets compile with zero errors and zero warnings", () => {
  assert.equal(PRESETS.length, 5);

  for (const preset of PRESETS) {
    const tl = compileOpenUI(preset.source);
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
  }
});
