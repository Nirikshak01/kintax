import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { compileOpenUI } from "../../lang/compiler";
import type {
  AspectRatio,
  AudioCue,
  CompiledTimeline,
  CompilerDiagnostic,
  ImageAssetRef,
  MotionPreset,
  ThemeName,
  VideoClipRef,
} from "../../lang/types";
import { clamp } from "./physics";
import {
  ensureThemeFonts,
  getTheme,
  resolveBrandTheme,
  type ThemeTokens,
} from "./themes";
import { runKintaxAudit, type KintaxAuditResult } from "./audit";
import {
  runKintaxInspect,
  type InspectRuntimeContext,
  type KintaxInspectResult,
} from "./inspect";

export interface SceneMetaSummary {
  id: string;
  index: number;
  startTime: number;
  endTime: number;
  duration: number;
  transition: string;
  transitionDuration: number;
  hasCaptions: boolean;
  specHash: string;
}

export interface KintaxStageMeta {
  duration: number;
  fps: number;
  width: number;
  height: number;
  audioCues: AudioCue[];
  imageAssets: ImageAssetRef[];
  videoClips: VideoClipRef[];
  bgm?: string;
  bgmVolume: number;
  sceneCount: number;
  scenes: SceneMetaSummary[];
  unresolved: string[];
  valid: boolean;
}

export interface KintaxLoadOverrides {
  aspect?: AspectRatio;
  fps?: number;
}

export interface KintaxLoadResult extends KintaxStageMeta {
  aspect: AspectRatio;
  theme: ThemeName;
  warnings: CompilerDiagnostic[];
  errors: CompilerDiagnostic[];
}

export interface ClockContextValue {
  t: number;
  fps: number;
  bpm: number;
  duration: number;
  aspect: AspectRatio;
  theme: ThemeName;
  themeTokens: ThemeTokens;
  motionPreset: MotionPreset | undefined;
  assets: Record<string, string>;
  timeline: CompiledTimeline | null;
  activeSceneIndex: number;
  width: number;
  height: number;
  annotate: boolean;
  previewMode: boolean;
}

declare global {
  interface Window {
    __KINTAX_LOAD__?: (
      ouiSource: string,
      assetMap?: Record<string, string>,
      overrides?: KintaxLoadOverrides
    ) => KintaxLoadResult;
    __KINTAX_SEEK__?: (timeInSeconds: number) => Promise<number>;
    __KINTAX_META__?: () => KintaxStageMeta;
    __KINTAX_AUDIT__?: () => KintaxAuditResult;
    __KINTAX_INSPECT__?: () => KintaxInspectResult;
    __KINTAX_SET_ANNOTATE__?: (enabled: boolean) => void;
  }
}

export function getAspectDimensions(aspect: AspectRatio): {
  width: number;
  height: number;
} {
  switch (aspect) {
    case "9:16":
      return { width: 1080, height: 1920 };
    case "1:1":
      return { width: 1080, height: 1080 };
    case "16:9":
    default:
      return { width: 1920, height: 1080 };
  }
}

export function getAspectClassName(aspect: AspectRatio): string {
  switch (aspect) {
    case "9:16":
      return "aspect-9-16";
    case "1:1":
      return "aspect-1-1";
    case "16:9":
    default:
      return "aspect-16-9";
  }
}

const DEFAULT_THEME_TOKENS = getTheme("editorial-light");

const ClockContext = createContext<ClockContextValue>({
  t: 0,
  fps: 30,
  bpm: 120,
  duration: 0,
  aspect: "16:9",
  theme: "editorial-light",
  themeTokens: DEFAULT_THEME_TOKENS,
  motionPreset: undefined,
  assets: {},
  timeline: null,
  activeSceneIndex: -1,
  width: 1920,
  height: 1080,
  annotate: false,
  previewMode: false,
});

export function useClock(): ClockContextValue {
  return useContext(ClockContext);
}

