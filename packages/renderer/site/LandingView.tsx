import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  CheckCircle2,
  Clapperboard,
  Code2,
  Cpu,
  Film,
  Globe,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Terminal,
} from "lucide-react";
import {
  adaptCoreParseResult,
  compileAst,
  compileOpenUI,
  createStreamingParser,
  kintaxLibrary,
} from "../../lang";
import type { AspectRatio, CompiledTimeline } from "../../lang/types";
import { buildSketchPaths } from "../components/SketchAnnotate";
import { ScaledStageFrame } from "../components/ScaledStageFrame";
import { PRESET_ASSET_MAP, PRESETS } from "../presets";
import { AgentLogoStrip, CopyButton } from "./AgentLogos";
import { AnnouncementBanner } from "./AnnouncementBanner";
import { SiteFooter } from "./SiteFooter";
import { SiteNavbar, type SiteRoute } from "./SiteNavbar";

export interface LandingViewProps {
  onNavigate: (
    route: SiteRoute,
    options?: { hash?: string; presetId?: string; docsSection?: string }
  ) => void;
}

const INSTALL_CMD_UNIX =
  "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh";
const INSTALL_CMD_WIN =
  "irm https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.ps1 | iex";
const INSTALL_URL_WEB_MCP = "https://kintax-mcp.kintax-mcp.workers.dev/mcp";

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Agent writes OpenUI Lang",
    description:
      "Semantic scenes and components with zero (x,y) coordinate math—cutting LLM output by ~70% fewer tokens than raw React/JSX.",
    icon: Code2,
    tag: "prompt.ts · ~600 tokens",
  },
  {
    step: "02",
    title: "Deterministic Stage & Visual QA",
    description:
      "Pure f(t) React + CSS Container Queries + Inline SVG + Rough.js render identically every frame, checked via 8-frame Contact Sheets.",
    icon: Grid2x2,
    tag: "cqw/cqh auto-reflow",
  },
  {
    step: "03",
    title: "Zero-Disk CDP → FFmpeg Pipe",
    description:
      "A single warm headless Chromium tab streams frames straight into FFmpeg stdin with mixed SFX, ducked BGM & synced voiceover—0 KB temp files.",
    icon: Film,
    tag: "image2pipe · H.264 MP4",
  },
];

const MCP_TOOLS = [
  {
    name: "kintax_schema",
    description:
      "Ultra-compact OpenUI Lang grammar & component cheat-sheet tuned for single-shot AI generation.",
    icon: BookOpen,
  },
  {
    name: "kintax_validate",
    description:
      "Instant AST syntax, timing overlap & coordinate-free layout check with line-level diagnostics.",
    icon: CheckCircle2,
  },
  {
    name: "kintax_inspect_layout",
    description:
      "Returns numeric __KINTAX_INSPECT__() DOM bounding boxes & safe-area flags at exact timestamps so agents fix overlaps in 1 turn.",
    icon: Grid2x2,
  },
  {
    name: "kintax_render",
    description:
      "Zero-disk 1080p MP4 export (16:9, 9:16, 1:1) with --scene, --draft, --cache/--resume, and FFmpeg sidechain audio muxing.",
    icon: Clapperboard,
  },
  {
    name: "kintax_assets",
    description:
      "Searches 300+ built-in SFX/BGM tracks and fetches live logos, photos & audio via Monid into asset:// locks.",
    icon: ImageIcon,
  },
  {
    name: "kintax_tts",
    description:
      "Generates Edge-TTS or ElevenLabs narration + exact word-level words.json & SubtitleTrack cues with EBU R128 metering.",
    icon: AudioLines,
  },
];

