# Kintax v2.5 — Ground-Truth Engine Context (`ENGINE_CONTEXT.md`)

Authoritative technical blueprint derived directly from the repository source files for Go CLI + MCP Server integration (`kintax mcp`, `kintax render`, `kintax inspect`) and `go:embed` bundling.

---

## 1. Project Overview & Dual-Mode Build

### Tech Stack (`package.json`)
- **Runtime / UI:** `react` `^19.0.1`, `react-dom` `^19.0.1`, `lucide-react` `^0.546.0`, `roughjs` `^4.6.6`
- **Build & Styling:** `vite` `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`, `tailwindcss` `^4.3.3`, `@tailwindcss/vite` `^4.3.3`, `autoprefixer` `^10.4.21`
- **Language & Tooling:** `typescript` `^7.0.2`, `tsx` `^4.21.0`, `@types/react` `^19.3.0`, `@types/react-dom` `^19.3.0`, `@types/node` `^22.14.0`
- **Other Installed Packages:** `@google/genai` `^2.4.0`, `dotenv` `^17.2.3`, `express` `^4.21.2`

### Vite Build & Cloudflare Pages Config
- **`vite.config.ts`:**
  - Mounts `react()` and `tailwindcss()`, aliases `@` to workspace root, dedupes `react` / `react-dom`, pre-bundles `react`, `react-dom`, `react-dom/client`, `lucide-react`.
  - Custom `copy-unbundled-src-assets` plugin copies `src/assets/` into `dist/src/assets/` on `closeBundle` so root-relative asset paths (e.g. `/src/assets/images/...`) resolve in production `dist/` and `go:embed` bundles.
  - Respects `process.env.DISABLE_HMR === "true"`.
- **`public/_redirects`:** Contains `/* /index.html 200` (copied directly to `dist/_redirects`) for Cloudflare Pages SPA fallback routing on `/studio` and `/docs`.
- **`index.html`:** Preloads Google Fonts (`Anton`, `Instrument Serif`, `Inter`, `JetBrains Mono`, `Playfair Display`, `Plus Jakarta Sans`, `Space Grotesk`, `Space Mono`, `Syne`) and loads `/src/main.tsx`.

### Dual-Mode Routing (`packages/renderer/App.tsx`)
`KintaxApp` reads `window.location.search` and `window.location.pathname`:

1. **Headless Capture Mode (`?headless=1`):**
   - Optional `?preset=<preset-id>` query param preloads any of the 5 presets (`editorial-cutout`, `midnight-saas-launch`, `koto-01-spec`, `katana-kinetic-hype`, `ai-product-keynote`); omitting `preset` mounts an empty `<Stage />` waiting for `window.__KINTAX_LOAD__`.
   - Renders `HeadlessApp`: a chromeless `100vw × 100vh` (`backgroundColor: "#000000"`, `overflow: "hidden"`) flex container wrapping `<StageClockProvider assets={PRESET_ASSET_MAP} registerCdpBridge={true}><Stage /></StageClockProvider>`.
   - Stage root DOM element selector: `[data-kintax-stage]` (with `data-theme="<ThemeName>"`, `data-aspect="<AspectRatio>"`, `data-letterbox="true|false"`, `.kintax-stage`, and `.aspect-16-9` | `.aspect-9-16` | `.aspect-1-1`).
   - Scene layer attributes: `.kx-scene-layer[data-scene-id="<id>"][data-scene-role="sole|incoming|outgoing"]`.
2. **Standard Web App Mode (No `headless=1`):**
   - `/` (default): `LandingView` — editorial product website with live auto-playing `<Stage />`, aspect switcher, 3-step architecture, 6-tool MCP grid, and preset cards.
   - `/studio` (or `/?preset=<id>`): `StudioPlayground` — `← Back` + `Docs` navigation, `script.oui` live editor + diagnostics drawer, 5 preset tabs (`lg`/`xl` sub-strip `< 2xl`, inline `>= 2xl`), `16:9` | `9:16` | `1:1` aspect switcher, `Stage` / `Inspect Sheet` (8-frame `F1..F8` contact sheet), `Simulate AI Streaming`, and timeline scrubber with scene + SFX cue markers.
   - `/docs`: `DocsView` — Quick Install, interactive MCP Agent Config tabs (`Antigravity (AGY)`, `Claude Code`, `Codex`, `OpenCode`, `Hermes`), OpenUI Lang reference, and Zero-Disk Render & Audio Pipeline guide.