async function waitForStageMediaReady(timeoutMs = 2500): Promise<void> {
  if (typeof document === "undefined") return;

  const fontPromise = document.fonts?.ready ?? Promise.resolve();

  const stageEl = document.querySelector("[data-kintax-stage]");
  const imgElements = stageEl
    ? Array.from(stageEl.querySelectorAll("img"))
    : [];

  const imgPromises = imgElements.map((img) => {
    if (img.complete && img.naturalWidth > 0) {
      return typeof img.decode === "function"
        ? img.decode().catch(() => undefined)
        : Promise.resolve();
    }
    if (img.complete) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const done = () => {
        img.removeEventListener("load", done);
        img.removeEventListener("error", done);
        resolve();
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  });

  const videoElements = stageEl
    ? Array.from(stageEl.querySelectorAll("video"))
    : [];

  const videoPromises = videoElements.map((video) => {
    if (!video.src && !video.currentSrc) {
      return Promise.resolve();
    }
    if (!video.seeking && video.readyState >= 2) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener("seeked", done);
        video.removeEventListener("loadeddata", done);
        video.removeEventListener("error", done);
        resolve();
      };
      video.addEventListener("seeked", done, { once: true });
      video.addEventListener("loadeddata", done, { once: true });
      video.addEventListener("error", done, { once: true });
    });
  });

  const timeoutPromise = new Promise<void>((resolve) => {
    setTimeout(resolve, timeoutMs);
  });

  await Promise.race([
    Promise.all([fontPromise, ...imgPromises, ...videoPromises]).then(
      () => undefined
    ),
    timeoutPromise,
  ]);
}

export interface StageClockProviderProps {
  children: React.ReactNode;
  timeline?: CompiledTimeline | null;
  source?: string;
  t?: number;
  assets?: Record<string, string>;
  aspectOverride?: AspectRatio;
  themeOverride?: ThemeName;
  registerCdpBridge?: boolean;
  previewMode?: boolean;
  onCdpLoad?: (
    ouiSource: string,
    compiled: CompiledTimeline,
    assetMap?: Record<string, string>
  ) => void;
  onCdpSeek?: (timeInSeconds: number) => void;
}

