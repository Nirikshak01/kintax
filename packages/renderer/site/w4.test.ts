import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import {
  adaptCoreParseResult,
  compileAst,
  createStreamingParser,
  kintaxLibrary,
} from "../../lang";
import { Stage } from "../components/Stage";
import { StageClockProvider } from "../core/clock";
import { getTheme } from "../core/themes";
import { PRESETS } from "../presets";
import { DocsView } from "./DocsView";
import { LandingView } from "./LandingView";

test("Preset 6 (Live Agent Workflow) uses dark theme, 4 scenes (~12s), required modules, and Badge switches Copy -> Copied! after CursorClick", () => {
  const preset6 = PRESETS[5];
  assert.ok(preset6);
  assert.equal(preset6.id, "agent-live-workflow");
  assert.equal(preset6.name, "Live Agent Workflow");
  assert.equal(getTheme(preset6.theme).isDark, true);

  // Feed preset6 through createStreamingParser in chunks
  const parser = createStreamingParser(kintaxLibrary.toJSONSchema(), "Video");
  const midSlice = preset6.source.slice(0, Math.floor(preset6.source.length * 0.5));
  const midRes = parser.set(midSlice, false);
  const midTimeline = compileAst(adaptCoreParseResult(midSlice, midRes, true));
  assert.equal(midTimeline.hasRoot, true);
  assert.ok(midTimeline.scenes.length >= 2);

  const finalRes = parser.set(preset6.source, true);
  const timeline = compileAst(adaptCoreParseResult(preset6.source, finalRes, false));
  assert.equal(timeline.valid, true);
  assert.equal(timeline.scenes.length, 4);
  assert.ok(timeline.duration >= 11 && timeline.duration <= 13, `duration=${timeline.duration}`);

  // Scene 4 interactive Copy -> Copied! behavior
  const s4 = timeline.scenes[3];
  const beforeClickT = s4.startTime + 0.8;
  const afterClickT = s4.startTime + 1.8;

  const htmlBefore = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline,
      t: beforeClickT,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(htmlBefore.includes(">Copy<"), "expected Copy badge before CursorClick clickAt");

  const htmlAfter = renderToStaticMarkup(
    React.createElement(StageClockProvider, {
      timeline,
      t: afterClickT,
      registerCdpBridge: false,
      children: React.createElement(Stage),
    })
  );
  assert.ok(htmlAfter.includes(">Copied!<"), "expected Copied! badge after CursorClick clickAt");
  assert.ok(htmlAfter.includes('data-clicked="true"'));
});

test("LandingView and DocsView render W4 copy, v2.5.1 highlights, Replay stream, 6 presets with NEW IN v2.5.1, and positional Docs syntax", () => {
  const noop = () => {};
  const landingHtml = renderToStaticMarkup(
    React.createElement(LandingView, { onNavigate: noop })
  );

  assert.ok(landingHtml.includes("OFFICIAL @openuidev/lang-core • v2.5.1"));
  assert.ok(landingHtml.includes("Replay stream"));
  assert.ok(landingHtml.includes("NEW IN v2.5.1"));
  assert.ok(landingHtml.includes("Live Agent Workflow"));
  assert.ok(
    landingHtml.includes(
      "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh"
    )
  );
  assert.equal(/stream[^<]{0,25}live|live[^<]{0,25}stream/i.test(landingHtml), false);

  const docsHtml = renderToStaticMarkup(
    React.createElement(DocsView, { onNavigate: noop })
  );
  assert.ok(docsHtml.includes("Kintax v2.5.1 Documentation"));
  assert.ok(docsHtml.includes("OpenUI Lang v2.5.1 Reference"));
  assert.ok(docsHtml.includes("createStreamingParser"));
  assert.ok(docsHtml.includes("SubtitleTrack([...]"));
  assert.equal(docsHtml.includes("SubtitleTrack(style="), false);
});
