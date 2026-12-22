import {
  PART_MAP,
  COMPONENT_PARTS_MAP,
  VALID_BASE_CONTROL_OPTIONS,
  VALID_EFFECT_RAMPS,
  VALID_ENTER_ANIMS,
  VALID_EXIT_ANIMS,
  VALID_IDLE_ANIMS,
  VALID_MOTION_PRESETS,
  VALID_PART_STYLE_OPTIONS,
  VALID_SCENE_EFFECTS,
  VALID_SURFACE_STYLES,
  VALID_THEMES,
  VALID_TRANSITIONS,
  compileOpenUI,
  getOpenUISchemaCatalog,
} from "../../../packages/lang";
import { KINTAX_ICON_SVG } from "./icon";
export { KINTAX_ICON_SVG };

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export const SERVER_NAME = "kintax-remote-mcp";
export const SERVER_VERSION = "3.4.8";
const MCP_PROTOCOL_VERSION = "2025-03-26";
const WEBSITE_URL = "https://kintax.pages.dev";
const WORKER_ICON_URL = "https://kintax-mcp.kintax-mcp.workers.dev/icon.svg";

const VALID_BACKDROPS = [
  "solid",
  "grid",
  "swiss-grid",
  "dots",
  "dot-grid",
  "gradient",
  "halftone",
  "noise",
  "paper-grain",
  "aurora",
  "mesh-glow",
  "radial-spot",
  "scanlines",
  "paper",
  "image",
  "perspective-grid",
  "bokeh-particles",
  "spotlight-sweep",
  "flash-strobe",
] as const;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS, DELETE",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

const READ_ONLY_TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function serializePartMap(): Record<string, string[]> {
  const sampleNode = {
    nodes: [0, 1, 2, 3, 4],
    children: [0, 1, 2, 3, 4, 5],
  };
  const serialized: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(PART_MAP)) {
    serialized[key] =
      typeof entry === "function" ? entry(sampleNode) : [...entry];
  }
  return serialized;
}

function isJsonRpcNotification(req: unknown): boolean {
  if (!req || typeof req !== "object") return false;
  const candidate = req as JsonRpcRequest;
  return (
    candidate.jsonrpc === "2.0" &&
    typeof candidate.method === "string" &&
    !("id" in candidate && candidate.id !== undefined)
  );
}