---

## 2. Complete File Tree & Responsibility Map

### Root Config & Contracts
- `/package.json` — Scripts (`dev`, `build`, `preview`, `clean`, `lint`, `test`) and runtime/dev dependencies.
- `/tsconfig.json` — TypeScript `ES2022` / `ESNext` / `react-jsx` config with `@/*` path alias and `noEmit: true`.
- `/vite.config.ts` — Vite + Tailwind v4 build config and `copy-unbundled-src-assets` `dist/src/assets/` copy hook.
- `/index.html` — HTML entry point with Google Fonts preload and `/src/main.tsx` script tag.
- `/metadata.json` — Application metadata and capability declarations.
- `/public/_redirects` — Preserved SPA rewrite rule (`/* /index.html 200`).
- `/SKILL.md` — Kintax v2.5 Agentic Motion Director guide (self-verification loop, Profile A Editorial/Keynote & Profile B Hyper-Kinetic Hype, 7 themes, 14 transitions, SFX/asset pairing).
- `/CLI_MCP_CONTRACT.md` — Reference worker architecture (Chromium flags, `Page.captureScreenshot` → FFmpeg `image2pipe`, `adelay` + `amix` audio filter graph, CLI/MCP schemas).
- `/ENGINE_CONTEXT.md` — Ground-truth architecture and Go handoff specification.
- `/V2_5_UPGRADE_MANIFEST.md` — Exact merge blueprint separating created/modified v2.5 files from untouched protected paths (`packages/renderer/site/`, `public/`).
- `/README.md` — Repository overview highlighting Kintax v2.5 capabilities and commands.

### App Entry (`src/`)
- `/src/main.tsx` — Mounts React `createRoot` on `#root` and imports `./index.css`.
- `/src/App.tsx` — Re-exports `KintaxApp` from `../packages/renderer/App`.
- `/src/index.css` — Imports `tailwindcss`, `../packages/renderer/core/stage.css`, configures `@custom-variant dark`, sets base font (`Plus Jakarta Sans`).
- `/src/assets/images/` — Bundled showcase images (`editorial_cutout_studio_1797432696738.jpg`, `koto_hardware_device_1797432696458.jpg`, `koto_poster_detail_1797432696352.jpg`).

### Language Package (`packages/lang/`)
- `/packages/lang/types.ts` — Exports all AST node types (`AstValue`, `ParsedProgram`), 27 `ComponentTypeName` / `SUPPORTED_COMPONENTS`, `VALID_ASPECT_RATIOS` (3), `VALID_THEMES` (7), `VALID_TRANSITIONS` (14: `cut` + 13 animated), `VALID_ENTER_ANIMS` (14), `VALID_SEMANTIC_POINTS` (9), `FORBIDDEN_COORDINATE_PROPS`, 25 leaf `ComponentNode` interfaces, `PostFxConfig`, `CompiledScene`, `AudioCue`, `ImageAssetRef`, `CompilerDiagnostic`, and `CompiledTimeline`.
- `/packages/lang/parser.ts` — Exports `tokenize`, `parseOpenUI`, and `Token`; deterministic, non-throwing streaming parser that auto-recovers broken lines and ignores incomplete trailing statements (`isStreamingPartial`).
- `/packages/lang/compiler.ts` — Exports `compileAst` and `compileOpenUI`; resolves identifier references, detects circular refs and forbidden coordinate props (`left`/`right` permitted on `Split` and `CompareSplit`), raises positive scene durations `< 0.35s` to `0.35s`, parses `postFx` and `flashColor`, clamps transition overlaps to `<= 50%` of adjacent scenes, and collects sorted `audioCues` and `imageAssets`.
- `/packages/lang/prompt.ts` — Exports `getOpenUISystemPrompt` and `OpenUIPromptOptions`; compact (~750–950 token) v2.5 specification covering all 27 components, 7 themes, 14 transitions, 14 enters, `PostFX`, `Camera` shake props, both pacing profiles, and a valid compilable 2-scene example.
- `/packages/lang/index.ts` — Barrel re-exporting `./types`, `./parser`, `./compiler`, `./prompt`, plus `SAMPLE_COMPLETE_OUI`, `SAMPLE_BROKEN_OUI`, and `SAMPLE_STREAMING_PARTIAL_OUI`.
- `/packages/lang/lang.test.ts` — Node `test` suite verifying v2/v2.5 compilation, error recovery, streaming safety, circular refs, and `getOpenUISystemPrompt`.

