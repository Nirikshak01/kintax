# Kintax v3.4.7 — CLI & MCP Bridge Contract (`CLI_MCP_CONTRACT.md`)

Technical specification and reference worker contract for Phase 2 CLI (`kintax render`, `kintax inspect`, `kintax mcp`) and MCP tool integrations.

---

## 1. End-to-End Pipeline Architecture

```text
  [.oui script] ──► compileOpenUI() ──► Resolve imageAssets (Monid asset:// / local)
                                    └──► Resolve audioCues + bgm (Audio JSON Manifest)
        │
        ▼
  [Single Persistent Chromium Tab]  ──► http://localhost:3000/?headless=1
        │  window.__KINTAX_LOAD__(ouiSource, assetMap)
        │  window.__KINTAX_META__()
        │  for i in 0..totalFrames-1:
        │    await window.__KINTAX_SEEK__(i / fps)
        │    CDP Page.captureScreenshot({ format: "jpeg", quality: 92 })
        ▼  Buffer.from(data, "base64") -> pipe:0 (ZERO temp image files on disk)
  [Single-Pass FFmpeg Encoder]
        │  Video input: -f image2pipe -vcodec mjpeg -framerate <fps> -i pipe:0
        │  Audio inputs: BGM + N SFX cues mixed via filter_complex (adelay + amix)
        ▼
  [Final .mp4 (H.264 yuv420p + AAC)]
```

---

## 2. Browser Runtime & Headless Bridge Contract

The Vite app exposes headless capture mode at `/?headless=1`, rendering only the full-bleed chromeless `<Stage />` and registering 3 synchronous/promise bridge methods on `window` (see `packages/renderer/core/clock.tsx`):

```ts
export interface KintaxStageMeta {
  duration: number;
  fps: number;
  width: number;  // 16:9 -> 1920, 9:16 -> 1080, 1:1 -> 1080
  height: number; // 16:9 -> 1080, 9:16 -> 1920, 1:1 -> 1080
  audioCues: Array<{
    time: number;     // global timestamp in seconds
    sfx: string;      // SFX key from .oui script
    volume?: number;  // 0..1
    sceneId?: string;
    source?: string;
  }>;
  imageAssets: Array<{
    id: string;
    query?: string;
    src?: string;
    sceneId?: string;
  }>;
  sceneCount: number;
}

interface Window {
  __KINTAX_LOAD__(
    ouiSource: string,
    assetMap?: Record<string, string>
  ): KintaxStageMeta & {
    aspect: "16:9" | "9:16" | "1:1";
    theme: "editorial-light" | "nothing-mono" | "midnight-saas" | "poster-pop";
    warnings: Array<{ code: string; message: string; line?: number }>;
    errors: Array<{ code: string; message: string; line?: number }>;
  };

  __KINTAX_SEEK__(timeInSeconds: number): Promise<number>;

  __KINTAX_META__(): KintaxStageMeta;
}
```

### Synchronization Guarantees
1. `__KINTAX_LOAD__` compiles the `.oui` source, triggers theme Google Font loading (`ensureThemeFonts`), and flushes React state synchronously via `ReactDOM.flushSync`.
2. `__KINTAX_SEEK__(t)` clamps `t` to `[0, duration]`, flushes React state synchronously via `flushSync`, and awaits `document.fonts.ready` + all `<img data-kintax-stage>` decode promises (`waitForStageMediaReady`) before resolving so CDP captures the exact deterministic frame with zero half-painted fonts or images.

---

## 3. Single Chromium Instance Configuration (4GB RAM Linux Optimized)

Launch Chromium once at worker startup and keep a single tab warm (`?headless=1`) across frames (and across consecutive MCP tool invocations):

```ts
import { chromium, type Browser, type CDPSession, type Page } from "playwright";

export const CHROMIUM_ARGS_4GB = [
  "--headless=new",
  "--disable-gpu",
  "--disable-dev-shm-usage",
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
  "--disable-extensions",
  "--mute-audio",
] as const;

export async function launchKintaxWorkerTab(stageUrl: string): Promise<{
  browser: Browser;
  page: Page;
  cdp: CDPSession;
}> {
  const browser = await chromium.launch({
    headless: true,
    args: [...CHROMIUM_ARGS_4GB],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });

  const page = await context.newPage();
  await page.goto(`${stageUrl.replace(/\/$/, "")}/?headless=1`, {
    waitUntil: "networkidle",
  });

  const cdp = await context.newCDPSession(page);
  return { browser, page, cdp };
}
```

---

