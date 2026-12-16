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
  ThemeName,
} from "../../lang/types";
import { clamp } from "./physics";
import { ensureThemeFonts, getTheme, type ThemeTokens } from "./themes";

export interface KintaxStageMeta {
  duration: number;
  fps: number;
  width: number;
  height: number;
  audioCues: AudioCue[];
  imageAssets: ImageAssetRef[];
  sceneCount: number;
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
  duration: number;
  aspect: AspectRatio;
  theme: ThemeName;
  themeTokens: ThemeTokens;
  assets: Record<string, string>;
  timeline: CompiledTimeline | null;
  activeSceneIndex: number;
  width: number;
  height: number;
}

declare global {
  interface Window {
    __KINTAX_LOAD__?: (
      ouiSource: string,
      assetMap?: Record<string, string>
    ) => KintaxLoadResult;
    __KINTAX_SEEK__?: (timeInSeconds: number) => Promise<number>;
    __KINTAX_META__?: () => KintaxStageMeta;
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
  duration: 0,
  aspect: "16:9",
  theme: "editorial-light",
  themeTokens: DEFAULT_THEME_TOKENS,
  assets: {},
  timeline: null,
  activeSceneIndex: -1,
  width: 1920,
  height: 1080,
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
  const aspect: AspectRatio = aspectOverride ?? activeTimeline?.aspect ?? "16:9";
  const theme: ThemeName =
    themeOverride ?? activeTimeline?.theme ?? "editorial-light";
  const themeTokens = useMemo(() => getTheme(theme), [theme]);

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

  // Ref snapshot so window.__KINTAX_META__() always returns fresh data synchronously
  const metaRef = useRef<KintaxStageMeta>({
    duration,
    fps,
    width,
    height,
    audioCues: activeTimeline?.audioCues ?? [],
    imageAssets: activeTimeline?.imageAssets ?? [],
    sceneCount: activeTimeline?.scenes.length ?? 0,
  });

  metaRef.current = {
    duration,
    fps,
    width,
    height,
    audioCues: activeTimeline?.audioCues ?? [],
    imageAssets: activeTimeline?.imageAssets ?? [],
    sceneCount: activeTimeline?.scenes.length ?? 0,
  };

  const callbacksRef = useRef({ onCdpLoad, onCdpSeek });
  callbacksRef.current = { onCdpLoad, onCdpSeek };

  useEffect(() => {
    if (!registerCdpBridge || typeof window === "undefined") return;

    window.__KINTAX_LOAD__ = (
      ouiSource: string,
      assetMap?: Record<string, string>
    ): KintaxLoadResult => {
      const compiled = compileOpenUI(ouiSource);
      const dims = getAspectDimensions(compiled.aspect);
      const nextTheme = getTheme(compiled.theme);
      ensureThemeFonts(nextTheme);

      const nextMeta: KintaxStageMeta = {
        duration: compiled.duration,
        fps: compiled.fps,
        width: dims.width,
        height: dims.height,
        audioCues: compiled.audioCues,
        imageAssets: compiled.imageAssets,
        sceneCount: compiled.scenes.length,
      };
      metaRef.current = nextMeta;

      flushSync(() => {
        setBridgeTimeline(compiled);
        if (assetMap) {
          setBridgeAssets(assetMap);
        }
        setBridgeT(0);
        callbacksRef.current.onCdpLoad?.(ouiSource, compiled, assetMap);
      });

      return {
        ...nextMeta,
        aspect: compiled.aspect,
        theme: compiled.theme,
        warnings: compiled.warnings,
        errors: compiled.errors,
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
      return targetT;
    };

    window.__KINTAX_META__ = (): KintaxStageMeta => {
      return { ...metaRef.current };
    };

    return () => {
      delete window.__KINTAX_LOAD__;
      delete window.__KINTAX_SEEK__;
      delete window.__KINTAX_META__;
    };
  }, [registerCdpBridge]);

  const contextValue = useMemo<ClockContextValue>(
    () => ({
      t: currentT,
      fps,
      duration,
      aspect,
      theme,
      themeTokens,
      assets: activeAssets,
      timeline: activeTimeline,
      activeSceneIndex,
      width,
      height,
    }),
    [
      currentT,
      fps,
      duration,
      aspect,
      theme,
      themeTokens,
      activeAssets,
      activeTimeline,
      activeSceneIndex,
      width,
      height,
    ]
  );

  return (
    <ClockContext.Provider value={contextValue}>
      {children}
    </ClockContext.Provider>
  );
};
