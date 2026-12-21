import React, { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Cpu, Film, Layers, Terminal } from "lucide-react";
import { AGENT_LOGOS, CopyButton } from "./AgentLogos";
import { AnnouncementBanner } from "./AnnouncementBanner";
import { SiteFooter } from "./SiteFooter";
import { SiteNavbar, type SiteRoute } from "./SiteNavbar";

export interface DocsViewProps {
  initialSection?: string;
  onNavigate: (
    route: SiteRoute,
    options?: { hash?: string; presetId?: string; docsSection?: string }
  ) => void;
}

type AgentTabId = "agy" | "claude" | "codex" | "opencode" | "hermes";

const AGENT_MCP_CONFIGS: Record<
  AgentTabId,
  { label: string; filename: string; snippet: string; note: string }
> = {
  agy: {
    label: "Antigravity (AGY)",
    filename: "~/.gemini/antigravity/mcp_config.json",
    note: "Add Kintax to Antigravity's MCP config and point workspace instructions to SKILL.md.",
    snippet: `{
  "mcpServers": {
    "kintax": {
      "command": "kintax",
      "args": ["mcp", "--manifest", "~/.kintax/audio-manifest.json"]
    }
  }
}`,
  },
  claude: {
    label: "Claude Code",
    filename: "CLI / .mcp.json",
    note: "Register the stdio MCP server directly with the Claude Code CLI or commit .mcp.json to your repo.",
    snippet: `claude mcp add kintax -- kintax mcp --manifest ~/.kintax/audio-manifest.json

# Or .mcp.json
{
  "mcpServers": {
    "kintax": {
      "command": "kintax",
      "args": ["mcp"]
    }
  }
}`,
  },
  codex: {
    label: "Codex",
    filename: "~/.codex/config.toml",
    note: "Register kintax mcp inside Codex's TOML server table.",
    snippet: `[mcp_servers.kintax]
command = "kintax"
args = ["mcp", "--manifest", "~/.kintax/audio-manifest.json"]`,
  },
  opencode: {
    label: "OpenCode",
    filename: "opencode.json",
    note: "Add a local MCP command entry in opencode.json and reference SKILL.md for director pacing.",
    snippet: `{
  "mcp": {
    "kintax": {
      "type": "local",
      "command": ["kintax", "mcp"],
      "enabled": true
    }
  }
}`,
  },
  hermes: {
    label: "Hermes",
    filename: "~/.hermes/config.yaml",
    note: "Configure Kintax as a stdio MCP toolset and preload SKILL.md as an agent skill.",
    snippet: `mcp_servers:
  kintax:
    command: kintax
    args:
      - mcp
      - --manifest
      - ~/.kintax/audio-manifest.json`,
  },
};

