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
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  Terminal,
} from "lucide-react";
import { compileOpenUI } from "../../lang";
import type { AspectRatio } from "../../lang/types";
import { buildSketchPaths } from "../components/SketchAnnotate";
import { Stage } from "../components/Stage";
import { StageClockProvider } from "../core/clock";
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

const INSTALL_CMD =
  "curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh";

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Agent writes OpenUI Lang",
    description:
      "Semantic scenes and components with zero (x,y) coordinate math—cutting LLM output by ~70% fewer tokens than raw React/JSX.",
    icon: Code2,
    tag: "prompt.ts · ~750–950 tokens",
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
    name: "kintax_inspect",
    description:
      "Renders an 8-frame visual QA contact sheet across 16:9 or 9:16 for autonomous agent self-review.",
    icon: Grid2x2,
  },
  {
    name: "kintax_render",
    description:
      "Zero-disk 1080p MP4 export (16:9, 9:16, 1:1) streaming CDP screenshots straight into FFmpeg audio muxing.",
    icon: Clapperboard,
  },
  {
    name: "kintax_assets",
    description:
      "Searches 300+ curated SFX, 20+ BGM tracks & cutout photography resolved via your external JSON manifest.",
    icon: ImageIcon,
  },
  {
    name: "kintax_voiceover",
    description:
      "Generates synced speech narration + exact karaoke word-boundary SubtitleTrack timestamps via Edge-TTS / Whisper.",
    icon: AudioLines,
  },
];

export const LandingView: React.FC<LandingViewProps> = ({ onNavigate }) => {
  // Live Hero Showcase uses Preset 1 ("Editorial Cutout") auto-playing deterministically
  const heroPreset = PRESETS[0];
  const heroTimeline = useMemo(
    () => compileOpenUI(heroPreset.source),
    [heroPreset.source]
  );
  const heroDuration = Math.max(0.1, heroTimeline.duration);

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
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#141413]/12 bg-[#EFECE4] px-3 sm:px-3.5 py-1.5 font-mono text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-[0.09em] sm:tracking-[0.12em] whitespace-nowrap text-[#141413]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97757]" aria-hidden="true" />
              <span>OPENUI LANG · DETERMINISTIC MOTION ENGINE</span>
            </div>

            {/* Editorial Serif Headline + Terracotta Rough.js Underline */}
            <h1
              className="mt-6 max-w-3xl text-[44px] sm:text-[64px] lg:text-[74px] leading-[0.98] tracking-[-0.03em] text-[#141413]"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              Motion graphics your agent can{" "}
              <span className="relative inline-block italic text-[#141413]">
                <span className="relative z-10">direct.</span>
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
              Write 40 lines of OpenUI Lang. Stream live in the browser or render
              zero-disk 1080p MP4s via MCP.
            </p>

            {/* Agent Logo Strip */}
            <div className="mt-7">
              <AgentLogoStrip />
            </div>

            {/* Dark Ink Copyable Install Pill */}
            <div className="mt-8 flex w-full justify-center">
              <div className="flex w-fit max-w-full items-center justify-between gap-3 rounded-2xl border border-[#141413]/15 bg-[#141413] px-4 py-2.5 text-[#F7F5F0] shadow-sm">
                <div className="flex min-w-0 items-center gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <Terminal
                    className="h-4 w-4 shrink-0 text-[#D97757]"
                    aria-hidden="true"
                  />
                  <code className="font-mono text-xs sm:text-[12.5px] whitespace-nowrap text-[#F7F5F0]/95">
                    {INSTALL_CMD}
                  </code>
                </div>
                <CopyButton text={INSTALL_CMD} tone="dark" />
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
           * LIVE INTERACTIVE HERO SHOWCASE (Actual Auto-Playing <Stage />)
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
                </div>

                <div className="flex items-center gap-2">
                  {/* Live Aspect Reflow Toggle Pills */}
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

              {/* Live Stage Viewport */}
              <div className="flex items-center justify-center bg-[#EFECE4]/55 p-4 sm:p-7">
                <div
                  className="overflow-hidden rounded-xl border border-[#141413]/10 shadow-md"
                  style={{
                    width: heroAspect === "9:16" ? "min(270px, 68vw)" : "100%",
                    aspectRatio: heroAspect === "9:16" ? "9 / 16" : "16 / 9",
                    maxHeight: "480px",
                  }}
                >
                  <StageClockProvider
                    timeline={heroTimeline}
                    t={heroT}
                    aspectOverride={heroAspect}
                    assets={PRESET_ASSET_MAP}
                    registerCdpBridge={false}
                  >
                    <Stage />
                  </StageClockProvider>
                </div>
              </div>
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
         * 5 LIVE PRESETS PREVIEW CARDS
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
                  Seven curated themes. Infinite aspect reflow.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-[#6B6860]">
                Each card renders a live frame from our engine at{" "}
                <code className="font-mono text-xs text-[#141413]">t=1.2s</code>
                . Click any preset to edit it in Kintax Studio.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {presetThumbnails.map(({ preset, timeline }) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onNavigate("studio", { presetId: preset.id })}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#141413]/10 bg-white text-left transition-all hover:-translate-y-0.5 hover:border-[#D97757]/60 hover:shadow-[0_18px_40px_rgba(20,20,19,0.08)] cursor-pointer"
                >
                  {/* Uniform 16:10 Preview Well */}
                  <div className="flex aspect-[16/10] w-full items-center justify-center bg-[#EFECE4] p-4 border-b border-[#141413]/8">
                    <div
                      className="overflow-hidden rounded-lg border border-[#141413]/12 shadow-sm"
                      style={{
                        width:
                          preset.defaultAspect === "9:16"
                            ? "38%"
                            : preset.defaultAspect === "1:1"
                              ? "62%"
                              : "100%",
                        aspectRatio:
                          preset.defaultAspect === "9:16"
                            ? "9 / 16"
                            : preset.defaultAspect === "1:1"
                              ? "1 / 1"
                              : "16 / 9",
                      }}
                    >
                      <StageClockProvider
                        timeline={timeline}
                        t={1.2}
                        aspectOverride={preset.defaultAspect}
                        assets={PRESET_ASSET_MAP}
                        registerCdpBridge={false}
                      >
                        <Stage />
                      </StageClockProvider>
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
              ))}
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
                Try all 5 presets, stream OpenUI Lang live, or wire{" "}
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