export const StageClockProvider: React.FC<StageClockProviderProps> = ({
  children,
  timeline: propTimeline,
  source: propSource,
  t: propT,
  assets: propAssets,
  aspectOverride,
  themeOverride,
  registerCdpBridge = true,
  previewMode = false,
  onCdpLoad,
  onCdpSeek,
}) => {
  const [bridgeTimeline, setBridgeTimeline] = useState<CompiledTimeline | null>(
    null
  );
  const [bridgeAssets, setBridgeAssets] = useState<Record<string, string> | null>(
    null
  );
  const [bridgeT, setBridgeT] = useState<number | null>(null);
  const [annotate, setAnnotate] = useState<boolean>(false);

  // Reset bridge overrides when controlled props change explicitly
  useEffect(() => {
    if (propTimeline !== undefined || propSource !== undefined) {
      setBridgeTimeline(null);
    }
  }, [propTimeline, propSource]);

  useEffect(() => {
    if (propT !== undefined) {
      setBridgeT(null);
    }
  }, [propT]);

  useEffect(() => {
    if (propAssets !== undefined) {
      setBridgeAssets(null);
    }
  }, [propAssets]);

  const compiledFromSource = useMemo(() => {
    if (propTimeline !== undefined) return propTimeline;
    if (propSource !== undefined) return compileOpenUI(propSource);
    return null;
  }, [propTimeline, propSource]);

  const activeTimeline = bridgeTimeline ?? compiledFromSource;
  const duration = activeTimeline?.duration ?? 0;
  const fps = activeTimeline?.fps ?? 30;
  const bpm = activeTimeline?.bpm ?? 120;
  const aspect: AspectRatio = aspectOverride ?? activeTimeline?.aspect ?? "16:9";
  const theme: ThemeName =
    themeOverride ?? activeTimeline?.theme ?? "editorial-light";
  const motionPreset = activeTimeline?.motion;
  const themeTokens = useMemo(
    () => resolveBrandTheme(getTheme(theme), activeTimeline?.brand),
    [theme, activeTimeline?.brand]
  );

  const rawT = bridgeT ?? propT ?? 0;
  const currentT = duration > 0 ? clamp(rawT, 0, duration) : Math.max(0, rawT);

  const activeAssets = useMemo(
    () => bridgeAssets ?? propAssets ?? {},
    [bridgeAssets, propAssets]
  );

  const { width, height } = useMemo(
    () => getAspectDimensions(aspect),
    [aspect]
  );

  const activeSceneIndex = useMemo(() => {
    if (!activeTimeline || activeTimeline.scenes.length === 0) return -1;
    for (let i = activeTimeline.scenes.length - 1; i >= 0; i--) {
      const s = activeTimeline.scenes[i];
      if (currentT >= s.startTime && currentT <= s.endTime) {
        return i;
      }
    }
    return currentT >= activeTimeline.duration
      ? activeTimeline.scenes.length - 1
      : 0;
  }, [activeTimeline, currentT]);

  // Ensure Google Fonts for the active theme are loaded in browser
  useEffect(() => {
    ensureThemeFonts(themeTokens);
  }, [themeTokens]);

  const fnv1aHex = (input: string): string => {
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= c ^ (i & 0xff);
      h2 = Math.imul(h2, 0x01000193);
    }
    return (
      (h1 >>> 0).toString(16).padStart(8, "0") +
      (h2 >>> 0).toString(16).padStart(8, "0")
    );
  };

  const mapScenesSummary = (tl: CompiledTimeline | null): SceneMetaSummary[] => {
    if (!tl) return [];
    const globalSubs = Boolean(tl.subtitles && tl.subtitles.cues.length > 0);
    return tl.scenes.map((s, idx) => {
      const prevOverlapScene =
        idx > 0 && s.transition !== "cut" && tl.scenes[idx - 1].endTime > s.startTime
          ? tl.scenes[idx - 1]
          : null;
      const hashPayload = JSON.stringify({
        aspect: tl.aspect,
        theme: tl.theme,
        postFx: tl.postFx ?? null,
        globalSubs: tl.subtitles ?? null,
        scene: s,
        prevOutgoing: prevOverlapScene,
      });
      return {
        id: s.id,
        index: s.index,
        startTime: s.startTime,
        endTime: s.endTime,
        duration: s.duration,
        transition: s.transition,
        transitionDuration: s.transitionDuration,
        hasCaptions:
          globalSubs || Boolean(s.subtitles && s.subtitles.cues.length > 0),
        specHash: fnv1aHex(hashPayload),
      };
    });
  };

  // Ref snapshot so window.__KINTAX_META__() always returns fresh data synchronously
  const metaRef = useRef<KintaxStageMeta>({
    duration,
    fps,
    width,
    height,
    audioCues: activeTimeline?.audioCues ?? [],
    imageAssets: activeTimeline?.imageAssets ?? [],
    videoClips: activeTimeline?.videoClips ?? [],
    bgm: activeTimeline?.bgm,
    bgmVolume: activeTimeline?.bgmVolume ?? 0.35,
    sceneCount: activeTimeline?.scenes.length ?? 0,
    scenes: mapScenesSummary(activeTimeline),
    unresolved: activeTimeline?.unresolved ?? [],
    valid: activeTimeline?.valid ?? false,
  });

  metaRef.current = {
    duration,
    fps,
    width,
    height,
    audioCues: activeTimeline?.audioCues ?? [],
    imageAssets: activeTimeline?.imageAssets ?? [],
    videoClips: activeTimeline?.videoClips ?? [],
    bgm: activeTimeline?.bgm,
    bgmVolume: activeTimeline?.bgmVolume ?? 0.35,
    sceneCount: activeTimeline?.scenes.length ?? 0,
    scenes: mapScenesSummary(activeTimeline),
    unresolved: activeTimeline?.unresolved ?? [],
    valid: activeTimeline?.valid ?? false,
  };

  const inspectCtxRef = useRef<InspectRuntimeContext>({
    time: currentT,
    fps,
    width,
    height,
    aspect,
    timeline: activeTimeline,
  });
  inspectCtxRef.current = {
    time: currentT,
    fps,
    width,
    height,
    aspect,
    timeline: activeTimeline,
  };

  const callbacksRef = useRef({ onCdpLoad, onCdpSeek });
  callbacksRef.current = { onCdpLoad, onCdpSeek };

  useEffect(() => {
    if (!registerCdpBridge || typeof window === "undefined") return;

    window.__KINTAX_LOAD__ = (
      ouiSource: string,
      assetMap?: Record<string, string>,
      overrides?: KintaxLoadOverrides
    ): KintaxLoadResult => {
      const compiled = compileOpenUI(ouiSource);
      const effectiveAspect: AspectRatio =
        overrides?.aspect === "16:9" ||
        overrides?.aspect === "9:16" ||
        overrides?.aspect === "1:1"
          ? overrides.aspect
          : compiled.aspect;
      const effectiveFps =
        typeof overrides?.fps === "number" &&
        Number.isFinite(overrides.fps) &&
        overrides.fps > 0
          ? Math.round(overrides.fps)
          : compiled.fps;

      const effectiveTimeline: CompiledTimeline =
        effectiveAspect !== compiled.aspect || effectiveFps !== compiled.fps
          ? {
              ...compiled,
              aspect: effectiveAspect,
              fps: effectiveFps,
            }
          : compiled;

      const dims = getAspectDimensions(effectiveAspect);
      const nextTheme = getTheme(effectiveTimeline.theme);
      ensureThemeFonts(nextTheme);

      const nextMeta: KintaxStageMeta = {
        duration: effectiveTimeline.duration,
        fps: effectiveFps,
        width: dims.width,
        height: dims.height,
        audioCues: effectiveTimeline.audioCues,
        imageAssets: effectiveTimeline.imageAssets,
        videoClips: effectiveTimeline.videoClips,
        bgm: effectiveTimeline.bgm,
        bgmVolume: effectiveTimeline.bgmVolume,
        sceneCount: effectiveTimeline.scenes.length,
        scenes: mapScenesSummary(effectiveTimeline),
        unresolved: effectiveTimeline.unresolved,
        valid: effectiveTimeline.valid,
      };
      metaRef.current = nextMeta;
      inspectCtxRef.current = {
        time: 0,
        fps: effectiveFps,
        width: dims.width,
        height: dims.height,
        aspect: effectiveAspect,
        timeline: effectiveTimeline,
      };

      flushSync(() => {
        setBridgeTimeline(effectiveTimeline);
        if (assetMap) {
          setBridgeAssets(assetMap);
        }
        setBridgeT(0);
        callbacksRef.current.onCdpLoad?.(ouiSource, effectiveTimeline, assetMap);
      });

      return {
        ...nextMeta,
        aspect: effectiveAspect,
        theme: effectiveTimeline.theme,
        warnings: effectiveTimeline.warnings,
        errors: effectiveTimeline.errors,
      };
    };

    window.__KINTAX_SEEK__ = async (
      timeInSeconds: number
    ): Promise<number> => {
      const maxDur = metaRef.current.duration;
      const targetT =
        maxDur > 0
          ? clamp(timeInSeconds, 0, maxDur)
          : Math.max(0, timeInSeconds);

      flushSync(() => {
        setBridgeT(targetT);
        callbacksRef.current.onCdpSeek?.(targetT);
      });

      await waitForStageMediaReady();
      if (typeof requestAnimationFrame === "function") {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 60);
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              clearTimeout(timer);
              resolve();
            });
          });
        });
      }
      return targetT;
    };

    window.__KINTAX_META__ = (): KintaxStageMeta => {
      return { ...metaRef.current };
    };

    window.__KINTAX_AUDIT__ = (): KintaxAuditResult => {
      return runKintaxAudit();
    };

    window.__KINTAX_INSPECT__ = (): KintaxInspectResult => {
      return runKintaxInspect(inspectCtxRef.current);
    };

    window.__KINTAX_SET_ANNOTATE__ = (enabled: boolean): void => {
      flushSync(() => {
        setAnnotate(Boolean(enabled));
      });
    };

    return () => {
      delete window.__KINTAX_LOAD__;
      delete window.__KINTAX_SEEK__;
      delete window.__KINTAX_META__;
      delete window.__KINTAX_AUDIT__;
      delete window.__KINTAX_INSPECT__;
      delete window.__KINTAX_SET_ANNOTATE__;
    };
  }, [registerCdpBridge]);

  const contextValue = useMemo<ClockContextValue>(
    () => ({
      t: currentT,
      fps,
      bpm,
      duration,
      aspect,
      theme,
      themeTokens,
      motionPreset,
      assets: activeAssets,
      timeline: activeTimeline,
      activeSceneIndex,
      width,
      height,
      annotate,
      previewMode,
    }),
    [
      currentT,
      fps,
      bpm,
      duration,
      aspect,
      theme,
      themeTokens,
      motionPreset,
      activeAssets,
      activeTimeline,
      activeSceneIndex,
      width,
      height,
      annotate,
      previewMode,
    ]
  );

  return (
    <ClockContext.Provider value={contextValue}>
      {children}
    </ClockContext.Provider>
  );
};