### Renderer Core (`packages/renderer/core/`)
- `/packages/renderer/core/physics.ts` — Exports analytical damped harmonic `spring()` (`SPRING_PRESETS`: `snappy`, `bouncy`, `editorial`, `heavy`), easings (`linear`, `easeOutCubic`, `easeOutExpo`, `easeInOutQuint`, `easeOutBack`), `clamp`, `lerp`, `remap`, `stagger`, `seededRandom` / `deterministicUnit`, `getEnterStyle` / `enterStyleToCss` (all 14 enters incl. `stretch-x`, `slam-blur`, `flip-3d`, `glitch-cut`), `getImpactShake` (`ImpactShakeResult`), `getVelocityBlur`, `getTypewriterText`, and `getScrambleText`.
- `/packages/renderer/core/themes.ts` — Exports `ThemeTokens`, `THEMES`, `getTheme`, and `ensureThemeFonts` for all 7 themes (`editorial-light`, `nothing-mono`, `midnight-saas`, `poster-pop`, `katana-crimson`, `apple-keynote`, `cyber-terminal`) with `--kx-bloom` support.
- `/packages/renderer/core/clock.tsx` — Exports `StageClockProvider`, `useClock`, `getAspectDimensions`, `getAspectClassName`, `KintaxStageMeta`, `KintaxLoadResult`, `ClockContextValue`, and attaches `window.__KINTAX_LOAD__`, `window.__KINTAX_SEEK__`, and `window.__KINTAX_META__`.
- `/packages/renderer/core/stage.css` — Container-query motion CSS (`container-type: size` on `.kintax-stage`, fluid `--kx-text-*`, `--kx-pad-*`, `--kx-gap-*` tokens, `.kx-letterbox-bar`, backdrop pattern classes). Zero `@keyframes` or CSS transitions.
- `/packages/renderer/core/index.ts` — Barrel re-exporting `./physics`, `./themes`, and `./clock`.
- `/packages/renderer/core/core.test.ts` — Node `test` suite verifying spring physics, enter styles, impact shake, velocity blur, 7 themes, and aspect dimensions.