const COMPONENT_REF = [
  {
    name: "Video",
    props: "Video(aspect?, theme?, scenes, opts?)",
    role: "Root timeline container supporting 14 curated themes, 16:9 / 9:16 / 1:1 aspects, fps, bpm, bgm, postFx { bloom, chromatic, grain, vignette, letterbox, effects }, and global subtitles.",
  },
  {
    name: "Scene",
    props: "Scene(duration, children, opts?)",
    role: "Time-bounded scene block supporting 22 deterministic transitions (cut, fade, wipe-up/left, iris, blinds, zoom-punch/in/out, crash-zoom-blur, morph-blur, whip-left/right/up/down, flash-slam, split-curtain, shutter-slice, diagonal-slash, rgb-glitch-cut, page-flip-3d, card-push) + 11 Pro effects with effectRamp.",
  },
  {
    name: "Camera / Backdrop / MediaBg",
    props: "Camera(motion?, intensity?, opts?) · Backdrop(variant?, opts?) · MediaBg(src, opts?)",
    role: "Scene optics with Camera(follow), rack-focus blur & impact shake (shakeAt, shakeIntensity), 19 Backdrop variants, and full-bleed Ken Burns MediaBg.",
  },
  {
    name: "Overlay / Pin / SafeZone",
    props: "Overlay(children, opts?) · Pin(target, edge, children, opts?) · SafeZone(children, opts?)",
    role: "Non-flow world/screen Overlay layers, deterministic edge-locked Pin callouts anchored to sibling IDs, and 6%-margin SafeZone containers.",
  },
  {
    name: "CenterStack / Split",
    props: "CenterStack(children, opts?) · Split(left, right, opts?)",
    role: "Container-query layouts that auto-reflow side-by-side 16:9 panels into clean 9:16 vertical stacks.",
  },
  {
    name: "BentoGrid / PosterGrid",
    props: "BentoGrid(children, columns?, opts?) · PosterGrid(children, columns?, opts?)",
    role: "Responsive multi-card grids with synchronized card + content entrance and optional poster tilt.",
  },
  {
    name: "CompareSplit / DeviceFrame",
    props: "CompareSplit(left, right, opts?) · DeviceFrame(device, children?, opts?)",
    role: "Animated before/after reveal split (sweepFrom..sweepTo) and CSS 3D phone, browser, terminal, laptop, tablet, or watch bezels.",
  },
  {
    name: "KineticText / RichText / DepthStack",
    props: "KineticText(text, variant?, opts?) · RichText(text, opts?) · DepthStack(lines, opts?)",
    role: "12 typography variants + 18 enter anims, inline **bold**/*italic-serif*/{{highlight}}/~~strike~~/[box] RichText, and 3D perspective DepthStack tunnels.",
  },
  {
    name: "Badge / Icon / LogoRow / Ticker",
    props: "Badge(text, tone?, opts?) · Icon(name, opts?) · LogoRow(items, opts?) · Ticker(items, variant?, opts?)",
    role: "Interactive target badges, crisp Lucide vector Icon shapes/motions, compact LogoRow strips, and dual-track marquee ribbons.",
  },
  {
    name: "CommandPill / PromptBox / SelectionBox",
    props: "CommandPill(command, opts?) · PromptBox(text, opts?) · SelectionBox(children, opts?)",
    role: "Copy->Copied! CLI pills (targetable via :copy), typewriter PromptBox with submitAt, and design-tool SelectionBox corner handles.",
  },
  {
    name: "SketchAnnotate / Callout / GlowOrb",
    props: "SketchAnnotate(shape, children, opts?) · Callout(target, label, opts?) · GlowOrb(color?, placement?, opts?)",
    role: "Fixed-seed Rough.js strokes, animated SVG Callout leader lines anchored to sibling IDs, and radial GlowOrbs.",
  },
  {
    name: "MetricCounter / Chart / CodeBlock",
    props: "MetricCounter(to, label?, opts?) · Chart(type, data, opts?) · CodeBlock(code, language?, opts?)",
    role: "Tabular-num spring counters (<= 0.8s count + hold), inline SVG bar/line/area/donut/ring/spark charts, and aspect-aware code cards.",
  },
  {
    name: "MediaCutout / VideoClip",
    props: "MediaCutout(query?, shape?, opts?) · VideoClip(src, opts?)",
    role: "Polaroid, arch, sticker cutout photography with asset:// resolution, Ken Burns motion, and deterministic trimmed <video> layers.",
  },
  {
    name: "CursorClick / NodeFlow",
    props: "CursorClick(target?, clickAt?, label?, opts?) · NodeFlow(nodes, opts?)",
    role: "Bezier pointer travel onto a named statement ID (or :copy sub-target) and directional pipeline cards with SVG pulse beams & arrowheads.",
  },
  {
    name: "TimelineUI / VectorStage",
    props: "TimelineUI(tracks, title?, opts?) · VectorStage(preset, label?, opts?)",
    role: "Multi-track keyframe timeline UI with moving playhead and SVG/CSS-3D centerpieces (outside-bottom/top labels supported).",
  },
  {
    name: "AudioWave / AudioCue / ChatBubble / SubtitleTrack",
    props: "AudioWave(style?, label?, opts?) · AudioCue(at, sfx, opts?) · ChatBubble(...) · SubtitleTrack(cues, style?, opts?)",
    role: "Deterministic equalizers, standalone AudioCue timeline SFX triggers, prompt-to-reply cards, and synced karaoke/pill captions.",
  },
];