const V30_HIGHLIGHTS = [
  {
    tag: "Layout",
    title: "Non-Flow Overlay & Pin",
    detail:
      "World & screen Overlay layers, edge-locked Pin callouts, SafeZone reserves, and Camera(follow) target tracking.",
  },
  {
    tag: "Assets",
    title: "asset:// + Monid 4,500+ Tools",
    detail:
      "Fetch live logos, cutouts, screenshots & audio into .kintax/assets.lock.json via Monid—zero base64 hacks.",
  },
  {
    tag: "Visual QA",
    title: "Numeric JSON BBox Inspector",
    detail:
      "kintax inspect --at --json and lint --layout --strict detect overlap, text clipping & bounds numerically.",
  },
  {
    tag: "Audio",
    title: "Built-in TTS & AudioCue",
    detail:
      "Edge-TTS & ElevenLabs word timings, AudioCue timeline SFX, FFmpeg sidechain ducking & -14 LUFS metering.",
  },
  {
    tag: "Speed",
    title: "Partial Scene Cache",
    detail:
      "Render --scene, --range, or --draft chunks and reuse unchanged scenes deterministically via --cache --resume.",
  },
  {
    tag: "Engine",
    title: "41 Components & 14 Themes",
    detail:
      "RichText, CommandPill, PromptBox, SelectionBox, CursorDrag, surface: glass, exitAt, idle, 22 transitions & 11 Pro effects.",
  },
];