### Renderer Components (`packages/renderer/components/`)
- `/packages/renderer/components/Stage.tsx` — Exports `Stage`, `resolveActiveScenes`, `ActiveSceneEntry`. Renders hidden SVG `<defs>` (`#kx-blur-x`, `#kx-blur-y`, `#kx-chromatic`), overlapping active scenes, global `SubtitleTrackView`, and global `PostFX` layers (`bloom`, `vignette`, `grain`, `letterbox`).
- `/packages/renderer/components/Scene.tsx` — Exports `SceneView`, `getTransitionStyles`, `SceneRole`, `TransitionStyleResult`. Implements all 14 transitions (`cut`, `fade`, `wipe-up`, `wipe-left`, `iris`, `blinds`, `zoom-punch`, `morph-blur`, `whip-left`, `whip-right`, `whip-up`, `flash-slam` with screen flash overlay, `split-curtain`, `shutter-slice`), subtitle safe bottom padding, and lifts top-level `VideoClip` nodes behind foreground overlays.
- `/packages/renderer/components/context.tsx` — Exports `SceneContext` and `useSceneTime()` (`localT = clock.t - scene.sceneStartTime`).
- `/packages/renderer/components/Camera.tsx` — Exports `CameraRig`, `CameraRigProps`, and `computeCameraTransform`; supports `whip-zoom`, deterministic `shakeAt` / `shakeIntensity` / `shakeDuration`, Ken Burns, pan/tilt, handheld drift, and rack-focus blur (`rackBlurFrom` → `rackBlurTo`).
- `/packages/renderer/components/Backdrop.tsx` — Exports `BackdropRenderer` and `BackdropRendererProps`; renders all 19 backdrop variants including `perspective-grid` (3D receding CSS wireframe floor), `bokeh-particles` (18 deterministic blurred orbs), `spotlight-sweep` (conic beam), and `flash-strobe` (rhythmic contrast pulse).
- `/packages/renderer/components/Layouts.tsx` — Exports `CenterStackView`, `SplitView`, `BentoGridView`, `PosterGridView`. Auto-reflows portrait `9:16` layouts cleanly via `useSceneTime().aspect` and treats self-framed cards (`MediaCutout`, `DeviceFrame`, `CodeBlock`, `Chart`, `TimelineUI`, `ChatBubble`, `CompareSplit`, `AudioWave`) cleanly inside `BentoGrid`.
- `/packages/renderer/components/KineticText.tsx` — Exports `KineticTextView` and `getVariantTypography`; adds `poster-slam`, `outline-stroke`, `viewfinder` corner brackets, `bloom`, word/char/line/none staggers, `typewriter`, `scramble`, and highlight styles (`marker`, `underline`, `pill`, `accent`, `glow`).
- `/packages/renderer/components/Badge.tsx` — Exports `BadgeView`.
- `/packages/renderer/components/Ticker.tsx` — Exports `TickerView`.
- `/packages/renderer/components/SubtitleTrack.tsx` — Exports `SubtitleTrackView`.
- `/packages/renderer/components/MediaCutout.tsx` — Exports `MediaCutoutView`.
- `/packages/renderer/components/VideoClip.tsx` — Exports `VideoClipView`.
- `/packages/renderer/components/MetricCounter.tsx` — Exports `MetricCounterView`.
- `/packages/renderer/components/Chart.tsx` — Exports `ChartView`.
- `/packages/renderer/components/DeviceFrame.tsx` — Exports `DeviceFrameView`.
- `/packages/renderer/components/CodeBlock.tsx` — Exports `CodeBlockView`.
- `/packages/renderer/components/SketchAnnotate.tsx` — Exports `SketchAnnotateView`, `buildSketchPaths`, `hashStringToSeed`.
- `/packages/renderer/components/GlowOrb.tsx` — Exports `GlowOrbView`.
- `/packages/renderer/components/CursorClick.tsx` — Exports `CursorClickView`, `computeCursorClickState`, `computeTargetAnchorPct`, `computeTargetClickPressScale`, `CursorClickState`, `RectLike`, `StagePointPct`.
- `/packages/renderer/components/NodeFlow.tsx` — Exports `NodeFlowView`, `computeNodeFlowState`, `NodeFlowState`.
- `/packages/renderer/components/TimelineUI.tsx` — Exports `TimelineUIView`, `computeTimelinePlayhead`.
- `/packages/renderer/components/VectorStage.tsx` — Exports `VectorStageView`, `computeVectorStageMetrics`, `VectorStageMetrics` (`starburst`, `radar`, `bezier-editor`, `wireframe-cube`, `orbit-rings`, `wave-ribbon`).
- `/packages/renderer/components/AudioWave.tsx` — Exports `AudioWaveView`, `computeAudioWaveLevels` (`bars`, `oscilloscope`, `radial`).
- `/packages/renderer/components/ChatBubble.tsx` — Exports `ChatBubbleView`, `computeChatBubbleState`, `ChatBubbleState`.
- `/packages/renderer/components/CompareSplit.tsx` — Exports `CompareSplitView`, `computeCompareSplitRatio`.
- `/packages/renderer/components/RendererRegistry.tsx` — Exports `RendererRegistry` and `RendererRegistryList` exhaustively covering all 25 `ComponentNode` types.
- `/packages/renderer/components/ComponentRenderer.tsx` — Re-exports `RendererRegistry` as `ComponentNodeRenderer` and `RendererRegistryList` as `ComponentListRenderer`.
- `/packages/renderer/components/KintaxLogo.tsx` — Exports `KintaxLogo`.
- `/packages/renderer/components/index.ts` — Barrel exporting all renderer components and deterministic state helpers.
- `/packages/renderer/components/batch1.test.ts` — Node `test` suite for Stage, Scene transitions, Camera shake, and KineticText variants.
- `/packages/renderer/components/batch2.test.ts` — Node `test` suite for Rough.js, VideoClip, all 7 v2.5 studio components, and Stage SSR across `16:9` and `9:16`.