export const QUICK_START_TEMPLATES = [
  {
    id: "saas-launch",
    title: "Midnight SaaS Launch",
    aspect: "16:9",
    theme: "midnight-saas",
    duration: "6.6s",
    summary: "Frosted glass BentoGrid metrics, area chart, and whip-zoom hero.",
    source: `root = Video("16:9", "midnight-saas", [s1, s2], { fps: 30, title: "SaaS Launch" })
s1 = Scene(3.5, [
  Camera("whip-zoom", 0.55),
  Backdrop("mesh-glow"),
  CenterStack([badge, hero], { gap: "md" })
], { transition: "cut", effects: ["light-leak"], effectRamp: "in" })
badge = Badge("LAUNCH v3.4", "accent", { enter: "spring-scale" })
hero = KineticText("Ship faster with motion.", "hero", { enter: "stretch-x", idle: "breathe", delay: 0.12 })
s2 = Scene(3.5, [
  Backdrop("swiss-grid"),
  BentoGrid([kpiA, kpiB], 2, { gap: "md", surface: "glass" })
], { transition: "wipe-up", transitionDuration: 0.38 })
kpiA = MetricCounter(99.9, "Uptime", { decimals: 1, suffix: "%", delay: 0.1 })
kpiB = MetricCounter(4.2, "Render Speed", { decimals: 1, suffix: "x", delay: 0.25 })`,
  },
  {
    id: "editorial-reel",
    title: "Editorial Portrait Reel",
    aspect: "9:16",
    theme: "editorial-light",
    duration: "6.7s",
    summary: "Stacked mobile CommandPill, serif RichText, and crisp exitAt.",
    source: `root = Video("9:16", "editorial-light", [s1, s2], { fps: 30, title: "Editorial Reel" })
s1 = Scene(3.5, [
  Backdrop("paper-grain"),
  CenterStack([tag, line], { gap: "md" })
], { transition: "cut" })
tag = Badge("ISSUE 05", "neutral", { enter: "spring-scale", exitAt: 2.8, exit: "blur-out" })
line = RichText("**Write** motion *once*.", { size: "xl", delay: 0.12 })
s2 = Scene(3.5, [
  Backdrop("swiss-grid"),
  CenterStack([pill], { gap: "md" }),
  clickCopy
], { transition: "morph-blur", transitionDuration: 0.35 })
pill = CommandPill("kintax render reel.oui -o out.mp4", { layout: "stacked", surface: "glass", delay: 0.1 })
clickCopy = CursorClick("pill:copy", 1.8, "Copied!", { name: "Alex", color: "#D97757" })`,
  },
  {
    id: "canvas-resize",
    title: "Interactive Resize Demo",
    aspect: "16:9",
    theme: "linear-obsidian",
    duration: "4.5s",
    summary: "SelectionBox live drag-resize with named Figma cursor & chrome fade.",
    source: `root = Video("16:9", "linear-obsidian", [s1], { fps: 60, title: "Canvas Resize" })
s1 = Scene(4.5, [
  Backdrop("dot-grid"),
  CenterStack([box], { gap: "md" }),
  dragCursor
], { transition: "cut" })
box = SelectionBox([title], {
  label: "Hero",
  color: "#5E6AD2",
  showDimensions: true,
  resize: { from: 0.78, to: 1.0, startAt: 1.2, duration: 0.9 },
  hideChromeAt: 2.6,
  delay: 0.1
})
title = KineticText("LIVE RESIZE", "hero", { enter: "spring-scale" })
dragCursor = CursorDrag("box:handle-br", {
  startAt: 1.15,
  duration: 0.95,
  dx: 120,
  dy: 64,
  name: "Maya",
  color: "#22D3EE"
})`,
  },
  {
    id: "cyber-effects",
    title: "CRT + Chromatic Teaser",
    aspect: "16:9",
    theme: "cyber-terminal",
    duration: "3.8s",
    summary: "New ProEffectsLayer stack with effectRamp, scanlines, and exitAt.",
    source: `root = Video("16:9", "cyber-terminal", [s1], {
  fps: 30,
  title: "Cyber Teaser",
  postFx: { effects: ["crt-scanlines", "vignette-pulse"], vignette: 0.35 }
})
s1 = Scene(3.8, [
  Camera("push-in", 0.35, { shakeAt: 0.6, shakeIntensity: 0.4 }),
  Backdrop("perspective-grid"),
  CenterStack([term, note], { gap: "md" })
], { transition: "cut", effects: ["chromatic-aberration"], effectRamp: "in" })
term = CommandPill("kintax still teaser.oui --at 1.5 --annotate", { surface: "glass", delay: 0.1 })
note = Badge("AI SELF-CHECK READY", "accent", { idle: "pulse", exitAt: 3.1, exit: "slide-down", delay: 0.3 })`,
  },
];

const TRANSITION_MOOD_MATRIX = [
  { mood: "Editorial / Calm", transitions: ["fade", "morph-blur", "wipe-up", "split-curtain"] },
  { mood: "Product Keynote", transitions: ["iris", "zoom-punch", "wipe-left", "card-push"] },
  { mood: "High-Energy / Hype", transitions: ["flash-slam", "whip-left", "whip-up", "shutter-slice", "rgb-glitch-cut"] },
  { mood: "Clean Continuity", transitions: ["cut", "fade", "zoom-punch-in", "zoom-punch-out"] },
];

