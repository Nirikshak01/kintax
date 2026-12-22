import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VALID_TRANSITIONS, compileOpenUI } from "../../packages/lang";
import { handleJsonRpc, handleWorkerRequest } from "./src/app";

describe("Kintax Cloudflare Workers Remote MCP", () => {
  it("handles /, /icon.svg, /favicon.ico, /health, and CORS OPTIONS preflight", async () => {
    const optRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/mcp", {
        method: "OPTIONS",
      })
    );
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("Access-Control-Allow-Origin"), "*");

    const rootRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/", { method: "GET" })
    );
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers.get("Content-Type") ?? "", /text\/html/);
    const rootHtml = await rootRes.text();
    assert.match(rootHtml, /href="\/icon\.svg"/);
    assert.match(rootHtml, /\/mcp/);

    const iconRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/icon.svg", {
        method: "GET",
      })
    );
    assert.equal(iconRes.status, 200);
    assert.match(iconRes.headers.get("Content-Type") ?? "", /image\/svg\+xml/);
    assert.equal(iconRes.headers.get("Cache-Control"), "public, max-age=86400");
    assert.equal(iconRes.headers.get("Access-Control-Allow-Origin"), "*");
    const iconSvg = await iconRes.text();
    assert.match(iconSvg, /Kintax mascot logo/);
    assert.match(iconSvg, /#FD6468/);
    assert.match(iconSvg, /#F9C637/);

    const favSvgRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/favicon.svg", {
        method: "GET",
      })
    );
    assert.equal(favSvgRes.status, 200);
    assert.match(favSvgRes.headers.get("Content-Type") ?? "", /image\/svg\+xml/);

    const favRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/favicon.ico", {
        method: "GET",
      })
    );
    assert.equal(favRes.status, 200);
    assert.equal(favRes.headers.get("Cache-Control"), "public, max-age=86400");
    assert.equal(favRes.headers.get("Access-Control-Allow-Origin"), "*");

    const healthRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/health", {
        method: "GET",
      })
    );
    assert.equal(healthRes.status, 200);
    const body = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(body.ok, true);
    assert.equal(body.version, "3.4.8");
    assert.equal(body.storage, "none");
  });

  it("handles initialize serverInfo metadata, tool annotations, and HTTP 202 notifications", async () => {
    const initRes = handleJsonRpc({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {},
    });
    assert.ok(initRes);
    assert.equal(initRes.error, undefined);
    const initResult = initRes.result as {
      serverInfo: {
        version: string;
        title: string;
        websiteUrl: string;
        icons: Array<{ src: string; mimeType: string; sizes: string[] }>;
      };
    };
    assert.equal(initResult.serverInfo.version, "3.4.8");
    assert.equal(initResult.serverInfo.title, "Kintax");
    assert.equal(initResult.serverInfo.websiteUrl, "https://kintax.pages.dev");
    assert.equal(
      initResult.serverInfo.icons[0].src,
      "https://kintax-mcp.kintax-mcp.workers.dev/icon.svg"
    );
    assert.equal(initResult.serverInfo.icons[0].mimeType, "image/svg+xml");

    const listRes = handleJsonRpc({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    assert.ok(listRes);
    const tools = (
      listRes.result as {
        tools: Array<{
          name: string;
          annotations: {
            readOnlyHint: boolean;
            destructiveHint: boolean;
            idempotentHint: boolean;
            openWorldHint: boolean;
          };
        }>;
      }
    ).tools;
    assert.deepEqual(
      tools.map((t) => t.name),
      ["kintax_home", "kintax_schema", "kintax_compile", "kintax_preview"]
    );
    for (const tool of tools) {
      assert.deepEqual(tool.annotations, {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    }

    // Direct JSON-RPC notification without id returns null
    const notifDirect = handleJsonRpc({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    assert.equal(notifDirect, null);

    // HTTP POST notification returns 202 Accepted with empty body
    const notifHttp = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "notifications/initialized",
        }),
      })
    );
    assert.equal(notifHttp.status, 202);
    assert.equal(await notifHttp.text(), "");
  });

  it("kintax_home returns official logo, accurate template durations, and compilable sources", () => {
    const res = handleJsonRpc({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "kintax_home", arguments: {} },
    });
    assert.ok(res);
    const out = res.result as {
      structuredContent: {
        version: string;
        templates: Array<{ id: string; duration: string; source: string }>;
        html: string;
      };
    };
    assert.equal(out.structuredContent.version, "3.4.8");
    assert.equal(out.structuredContent.templates.length, 4);
    assert.match(out.structuredContent.html, /v3\.4\.8/);
    assert.match(
      out.structuredContent.html,
      /<img src="https:\/\/kintax-mcp\.kintax-mcp\.workers\.dev\/icon\.svg" alt="Kintax"/
    );
    assert.match(out.structuredContent.html, /never sent to or stored on Cloudflare/i);
    assert.match(out.structuredContent.html, /Skip \/ Use my own assets/);

    for (const tpl of out.structuredContent.templates) {
      const compiled = compileOpenUI(tpl.source);
      assert.equal(compiled.valid, true, `template ${tpl.id} should compile cleanly`);
      assert.equal(compiled.errors.length, 0, `template ${tpl.id} should have no errors`);
      const declaredSec = Number.parseFloat(tpl.duration);
      assert.ok(
        Math.abs(declaredSec - compiled.duration) <= 0.1,
        `template ${tpl.id} duration label ${tpl.duration} must match compiled ${compiled.duration}s`
      );
    }
  });

  it("kintax_schema returns 5-key partMap, 73 components, 19 backdrops, 23 effects, 32 transitions, 28 enters, and 7 compilable Golden Recipes", () => {
    const res = handleJsonRpc({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "kintax_schema", arguments: {} },
    });
    assert.ok(res);
    const out = res.result as {
      structuredContent: {
        schemaVersion: string;
        componentCount: number;
        sceneEffects: string[];
        transitions: string[];
        enterAnims: string[];
        backdrops: string[];
        motionPresets: string[];
        brandTokens: string[];
        proFeatures: Record<string, string[]>;
        partMap: Record<string, string[]>;
        goldenRecipes: Array<{ name: string; oui: string }>;
        transitionMoodMatrix: Array<{ mood: string; transitions: string[] }>;
      };
    };
    assert.equal(out.structuredContent.schemaVersion, "3.4.8");
    assert.equal(out.structuredContent.componentCount, 73);
    assert.equal(out.structuredContent.sceneEffects.length, 23);
    assert.equal(out.structuredContent.transitions.length, 32);
    assert.equal(out.structuredContent.enterAnims.length, 28);
    assert.equal(out.structuredContent.backdrops.length, 19);
    assert.deepEqual(out.structuredContent.motionPresets, ["calm", "snappy", "bouncy"]);
    assert.ok(out.structuredContent.brandTokens.includes("glow"));
    assert.ok(out.structuredContent.proFeatures.cameraV2.includes("spotlight"));
    assert.ok(out.structuredContent.proFeatures.autoSfx.includes("autoSfx"));

    // Verify JSON serialization preserves all 5 partMap keys
    const roundTripped = JSON.parse(JSON.stringify(out.structuredContent.partMap)) as Record<
      string,
      string[]
    >;
    assert.deepEqual(
      Object.keys(roundTripped).sort(),
      ["BentoGrid", "CommandPill", "NodeFlow", "PromptBox", "SelectionBox"]
    );
    assert.ok(roundTripped.NodeFlow.includes("node-0"));
    assert.ok(roundTripped.BentoGrid.includes("card-0"));

    assert.equal(out.structuredContent.goldenRecipes.length, 7);
    for (const recipe of out.structuredContent.goldenRecipes) {
      const compiled = compileOpenUI(recipe.oui);
      assert.equal(compiled.valid, true, `recipe "${recipe.name}" should compile cleanly`);
      assert.equal(
        compiled.errors.length,
        0,
        `recipe "${recipe.name}" errors: ${JSON.stringify(compiled.errors)}`
      );
    }

    assert.ok(out.structuredContent.transitionMoodMatrix.length >= 3);
    for (const row of out.structuredContent.transitionMoodMatrix) {
      for (const tr of row.transitions) {
        assert.ok(
          (VALID_TRANSITIONS as readonly string[]).includes(tr),
          `Invalid transition "${tr}" in mood matrix row "${row.mood}"`
        );
      }
    }
  });

  it("kintax_compile compiles real OpenUI Lang scripts and reports v3.4 features", () => {
    const source = `root = Video("16:9", "midnight-saas", [s1])
s1 = Scene(3.5, [
  Backdrop("mesh-glow"),
  CenterStack([card])
], { effects: ["light-leak"], effectRamp: "in" })
card = PromptBox("Hello v3.4", { surface: "glass", idle: "float", exitAt: 2.8, exit: "blur-out" })`;
    const res = handleJsonRpc({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "kintax_compile", arguments: { source } },
    });
    assert.ok(res);
    const out = res.result as {
      structuredContent: {
        valid: boolean;
        errors: unknown[];
        sceneCount: number;
        scenes: Array<{ effectRamp: string; effects: string[] }>;
      };
    };
    assert.equal(out.structuredContent.valid, true);
    assert.equal(out.structuredContent.errors.length, 0);
    assert.equal(out.structuredContent.sceneCount, 1);
    assert.equal(out.structuredContent.scenes[0].effectRamp, "in");
    assert.deepEqual(out.structuredContent.scenes[0].effects, ["light-leak"]);
  });

  it("kintax_preview returns escaped HTML preview snippet and 1-line render command", async () => {
    const source = `root = Video("9:16", "editorial-light", [s1], { title: "Demo <script>alert(1)</script>" })
s1 = Scene(2.5, [KineticText("Hi", "hero")])`;
    const httpRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 6,
          method: "tools/call",
          params: {
            name: "kintax_preview",
            arguments: { source, filename: "demo.oui" },
          },
        }),
      })
    );
    assert.equal(httpRes.status, 200);
    const json = (await httpRes.json()) as {
      result: {
        structuredContent: {
          renderCommand: string;
          inspectCommand: string;
          html: string;
        };
      };
    };
    assert.equal(
      json.result.structuredContent.renderCommand,
      "kintax render demo.oui -o demo.mp4"
    );
    assert.match(json.result.structuredContent.inspectCommand, /--annotate/);
    assert.doesNotMatch(
      json.result.structuredContent.html,
      /<script>alert\(1\)<\/script>/
    );
    assert.match(json.result.structuredContent.html, /&lt;script&gt;/);
  });
});
