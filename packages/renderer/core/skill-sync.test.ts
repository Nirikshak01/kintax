import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { compileOpenUI } from "../../lang/compiler";
import {
  SUPPORTED_COMPONENTS,
  VALID_ENTER_ANIMS,
  VALID_MOTION_PRESETS,
  VALID_SCENE_EFFECTS,
  VALID_THEMES,
  VALID_TRANSITIONS,
} from "../../lang/types";

test("SKILL.md matches live schema counts and lists", () => {
  const md = readFileSync(resolve(process.cwd(), "SKILL.md"), "utf8");

  assert.ok(md.includes(`${SUPPORTED_COMPONENTS.length} components`));
  assert.ok(md.includes(`${VALID_THEMES.length} themes`));
  assert.ok(md.includes(`${VALID_TRANSITIONS.length} transitions`));
  assert.ok(md.includes(`${VALID_ENTER_ANIMS.length} enter animations`));
  assert.ok(md.includes(`${VALID_SCENE_EFFECTS.length} scene effects`));
  assert.ok(md.includes(`${VALID_MOTION_PRESETS.length} motion presets`));

  for (const c of SUPPORTED_COMPONENTS) {
    assert.ok(md.includes(`\`${c}\``), `Missing component ${c} in SKILL.md`);
  }
  for (const th of VALID_THEMES) {
    assert.ok(md.includes(`\`${th}\``), `Missing theme ${th} in SKILL.md`);
  }
  for (const tr of VALID_TRANSITIONS) {
    assert.ok(md.includes(`\`${tr}\``), `Missing transition ${tr} in SKILL.md`);
  }
  for (const en of VALID_ENTER_ANIMS) {
    assert.ok(md.includes(`\`${en}\``), `Missing enter anim ${en} in SKILL.md`);
  }
  for (const ef of VALID_SCENE_EFFECTS) {
    assert.ok(md.includes(`\`${ef}\``), `Missing scene effect ${ef} in SKILL.md`);
  }
  for (const mp of VALID_MOTION_PRESETS) {
    assert.ok(md.includes(`\`${mp}\``), `Missing motion preset ${mp} in SKILL.md`);
  }
});

test("All openui recipes in SKILL.md compile with 0 errors and 0 warnings", () => {
  const md = readFileSync(resolve(process.cwd(), "SKILL.md"), "utf8");
  const matches = [...md.matchAll(/```openui\s*([\s\S]*?)```/g)];
  assert.equal(matches.length, 8, `Expected 8 openui recipes in SKILL.md, got ${matches.length}`);

  matches.forEach((m, i) => {
    const tl = compileOpenUI(m[1]);
    assert.equal(tl.valid, true, `Recipe #${i + 1} invalid: ${JSON.stringify(tl.errors)}`);
    assert.deepEqual(tl.errors, [], `Recipe #${i + 1} errors: ${JSON.stringify(tl.errors)}`);
    assert.deepEqual(tl.warnings, [], `Recipe #${i + 1} warnings: ${JSON.stringify(tl.warnings)}`);
  });
});