export const GOLDEN_RECIPES = [
  {
    name: "Interactive Copy Click (16:9 or 9:16)",
    oui: `root = Video("16:9", "midnight-saas", [s1], { fps: 30, title: "Copy Click" })
s1 = Scene(3.2, [
  Backdrop("dot-grid"),
  CenterStack([pill], { gap: "md" }),
  click
], { transition: "cut" })
pill = CommandPill("kintax render app.oui -o out.mp4", { layout: "auto", surface: "glass", delay: 0.1 })
click = CursorClick("pill:copy", 1.6, "Copied!", { name: "Alex", color: "#5E6AD2" })`,
  },
  {
    name: "SelectionBox Live Resize + Chrome Auto-Fade",
    oui: `root = Video("16:9", "linear-obsidian", [s1], { fps: 60, title: "Resize Demo" })
s1 = Scene(4.0, [
  Backdrop("swiss-grid"),
  CenterStack([box], { gap: "md" }),
  drag
], { transition: "cut" })
box = SelectionBox([hero], {
  label: "Hero",
  showDimensions: true,
  resize: { from: 0.78, to: 1.0, startAt: 1.1, duration: 0.9 },
  hideChromeAt: 2.4
})
hero = KineticText("RESIZE", "hero", { enter: "spring-scale" })
drag = CursorDrag("box:handle-br", { startAt: 1.05, duration: 0.95, dx: 120, dy: 60, name: "Maya", color: "#22D3EE" })`,
  },
  {
    name: "Graceful Exit + Glass Surface + Idle Motion",
    oui: `root = Video("16:9", "midnight-saas", [s1], { fps: 30, title: "Glass Prompt" })
s1 = Scene(3.8, [
  Backdrop("mesh-glow"),
  CenterStack([card], { gap: "md" })
], { transition: "cut" })
card = PromptBox("Generate a 12s keynote", { surface: "glass", idle: "float", exitAt: 3.0, exit: "blur-out", exitDuration: 0.35 })`,
  },
  {
    name: "BentoGrid Frosted KPIs + MetricCounter",
    oui: `root = Video("16:9", "midnight-saas", [s1], { fps: 30, title: "KPI Bento" })
s1 = Scene(3.5, [
  Backdrop("swiss-grid"),
  BentoGrid([kpiA, kpiB], 2, { gap: "md", surface: "glass" })
], { transition: "cut" })
kpiA = MetricCounter(99.9, "Uptime", { decimals: 1, suffix: "%", delay: 0.1 })
kpiB = MetricCounter(4.2, "Speedup", { decimals: 1, suffix: "x", delay: 0.25 })`,
  },
  {
    name: "Editorial Kinetic Typography (9:16)",
    oui: `root = Video("9:16", "editorial-light", [s1], { fps: 30, title: "Editorial Quote" })
s1 = Scene(3.5, [
  Backdrop("paper-grain"),
  CenterStack([kicker, headline], { gap: "md" })
], { transition: "cut" })
kicker = Badge("ISSUE 06", "neutral", { enter: "spring-scale" })
headline = RichText("**Design** motion *deterministically*.", { size: "xl", delay: 0.14 })`,
  },
  {
    name: "NodeFlow Pipeline + Targeted CursorClick",
    oui: `root = Video("16:9", "cyber-terminal", [s1], { fps: 30, title: "Pipeline Flow" })
s1 = Scene(4.0, [
  Backdrop("dot-grid"),
  CenterStack([flow], { gap: "md" }),
  click
], { transition: "cut" })
flow = NodeFlow(["Prompt", "Compile", "Render"], { delay: 0.1 })
click = CursorClick("flow:node-1", 1.9, "Validated", { name: "Sam", color: "#22D3EE" })`,
  },
  {
    name: "Pro Effects Stack + Effect Ramp",
    oui: `root = Video("16:9", "cyber-terminal", [s1], {
  fps: 30,
  title: "Pro FX",
  postFx: { effects: ["crt-scanlines", "vignette-pulse"], vignette: 0.35 }
})
s1 = Scene(3.6, [
  Camera("push-in", 0.35, { shakeAt: 0.6, shakeIntensity: 0.35 }),
  Backdrop("perspective-grid"),
  CenterStack([hero, pill], { gap: "md" })
], { transition: "cut", effects: ["chromatic-aberration", "light-leak"], effectRamp: "in" })
hero = KineticText("READY TO SHIP", "hero", { enter: "stretch-x", delay: 0.08 })
pill = Badge("PRO FX STACK", "accent", { idle: "pulse", exitAt: 2.9, exit: "slide-down", delay: 0.25 })`,
  },
];

function buildRootLandingHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="icon" type="image/svg+xml" href="/icon.svg" />
<link rel="shortcut icon" type="image/svg+xml" href="/icon.svg" />
<link rel="apple-touch-icon" href="/icon.svg" />
<meta property="og:image" content="${WORKER_ICON_URL}" />
<title>Kintax Remote MCP v${SERVER_VERSION}</title>
</head>
<body style="margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#0B0D14;color:#F8FAFC;padding:32px 20px;">
  <main style="max-width:640px;margin:0 auto;border:1px solid rgba(255,255,255,0.14);border-radius:18px;padding:24px;background:linear-gradient(155deg,rgba(255,255,255,0.07),rgba(255,255,255,0.02));">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <img src="/icon.svg" alt="Kintax" width="38" height="38" style="width:38px;height:38px;display:block;flex-shrink:0;" />
        <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">Kintax Remote MCP</span>
        <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(217,119,87,0.2);color:#FDBA74;border:1px solid rgba(217,119,87,0.4);">v${SERVER_VERSION}</span>
      </div>
      <span style="font-size:11px;color:#94A3B8;">Zero Storage</span>
    </div>
    <p style="margin:0 0 16px;color:#CBD5E1;font-size:14px;line-height:1.55;">
      Stateless Streamable HTTP MCP server for compiling, validating, and previewing deterministic OpenUI Lang motion scenes directly in chat.
    </p>
    <div style="border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:12px 14px;background:rgba(0,0,0,0.3);margin-bottom:16px;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#94A3B8;margin-bottom:6px;">MCP Endpoint</div>
      <code style="font-size:13px;color:#F8FAFC;">POST /mcp</code>
      <div style="margin-top:8px;font-size:12px;color:#94A3B8;">
        Tools: <code>kintax_home</code>, <code>kintax_schema</code>, <code>kintax_compile</code>, <code>kintax_preview</code>
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;">
      <a href="/health" style="color:#FDBA74;text-decoration:none;">/health</a>
      <a href="/mcp" style="color:#FDBA74;text-decoration:none;">/mcp (GET metadata)</a>
      <a href="/icon.svg" style="color:#FDBA74;text-decoration:none;">/icon.svg</a>
      <a href="${WEBSITE_URL}" style="color:#94A3B8;text-decoration:none;">kintax.pages.dev</a>
    </div>
  </main>
</body>
</html>`;
}

function buildHomeHtmlCard(): string {
  const cards = QUICK_START_TEMPLATES.map(
    (tpl) => `<div style="border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:12px;background:rgba(255,255,255,0.04);">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
    <strong style="color:#F8FAFC;font-size:13px;">${escapeHtml(tpl.title)}</strong>
    <span style="font-size:10px;padding:2px 6px;border-radius:999px;background:rgba(94,106,210,0.22);color:#C7D2FE;">${escapeHtml(tpl.aspect)} · ${escapeHtml(tpl.duration)}</span>
  </div>
  <p style="margin:0;color:#94A3B8;font-size:12px;line-height:1.4;">${escapeHtml(tpl.summary)}</p>
