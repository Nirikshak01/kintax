import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handleJsonRpc, handleWorkerRequest } from "./src/index";

describe("Kintax Cloudflare Workers Remote MCP", () => {
  it("handles /health and CORS OPTIONS preflight", async () => {
    const optRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/mcp", {
        method: "OPTIONS",
      })
    );
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("Access-Control-Allow-Origin"), "*");

    const healthRes = await handleWorkerRequest(
      new Request("https://kintax-mcp.example.workers.dev/health", {
        method: "GET",
      })
    );
    assert.equal(healthRes.status, 200);
    const body = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(body.ok, true);
    assert.equal(body.version, "3.4.0");
    assert.equal(body.storage, "none");
  });

  it("handles initialize and tools/list", () => {
    const initRes = handleJsonRpc({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {},
    });
    assert.equal(initRes.error, undefined);
    const initResult = initRes.result as { serverInfo: { version: string } };
    assert.equal(initResult.serverInfo.version, "3.4.0");

    const listRes = handleJsonRpc({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    const tools = (listRes.result as { tools: Array<{ name: string }> }).tools;
    assert.deepEqual(
      tools.map((t) => t.name),
      ["kintax_home", "kintax_schema", "kintax_compile", "kintax_preview"]
    );
  });

  it("kintax_home returns logo, v3.4.0 badge, 4 templates, and local-only Monid notice", () => {
    const res = handleJsonRpc({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "kintax_home", arguments: {} },
    });
    const out = res.result as {
      structuredContent: { version: string; templates: unknown[]; html: string };
    };
    assert.equal(out.structuredContent.version, "3.4.0");
    assert.equal(out.structuredContent.templates.length, 4);
    assert.match(out.structuredContent.html, /v3\.4\.0/);
    assert.match(out.structuredContent.html, /never sent to or stored on Cloudflare/i);
    assert.match(out.structuredContent.html, /Skip \/ Use my own assets/);
  });

  it("kintax_schema returns live v3.4.0 schema, PART_MAP, 11 effects, and recipes", () => {
    const res = handleJsonRpc({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "kintax_schema", arguments: {} },
    });
    const out = res.result as {
      structuredContent: {
        schemaVersion: string;
        componentCount: number;
        sceneEffects: string[];
        partMap: Record<string, unknown>;
        goldenRecipes: unknown[];
        transitionMoodMatrix: unknown[];
      };
    };
    assert.equal(out.structuredContent.schemaVersion, "3.4.0");
    assert.equal(out.structuredContent.componentCount, 41);
    assert.equal(out.structuredContent.sceneEffects.length, 11);
    assert.ok(out.structuredContent.partMap.CommandPill);
    assert.ok(out.structuredContent.goldenRecipes.length >= 3);
    assert.ok(out.structuredContent.transitionMoodMatrix.length >= 3);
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
