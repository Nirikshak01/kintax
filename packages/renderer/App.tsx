import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Sun,
  Moon,
  Volume2,
} from "lucide-react";
import {
  compileAst,
  createOpenUIStreamParser,
  type OpenUIStreamSession,
} from "../lang";
import type { AspectRatio, CompiledTimeline } from "../lang/types";
import { Stage } from "./components/Stage";
import { ScaledStageFrame } from "./components/ScaledStageFrame";
import { StageClockProvider } from "./core/clock";
import { PRESET_ASSET_MAP, PRESETS, type PresetDefinition } from "./presets";
import { DocsView } from "./site/DocsView";
import { LandingView } from "./site/LandingView";
import type { SiteRoute } from "./site/SiteNavbar";

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSecs = Math.floor(rem);
  const hundredths = Math.floor((rem - wholeSecs) * 100);
  return `${String(mins).padStart(2, "0")}:${String(wholeSecs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

function getAspectRatioNumeric(aspect: AspectRatio): number {
  switch (aspect) {
    case "9:16":
      return 9 / 16;
    case "1:1":
      return 1;
    case "16:9":
    default:
      return 16 / 9;
  }
}

function computeFittedBox(
  containerW: number,
  containerH: number,
  aspect: AspectRatio,
  padding = 32
): { width: number; height: number } {
  const availW = Math.max(120, containerW - padding);
  const availH = Math.max(120, containerH - padding);
  const targetRatio = getAspectRatioNumeric(aspect);

  if (availW / availH > targetRatio) {
    const height = Math.floor(availH);
    const width = Math.floor(height * targetRatio);
    return { width, height };
  }
  const width = Math.floor(availW);
  const height = Math.floor(width / targetRatio);
  return { width, height };
}

function findSceneAtTime(timeline: CompiledTimeline, t: number): string {
  for (let i = timeline.scenes.length - 1; i >= 0; i--) {
    const s = timeline.scenes[i];
    if (t >= s.startTime && t <= s.endTime) {
      return s.id;
    }
  }
  return timeline.scenes[0]?.id ?? "—";
}

function resolveRouteFromLocation(): {
  route: SiteRoute;
  presetId: string | null;
  docsSection?: string;
} {
  if (typeof window === "undefined") {
    return { route: "landing", presetId: null };
  }
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(window.location.search);
  const presetId = params.get("preset");
  const hash = window.location.hash ? window.location.hash.slice(1) : undefined;

  if (path === "/studio") {
    return { route: "studio", presetId };
  }
  if (path === "/docs") {
    return { route: "docs", presetId, docsSection: hash };
  }
  if (presetId) {
    return { route: "studio", presetId };
  }
  return { route: "landing", presetId: null };
}

/* ============================================================================
 * Desktop preset bar — horizontally scrollable (chevrons + wheel-to-horizontal)
 * ========================================================================== */

function DesktopPresetBar({
  selectedPresetId,
  onSelect,
}: {
  selectedPresetId: string | null;
  onSelect: (preset: PresetDefinition) => void;
}) {
  const trackRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(maxScroll > 1 && el.scrollLeft < maxScroll - 1);
  }, []);

  // Re-measure overflow whenever the header (or preset labels) resize.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    syncScrollState();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncScrollState());
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncScrollState]);

  // Keep the active preset visible when it changes.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[data-preset-active="true"]');
    if (!active) return;
    const left = active.offsetLeft;
    const right = left + active.offsetWidth;
    if (left < el.scrollLeft) {
      el.scrollLeft = Math.max(0, left - 8);
    } else if (right > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = right - el.clientWidth + 8;
    }
    syncScrollState();
  }, [selectedPresetId, syncScrollState]);

  // Map vertical wheel to horizontal scroll so a PC mouse can reach the tail presets.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      const delta =
        Math.abs(event.deltaY) > Math.abs(event.deltaX)
          ? event.deltaY
          : event.deltaX;
      if (delta === 0) return;
      event.preventDefault();
      el.scrollLeft += delta;
      syncScrollState();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [syncScrollState]);

  const nudge = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(180, Math.round(el.clientWidth * 0.7)),
      behavior: "smooth",
    });
  };

  const showArrows = canScrollLeft || canScrollRight;

  return (
    <div className="hidden 2xl:flex min-w-0 flex-1 items-center gap-1">
      {showArrows ? (
        <button
          type="button"
          onClick={() => nudge(-1)}
          disabled={!canScrollLeft}
          aria-label="Scroll presets left"
          className={`flex h-7 w-6 shrink-0 items-center justify-center rounded-md text-neutral-500 transition-opacity hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white cursor-pointer ${
            canScrollLeft ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}

      <nav
        ref={trackRef}
        aria-label="Showcase presets"
        onScroll={syncScrollState}
        className="preset-scroll flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900"
      >
        {PRESETS.map((preset) => {
          const active = preset.id === selectedPresetId;
          return (
            <button
              key={preset.id}
              type="button"
              data-preset-active={active ? "true" : "false"}
              onClick={() => onSelect(preset)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white"
                  : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
              }`}
            >
              {preset.name}
            </button>
          );
        })}
      </nav>

      {showArrows ? (
        <button
          type="button"
          onClick={() => nudge(1)}
          disabled={!canScrollRight}
          aria-label="Scroll presets right"
          className={`flex h-7 w-6 shrink-0 items-center justify-center rounded-md text-neutral-500 transition-opacity hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white cursor-pointer ${
            canScrollRight ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/* ============================================================================
 * Headless Capture Mode (?headless=1)
 * ========================================================================== */

const HeadlessApp: React.FC<{ initialPreset?: PresetDefinition }> = ({
  initialPreset,
}) => {
  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        backgroundColor: "#000000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <StageClockProvider
        source={initialPreset?.source}
        assets={PRESET_ASSET_MAP}
        registerCdpBridge={true}
      >
        <Stage />
      </StageClockProvider>
    </div>
  );
};

/* ============================================================================
 * Root Router & Interactive Studio Playground
 * ========================================================================== */

export const KintaxApp: React.FC = () => {
  const searchParams = useMemo(() => {
    if (typeof window === "undefined") return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const isHeadless = searchParams.get("headless") === "1";
  const initialLocation = useMemo(() => resolveRouteFromLocation(), []);

  const [route, setRoute] = useState<SiteRoute>(initialLocation.route);
  const [activePresetId, setActivePresetId] = useState<string>(
    initialLocation.presetId ?? PRESETS[0].id
  );
  const [docsSection, setDocsSection] = useState<string | undefined>(
    initialLocation.docsSection
  );

  useEffect(() => {
    if (isHeadless || typeof window === "undefined") return;
    const onPopState = () => {
      const next = resolveRouteFromLocation();
      setRoute(next.route);
      if (next.presetId) {
        setActivePresetId(next.presetId);
      }
      setDocsSection(next.docsSection);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [isHeadless]);

  const navigate = useCallback(
    (
      nextRoute: SiteRoute,
      options?: { hash?: string; presetId?: string; docsSection?: string }
    ) => {
      if (typeof window !== "undefined") {
        let nextPath = "/";
        if (nextRoute === "studio") {
          nextPath = options?.presetId
            ? `/studio?preset=${encodeURIComponent(options.presetId)}`
            : "/studio";
        } else if (nextRoute === "docs") {
          nextPath = options?.docsSection
            ? `/docs#${options.docsSection}`
            : "/docs";
        } else if (options?.hash) {
          nextPath = `/#${options.hash}`;
        }

        const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (currentFull !== nextPath) {
          window.history.pushState({}, "", nextPath);
        }
      }

      if (options?.presetId) {
        setActivePresetId(options.presetId);
      }
      setDocsSection(options?.docsSection);
      setRoute(nextRoute);

      if (typeof window !== "undefined") {
        if (nextRoute === "landing" && options?.hash) {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              const target = document.getElementById(options.hash!);
              if (target) {
                target.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            });
          });
        } else if (!options?.docsSection) {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
      }
    },
    []
  );

  if (isHeadless) {
    const headlessPresetId = searchParams.get("preset");
    const headlessPreset =
      PRESETS.find((p) => p.id === headlessPresetId) ?? undefined;
    return <HeadlessApp initialPreset={headlessPreset} />;
  }

  if (route === "landing") {
    return <LandingView onNavigate={navigate} />;
  }

  if (route === "docs") {
    return <DocsView initialSection={docsSection} onNavigate={navigate} />;
  }

  const initialPreset =
    PRESETS.find((p) => p.id === activePresetId) ?? PRESETS[0];

  return (
    <StudioPlayground
      initialPreset={initialPreset}
      requestedPresetId={activePresetId}
      onNavigate={navigate}
    />
  );
};

interface StudioPlaygroundProps {
  initialPreset: PresetDefinition;
  requestedPresetId?: string;
  onNavigate: (
    route: SiteRoute,
    options?: { hash?: string; presetId?: string; docsSection?: string }
  ) => void;
}

const StudioPlayground: React.FC<StudioPlaygroundProps> = ({
  initialPreset,
  requestedPresetId,
  onNavigate,
}) => {
  const [studioDark, setStudioDark] = useState(true);
  const [selectedPresetId, setSelectedPresetId] = useState(initialPreset.id);
  const [source, setSource] = useState(initialPreset.source);
  const [aspect, setAspect] = useState<AspectRatio>(initialPreset.defaultAspect);
  const [activeTab, setActiveTab] = useState<"stage" | "inspect">("stage");

  // Playback transport clock state
  const [t, setT] = useState(0.9);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1>(1);

  useEffect(() => {
    if (!requestedPresetId) return;
    const match = PRESETS.find((p) => p.id === requestedPresetId);
    if (match && match.id !== selectedPresetId) {
      setIsStreaming(false);
      setIsPlaying(false);
      setSelectedPresetId(match.id);
      setSource(match.source);
      setAspect(match.defaultAspect);
      setT(0.9);
      setShowDiagnostics(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedPresetId]);

  // Streaming simulation state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamTarget, setStreamTarget] = useState("");
  const streamCursorRef = useRef(0);

  // Diagnostics drawer toggle
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Contact sheet timestamps generation key
  const [sheetVersion, setSheetVersion] = useState(1);

  // Streaming parser session backed by @openuidev/lang-core
  const streamSessionRef = useRef<OpenUIStreamSession | null>(null);
  if (!streamSessionRef.current) {
    streamSessionRef.current = createOpenUIStreamParser();
  }

  const timeline = useMemo(() => {
    const bundle = streamSessionRef.current!.set(source, !isStreaming);
    return compileAst(bundle.program);
  }, [source, isStreaming]);
  const duration = Math.max(0.1, timeline.duration);
  const clampedT = Math.min(t, duration);

  // Measure right-pane stage viewport for exact fitted container box
  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 560 });

  useEffect(() => {
    const el = viewportWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [activeTab]);

  const fittedStageBox = useMemo(
    () => computeFittedBox(viewportSize.width, viewportSize.height, aspect, 36),
    [viewportSize.width, viewportSize.height, aspect]
  );

  // Studio transport clock loop (drives `t`, while all scene animations remain pure f(t))
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      setT((prev) => {
        const next = prev + dt * speed;
        if (next >= duration) {
          return 0;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, duration]);

  // Simulate AI Token Streaming into editor
  useEffect(() => {
    if (!isStreaming) return;
    const interval = window.setInterval(() => {
      const nextCursor = Math.min(
        streamTarget.length,
        streamCursorRef.current + 22
      );
      streamCursorRef.current = nextCursor;
      setSource(streamTarget.slice(0, nextCursor));

      if (nextCursor >= streamTarget.length) {
        setIsStreaming(false);
        window.clearInterval(interval);
      }
    }, 28);

    return () => window.clearInterval(interval);
  }, [isStreaming, streamTarget]);

  const handleSelectPreset = (preset: PresetDefinition) => {
    setIsStreaming(false);
    setIsPlaying(false);
    setSelectedPresetId(preset.id);
    setSource(preset.source);
    setAspect(preset.defaultAspect);
    setT(0.9);
    setShowDiagnostics(false);
  };

  const handleToggleStream = () => {
    if (isStreaming) {
      setIsStreaming(false);
      setSource(streamTarget || source);
      return;
    }
    const preset =
      PRESETS.find((p) => p.id === selectedPresetId) ?? PRESETS[0];
    streamSessionRef.current?.reset();
    setIsPlaying(false);
    setActiveTab("stage");
    setStreamTarget(preset.source);
    streamCursorRef.current = 0;
    setSource("");
    setT(0.8);
    setIsStreaming(true);
  };

  const handleResetSource = () => {
    const preset =
      PRESETS.find((p) => p.id === selectedPresetId) ?? PRESETS[0];
    setIsStreaming(false);
    setSource(preset.source);
    setAspect(preset.defaultAspect);
    setT(0.9);
  };

  // 8 evenly spaced timestamps for Inspect Sheet
  const contactFrames = useMemo(() => {
    const count = 8;
    return Array.from({ length: count }, (_, idx) => {
      const frac = 0.06 + (idx / (count - 1)) * 0.88;
      const frameT = Number((duration * frac).toFixed(2));
      return {
        index: idx + 1,
        t: frameT,
        sceneId: findSceneAtTime(timeline, frameT),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, timeline, sheetVersion]);

  const placeholderCount = timeline.scenes.filter((s) => s.isPlaceholder).length;
  const diagCount =
    timeline.errors.length +
    timeline.warnings.length +
    timeline.unresolved.length;
  const isStrictInvalid = !isStreaming && !timeline.valid;

  return (
    <div
      className={`${studioDark ? "dark" : ""} h-screen w-screen overflow-hidden`}
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-neutral-50 text-neutral-900 dark:bg-[#0B0C0F] dark:text-neutral-100">
        {/* Top Bar — clean 3-zone header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-[#101217]">
          {/* Zone 1: Back + Brand + Preset tabs */}
          <div className="flex items-center gap-3 min-w-0 2xl:flex-1">
            <button
              type="button"
              onClick={() => onNavigate("landing")}
              aria-label="Back to landing page"
              className="flex h-8 items-center gap-1 rounded-lg border border-neutral-200 px-2.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>

            <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
              Kintax Studio
            </span>

            <DesktopPresetBar
              selectedPresetId={selectedPresetId}
              onSelect={handleSelectPreset}
            />
          </div>

          {/* Zone 2: Aspect Switcher & View Tabs */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="Aspect ratio"
              className="flex items-center gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900"
            >
              {(["16:9", "9:16", "1:1"] as AspectRatio[]).map((ratio) => {
                const active = aspect === ratio;
                return (
                  <button
                    key={ratio}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAspect(ratio)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                        : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                    }`}
                  >
                    {ratio}
                  </button>
                );
              })}
            </div>

            <div
              role="tablist"
              aria-label="Workspace view"
              className="flex items-center gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "stage"}
                onClick={() => setActiveTab("stage")}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "stage"
                    ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white"
                    : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                }`}
              >
                Stage
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "inspect"}
                onClick={() => {
                  setActiveTab("inspect");
                  setSheetVersion((v) => v + 1);
                }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "inspect"
                    ? "bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white"
                    : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Inspect Sheet</span>
              </button>
            </div>
          </div>

          {/* Zone 3: Docs + Theme Toggle + Simulate AI Streaming */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("docs")}
              className="hidden sm:flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Docs</span>
            </button>

            <button
              type="button"
              aria-label={studioDark ? "Switch to light studio" : "Switch to dark studio"}
              onClick={() => setStudioDark((d) => !d)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 hover:text-neutral-900 dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
            >
              {studioDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleStream}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                isStreaming
                  ? "bg-red-600 text-white hover:bg-red-500"
                  : "bg-[#D97757] text-white hover:bg-[#C66647]"
              }`}
            >
              {isStreaming ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop Stream</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Simulate AI Streaming</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Compact Preset Strip (< 2xl) */}
        <div className="flex 2xl:hidden items-center gap-1.5 overflow-x-auto border-b border-neutral-200 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-[#101217]">
          {PRESETS.map((preset) => {
            const active = preset.id === selectedPresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white"
                    : "text-neutral-600 dark:text-neutral-400"
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        {/* Main Workspace Split */}
        <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left Pane: OpenUI Lang Editor */}
          <section
            aria-label="OpenUI Lang editor"
            className="flex h-[38%] lg:h-full w-full lg:w-[40%] xl:w-[38%] flex-col border-b lg:border-b-0 lg:border-r border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0E1015]"
          >
            <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 dark:border-neutral-800">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-xs font-semibold text-neutral-700 dark:text-neutral-200 whitespace-nowrap">
                  script.oui
                </span>
                <span className="text-xs text-neutral-400" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((v) => !v)}
                  className={`flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    timeline.errors.length > 0 || isStrictInvalid
                      ? "text-red-500"
                      : timeline.warnings.length > 0 ||
                          (isStreaming && timeline.unresolved.length > 0)
                        ? "text-amber-500"
                        : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {timeline.errors.length > 0 ||
                  isStrictInvalid ||
                  timeline.warnings.length > 0 ? (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {timeline.errors.length > 0
                      ? `${timeline.errors.length} error${timeline.errors.length > 1 ? "s" : ""}`
                      : isStrictInvalid
                        ? timeline.unresolved.length > 0
                          ? `${timeline.unresolved.length} unresolved`
                          : "Invalid"
                        : timeline.warnings.length > 0
                          ? `${timeline.warnings.length} warning${timeline.warnings.length > 1 ? "s" : ""}`
                          : isStreaming
                            ? placeholderCount > 0
                              ? `Streaming (${placeholderCount} pending)`
                              : "Streaming"
                            : "Valid"}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-xs text-neutral-500 tabular-nums whitespace-nowrap">
                  {timeline.scenes.length} scenes · {duration.toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={handleResetSource}
                  className="rounded px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white whitespace-nowrap cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>

            {showDiagnostics && diagCount > 0 && (
              <div className="max-h-36 overflow-y-auto border-b border-neutral-200 bg-neutral-50 px-4 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-neutral-900/70">
                {timeline.errors.map((e, i) => (
                  <div key={`err-${i}`} className="py-0.5 text-red-500">
                    [ERR{e.line ? ` L${e.line}` : ""}] {e.message}
                  </div>
                ))}
                {timeline.unresolved.length > 0 && (
                  <div className="py-0.5 text-amber-500">
                    [UNRESOLVED] {timeline.unresolved.join(", ")}
                  </div>
                )}
                {timeline.warnings.map((w, i) => (
                  <div key={`warn-${i}`} className="py-0.5 text-amber-500">
                    [WARN{w.line ? ` L${w.line}` : ""}] {w.message}
                  </div>
                ))}
              </div>
            )}

            <div className="relative min-h-0 flex-1">
              <label htmlFor="oui-source-editor" className="sr-only">
                OpenUI Lang script editor
              </label>
              <textarea
                id="oui-source-editor"
                value={source}
                onChange={(e) => {
                  setIsStreaming(false);
                  setSource(e.target.value);
                }}
                spellCheck={false}
                className="h-full w-full resize-none bg-transparent p-4 font-mono text-xs leading-relaxed text-neutral-800 outline-none focus:ring-2 focus:ring-inset focus:ring-neutral-400 dark:text-neutral-200 dark:focus:ring-neutral-700"
              />
            </div>
          </section>

          {/* Right Pane: Stage Viewport OR 8-Frame Inspect Sheet */}
          <section
            aria-label="Motion stage preview"
            className="flex min-h-0 flex-1 flex-col bg-neutral-100 dark:bg-[#08090C]"
          >
            {activeTab === "stage" ? (
              <>
                <div
                  ref={viewportWrapRef}
                  className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4"
                >
                  <div
                    style={{
                      width: `${fittedStageBox.width}px`,
                      height: `${fittedStageBox.height}px`,
                      borderRadius: "12px",
                      overflow: "hidden",
                      boxShadow:
                        "0 24px 60px rgba(0, 0, 0, 0.32), 0 0 0 1px rgba(128, 128, 128, 0.18)",
                      flexShrink: 0,
                    }}
                  >
                    <ScaledStageFrame
                      timeline={timeline}
                      t={clampedT}
                      aspect={aspect}
                      assets={PRESET_ASSET_MAP}
                      registerCdpBridge={true}
                    />
                  </div>
                </div>

                {/* Transport & Timeline Scrubber */}
                <div className="shrink-0 border-t border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#101217]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={isPlaying ? "Pause playback" : "Play playback"}
                        onClick={() => setIsPlaying((p) => !p)}
                        className="flex h-8 items-center gap-1.5 rounded-lg bg-neutral-900 px-3 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 whitespace-nowrap cursor-pointer"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Play</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="Restart from beginning"
                        onClick={() => {
                          setIsPlaying(false);
                          setT(0);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        aria-label="Toggle playback speed"
                        onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
                        className="h-8 rounded-lg border border-neutral-200 px-2.5 font-mono text-xs font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 tabular-nums whitespace-nowrap cursor-pointer"
                      >
                        {speed}x
                      </button>
                    </div>

                    <div className="flex items-center gap-4 font-mono text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                      <span>
                        Scene {findSceneAtTime(timeline, clampedT)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatTimecode(clampedT)} / {formatTimecode(duration)}
                      </span>
                    </div>
                  </div>

                  {/* Scrubber Track with Scene & SFX Markers */}
                  <div className="relative mt-3 pt-1 pb-2">
                    <label htmlFor="timeline-scrubber" className="sr-only">
                      Timeline scrubber
                    </label>
                    <input
                      id="timeline-scrubber"
                      type="range"
                      min={0}
                      max={duration}
                      step={1 / Math.max(1, timeline.fps)}
                      value={clampedT}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setT(Number(e.target.value));
                      }}
                      className="w-full accent-[#FF3B30] cursor-pointer"
                    />

                    {/* Scene Boundary & SFX Cue Track (2 separated rows) */}
                    <div className="relative mt-1 h-8 w-full select-none">
                      {timeline.scenes.map((scene) => {
                        const leftPct = (scene.startTime / duration) * 100;
                        return (
                          <button
                            key={scene.id}
                            type="button"
                            title={`Jump to ${scene.id} (${scene.startTime.toFixed(2)}s)`}
                            onClick={() => {
                              setIsPlaying(false);
                              setT(scene.startTime + 0.05);
                            }}
                            style={{
                              left: `clamp(14px, ${leftPct.toFixed(2)}%, calc(100% - 14px))`,
                            }}
                            className="absolute top-0 -translate-x-1/2 rounded px-1 font-mono text-[10px] font-semibold text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
                          >
                            |{scene.id}
                          </button>
                        );
                      })}

                      {timeline.audioCues.map((cue, idx) => {
                        const leftPct = (cue.time / duration) * 100;
                        return (
                          <span
                            key={`${cue.sfx}-${idx}`}
                            title={`SFX: ${cue.sfx} @ ${cue.time.toFixed(2)}s`}
                            style={{
                              left: `clamp(10px, ${leftPct.toFixed(2)}%, calc(100% - 10px))`,
                            }}
                            className="absolute top-4 inline-flex -translate-x-1/2 items-center text-[#FF3B30]"
                          >
                            <Volume2 className="h-3 w-3" aria-hidden="true" />
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* Inspect Sheet — 8-Frame Contact Sheet QA View */
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="flex shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-[#101217]">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      8-Frame Contact Sheet
                    </span>
                    <span className="text-xs text-neutral-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-xs text-neutral-500 tabular-nums">
                      {aspect} · {timeline.theme}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSheetVersion((v) => v + 1)}
                    className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 whitespace-nowrap cursor-pointer"
                  >
                    Generate 8-Frame Contact Sheet
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {contactFrames.map((frame) => (
                      <button
                        key={`${sheetVersion}-${frame.index}-${aspect}`}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setT(frame.t);
                          setActiveTab("stage");
                        }}
                        className="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-left hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#101217] dark:hover:border-neutral-600 cursor-pointer"
                      >
                        <div className="flex w-full items-center justify-center bg-neutral-200/70 p-2 dark:bg-black/40">
                          <div
                            style={{
                              width:
                                aspect === "9:16"
                                  ? "46%"
                                  : aspect === "1:1"
                                    ? "68%"
                                    : "100%",
                              aspectRatio:
                                aspect === "9:16"
                                  ? "9 / 16"
                                  : aspect === "1:1"
                                    ? "1 / 1"
                                    : "16 / 9",
                              overflow: "hidden",
                              borderRadius: "6px",
                            }}
                          >
                            <ScaledStageFrame
                              timeline={timeline}
                              t={frame.t}
                              aspect={aspect}
                              assets={PRESET_ASSET_MAP}
                              registerCdpBridge={false}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-3 py-2 font-mono text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                          <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                            F{frame.index} · {frame.sceneId}
                          </span>
                          <span>t={frame.t.toFixed(2)}s</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
};

export default KintaxApp;