### Renderer App, Presets & Protected Site (`packages/renderer/`)
- `/packages/renderer/presets.ts` — Exports `PRESET_ASSET_MAP`, `PRESETS` (5 presets: `editorial-cutout`, `midnight-saas-launch`, `koto-01-spec`, `katana-kinetic-hype`, `ai-product-keynote`), and `PresetDefinition`.
- `/packages/renderer/presets.test.ts` — Verifies all 5 showcase presets compile with 0 errors and 0 warnings.
- `/packages/renderer/App.tsx` — Exports `KintaxApp` (default export) hosting `HeadlessApp`, `LandingView`, `StudioPlayground`, and `DocsView`.
- `/packages/renderer/site/*` — Untouched protected product landing/docs site (`AgentLogos.tsx`, `SiteNavbar.tsx`, `SiteFooter.tsx`, `LandingView.tsx`, `DocsView.tsx`).

---

## 3. OpenUI Lang v2.5 Specification (Exact Truth)

### Grammar & Streaming Rules (`packages/lang/parser.ts` & `compiler.ts`)
- **Statements:** Declarations `ident = Expr(...)` and expressions. Root composition defines `root = Video(..., scenes=[s1, s2, ...])`.
- **Literals:** Strings (`"..."`, `'...'`, `` `...` ``), numbers, booleans, durations (`<num>s`, `<num>ms`), arrays `[...]`, objects `{ key: value }`, identifier refs, calls `Component(...)`, comments (`#`, `//`, `/* */`).
- **Forbidden Props (`FORBIDDEN_COORDINATE_PROPS`):** `x`, `y`, `width`, `height`, `left`, `top`, `right`, `bottom` emit `FORBIDDEN_COORDINATE_PROP` — **except** `left` and `right` on `Split(...)` and `CompareSplit(...)`.
- **Minimum Scene Duration:** Non-positive `<= 0` clamps to `0.5s` (`INVALID_SCENE_DURATION` error); positive `< 0.35s` clamps up to `0.35s` (`INVALID_SCENE_DURATION` warning).
- **Transition Overlap Clamping:** Adjacent scene `i > 0` starts at `prevEnd - overlap`, where `overlap = Math.min(transitionDuration, prev.duration * 0.5, curr.duration * 0.5)`. Exceeding `50%` emits `TRANSITION_DURATION_CLAMPED` warning.

### Enum Values (`packages/lang/types.ts`)
- **`AspectRatio` (`VALID_ASPECT_RATIOS`, 3):** `"16:9" | "9:16" | "1:1"`
- **`ThemeName` (`VALID_THEMES`, 7):** `"editorial-light" | "nothing-mono" | "midnight-saas" | "poster-pop" | "katana-crimson" | "apple-keynote" | "cyber-terminal"`
- **`TransitionType` (`VALID_TRANSITIONS`, 14 = `cut` + 13 animated):** `"cut" | "fade" | "wipe-up" | "wipe-left" | "iris" | "blinds" | "zoom-punch" | "morph-blur" | "whip-left" | "whip-right" | "whip-up" | "flash-slam" | "split-curtain" | "shutter-slice"`
- **`EnterAnim` (`VALID_ENTER_ANIMS`, 14):** `"none" | "spring-up" | "spring-scale" | "fade-blur" | "mask-rise" | "slide-left" | "slide-right" | "pop-tilt" | "typewriter" | "scramble" | "stretch-x" | "slam-blur" | "flip-3d" | "glitch-cut"`
- **`SemanticPoint` (`VALID_SEMANTIC_POINTS`, 9):** `"top-left" | "top-center" | "top-right" | "center-left" | "center" | "center-right" | "bottom-left" | "bottom-center" | "bottom-right"`
- **`SpacingToken`:** `"none" | "xs" | "sm" | "md" | "lg" | "xl"`