</div>`
  ).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="icon" type="image/svg+xml" href="/icon.svg" />
<link rel="shortcut icon" type="image/svg+xml" href="/icon.svg" />
<link rel="apple-touch-icon" href="/icon.svg" />
<meta property="og:image" content="${WORKER_ICON_URL}" />
<title>Kintax Remote MCP v${SERVER_VERSION}</title>
</head>
<body style="margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#0B0D14;color:#F8FAFC;padding:20px;">
  <div style="max-width:680px;margin:0 auto;border:1px solid rgba(255,255,255,0.14);border-radius:18px;padding:20px;background:linear-gradient(155deg,rgba(255,255,255,0.07),rgba(255,255,255,0.02));">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <img src="${WORKER_ICON_URL}" alt="Kintax" width="36" height="36" style="width:36px;height:36px;display:block;flex-shrink:0;" />
        <span style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">Kintax</span>
        <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(217,119,87,0.2);color:#FDBA74;border:1px solid rgba(217,119,87,0.4);">v${SERVER_VERSION}</span>
      </div>
      <span style="font-size:11px;color:#94A3B8;">Remote MCP · Zero Storage</span>
    </div>
    <p style="margin:0 0 14px;color:#CBD5E1;font-size:13px;line-height:1.5;">
      Write deterministic OpenUI Lang motion scenes directly in chat. Validate with <code>kintax_compile</code>, preview in seconds, and render locally to 60fps MP4 with zero cloud cost.
    </p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:16px;">
      ${cards}
    </div>
    <div style="border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:12px;background:rgba(0,0,0,0.28);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <label for="monid-key" style="font-size:12px;font-weight:600;color:#E2E8F0;">Optional Monid API key (local-only)</label>
        <label style="font-size:11px;color:#94A3B8;display:flex;align-items:center;gap:5px;cursor:pointer;">
          <input id="skip-monid" type="checkbox" checked onchange="document.getElementById('monid-key').disabled=this.checked;" />
          Skip / Use my own assets
        </label>
      </div>
      <input id="monid-key" type="password" disabled placeholder="monid_live_... (kept in your browser only)" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.16);background:#090B11;color:#F8FAFC;font-size:12px;" />
      <p style="margin:8px 0 0;font-size:11px;color:#94A3B8;line-height:1.4;">
        Privacy notice: your Monid API key is <strong>never sent to or stored on Cloudflare</strong>. It is only needed locally when running <code>kintax render</code> with Monid stock/media assets.
      </p>
    </div>
  </div>
</body>
</html>`;
}

function buildPreviewHtml(
  source: string,
  title: string,
  aspect: string,
  duration: number,
  sceneCount: number
): string {
  const safeTitle = escapeHtml(title || "Kintax Preview");
  const safeSource = escapeHtml(source);
  const ratioCss = aspect === "9:16" ? "9 / 16" : aspect === "1:1" ? "1 / 1" : "16 / 9";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle} — Preview</title>