## 4. Zero-Disk Frame Capture & FFmpeg Pipe Loop

Every frame is captured directly to memory via CDP and streamed into `ffmpeg` `stdin` using MJPEG `image2pipe`. **Zero PNG/JPEG files are ever written to disk.**

```ts
import { spawn } from "node:child_process";

async function writeFrameWithBackpressure(
  stream: NodeJS.WritableStream,
  chunk: Buffer
): Promise<void> {
  if (!stream.write(chunk)) {
    await new Promise<void>((resolve) => stream.once("drain", resolve));
  }
}

export async function renderOuiToMp4(opts: {
  page: Page;
  cdp: CDPSession;
  ouiSource: string;
  assetMap: Record<string, string>;
  outputPath: string;
  audioArgs: string[]; // built by buildAudioFilterArgs() below
}): Promise<void> {
  const { page, cdp, ouiSource, assetMap, outputPath, audioArgs } = opts;

  // 1. Load & compile script inside headless stage
  const loadRes = await page.evaluate(
    ([src, assets]) => window.__KINTAX_LOAD__!(src, assets),
    [ouiSource, assetMap] as const
  );
  if (loadRes.errors.length > 0) {
    throw new Error(`OpenUI compile failed: ${loadRes.errors[0].message}`);
  }

  // 2. Read authoritative timeline metadata & resize viewport exactly to stage aspect
  const meta = await page.evaluate(() => window.__KINTAX_META__!());
  await page.setViewportSize({ width: meta.width, height: meta.height });

  const totalFrames = Math.max(1, Math.ceil(meta.duration * meta.fps));

  // 3. Spawn single-pass FFmpeg encoder reading MJPEG frames from stdin (pipe:0)
  const ffmpegArgs = [
    "-y",
    "-f", "image2pipe",
    "-vcodec", "mjpeg",
    "-framerate", String(meta.fps),
    "-i", "pipe:0",
    ...audioArgs,
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "18",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    outputPath,
  ];

  const ffmpeg = spawn("ffmpeg", ffmpegArgs, {
    stdio: ["pipe", "inherit", "pipe"],
  });

  const stderrChunks: Buffer[] = [];
  ffmpeg.stderr.on("data", (d: Buffer) => stderrChunks.push(d));

  const exitPromise = new Promise<void>((resolve, reject) => {
    ffmpeg.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited ${code}: ${Buffer.concat(stderrChunks).toString()}`));
    });
    ffmpeg.on("error", reject);
  });

  // 4. Deterministic frame-by-frame seek + CDP screenshot -> pipe:0
  for (let i = 0; i < totalFrames; i++) {
    const t = Number((i / meta.fps).toFixed(6));
    await page.evaluate((sec) => window.__KINTAX_SEEK__!(sec), t);

    const { data } = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 92,
      fromSurface: true,
    });

    await writeFrameWithBackpressure(ffmpeg.stdin, Buffer.from(data, "base64"));
  }

  ffmpeg.stdin.end();
  await exitPromise;
}
```

---

## 5. Single-Pass FFmpeg Audio Mix (`adelay` + `amix` + Ducked BGM)

Using `meta.audioCues` (`__KINTAX_META__`) and the resolved `bgm` track from the user's audio manifest JSON, mix all timed SFX hits + looped, ducked BGM in the **exact same FFmpeg pass** as the video encode:

```ts
export interface ResolvedAudioInput {
  bgmPath?: string;
  bgmVolume: number; // default 0.32
  cues: Array<{
    time: number;
    filePath: string;
    volume?: number; // default 0.85
  }>;
}

