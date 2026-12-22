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

test("LandingView and DocsView render v3.4 copy, OS installer tabs, v3.4 highlights, Replay stream, 9 presets with NEW IN v3.4.2, and positional Docs syntax", () => {
  const noop = () => {};
  const landingHtml = renderToStaticMarkup(
    React.createElement(LandingView, { onNavigate: noop })
  );

  assert.ok(landingHtml.includes("OFFICIAL @openuidev/lang-core • v3.4 • MONID-POWERED"));
  assert.ok(landingHtml.includes("Replay stream"));
  assert.equal(landingHtml.includes(">NEW IN v3.4<"), false);
  assert.equal(landingHtml.includes("NEW IN v3.4.2"), false);
  assert.equal(landingHtml.includes("NEW IN v3.4.4"), false);
  assert.equal(landingHtml.includes("NEW IN v3.4.7"), false);
  assert.ok(landingHtml.includes("NEW IN v3.4.6"));
  assert.ok(landingHtml.includes("NEW IN v3.4.8"));
  assert.ok(landingHtml.includes("Twelve showcase presets."));
  assert.ok(landingHtml.includes("v3.4 Motion Reel"));
  assert.ok(landingHtml.includes("v3.4.2 Director Cut"));
  assert.ok(landingHtml.includes("v3.4.4 Glass &amp; 3D Lab"));
  assert.ok(landingHtml.includes("v3.4.6 Kinetic &amp; Editor"));
  assert.ok(landingHtml.includes("v3.4.8 Director Cut"));
  assert.ok(landingHtml.includes("Linux / macOS"));
  assert.ok(landingHtml.includes("Windows (PowerShell)"));
  assert.ok(landingHtml.includes("Web MCP"));
  assert.ok(
    landingHtml.includes(
      "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh"
    )
  );
  assert.equal(/stream[^<]{0,25}live|live[^<]{0,25}stream/i.test(landingHtml), false);

  assert.equal(landingHtml.includes("Upvote Kintax"), false);
  assert.equal(landingHtml.includes("Burn The Chat OpenUI Buildathon"), false);

  const headerMatch = landingHtml.match(/<header[\s\S]*?<\/header>/);
  assert.ok(headerMatch, "Expected <header> in LandingView");
  assert.equal(headerMatch[0].includes("border-b"), false, "Expected no bottom border on header");
  assert.equal(headerMatch[0].includes("Kintax<"), false, "Expected logo only without Kintax text in header");
  assert.ok(headerMatch[0].includes("rounded-full bg-white/95"), "Expected floating pill nav box");

  const docsHtml = renderToStaticMarkup(
    React.createElement(DocsView, { onNavigate: noop })
  );
  assert.equal(docsHtml.includes("Upvote Kintax"), false);
  assert.equal(docsHtml.includes("Burn The Chat OpenUI Buildathon"), false);
  assert.ok(docsHtml.includes("Kintax v3.4.8 Documentation"));
  assert.ok(docsHtml.includes("https://kintax-mcp.kintax-mcp.workers.dev/mcp"));
  assert.ok(docsHtml.includes("OpenUI Lang v3.4 Reference"));
  assert.ok(docsHtml.includes("createStreamingParser"));
  assert.ok(docsHtml.includes("SubtitleTrack([...]"));
  assert.ok(docsHtml.includes("kintax setup monid"));
  assert.equal(docsHtml.includes("SubtitleTrack(style="), false);
});