<style>
  body { margin:0; font-family:ui-sans-serif,system-ui,sans-serif; background:#090B11; color:#F8FAFC; padding:20px; }
  .shell { max-width:760px; margin:0 auto; display:grid; gap:14px; }
  .stage { width:100%; max-width:${aspect === "9:16" ? "320px" : "680px"}; aspect-ratio:${ratioCss}; margin:0 auto; border-radius:16px; border:1px solid rgba(255,255,255,0.16); background:radial-gradient(circle at 25% 20%, rgba(94,106,210,0.34), transparent 55%), #11131C; display:flex; flex-direction:column; justify-content:center; align-items:center; padding:20px; box-sizing:border-box; text-align:center; }
  .bar { height:6px; width:100%; border-radius:999px; background:rgba(255,255,255,0.12); overflow:hidden; margin-top:10px; }
  .fill { height:100%; width:0%; background:linear-gradient(90deg,#D97757,#5E6AD2); }
  pre { margin:0; padding:12px; border-radius:12px; background:#0F111A; border:1px solid rgba(255,255,255,0.12); overflow:auto; font-size:12px; color:#CBD5E1; }
  button { cursor:pointer; background:#D97757; color:#FFF; border:none; border-radius:8px; padding:7px 14px; font-weight:600; font-size:12px; }
</style>
</head>
<body>
  <div class="shell">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
      <div>
        <strong style="font-size:16px;">${safeTitle}</strong>
        <div style="font-size:12px;color:#94A3B8;">${escapeHtml(aspect)} · ${sceneCount} scene(s) · ${duration.toFixed(2)}s</div>
      </div>
      <button id="toggle">Pause</button>
    </div>
    <div class="stage">
      <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#FDBA74;margin-bottom:8px;">Kintax v${SERVER_VERSION} Compiled Preview</div>
      <div id="clock" style="font-size:28px;font-weight:700;font-variant-numeric:tabular-nums;">0.00s / ${duration.toFixed(2)}s</div>
      <div style="font-size:12px;color:#94A3B8;margin-top:6px;">Run locally with <code>kintax render</code> for full 60fps MP4 output.</div>
      <div class="bar"><div id="fill" class="fill"></div></div>
    </div>
    <pre><code>${safeSource}</code></pre>
  </div>
  <script>
    (function () {
      var dur = ${Math.max(0.5, Number(duration.toFixed(3)))};
      var t = 0, playing = true, last = performance.now();
      var clockEl = document.getElementById("clock");
      var fillEl = document.getElementById("fill");
      var btn = document.getElementById("toggle");
      btn.addEventListener("click", function () { playing = !playing; btn.textContent = playing ? "Pause" : "Play"; });
      function tick(now) {
        var dt = (now - last) / 1000; last = now;
        if (playing) { t = (t + dt) % dur; }
        clockEl.textContent = t.toFixed(2) + "s / " + dur.toFixed(2) + "s";
        fillEl.style.width = ((t / dur) * 100).toFixed(2) + "%";
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    })();
  </script>
</body>
</html>`;
}

export const MCP_TOOLS = [
  {
    name: "kintax_home",
    description:
      "Return the Kintax v3.4.8 onboarding home card with 4 quick-start templates and local-only Monid API key guidance (never sent/stored on Cloudflare).",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "kintax_schema",
    description:
      "Return the live Kintax v3.4.8 OpenUI Lang schema catalog (73 components, 14 themes, 23 effects, 32 transitions, 28 enter anims, 19 backdrops, 3 motion presets, brand tokens, Camera v2, morphId, VideoClip v2, autoSfx), 5-key PART_MAP sub-targets, 73-component componentParts, transition mood matrix, and 7 Golden Recipes.",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "kintax_compile",
    description:
      "Compile and validate an OpenUI Lang (.oui) script using the real packages/lang compiler. Returns diagnostics, duration, aspect, theme, and scene summaries.",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        source: {
          type: "string",
          description: "OpenUI Lang (.oui) source script to compile and validate.",
        },
      },
      required: ["source"],
      additionalProperties: false,
    },
  },
  {
    name: "kintax_preview",
    description:
      "Compile an OpenUI Lang (.oui) script and return a self-contained HTML/CSS/JS preview snippet plus the exact 1-line local `kintax render` command.",
    annotations: READ_ONLY_TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        source: {
          type: "string",
          description: "OpenUI Lang (.oui) source script to preview.",
        },
        filename: {
          type: "string",
          description: "Optional local filename for the render command (default: video.oui).",
        },
      },
      required: ["source"],
      additionalProperties: false,
    },
  },
] as const;

export function executeToolCall(
  name: string,
  args: Record<string, unknown> | undefined
): {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: unknown;
  isError?: boolean;
} {
  switch (name) {
    case "kintax_home": {
      const html = buildHomeHtmlCard();
      const payload = {
        product: "Kintax",
        version: SERVER_VERSION,
        badge: `v${SERVER_VERSION}`,
        privacyNote:
          "Your optional Monid API key is never sent to or stored on Cloudflare. Toggle 'Skip / Use my own assets' anytime.",
        templates: QUICK_START_TEMPLATES,
        localCliInstall:
          "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh",
        html,
      };
      return {
        structuredContent: payload,
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      };
    }

    case "kintax_schema": {
      const catalog = getOpenUISchemaCatalog();
      const payload = {
        schemaVersion: catalog.schemaVersion,
        componentCount: catalog.components.length,
        components: catalog.components,
        themes: VALID_THEMES,
        backdrops: VALID_BACKDROPS,
        transitions: VALID_TRANSITIONS,
        transitionCount: VALID_TRANSITIONS.length,
        enterAnims: VALID_ENTER_ANIMS,
        enterAnimCount: VALID_ENTER_ANIMS.length,
        exitAnims: VALID_EXIT_ANIMS,
        surfaceStyles: VALID_SURFACE_STYLES,
        idleAnims: VALID_IDLE_ANIMS,
        sceneEffects: VALID_SCENE_EFFECTS,
        sceneEffectCount: VALID_SCENE_EFFECTS.length,
        effectRamps: VALID_EFFECT_RAMPS,
        motionPresets: VALID_MOTION_PRESETS,
        brandTokens: [
          "bg",
          "ink",
          "accent",
          "secondary",
          "fontDisplay",
          "fontBody",
          "fontMono",
          "radius",
          "glow",
        ],
        proFeatures: {
          cameraV2: ["keyframes", "follow", "deadZone", "damping", "spotlight", "spotlightDim"],
          sharedMorph: ["morphId", "shared-morph"],
          videoClipV2: ["trimStart", "trimEnd", "speed", "speedRamp", "freezeAt", "freezeDuration", "crop", "maskShape", "pip", "pipScale", "volume"],
          autoSfx: ["autoSfx", "autoSfxIntensity"],
        },
        partMap: serializePartMap(),
        componentParts: COMPONENT_PARTS_MAP,
        partOptions: VALID_PART_STYLE_OPTIONS,
        baseControlOptions: VALID_BASE_CONTROL_OPTIONS,
        transitionMoodMatrix: TRANSITION_MOOD_MATRIX,
        goldenRecipes: GOLDEN_RECIPES,
      };
      return {
        structuredContent: payload,
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      };
    }

    case "kintax_compile": {
      const source = typeof args?.source === "string" ? args.source : "";
      if (!source.trim()) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing required string argument: source" }],
        };
      }
      const compiled = compileOpenUI(source);
      const summary = {
        valid: compiled.valid,
        schemaVersion: SERVER_VERSION,
        aspect: compiled.aspect,
        theme: compiled.theme,
        fps: compiled.fps,
        duration: compiled.duration,
        title: compiled.title,
        sceneCount: compiled.scenes.length,
        scenes: compiled.scenes.map((s) => ({
          id: s.id,
          index: s.index,
          startTime: s.startTime,
          endTime: s.endTime,
          duration: s.duration,
          transition: s.transition,
          effects: s.effects ?? [],
          effectRamp: s.effectRamp ?? "none",
          autoSfx: s.autoSfx ?? compiled.autoSfx ?? false,
          childCount: s.children.length,
        })),
        autoSfx: compiled.autoSfx ?? false,
        audioCueCount: compiled.audioCues.length,
        errors: compiled.errors,
        warnings: compiled.warnings,
        unresolved: compiled.unresolved,
      };
      return {
        structuredContent: summary,
        content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      };
    }

    case "kintax_preview": {
      const source = typeof args?.source === "string" ? args.source : "";
      if (!source.trim()) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing required string argument: source" }],
        };
      }
      const rawFilename =
        typeof args?.filename === "string" && args.filename.trim()
          ? args.filename.trim().replace(/[^a-zA-Z0-9._-]/g, "_")
          : "video.oui";
      const filename = rawFilename.endsWith(".oui") ? rawFilename : `${rawFilename}.oui`;
      const outName = filename.replace(/\.oui$/i, ".mp4");
      const compiled = compileOpenUI(source);
      const renderCommand = `kintax render ${filename} -o ${outName}`;
      const inspectCommand = `kintax still ${filename} --at ${(compiled.duration * 0.5).toFixed(2)} --annotate -o frame.png`;
      const html = buildPreviewHtml(
        source,
        compiled.title ?? "Kintax Video",
        compiled.aspect,
        compiled.duration,
        compiled.scenes.length
      );
      const payload = {
        valid: compiled.valid,
        aspect: compiled.aspect,
        theme: compiled.theme,
        duration: compiled.duration,
        sceneCount: compiled.scenes.length,
        errors: compiled.errors,
        warnings: compiled.warnings,
        renderCommand,
        inspectCommand,
        html,
      };
      return {
        structuredContent: payload,
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      };
    }

    default:
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown tool: ${name}` }],
      };
  }
}

export function handleJsonRpc(req: JsonRpcRequest): JsonRpcResponse | null {
  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return {
      jsonrpc: "2.0",
      id: req.id ?? null,
      error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
    };
  }

  // JSON-RPC 2.0 notifications omit `id` and expect no response object.
  if (isJsonRpcNotification(req)) {
    return null;
  }

  const id = req.id ?? null;

  switch (req.method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: {
            name: SERVER_NAME,
            title: "Kintax",
            version: SERVER_VERSION,
            websiteUrl: WEBSITE_URL,
            icons: [
              {
                src: WORKER_ICON_URL,
                mimeType: "image/svg+xml",
                sizes: ["any"],
              },
            ],
          },
        },
      };

    case "notifications/initialized":
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      };

    case "tools/call": {
      const toolName = typeof req.params?.name === "string" ? req.params.name : "";
      const toolArgs =
        req.params?.arguments && typeof req.params.arguments === "object"
          ? (req.params.arguments as Record<string, unknown>)
          : undefined;
      if (!toolName) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Missing params.name for tools/call" },
        };
      }
      return {
        jsonrpc: "2.0",
        id,
        result: executeToolCall(toolName, toolArgs),
      };
    }

    default:
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
      };
  }
}