export const LandingView: React.FC<LandingViewProps> = ({ onNavigate }) => {
  // Interactive Hero Showcase uses Preset 1 ("Editorial Cutout") playing deterministically
  const heroPreset = PRESETS[0];
  const baseHeroTimeline = useMemo(
    () => compileOpenUI(heroPreset.source),
    [heroPreset.source]
  );

  const [streamTimeline, setStreamTimeline] = useState<CompiledTimeline | null>(
    null
  );
  const [isReplayingStream, setIsReplayingStream] = useState(false);
  const [streamProgress, setStreamProgress] = useState(100);

  const heroTimeline = streamTimeline ?? baseHeroTimeline;
  const heroDuration = Math.max(0.1, heroTimeline.duration);

  const [installOS, setInstallOS] = useState<"unix" | "windows" | "mcp">("unix");
  const activeInstallCmd =
    installOS === "windows"
      ? INSTALL_CMD_WIN
      : installOS === "mcp"
        ? INSTALL_URL_WEB_MCP
        : INSTALL_CMD_UNIX;

  const [heroAspect, setHeroAspect] = useState<AspectRatio>("16:9");
  const [heroPlaying, setHeroPlaying] = useState(true);
  const [heroT, setHeroT] = useState(1.1);

  // Rough.js deterministic hand-drawn underline for hero focal word "direct."
  const heroUnderline = useMemo(
    () => buildSketchPaths("underline", "hero-direct-underline", 4, 1.3, "#D97757"),
    []
  );

  useEffect(() => {
    if (!heroPlaying) return;
    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastNow) / 1000);
      lastNow = now;
      setHeroT((prev) => {
        const next = prev + dt;
        return next >= heroDuration ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [heroPlaying, heroDuration]);

  useEffect(() => {
    if (!isReplayingStream) return;

    const savedScript = heroPreset.source;
    const schema = kintaxLibrary.toJSONSchema();
    const parser = createStreamingParser(schema, "Video");
    const totalLen = savedScript.length;
    const chunkSize = Math.max(64, Math.ceil(totalLen / 18));
    let cursor = chunkSize;

    const feedChunk = (len: number) => {
      const complete = len >= totalLen;
      const partial = savedScript.slice(0, Math.min(len, totalLen));
      const coreResult = parser.set(partial, complete);
      const program = adaptCoreParseResult(partial, coreResult, !complete);
      const compiled = compileAst(program);
      setStreamTimeline(compiled);
      setStreamProgress(Math.round((Math.min(len, totalLen) / totalLen) * 100));
      if (complete) {
        setIsReplayingStream(false);
      }
    };

    setHeroT(0);
    setHeroPlaying(true);
    feedChunk(cursor);

    const timer = window.setInterval(() => {
      cursor += chunkSize;
      feedChunk(cursor);
      if (cursor >= totalLen) {
        window.clearInterval(timer);
      }
    }, 110);

    return () => window.clearInterval(timer);
  }, [isReplayingStream, heroPreset.source]);

  const handleReplayStream = () => {
    setStreamProgress(0);
    setStreamTimeline(null);
    setIsReplayingStream(false);
    requestAnimationFrame(() => {
      setIsReplayingStream(true);
    });
  };

  const presetThumbnails = useMemo(
    () =>
      PRESETS.map((preset) => ({
        preset,
        timeline: compileOpenUI(preset.source),
      })),
    []
  );

  return (
    <div
      className="min-h-screen w-full text-[#141413] kx-pattern-paper"
      style={{ backgroundColor: "#F7F5F0" }}
    >
      <AnnouncementBanner />
      <SiteNavbar activeRoute="landing" onNavigate={onNavigate} />

      <main>
        {/* ================================================================
         * EDITORIAL HERO SECTION
         * ============================================================== */}
        <section className="mx-auto max-w-6xl px-5 pt-12 pb-16 sm:px-8 sm:pt-16 sm:pb-20">
          <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
            {/* Top Pill Badge */}
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#141413]/12 bg-[#EFECE4] px-3 sm:px-3.5 py-1.5 font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.06em] sm:tracking-[0.08em] whitespace-nowrap text-[#141413]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97757]" aria-hidden="true" />
              <span>OFFICIAL @openuidev/lang-core • v3.4 • MONID-POWERED</span>
            </div>

            {/* Editorial Headline + Inline Kintax Mascot Pill + Terracotta Rough.js Underline */}
            <h1
              className="mt-7 max-w-4xl pt-3 sm:pt-4 text-[42px] sm:text-[62px] lg:text-[74px] leading-[1.14] tracking-[-0.03em] text-[#141413]"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              Direct with{" "}
              <span className="relative inline-flex items-center align-middle mx-1 sm:mx-2 -translate-y-[0.06em] rounded-[16px] sm:rounded-[20px] border border-[#141413]/10 bg-white pl-[58px] sm:pl-[78px] lg:pl-[90px] pr-3.5 sm:pr-5 lg:pr-6 py-1 sm:py-1.5 lg:py-2 shadow-[0_10px_28px_rgba(20,20,19,0.07)]">
                <img
                  src="/favicon.svg"
                  alt="Kintax mascot"
                  className="pointer-events-none absolute left-1.5 sm:left-2 lg:left-2.5 -top-3.5 sm:-top-5 lg:-top-6 h-[52px] w-[52px] sm:h-[72px] sm:w-[72px] lg:h-[82px] lg:w-[82px] object-contain drop-shadow-[0_6px_14px_rgba(20,20,19,0.12)]"
                />
                <span
                  className="not-italic font-bold tracking-[-0.035em] text-[#141413] text-[0.68em] sm:text-[0.7em] leading-none"
                  style={{ fontFamily: '"Space Grotesk", "Plus Jakarta Sans", sans-serif' }}
                >
                  Kintax
                </span>
              </span>{" "}
              in
              <br />
              one{" "}
              <span className="relative inline-block italic text-[#141413]">
                <span className="relative z-10">script.</span>
                <svg
                  viewBox={heroUnderline.viewBox}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 left-[-4%] w-[108%] h-[34%] overflow-visible z-0"
                >
                  {heroUnderline.paths.map((p, idx) => (
                    <path
                      key={idx}
                      d={p.d}
                      fill="none"
                      stroke={p.stroke}
                      strokeWidth={p.strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                </svg>
              </span>
            </h1>

            {/* 1-Line Subheadline */}
            <p className="mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-[#6B6860]">
              Write positional OpenUI Lang scripts. Replay chunks in the browser
              or render zero-disk 1080p MP4s via MCP.
            </p>

            {/* Agent Logo Strip */}
            <div className="mt-7">
              <AgentLogoStrip />
            </div>

            {/* OS Switcher + Dark Ink Copyable Install Pill */}
            <div className="mt-8 flex w-full flex-col items-center gap-2.5">
              <div
                role="tablist"
                aria-label="Installer operating system"
                className="inline-flex items-center gap-1 rounded-xl border border-[#141413]/12 bg-[#EFECE4] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={installOS === "unix"}
                  onClick={() => setInstallOS("unix")}
                  className={`rounded-lg px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    installOS === "unix"
                      ? "bg-[#141413] text-[#F7F5F0]"
                      : "text-[#6B6860] hover:text-[#141413]"
                  }`}
                >
                  Linux / macOS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={installOS === "windows"}
                  onClick={() => setInstallOS("windows")}
                  className={`rounded-lg px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    installOS === "windows"
                      ? "bg-[#141413] text-[#F7F5F0]"
                      : "text-[#6B6860] hover:text-[#141413]"
                  }`}
                >
                  Windows (PowerShell)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={installOS === "mcp"}
                  onClick={() => setInstallOS("mcp")}
                  className={`rounded-lg px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    installOS === "mcp"
                      ? "bg-[#141413] text-[#F7F5F0]"
                      : "text-[#6B6860] hover:text-[#141413]"
                  }`}
                >
                  Web MCP
                </button>
              </div>

              <div className="w-fit max-w-full">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#141413]/15 bg-[#141413] px-4 py-2.5 text-[#F7F5F0] shadow-sm">
                  <div className="flex min-w-0 items-center gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {installOS === "mcp" ? (
                      <Globe
                        className="h-4 w-4 shrink-0 text-[#D97757]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Terminal
                        className="h-4 w-4 shrink-0 text-[#D97757]"
                        aria-hidden="true"
                      />
                    )}
                    <code className="font-mono text-xs sm:text-[12.5px] whitespace-nowrap text-[#F7F5F0]/95">
                      {activeInstallCmd}
                    </code>
                  </div>
                  <CopyButton text={activeInstallCmd} tone="dark" />
                </div>
              </div>
            </div>

            {/* Two Primary CTAs */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate("studio")}
                className="inline-flex items-center gap-2 rounded-xl bg-[#141413] px-5 py-3 text-sm font-semibold text-[#F7F5F0] transition-colors hover:bg-[#D97757] hover:text-white cursor-pointer"
              >
                <span>Launch Studio Preview</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("docs")}
                className="inline-flex items-center gap-2 rounded-xl border border-[#141413]/15 bg-white px-5 py-3 text-sm font-semibold text-[#141413] transition-colors hover:bg-[#EFECE4] cursor-pointer"
              >
                <BookOpen className="h-4 w-4 text-[#6B6860]" aria-hidden="true" />
                <span>Read Docs</span>
              </button>
            </div>
          </div>

          {/* ==============================================================
           * INTERACTIVE HERO SHOWCASE (Deterministic Stage + Stream Replay)
           * ============================================================ */}
          <div className="mt-12 mx-auto max-w-4xl">
            <div className="overflow-hidden rounded-2xl border border-[#141413]/12 bg-white shadow-[0_24px_60px_rgba(20,20,19,0.09)]">
              {/* Showcase Window Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141413]/10 bg-[#EFECE4]/70 px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-[#141413]">
                    editorial-cutout.oui
                  </span>
                  <span className="text-xs text-[#6B6860]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-xs text-[#6B6860] tabular-nums">
                    t = {heroT.toFixed(2)}s / {heroDuration.toFixed(2)}s
                  </span>
                  {isReplayingStream && (
                    <span className="font-mono text-[11px] font-semibold text-[#D97757] tabular-nums">
                      Replaying {streamProgress}%
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReplayStream}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#141413]/15 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#141413] transition-colors hover:border-[#D97757] hover:text-[#D97757] cursor-pointer"
                  >
                    <RotateCcw
                      className={`h-3 w-3 ${isReplayingStream ? "animate-spin text-[#D97757]" : ""}`}
                      aria-hidden="true"
                    />
                    <span>Replay stream</span>
                  </button>

                  {/* Aspect Reflow Toggle Pills */}
                  <div
                    role="group"
                    aria-label="Hero stage aspect ratio"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#141413]/10 bg-white p-0.5"
                  >
                    {(["16:9", "9:16"] as AspectRatio[]).map((ratio) => {
                      const active = heroAspect === ratio;
                      return (
                        <button
                          key={ratio}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setHeroAspect(ratio)}
                          className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                            active
                              ? "bg-[#141413] text-[#F7F5F0]"
                              : "text-[#6B6860] hover:text-[#141413]"
                          }`}
                        >
                          {ratio}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-label={heroPlaying ? "Pause showcase" : "Play showcase"}
                    onClick={() => setHeroPlaying((p) => !p)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#141413]/12 bg-white text-[#141413] hover:bg-[#EFECE4] cursor-pointer"
                  >
                    {heroPlaying ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate("studio", { presetId: heroPreset.id })
                    }
                    className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#141413]/12 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#141413] hover:border-[#D97757] hover:text-[#D97757] cursor-pointer"
                  >
                    <span>Edit in Studio</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Hero Stage Viewport */}
              <div className="flex items-center justify-center bg-[#EFECE4]/55 p-4 sm:p-7">
                <div
                  className="overflow-hidden rounded-xl border border-[#141413]/10 shadow-md"
                  style={{
                    width: heroAspect === "9:16" ? "min(270px, 68vw)" : "100%",
                    aspectRatio: heroAspect === "9:16" ? "9 / 16" : "16 / 9",
                    maxHeight: "480px",
                  }}
                >
                  <ScaledStageFrame
                    timeline={heroTimeline}
                    t={heroT}
                    aspect={heroAspect}
                    assets={PRESET_ASSET_MAP}
                    registerCdpBridge={false}
                  />
                </div>
              </div>
            </div>

            {/* v3.0 Highlights Grid */}
            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {V30_HIGHLIGHTS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#141413]/10 bg-white/90 px-4 py-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#D97757]">
                      {item.tag}
                    </span>
                    <span className="font-mono text-[10px] text-[#6B6860]">
                      v3.4
                    </span>
                  </div>
                  <h2 className="mt-1 text-sm font-bold tracking-tight text-[#141413]">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B6860]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
         * HOW IT WORKS (3-STEP ARCHITECTURE FLOW)
         * ============================================================== */}
        <section
          id="overview"
          className="border-t border-[#141413]/10 bg-[#EFECE4]/55 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#D97757]">
                  Architecture
                </span>
                <h2
                  className="mt-1.5 text-3xl sm:text-4xl tracking-[-0.02em] text-[#141413]"
                  style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
                >
                  From prompt to 1080p MP4 in three deterministic stages.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-[#6B6860]">
                Zero CSS keyframes, zero browser-frame drift, and zero
                intermediate PNG files on disk.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.step}
                    className="flex flex-col justify-between rounded-2xl border border-[#141413]/10 bg-white p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold tracking-[0.1em] text-[#D97757]">
                          STEP {item.step}
                        </span>
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFECE4] text-[#141413]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                      </div>
                      <h3 className="mt-4 text-lg font-bold tracking-tight text-[#141413]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#6B6860]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#141413]/8 font-mono text-[11px] font-medium text-[#6B6860]">
                      {item.tag}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ================================================================
         * MCP TOOLSET SHOWCASE GRID
         * ============================================================== */}
        <section
          id="mcp-tools"
          className="border-t border-[#141413]/10 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#D97757]">
                  kintax mcp
                </span>
                <h2
                  className="mt-1.5 text-3xl sm:text-4xl tracking-[-0.02em] text-[#141413]"
                  style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
                >
                  Six tools your agent calls like a creative director.
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate("docs", { docsSection: "connect-agent" })
                }
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#141413] hover:text-[#D97757] cursor-pointer"
              >
                <span>View MCP Configs</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MCP_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <div
                    key={tool.name}
                    className="rounded-2xl border border-[#141413]/10 bg-white p-5 transition-colors hover:border-[#D97757]/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#141413]/10 bg-[#F7F5F0] text-[#D97757]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <code className="font-mono text-sm font-semibold text-[#141413]">
                        {tool.name}
                      </code>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-[#6B6860]">
                      {tool.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ================================================================
         * 6 PRESETS PREVIEW CARDS (3x2 GRID)
         * ============================================================== */}
        <section
          id="presets"
          className="border-t border-[#141413]/10 bg-[#EFECE4]/55 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#D97757]">
                  Showcase Presets
                </span>
                <h2
                  className="mt-1.5 text-3xl sm:text-4xl tracking-[-0.02em] text-[#141413]"
                  style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
                >
                  Fourteen curated themes. Twelve showcase presets.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-[#6B6860]">
                Each card renders an engine frame at{" "}
                <code className="font-mono text-xs text-[#141413]">t=1.2s</code>
                . Click any preset to edit it in Kintax Studio.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {presetThumbnails.map(({ preset, timeline }) => {
                const badgeText =
                  preset.id === "v347-director-cut"
                    ? "NEW IN v3.4.7"
                    : preset.id === "v346-kinetic-editor"
                      ? "NEW IN v3.4.6"
                      : preset.id === "v344-neon-spatial"
                        ? "NEW IN v3.4.4"
                        : preset.id === "v342-director-cut"
                          ? "NEW IN v3.4.2"
                          : preset.id === "v34-motion-reel"
                            ? "NEW IN v3.4"
                            : null;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onNavigate("studio", { presetId: preset.id })}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#141413]/10 bg-white text-left transition-all hover:-translate-y-0.5 hover:border-[#D97757]/60 hover:shadow-[0_18px_40px_rgba(20,20,19,0.08)] cursor-pointer"
                  >
                    {/* Uniform 16:10 Preview Well */}
                    <div className="relative flex aspect-[16/10] w-full items-center justify-center bg-[#EFECE4] p-4 border-b border-[#141413]/8">
                      {badgeText && (
                        <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center rounded-full border border-[#D97757]/40 bg-[#141413] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-[#10FF88] shadow-xs">
                          {badgeText}
                        </span>
                      )}
                      <div
                        className="overflow-hidden rounded-lg border border-[#141413]/12 shadow-sm"
                        style={{
                          width:
                            preset.defaultAspect === "9:16"
                              ? "35%"
                              : preset.defaultAspect === "1:1"
                                ? "58%"
                                : "100%",
                          aspectRatio:
                            preset.defaultAspect === "9:16"
                              ? "9 / 16"
                              : preset.defaultAspect === "1:1"
                                ? "1 / 1"
                                : "16 / 9",
                        }}
                      >
                        <ScaledStageFrame
                          timeline={timeline}
                          t={1.2}
                          aspect={preset.defaultAspect}
                          assets={PRESET_ASSET_MAP}
                          registerCdpBridge={false}
                        />
                      </div>
                    </div>

                    {/* Card Footer Metadata */}
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#D97757]">
                            {preset.theme}
                          </span>
                          <span className="font-mono text-[11px] text-[#6B6860]">
                            {preset.defaultAspect} · {timeline.scenes.length}{" "}
                            scenes
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-lg font-bold tracking-tight text-[#141413] group-hover:text-[#D97757] transition-colors">
                          {preset.name}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#6B6860]">
                          {preset.description}
                        </p>
                      </div>

                      <div className="mt-4 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#141413]">
                        <Layers className="h-3.5 w-3.5 text-[#D97757]" aria-hidden="true" />
                        <span>Open in Studio</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA Strip */}
        <section className="border-t border-[#141413]/10 py-14">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:flex-row sm:items-center sm:px-8">
            <div>
              <h2
                className="text-3xl tracking-[-0.02em] text-[#141413]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                Ready to direct motion with code?
              </h2>
              <p className="mt-1 text-sm text-[#6B6860]">
                Try all 7 presets, replay OpenUI Lang streams, or wire{" "}
                <code className="font-mono text-xs text-[#141413]">kintax mcp</code>{" "}
                into your agent.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate("docs")}
                className="inline-flex items-center gap-2 rounded-xl border border-[#141413]/15 bg-white px-4 py-2.5 text-sm font-semibold text-[#141413] hover:bg-[#EFECE4] cursor-pointer"
              >
                <Cpu className="h-4 w-4 text-[#6B6860]" aria-hidden="true" />
                <span>Connect MCP</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("studio")}
                className="inline-flex items-center gap-2 rounded-xl bg-[#D97757] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#C66647] cursor-pointer"
              >
                <span>Open Studio</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
};