const DOC_SECTIONS = [
  { id: "quick-install", label: "Quick Install", icon: Terminal },
  { id: "connect-agent", label: "Connect Your Agent", icon: Cpu },
  { id: "openui-reference", label: "OpenUI Lang Reference", icon: Layers },
  { id: "render-pipeline", label: "Render & Audio Pipeline", icon: Film },
];

export const DocsView: React.FC<DocsViewProps> = ({
  initialSection,
  onNavigate,
}) => {
  const [activeAgent, setActiveAgent] = useState<AgentTabId>("agy");

  useEffect(() => {
    if (!initialSection) return;
    const el = document.getElementById(initialSection);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [initialSection]);

  const installSnippet = `# Linux / macOS:
curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh

# Windows (PowerShell):
irm https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.ps1 | iex

# Web MCP (Remote Connector URL):
https://kintax-mcp.kintax-mcp.workers.dev/mcp

# Verify environment & connect Monid (optional):
kintax doctor --json
kintax setup monid`;

  const skillLoadSnippet = `# Load SKILL.md v3.4 + compact OpenUI v3.4 prompt into any agent session:
kintax schema --json

# Programmatic streaming parse & compile via @openuidev/lang-core:
import {
  kintaxLibrary,
  createStreamingParser,
  adaptCoreParseResult,
  compileAst,
} from "./packages/lang";

const parser = createStreamingParser(kintaxLibrary.toJSONSchema(), "Video");
const coreResult = parser.set(partialScript, false);
const timeline = compileAst(adaptCoreParseResult(partialScript, coreResult, true));`;

  const openuiExampleSnippet = `root = Video("16:9", "linear-obsidian", [s1, s2], {
  fps: 30,
  title: "v3.4 Agent Workflow",
  postFx: { bloom: 0.22, vignette: 0.25 },
  subtitles: subs
})

subs = SubtitleTrack([
  { text: "Write semantic scenes once.", start: 0.2, end: 2.8, highlight: "semantic" }
], "karaoke", { position: "bottom" })

s1 = Scene(3.4, [
  Camera("push-in", 0.3, { follow: "installPill", followZoom: 1.06, followFrom: 0.9 }),
  Backdrop("dot-grid"),
  CenterStack([heroRich, installPill], { gap: "md" }),
  copyTip,
  copyCursor,
  AudioCue(1.6, "click-confirm")
], { transition: "whip-left", transitionDuration: 0.35, effects: ["laser-sweep"], sfx: "whoosh-tech" })

heroRich = RichText("Direct **zero-hack** *motion*.", { size: "xl", delay: 0.1 })
installPill = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", { delay: 0.2 })
copyTip = Pin("installPill", "top-right", [Badge("Copy & Run", "accent")], { gap: 8, delay: 0.35 })
copyCursor = CursorClick("installPill:copy", 1.6, "Copied!", { style: "pointer" })

s2 = Scene(3.2, [
  Backdrop("perspective-grid"),
  CenterStack([LogoRow(["code", "sparkles", "layers"], { style: "pill" }), pipeFlow], { gap: "md" })
], { transition: "flash-slam", transitionDuration: 0.3 })

pipeFlow = NodeFlow(["OpenUI Lang", "Kintax", "Chromium", "FFmpeg", "MP4"], {
  beamStyle: "pulse"
})`;

  const renderCmdSnippet = `# 1. Preflight & fetch live assets via Monid -> asset://<id>:
kintax doctor --json
kintax assets fetch --provider monid --query "minimalist studio desk" --type image --id hero-desk

# 2. Optional Edge-TTS or ElevenLabs voiceover + words.json timings:
kintax tts --provider edge --text "Build deterministic videos." --out vo.mp3 --words-out words.json

# 3. Validate, lint layout & inspect numeric DOM bboxes in 1 turn:
kintax validate reel.oui --json
kintax lint reel.oui --layout --strict --json
kintax inspect reel.oui --at 1.0,3.2 --json
kintax still reel.oui --at 0.5,3.2 -o preview/

# 4. Fast draft / cached scene render -> final MP4 + EBU R128 loudness check:
kintax render reel.oui --scene s1 --draft --cache .kintax/cache --resume -o draft.mp4
kintax render reel.oui --voiceover vo.mp3 --fit-policy pad-audio -o final.mp4
kintax audio meter final.mp4 --json`;

  const ffmpegSnippet = `# Single-pass FFmpeg pipe driven by window.__KINTAX_SEEK__(i / fps):
ffmpeg -y -f image2pipe -vcodec mjpeg -framerate 30 -i pipe:0 \\
  -stream_loop -1 -i bgm.mp3 -i sfx_0.wav -i sfx_1.wav \\
  -filter_complex "[1:a]atrim=0:10.0,volume=0.35[bgm];[2:a]adelay=0|0[s0];[3:a]adelay=3150|3150[s1];[bgm][s0][s1]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.95[aout]" \\
  -map 0:v -map "[aout]" -c:v libx264 -pix_fmt yuv420p -c:a aac final.mp4`;

  const agentCfg = AGENT_MCP_CONFIGS[activeAgent];

  return (
    <div
      className="min-h-screen w-full text-[#141413] kx-pattern-paper"
      style={{ backgroundColor: "#F7F5F0" }}
    >
      <AnnouncementBanner />
      <SiteNavbar activeRoute="docs" onNavigate={onNavigate} />

      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Editorial Sidebar */}
          <aside className="lg:col-span-3">
            <div className="lg:sticky lg:top-24 rounded-2xl border border-[#141413]/10 bg-white p-4">
              <div className="flex items-center gap-2 px-2 pb-3 border-b border-[#141413]/8 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D97757]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Documentation</span>
              </div>

              <nav aria-label="Documentation sections" className="mt-2 flex flex-col gap-1">
                {DOC_SECTIONS.map((sec) => {
                  const Icon = sec.icon;
                  return (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document
                          .getElementById(sec.id)
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-[#6B6860] transition-colors hover:bg-[#EFECE4] hover:text-[#141413]"
                    >
                      <Icon className="h-4 w-4 text-[#D97757]" aria-hidden="true" />
                      <span>{sec.label}</span>
                    </a>
                  );
                })}
              </nav>

              <div className="mt-4 pt-4 border-t border-[#141413]/8">
                <button
                  type="button"
                  onClick={() => onNavigate("studio")}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#141413] px-3 py-2 text-xs font-semibold text-[#F7F5F0] hover:bg-[#D97757] transition-colors cursor-pointer"
                >
                  <span>Open Studio Playground</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </aside>

          {/* Main Readable Docs Column */}
          <main className="lg:col-span-9 flex flex-col gap-12">
            {/* Header */}
            <div className="border-b border-[#141413]/10 pb-8">
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#D97757]">
                Kintax v3.4.2 Documentation
              </span>
              <h1
                className="mt-2 text-4xl sm:text-5xl tracking-[-0.025em] text-[#141413]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                Direct deterministic video with OpenUI Lang & MCP.
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#6B6860]">
                Install the CLI worker, connect your AI coding agent via MCP,
                and author coordinate-free motion scripts that auto-reflow across
                every aspect ratio.
              </p>
            </div>

            {/* Section 1: Quick Install */}
            <section id="quick-install" className="scroll-mt-24 flex flex-col gap-4">
              <h2
                className="text-3xl tracking-[-0.02em] text-[#141413]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                1. Quick Install
              </h2>
              <p className="text-sm leading-relaxed text-[#6B6860]">
                Install the Kintax CLI and MCP server on Linux, macOS, or Windows,
                optionally connect Monid, and verify your environment:
              </p>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#A8A39A]">shell</span>
                  <CopyButton text={installSnippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{installSnippet}</code>
                </pre>
              </div>
            </section>

            {/* Section 2: Connect Your Agent (MCP Tabs) */}
            <section id="connect-agent" className="scroll-mt-24 flex flex-col gap-4">
              <h2
                className="text-3xl tracking-[-0.02em] text-[#141413]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                2. Connect Your Agent (MCP)
              </h2>
              <p className="text-sm leading-relaxed text-[#6B6860]">
                Select your AI agent below to copy its{" "}
                <code className="font-mono text-xs text-[#141413]">kintax mcp</code>{" "}
                configuration. Pair it with{" "}
                <code className="font-mono text-xs text-[#141413]">SKILL.md</code>{" "}
                so your agent enforces tight 2.2s–4.0s pacing and self-inspects
                an 8-frame contact sheet before final export.
              </p>

              {/* Agent Selector Tabs */}
              <div
                role="tablist"
                aria-label="Agent MCP setups"
                className="flex flex-wrap gap-1.5 rounded-xl border border-[#141413]/10 bg-[#EFECE4] p-1.5"
              >
                {(Object.keys(AGENT_MCP_CONFIGS) as AgentTabId[]).map((id) => {
                  const active = activeAgent === id;
                  const logo = AGENT_LOGOS.find((a) => a.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveAgent(id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[#141413] text-[#F7F5F0]"
                          : "text-[#6B6860] hover:text-[#141413]"
                      }`}
                    >
                      {logo && (
                        <img
                          src={logo.logoSrc}
                          alt=""
                          className="h-3.5 w-3.5 rounded-sm object-contain"
                        />
                      )}
                      {AGENT_MCP_CONFIGS[id].label}
                    </button>
                  );
                })}
              </div>

              {/* Active Agent Snippet */}
              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#D97757]">
                    {agentCfg.filename}
                  </span>
                  <CopyButton text={agentCfg.snippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{agentCfg.snippet}</code>
                </pre>
              </div>

              <div className="rounded-xl border border-[#141413]/10 bg-white p-4 text-sm text-[#6B6860]">
                <strong className="font-semibold text-[#141413]">
                  Loading SKILL.md &amp; Prompt Spec:
                </strong>{" "}
                {agentCfg.note}
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#A8A39A]">
                    SKILL.md + packages/lang/prompt.ts
                  </span>
                  <CopyButton text={skillLoadSnippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{skillLoadSnippet}</code>
                </pre>
              </div>
            </section>

            {/* Section 3: OpenUI Lang Reference */}
            <section id="openui-reference" className="scroll-mt-24 flex flex-col gap-4">
              <h2
                className="text-3xl tracking-[-0.02em] text-[#141413]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                3. OpenUI Lang v3.4 Reference
              </h2>
              <p className="text-sm leading-relaxed text-[#6B6860]">
                OpenUI Lang v3.4 uses official{" "}
                <code className="font-mono text-xs text-[#141413]">
                  @openuidev/lang-core
                </code>{" "}
                positional signatures (<code className="font-mono text-xs text-[#141413]">Component(pos1, pos2, {"{ ...opts }"})</code>)
                with <strong className="text-[#141413]">zero pixel coordinates on flow layouts</strong>.
                All 41 components, 14 themes, 22 transitions, 18 enter animations, and 11 Pro scene effects
                resolve via CSS Container Queries (<code className="font-mono text-xs text-[#141413]">cqw</code> /{" "}
                <code className="font-mono text-xs text-[#141413]">cqmin</code>) so
                one script works across{" "}
                <code className="font-mono text-xs text-[#141413]">16:9</code>,{" "}
                <code className="font-mono text-xs text-[#141413]">9:16</code>,
                and{" "}
                <code className="font-mono text-xs text-[#141413]">1:1</code>.
              </p>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#D97757]">
                    workflow.oui · v3.4 positional syntax
                  </span>
                  <CopyButton text={openuiExampleSnippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{openuiExampleSnippet}</code>
                </pre>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/10 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#141413]/10 bg-[#EFECE4]/70 font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6860]">
                        <th className="px-4 py-3">Component</th>
                        <th className="px-4 py-3">Positional Signature</th>
                        <th className="px-4 py-3">Behavior</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141413]/8">
                      {COMPONENT_REF.map((row) => (
                        <tr key={row.name} className="align-top">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#D97757] whitespace-nowrap">
                            {row.name}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#141413]/85">
                            {row.props}
                          </td>
                          <td className="px-4 py-3 text-xs leading-relaxed text-[#6B6860]">
                            {row.role}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Section 4: Zero-Disk Render & Audio Pipeline */}
            <section id="render-pipeline" className="scroll-mt-24 flex flex-col gap-4">
              <h2
                className="text-3xl tracking-[-0.02em] text-[#141413]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                4. Zero-Disk Render &amp; Audio Pipeline
              </h2>
              <p className="text-sm leading-relaxed text-[#6B6860]">
                In <code className="font-mono text-xs text-[#141413]">?headless=1</code>{" "}
                mode, a single Chromium worker calls{" "}
                <code className="font-mono text-xs text-[#141413]">
                  window.__KINTAX_LOAD__
                </code>{" "}
                , verifies layout &amp; typography invariants with{" "}
                <code className="font-mono text-xs text-[#141413]">
                  window.__KINTAX_AUDIT__()
                </code>
                , and steps frame-by-frame with{" "}
                <code className="font-mono text-xs text-[#141413]">
                  window.__KINTAX_SEEK__(i / fps)
                </code>{" "}
                — awaiting font readiness, image decoding, and{" "}
                <code className="font-mono text-xs text-[#141413]">&lt;video&gt;</code>{" "}
                seeked events before streaming CDP screenshots directly to FFmpeg
                stdin.
              </p>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#A8A39A]">
                    CLI workflow
                  </span>
                  <CopyButton text={renderCmdSnippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{renderCmdSnippet}</code>
                </pre>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#141413]/10 bg-white p-5">
                  <h3 className="text-sm font-bold text-[#141413]">
                    Built-in TTS &amp; Subtitle Sync
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B6860]">
                    <code className="font-mono text-[#D97757]">kintax tts</code>{" "}
                    (Edge-TTS or ElevenLabs) synthesizes narration audio and emits exact word-level
                    timestamps (<code className="font-mono text-[#141413]">words.json</code>) mapped into{" "}
                    <code className="font-mono text-[#141413]">
                      SubtitleTrack([...], &quot;karaoke&quot;, {"{ position: \"bottom\" }"})
                    </code>
                    .
                  </p>
                </div>

                <div className="rounded-2xl border border-[#141413]/10 bg-white p-5">
                  <h3 className="text-sm font-bold text-[#141413]">
                    AudioCue Mixing &amp; EBU R128 Metering
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B6860]">
                    Cues from{" "}
                    <code className="font-mono text-[#141413]">
                      AudioCue(at, sfx)
                    </code>{" "}
                    and <code className="font-mono text-[#141413]">asset://</code> locks mix via FFmpeg{" "}
                    <code className="font-mono text-[#D97757]">
                      adelay + sidechaincompress + loudnorm
                    </code>{" "}
                    and verify via <code className="font-mono text-[#141413]">kintax audio meter --json</code>.
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#A8A39A]">
                    FFmpeg zero-disk single-pass mux
                  </span>
                  <CopyButton text={ffmpegSnippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{ffmpegSnippet}</code>
                </pre>
              </div>
            </section>
          </main>
        </div>
      </div>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
};