export function buildAudioFilterArgs(
  durationSec: number,
  audio: ResolvedAudioInput
): string[] {
  const inputs: string[] = [];
  const filterChains: string[] = [];
  const mixLabels: string[] = [];

  let nextInputIdx = 1; // 0 is reserved for video pipe:0

  // 1. Optional looped + ducked BGM bed with smooth 0.4s tail fade-out
  if (audio.bgmPath) {
    const bgmIdx = nextInputIdx++;
    inputs.push("-stream_loop", "-1", "-i", audio.bgmPath);
    const fadeOutStart = Math.max(0, durationSec - 0.45).toFixed(3);
    filterChains.push(
      `[${bgmIdx}:a]atrim=0:${durationSec.toFixed(3)},asetpts=PTS-STARTPTS,` +
        `volume=${audio.bgmVolume.toFixed(2)},` +
        `afade=t=out:st=${fadeOutStart}:d=0.45[bgm]`
    );
    mixLabels.push("[bgm]");
  }

  // 2. Deterministic SFX cues delayed to exact millisecond timestamp
  audio.cues.forEach((cue, i) => {
    const sfxIdx = nextInputIdx++;
    const delayMs = Math.max(0, Math.round(cue.time * 1000));
    const vol = (cue.volume ?? 0.85).toFixed(2);
    inputs.push("-i", cue.filePath);
    filterChains.push(
      `[${sfxIdx}:a]adelay=${delayMs}|${delayMs},volume=${vol}[sfx${i}]`
    );
    mixLabels.push(`[sfx${i}]`);
  });

  if (mixLabels.length === 0) {
    return ["-an"];
  }

  // 3. Single-pass mix + gentle brickwall limiter
  if (mixLabels.length === 1) {
    const rawLabel = mixLabels[0];
    filterChains.push(`${rawLabel}alimiter=limit=0.95[aout]`);
  } else {
    filterChains.push(
      `${mixLabels.join("")}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`
    );
  }

  return [
    ...inputs,
    "-filter_complex", filterChains.join(";"),
    "-map", "0:v",
    "-map", "[aout]",
    "-c:a", "aac",
    "-b:a", "192k",
    "-shortest",
  ];
}
```

---

## 6. Inspect Sheet Capture (`kintax inspect`)

Instead of encoding all `duration * fps` frames, `kintax inspect` seeks **8 evenly spaced timestamps** (`frac = 0.06 + (idx / 7) * 0.88`), captures 8 JPEG buffers at scaled inspection dimensions (e.g., `480px` long edge), and composites a `4x2` contact sheet grid in a single FFmpeg `hstack`/`vstack` (or `xstack`) pass (`< 400ms` total) so AI agents visually verify layout balance before full MP4 export.

---

## 7. CLI Commands & MCP Tool Contracts

### CLI Subcommands
- `kintax render <script.oui> -o <out.mp4> [--aspect 16:9|9:16|1:1] [--chunked] [--resume] [--cache <dir>] [--voiceover <audio>] [--fit-policy pad-audio|pad-video|trim|strict]`
  - Compiles `.oui`, resolves `imageAssets` + `audioCues` + `bgm` + unmuted `VideoClip` audio, and renders via zero-disk MJPEG pipe (auto-enables chunked scene caching to `.kintax/cache/scenes` for durations `> 45s`).
- `kintax clip <input.mp4> -o <out.oui> [--render <out.mp4>] [--aspect 9:16|16:9|1:1] [--caption-style hormozi|clean-pill|neon-pop|karaoke-bar|editorial] [--trim-silence] [--auto-zoom] [--theme <name>]`
  - Probes media via `ffprobe`, optionally trims dead air via `silencedetect`, transcribes word-level timings into `WordHighlightCaptions`, optionally adds `Camera` auto-zoom keyframes + `autoSfx: true`, writes editable `.oui`, and optionally renders immediately.
- `kintax inspect <script.oui> -o <sheet.jpg> [--frames 8] [--aspect 16:9|9:16|1:1]`
  - Renders the 8-frame QA contact sheet for visual verification.
- `kintax mcp [--stage-url http://localhost:3000] [--manifest audio.json]`
  - Starts stdio MCP server with 16 tools (including `kintax_clip`) and embedded `v3.4.7` schema prompt.

### MCP Tool Definitions (Key Tools)

| Tool Name | Input Schema | Output Contract |
| --- | --- | --- |
| `kintax_validate` | `{ ouiSource: string }` | `{ valid: boolean, duration, fps, aspect, theme, scenesCount, audioCues, imageAssets, errors, warnings }` |
| `kintax_inspect` | `{ ouiSource: string, aspect?: "16:9" \| "9:16" \| "1:1", frames?: number }` | Base64 JPEG `4x2` contact sheet (`image/jpeg`) + per-frame timestamps `t1..t8` and active `sceneId`s |
| `kintax_render` | `{ ouiSource: string, outputPath: string, aspect?: "16:9" \| "9:16" \| "1:1", assetMap?: Record<string, string> }` | `{ outputPath, duration, totalFrames, width, height, audioCuesMixed, renderTimeMs }` |
| `kintax_clip` | `{ inputPath: string, outputOuiPath?: string, renderOutPath?: string, aspect?: "9:16" \| "16:9" \| "1:1", captionStyle?: string, trimSilence?: boolean, autoZoom?: boolean }` | `{ inputPath, outputOuiPath, sourceDuration, outputDuration, segmentCount, wordCount, segments, warnings }` |