export async function handleWorkerRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (
    request.method === "GET" &&
    (url.pathname === "/icon.svg" ||
      url.pathname === "/favicon.ico" ||
      url.pathname === "/favicon.svg" ||
      url.pathname === "/apple-touch-icon.svg")
  ) {
    return new Response(KINTAX_ICON_SVG, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

  if (request.method === "GET" && url.pathname === "/") {
    return new Response(buildRootLandingHtml(), {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  }

  if (url.pathname === "/health") {
    return new Response(
      JSON.stringify({
        ok: true,
        service: SERVER_NAME,
        version: SERVER_VERSION,
        storage: "none",
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  }

  if (url.pathname !== "/mcp") {
    return new Response(
      JSON.stringify({
        service: SERVER_NAME,
        version: SERVER_VERSION,
        endpoints: {
          root: "/",
          mcp: "/mcp",
          health: "/health",
          icon: "/icon.svg",
          favicon: "/favicon.ico",
        },
      }),
      {
        status: 404,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  }

  if (request.method === "DELETE") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method === "GET") {
    return new Response(
      JSON.stringify({
        name: SERVER_NAME,
        title: "Kintax",
        version: SERVER_VERSION,
        websiteUrl: WEBSITE_URL,
        icon: WORKER_ICON_URL,
        icons: [
          {
            src: WORKER_ICON_URL,
            mimeType: "image/svg+xml",
            sizes: ["any"],
          },
        ],
        transport: "streamable-http",
        tools: MCP_TOOLS.map((t) => t.name),
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON body" },
      }),
      {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  }

  if (Array.isArray(body)) {
    const responses = body
      .map((item) => handleJsonRpc(item as JsonRpcRequest))
      .filter((item): item is JsonRpcResponse => item !== null);
    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return new Response(JSON.stringify(responses), {
      status: 200,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  const singleResponse = handleJsonRpc(body as JsonRpcRequest);
  if (singleResponse === null) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  return new Response(JSON.stringify(singleResponse), {
    status: 200,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

export default {
  fetch: handleWorkerRequest,
};