### `CompiledTimeline` & `CompiledScene` (`packages/lang/types.ts`)
- `CompiledTimeline`: `{ duration, fps, aspect, theme, title?, bgm?, bgmVolume, postFx?: PostFxConfig, scenes, subtitles?, audioCues, imageAssets, warnings, errors, isStreamingPartial }`
- `PostFxConfig`: `{ bloom?: number; chromatic?: number; grain?: number; vignette?: number; letterbox?: boolean }`
- `CompiledScene`: `{ id, index, duration, startTime, endTime, transition, transitionDuration, padding, flashColor?, camera?, backdrop?, sfx?, sfxVolume?, subtitles?, children }`

### Complete 27-Component Summary (`SUPPORTED_COMPONENTS`)
1–20 (v2 Core): `Video`, `Scene`, `Camera` (`+whip-zoom`, `shakeAt`, `shakeIntensity`, `shakeDuration`), `Backdrop` (`+perspective-grid`, `bokeh-particles`, `spotlight-sweep`, `flash-strobe`), `CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `KineticText` (`+poster-slam`, `outline-stroke`, `viewfinder`, `bloom`), `Badge`, `Ticker`, `SubtitleTrack`, `MediaCutout`, `MetricCounter`, `Chart`, `DeviceFrame`, `CodeBlock`, `SketchAnnotate`, `GlowOrb`, `VideoClip`.

21–27 (v2.5 Studio Motion Components):
- `CursorClick(target?: string, clickAt?: number, label?: string, opts?: { from?: SemanticPoint, to?: SemanticPoint, style?: "pointer"|"crosshair"|"dot", rippleColor?, ... })`
- `NodeFlow(nodes: [{id?, label, sublabel?, icon?, tone?}], direction: "horizontal"|"vertical", beamStyle: "solid"|"dashed"|"pulse", activeIndex: number)`
- `TimelineUI(tracks: [{label, start, end, color?, keyframes}], playheadSpeed: number, title?)`
- `VectorStage(preset: "starburst"|"radar"|"bezier-editor"|"wireframe-cube"|"orbit-rings"|"wave-ribbon", color?, secondaryColor?, speed, label?, intensity)`
- `AudioWave(style: "bars"|"oscilloscope"|"radial", bars, intensity, color?, label?)`
- `ChatBubble(prompt, reply?, sender?, assistant?, typing, bubbleTheme: "dark"|"light")`
- `CompareSplit(leftLabel?, rightLabel?, sweepFrom, sweepTo, left: ComponentNode[], right: ComponentNode[])`

---

## 4. Deterministic Engine & Headless CDP Bridge Contract

Registered by `<StageClockProvider registerCdpBridge={true}>` in `/packages/renderer/core/clock.tsx` (unchanged signatures from v2.0):

```ts
window.__KINTAX_LOAD__(
  ouiSource: string,
  assetMap?: Record<string, string>
): KintaxLoadResult

window.__KINTAX_SEEK__(timeInSeconds: number): Promise<number>

window.__KINTAX_META__(): KintaxStageMeta

window.__KINTAX_AUDIT__(): KintaxAuditResult
```

- `getAspectDimensions`: `"16:9"` → `1920×1080`, `"9:16"` → `1080×1920`, `"1:1"` → `1080×1080`.
- `window.__KINTAX_SEEK__` calls React `flushSync`, updates `VideoClip` frames synchronously via `useLayoutEffect`, and awaits `waitForStageMediaReady(2500)` (`document.fonts.ready` + `<img>` decode + `<video>` readyState) plus post-layout `requestAnimationFrame` frames.
- `window.__KINTAX_AUDIT__()` inspects the active `sole` scene for text clipping, safe-area violations (`6%`), pairwise text overlaps, and bottom `14%` caption-zone overlaps (ignoring parent/child pairs, `data-audit-ignore="true"` elements, cursors, SketchAnnotate strokes, decorative layers, and active transition frames).

---

## 5. Build & Test Commands

```bash
npm install
npm test        # runs all 6 node:test suites via tsx (43 tests)
npm run lint    # tsc --noEmit
npm run build   # Vite build -> dist/ (with _redirects & dist/src/assets/)
```
