import test from "node:test";
import assert from "node:assert/strict";
import { compileOpenUI } from "../../lang";
import { buildSketchPaths, hashStringToSeed } from "./SketchAnnotate";

test("Rough.js buildSketchPaths is 100% deterministic for fixed seed (zero frame-to-frame jitter)", () => {
  const shapes = [
    "circle",
    "underline",
    "box",
    "arrow",
    "squiggle",
    "highlight",
    "bracket",
    "strike",
  ] as const;

  for (const shape of shapes) {
    const frameA = buildSketchPaths(shape, "sketch_1:circle:Key", 3, 1.5, "#D97757");
    const frameB = buildSketchPaths(shape, "sketch_1:circle:Key", 3, 1.5, "#D97757");

    assert.equal(frameA.seed, frameB.seed);
    assert.ok(frameA.paths.length >= 1);
    assert.deepEqual(
      frameA.paths.map((p) => p.d),
      frameB.paths.map((p) => p.d)
    );
  }

  assert.notEqual(
    hashStringToSeed("node_a"),
    hashStringToSeed("node_b")
  );
});

test("Batch 2 OpenUI Lang v2 extended props compile cleanly", () => {
  const script = `
    root = Video(aspect="16:9", theme="midnight-saas", scenes=[s1])
    s1 = Scene(
      duration=5s,
      children=[
        GlowOrb(color="#22D3EE", size="lg", placement="center"),
        Split(
          ratio="50-50",
          left=[
            MediaCutout(
              query="sleek titanium phone",
              style="cutout",
              kenBurns=true,
              blurFrom=6,
              blurTo=0,
              tilt=-3
            ),
            MetricCounter(from=0, to=142, prefix="+", suffix="%", delta="+38% QoQ", label="Velocity")
          ],
          right=[
            DeviceFrame(
              device="terminal",
              title="kintax-cli",
              children=[
                CodeBlock("npx kintax render intro.oui", language="bash", highlightLines=[1])
              ]
            ),
            Chart(type="ring", data=[{ label: "Coverage", value: 92 }]),
            SketchAnnotate(shape="squiggle", label="Verified", children=[Badge("PURE SVG")])
          ]
        )
      ]
    )
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.scenes.length, 1);
  assert.equal(tl.imageAssets.length, 1);
  assert.equal(tl.imageAssets[0].query, "sleek titanium phone");
});

test("VideoClip compiles trimStart, fit, muted, blur, dim, and rounded deterministically", () => {
  const script = `
    root = Video(aspect="9:16", theme="editorial-light", scenes=[s1])
    s1 = Scene(
      duration=4s,
      children=[
        VideoClip(src="/footage/demo.mp4", trimStart=2.5s, fit="contain", muted=false, blur=4, dim=0.35, rounded=false),
        CenterStack([KineticText("Hook Over Footage", variant="hero")])
      ]
    )
  `;

  const tl = compileOpenUI(script);
  assert.equal(tl.errors.length, 0);
  assert.equal(tl.scenes.length, 1);
  const clip = tl.scenes[0].children.find((c) => c.kind === "VideoClip");
  assert.ok(clip && clip.kind === "VideoClip");
  assert.equal(clip.src, "/footage/demo.mp4");
  assert.equal(clip.trimStart, 2.5);
  assert.equal(clip.fit, "contain");
  assert.equal(clip.muted, false);
  assert.equal(clip.blur, 4);
  assert.equal(clip.dim, 0.35);
  assert.equal(clip.rounded, false);
});

