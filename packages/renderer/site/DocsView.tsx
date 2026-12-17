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
    props: "aspect, theme, fps, title, bgm, bgmVolume, postFx, subtitles, scenes",
    role: "Root timeline container declaring aspect ratio, 7 curated themes, audio bed, PostFX (bloom, chromatic, grain, vignette, letterbox), and Scene list.",
  },
  {
    name: "Scene",
    props: "duration, transition, transitionDuration, padding, flashColor, sfx, children",
    role: "Time-bounded scene block (min 0.35s) supporting 14 deterministic transitions (whip-left/right/up, flash-slam, split-curtain, shutter-slice, iris, zoom-punch, morph-blur, etc.).",
  },
  {
    name: "Camera",
    props: "motion, intensity, rackBlurFrom, rackBlurTo, shakeAt, shakeIntensity, shakeDuration",
    role: "Virtual cinema camera (push-in, whip-zoom, ken-burns, handheld, etc.), focus rack blur, and deterministic impact micro-shake.",
  },
  {
    name: "Backdrop",
    props: "variant, vignette",
    role: "13 deterministic canvas layers including paper-grain, swiss-grid, perspective-grid, bokeh-particles, spotlight-sweep, and flash-strobe.",
  },
  {
    name: "VideoClip",
    props: "src, trimStart, fit, muted, blur, dim, rounded",
    role: "Deterministic raw footage layer (currentTime = trimStart + localT) for hooks, overlays, and captions.",
  },
  {
    name: "KineticText",
    props: "text, variant, align, highlight, highlightStyle, stagger, viewfinder, bloom",
    role: "Word/char staggered typography (hero, poster-slam, outline-stroke) with 14 enters (stretch-x, slam-blur, flip-3d, glitch-cut, mask-rise, scramble).",
  },
  {
    name: "SketchAnnotate",
    props: "shape, label, color, strokeWidth, roughness, children",
    role: "Fixed-seed Rough.js hand-drawn underlines, circles, boxes, arrows, and squiggles synced to t.",
  },
  {
    name: "CenterStack / Split",
    props: "gap, align, ratio, direction, reverseOnPortrait, left, right",
    role: "Container-query layouts that auto-reflow side-by-side 16:9 panels into clean 9:16 stacks.",
  },
  {
    name: "BentoGrid / PosterGrid",
    props: "columns, gap, tilt, stagger, children",
    role: "Responsive multi-card grids with staggered spring entrances and editorial framing.",
  },
  {
    name: "CompareSplit",
    props: "leftLabel, rightLabel, sweepFrom, sweepTo, left, right",
    role: "Sweeping before/after comparison card with animated clipPath reveal, handle bar, and labels.",
  },
  {
    name: "CursorClick",
    props: "from, to, clickAt, label, style",
    role: "Curved quadratic Bezier pointer (pointer, crosshair, dot), click dip, dual concentric ripples, and tooltip badge.",
  },
  {
    name: "NodeFlow",
    props: "nodes, direction, beamStyle, activeIndex",
    role: "2–5 framed pipeline nodes (16:9 horizontal / auto-vertical on 9:16) with SVG strokeDashoffset connectors and pulse dots.",
  },
  {
    name: "TimelineUI",
    props: "tracks, playheadSpeed, title",
    role: "Keyframe track timeline editor UI with timecode ruler, staggered layer bars, diamond keyframes, and deterministic playhead.",
  },
  {
    name: "VectorStage",
    props: "preset, speed, label",
    role: "6 zero-WebGL vector/CSS 3D geometry presets (starburst, radar, bezier-editor, wireframe-cube, orbit-rings, wave-ribbon).",
  },
  {
    name: "AudioWave",
    props: "style, bars, intensity, label",
    role: "Deterministic multi-frequency harmonic waveform visualizer (bars, oscilloscope, radial).",
  },
  {
    name: "ChatBubble",
    props: "prompt, reply, sender, typing, bubbleTheme",
    role: "Typewriter prompt reveal, 3-dot thinking indicator, and spring-up assistant reply (dark or light card theme).",
  },
  {
    name: "MediaCutout",
    props: "query, src, alt, shape, frame, tilt, float, kenBurns, caption",
    role: "Unsplash/cutout photo slots supporting polaroid, cutout drop-shadow, arch, and Ken Burns motion.",
  },
  {
    name: "Chart / MetricCounter",
    props: "type, title, data / from, to, prefix, suffix, decimals, delta",
    role: "Pure inline SVG bar, cubic-Bezier area/line, and ring charts plus tabular-num spring counters.",
  },
  {
    name: "DeviceFrame / CodeBlock",
    props: "device, title, url, scrollSpeed / code, language, highlightLines, typing",
    role: "CSS 3D phone/browser/terminal mockups with typed, syntax-highlighted code overlays.",
  },
  {
    name: "SubtitleTrack",
    props: "style, position, cues=[{ text, start, end, highlight }]",
    role: "Word-timed karaoke, editorial, minimal, and pill captions in a non-colliding safe zone.",
  },
  {
    name: "Ticker / Badge / GlowOrb",
    props: "items, speed, direction / tone, pulse / color, size, placement",
    role: "Seamless dual-track marquees, pulsing status badges, and ambient atmospheric radial glows.",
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
  const [installPlatform, setInstallPlatform] = useState<"unix" | "windows">("unix");

  useEffect(() => {
    if (!initialSection) return;
    const el = document.getElementById(initialSection);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [initialSection]);

  const unixInstallSnippet = `curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh
kintax --version`;

  const windowsInstallSnippet = `irm https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.ps1 | iex
kintax --version`;

  const activeInstallSnippet =
    installPlatform === "unix" ? unixInstallSnippet : windowsInstallSnippet;

  const skillLoadSnippet = `# Load SKILL.md + compact OpenUI prompt into any agent session:
kintax schema --sfx-summary

# Or import programmatically in TypeScript:
import { getOpenUISystemPrompt, compileOpenUI } from "./packages/lang";
const prompt = getOpenUISystemPrompt("whoosh-soft, pop-crisp, marker-draw, sub-drop");`;

  const renderCmdSnippet = `# 1. Visually inspect an 8-frame 4x2 contact sheet first:
kintax inspect reel.oui -o qa-sheet.jpg --aspect 9:16

# 2. Stream zero-disk CDP frames directly into FFmpeg MP4 + mixed audio:
kintax render reel.oui -o final.mp4 --manifest audio-manifest.json`;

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
                Kintax v2.5 Documentation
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
                Install the Kintax CLI and MCP server on macOS, Linux, or Windows,
                then confirm your installation:
              </p>

              <div
                role="tablist"
                aria-label="Install platform"
                className="inline-flex w-fit flex-wrap gap-1.5 rounded-xl border border-[#141413]/10 bg-[#EFECE4] p-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={installPlatform === "unix"}
                  onClick={() => setInstallPlatform("unix")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    installPlatform === "unix"
                      ? "bg-[#141413] text-[#F7F5F0]"
                      : "text-[#6B6860] hover:text-[#141413]"
                  }`}
                >
                  Linux / macOS / Git Bash
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={installPlatform === "windows"}
                  onClick={() => setInstallPlatform("windows")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    installPlatform === "windows"
                      ? "bg-[#141413] text-[#F7F5F0]"
                      : "text-[#6B6860] hover:text-[#141413]"
                  }`}
                >
                  Windows (PowerShell)
                </button>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/15 bg-[#141413] text-[#F7F5F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-[#A8A39A]">
                    {installPlatform === "unix" ? "shell" : "powershell"}
                  </span>
                  <CopyButton text={activeInstallSnippet} tone="dark" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed">
                  <code>{activeInstallSnippet}</code>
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
                so your agent selects Profile A (Editorial/Keynote, 2.2s–4.0s) or
                Profile B (Hyper-Kinetic, 0.5s–1.8s) and self-inspects an
                8-frame contact sheet before final export.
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
                      className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[#141413] text-[#F7F5F0]"
                          : "text-[#6B6860] hover:text-[#141413]"
                      }`}
                    >
                      {logo && (
                        <img
                          src={logo.logoSrc}
                          alt=""
                          aria-hidden="true"
                          className="w-4 h-4 object-contain rounded-[3px] shrink-0"
                        />
                      )}
                      <span>{AGENT_MCP_CONFIGS[id].label}</span>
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
                3. OpenUI Lang v2.5 Reference (27 Components)
              </h2>
              <p className="text-sm leading-relaxed text-[#6B6860]">
                OpenUI Lang v2.5 is a declarative, streaming-safe scene graph with{" "}
                <strong className="text-[#141413]">zero pixel coordinates</strong>.
                All sizing and alignment resolve via CSS Container Queries (
                <code className="font-mono text-xs text-[#141413]">cqw</code> /{" "}
                <code className="font-mono text-xs text-[#141413]">cqh</code>) so
                a single script works across{" "}
                <code className="font-mono text-xs text-[#141413]">16:9</code>,{" "}
                <code className="font-mono text-xs text-[#141413]">9:16</code>,
                and{" "}
                <code className="font-mono text-xs text-[#141413]">1:1</code>.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#141413]/10 bg-white p-3.5">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D97757]">
                    7 Curated Themes
                  </div>
                  <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#6B6860]">
                    editorial-light · apple-keynote · midnight-saas · katana-crimson · nothing-mono · poster-pop · cyber-terminal
                  </p>
                </div>
                <div className="rounded-xl border border-[#141413]/10 bg-white p-3.5">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D97757]">
                    14 Transitions
                  </div>
                  <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#6B6860]">
                    cut · fade · wipe-up · wipe-left · iris · blinds · zoom-punch · morph-blur · whip-left/right/up · flash-slam · split-curtain · shutter-slice
                  </p>
                </div>
                <div className="rounded-xl border border-[#141413]/10 bg-white p-3.5">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D97757]">
                    PostFX &amp; Camera Shake
                  </div>
                  <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#6B6860]">
                    Video(postFx=&#123;bloom, chromatic, grain, vignette, letterbox&#125;) + Camera(whip-zoom, shakeAt, shakeIntensity)
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#141413]/10 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#141413]/10 bg-[#EFECE4]/70 font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6860]">
                        <th className="px-4 py-3">Component</th>
                        <th className="px-4 py-3">Key Props</th>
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
                and steps frame-by-frame with{" "}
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
                    Edge-TTS / Whisper Word Sync
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B6860]">
                    <code className="font-mono text-[#D97757]">kintax_voiceover</code>{" "}
                    synthesizes narration audio and emits exact word-level
                    timestamps mapped directly into{" "}
                    <code className="font-mono text-[#141413]">
                      SubtitleTrack(style=&quot;karaoke&quot;, cues=[...])
                    </code>
                    .
                  </p>
                </div>

                <div className="rounded-2xl border border-[#141413]/10 bg-white p-5">
                  <h3 className="text-sm font-bold text-[#141413]">
                    External SFX &amp; BGM Manifest
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B6860]">
                    Cues from{" "}
                    <code className="font-mono text-[#141413]">
                      __KINTAX_META__().audioCues
                    </code>{" "}
                    resolve against your JSON audio manifest and mix via FFmpeg{" "}
                    <code className="font-mono text-[#D97757]">
                      adelay + amix
                    </code>{" "}
                    underneath ducked BGM in one pass.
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
