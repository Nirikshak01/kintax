# Kintax v3.4.8 — Ground-Truth Engine Context (`ENGINE_CONTEXT.md`)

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
   - Optional `?preset=<preset-id>` query param preloads any of the 9 presets (`editorial-cutout`, `midnight-saas-launch`, `koto-01-spec`, `katana-kinetic-hype`, `ai-product-keynote`, `live-agent-workflow`, `canvas-resize-demo`, `v34-motion-reel`, `v342-director-cut`); omitting `preset` mounts an empty `<Stage />` waiting for `window.__KINTAX_LOAD__`.
   - Renders `HeadlessApp`: a chromeless `100vw × 100vh` (`backgroundColor: "#000000"`, `overflow: "hidden"`) flex container wrapping `<StageClockProvider assets={PRESET_ASSET_MAP} registerCdpBridge={true}><Stage /></StageClockProvider>`.
   - Stage root DOM element selector: `[data-kintax-stage]` (with `data-theme="<ThemeName>"`, `data-aspect="<AspectRatio>"`, `data-letterbox="true|false"`, `.kintax-stage`, and `.aspect-16-9` | `.aspect-9-16` | `.aspect-1-1`).
   - Scene layer attributes: `.kx-scene-layer[data-scene-id="<id>"][data-scene-role="sole|incoming|outgoing"]`.
2. **Standard Web App Mode (No `headless=1`):**
   - `/` (default): `LandingView` — editorial product website with live auto-playing `<Stage />`, aspect switcher, 3-step architecture, 6-tool MCP grid, and preset cards.
   - `/studio` (or `/?preset=<id>`): `StudioPlayground` — `← Back` + `Docs` navigation, `script.oui` live editor + diagnostics drawer, 9 preset tabs (`lg`/`xl` sub-strip `< 2xl`, inline `>= 2xl`), `16:9` | `9:16` | `1:1` aspect switcher, `Stage` / `Inspect Sheet` (8-frame `F1..F8` contact sheet), `Simulate AI Streaming`, and timeline scrubber with scene + SFX cue markers.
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
- `/SKILL.md` — Kintax v3.4.8 Agentic Motion Director guide (73 components, 14 themes, 32 transitions, 28 enters, 23 effects, 3 motion presets, 19 backdrops, brand tokens, verified SFX/BGM IDs, VO/BGM loudness rule, and 6 CI-verified recipes; synced with `skill-sync.test.ts`).
- `/CLI_MCP_CONTRACT.md` — Reference worker architecture (Chromium flags, `Page.captureScreenshot` → FFmpeg `image2pipe`, `adelay` + `amix` audio filter graph, CLI/MCP schemas).
- `/ENGINE_CONTEXT.md` — Ground-truth architecture and Go handoff specification.
- `/docs/color-audit.md` — Complete Phase 0 audit of hardcoded colors replaced with `--kx-*` tokens.
- `/V2_5_UPGRADE_MANIFEST.md` — Archived v2.5 merge log (superseded by `README.md` and `ENGINE_CONTEXT.md`).
- `/MERGE_NOTES.md` — Archived v3.0.0/v3.0.1 bugfix log (superseded by `README.md` and `ENGINE_CONTEXT.md`).
- `/README.md` — Repository overview highlighting Kintax v3.4.8 capabilities and commands.

### App Entry (`src/`)
- `/src/main.tsx` — Mounts React `createRoot` on `#root` and imports `./index.css`.
- `/src/App.tsx` — Re-exports `KintaxApp` from `../packages/renderer/App`.
- `/src/index.css` — Imports `tailwindcss`, `../packages/renderer/core/stage.css`, configures `@custom-variant dark`, sets base font (`Plus Jakarta Sans`).
- `/src/assets/images/` — Bundled showcase images (`editorial_cutout_studio_1797432696738.jpg`, `koto_hardware_device_1797432696458.jpg`, `koto_poster_detail_1797432696352.jpg`).

### Language Package (`packages/lang/`)
- `/packages/lang/types.ts` — Exports all AST node types (`AstValue`, `ParsedProgram`), **41** `ComponentTypeName` / `SUPPORTED_COMPONENTS`, `VALID_ASPECT_RATIOS` (**3**), `VALID_THEMES` (**14**), `VALID_TRANSITIONS` (**22**), `VALID_ENTER_ANIMS` (**18**), `VALID_EXIT_ANIMS` (**4**), `VALID_SURFACE_STYLES` (**3**), `VALID_IDLE_ANIMS` (**4**), `VALID_SCENE_EFFECTS` (**11**), `VALID_EFFECT_RAMPS` (**3**), `VALID_SEMANTIC_POINTS` (**9**), `FORBIDDEN_COORDINATE_PROPS`, all component node interfaces (incl. `CursorDragNode`, `SelectionBoxResize`), `PostFxConfig`, `CompiledScene`, `AudioCue`, `ImageAssetRef`, `CompilerDiagnostic`, and `CompiledTimeline`.
- `/packages/lang/targets.ts` — Shared pure module exporting `computeGridItemTiming`, `PART_MAP`, `partId`, `parseTargetRef`, `getValidPartsForNode`, `getSubTargetIdsForNode`, `formatInvalidPartError`, and `resolveTargetRef`.
- `/packages/lang/library.ts` — Official `@openuidev/lang-core` positional Zod definitions for all 41 components (`kintaxLibrary`).
- `/packages/lang/parser.ts` — Exports `tokenize`, `parseOpenUI`, and `Token`; deterministic, non-throwing streaming parser that auto-recovers broken lines and ignores incomplete trailing statements (`isStreamingPartial`).
- `/packages/lang/compiler.ts` — Exports `compileAst` and `compileOpenUI`; resolves identifier references, validates semantic sub-targets (`INVALID_TARGET_PART`), unifies grid timing via `computeGridItemTiming`, detects circular refs and forbidden coordinate props, clamps transition overlaps to `<= 50%`, and collects sorted `audioCues` and `imageAssets`.
- `/packages/lang/brand.ts` — v3.4.8 brand token resolution, derived palette synthesis, WCAG 4.5:1 / 3:1 contrast auto-correction + warning diagnostics, offline font validation, and `glow` scaling (defaults to `0` when `brand` is provided).
- `/packages/lang/prompt.ts` — Exports `getOpenUISystemPrompt` and `getOpenUISchemaCatalog` (`schemaVersion: "3.4.8"`, incl. `motionPresets`), library-generated directly from `kintaxLibrary`.
- `/packages/lang/index.ts` — Barrel re-exporting `./types`, `./parser`, `./compiler`, `./prompt`, `./library`, `./targets`, and sample programs.
- `/packages/lang/lang.test.ts` — Node `test` suite verifying compilation, sub-target validation, `SKILL.md` recipes, error recovery, and `getOpenUISystemPrompt`.

### Renderer Core (`packages/renderer/core/`)
- `/packages/renderer/core/physics.ts` — Exports analytical damped harmonic `spring()` (`SPRING_PRESETS`), `MOTION_PRESETS` (`calm`, `snappy`, `bouncy`), `resolveMotionPreset`, easings, `clamp`, `lerp`, `remap`, `stagger`, `seededRandom` / `deterministicUnit`, `getEnterStyle` (motion-preset aware), `getImpactShake`, `getVelocityBlur`, `getTypewriterText`, and `getScrambleText`.
- `/packages/renderer/core/themes.ts` — Exports `ThemeTokens`, `THEMES`, `getTheme`, `resolveBrandTheme`, and `ensureThemeFonts` for all 14 curated themes with `--kx-glow`, semantic status vars, and `--kx-bloom` support.
- `/packages/renderer/core/clock.tsx` — Exports `StageClockProvider`, `useClock`, `getAspectDimensions`, `getAspectClassName`, `KintaxStageMeta`, `KintaxLoadResult`, `ClockContextValue`, and attaches `window.__KINTAX_LOAD__`, `window.__KINTAX_SEEK__`, and `window.__KINTAX_META__`.
- `/packages/renderer/core/stage.css` — Container-query motion CSS (`container-type: size` on `.kintax-stage`, fluid `--kx-text-*`, `--kx-pad-*`, `--kx-gap-*` tokens, `.kx-letterbox-bar`, backdrop pattern classes). Zero `@keyframes` or CSS transitions.
- `/packages/renderer/core/index.ts` — Barrel re-exporting `./physics`, `./themes`, and `./clock`.
- `/packages/renderer/core/core.test.ts` — Node `test` suite verifying spring physics, enter styles, impact shake, velocity blur, 14 themes, schema catalog (`3.4.2`), and aspect dimensions.

### Renderer Components (`packages/renderer/components/`)
- `/packages/renderer/components/Stage.tsx` — Exports `Stage`, `resolveActiveScenes`, `ActiveSceneEntry`. Renders hidden SVG `<defs>` (`#kx-blur-x`, `#kx-blur-y`, `#kx-chromatic`), overlapping active scenes, global `SubtitleTrackView`, and global `PostFX` layers (`bloom`, `vignette`, `grain`, `letterbox`).
- `/packages/renderer/components/Scene.tsx` — Exports `SceneView`, `getTransitionStyles`, `SceneRole`, `TransitionStyleResult`. Implements all 22 deterministic transitions (`cut`, `fade`, `wipe-up`, `wipe-left`, `iris`, `blinds`, `zoom-punch`, `zoom-punch-in`, `zoom-punch-out`, `crash-zoom-blur`, `morph-blur`, `whip-left`, `whip-right`, `whip-up`, `whip-down`, `flash-slam`, `split-curtain`, `shutter-slice`, `diagonal-slash`, `rgb-glitch-cut`, `page-flip-3d`, `card-push`), subtitle safe bottom padding, and lifts top-level `VideoClip` nodes behind foreground overlays.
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
- `/packages/renderer/components/RendererRegistry.tsx` — Exports `RendererRegistry` and `RendererRegistryList` exhaustively covering all 41 `ComponentNode` types (with universal `exitAt`/`exit`/`exitDuration` and `idle` motion wrappers).
- `/packages/renderer/components/ComponentRenderer.tsx` — Re-exports `RendererRegistry` as `ComponentNodeRenderer` and `RendererRegistryList` as `ComponentListRenderer`.
- `/packages/renderer/components/KintaxLogo.tsx` — Exports `KintaxLogo`.
- `/packages/renderer/components/index.ts` — Barrel exporting all renderer components and deterministic state helpers.
- `/packages/renderer/components/batch1.test.ts` — Node `test` suite for Stage, Scene transitions, Camera shake, and KineticText variants.
- `/packages/renderer/components/batch2.test.ts` — Node `test` suite for Rough.js, VideoClip, studio components, and Stage SSR across `16:9` and `9:16`.

### Renderer App, Presets & Protected Site (`packages/renderer/`)
- `/packages/renderer/presets.ts` — Exports `PRESET_ASSET_MAP`, `PRESETS` (9 showcase presets), and `PresetDefinition`.
- `/packages/renderer/presets.test.ts` — Verifies all 9 showcase presets compile with 0 errors and 0 warnings.
- `/packages/renderer/App.tsx` — Exports `KintaxApp` (default export) hosting `HeadlessApp`, `LandingView`, `StudioPlayground`, and `DocsView`.
- `/packages/renderer/site/*` — Protected product landing/docs site (`AgentLogos.tsx`, `SiteNavbar.tsx`, `SiteFooter.tsx`, `LandingView.tsx`, `DocsView.tsx`).

---

## 3. OpenUI Lang v3.4.8 Specification (Exact Truth)

### Grammar & Streaming Rules (`packages/lang/parser.ts` & `compiler.ts`)
- **Statements:** Declarations `ident = Expr(...)` and expressions. Root composition defines `root = Video(..., scenes=[s1, s2, ...])`.
- **Literals:** Strings (`"..."`, `'...'`, `` `...` ``), numbers, booleans, arrays `[...]`, objects `{ key: value }`, identifier refs, calls `Component(...)`, comments (`#`, `//`, `/* */`).
- **Forbidden Props (`FORBIDDEN_COORDINATE_PROPS`):** `x`, `y`, `width`, `height`, `left`, `top`, `right`, `bottom` emit `FORBIDDEN_COORDINATE_PROP` — **except** `left` and `right` on `Split` and `CompareSplit`.
- **Minimum Scene Duration:** Non-positive `<= 0` clamps to `0.5s` (`INVALID_SCENE_DURATION` error); positive `< 0.35s` clamps up to `0.35s` (`INVALID_SCENE_DURATION` warning).
- **Transition Overlap Clamping:** Adjacent scene `i > 0` starts at `prevEnd - overlap`, where `overlap = Math.min(transitionDuration, prev.duration * 0.5, curr.duration * 0.5)`. Exceeding `50%` emits `TRANSITION_DURATION_CLAMPED` warning.

### Enum Values (`packages/lang/types.ts`)
- **`AspectRatio` (`VALID_ASPECT_RATIOS`, 3):** `"16:9" | "9:16" | "1:1"`
- **`ThemeName` (`VALID_THEMES`, 14):** `"editorial-light" | "nothing-mono" | "midnight-saas" | "poster-pop" | "katana-crimson" | "apple-keynote" | "cyber-terminal" | "linear-obsidian" | "swiss-minimal" | "editorial-serif" | "bold-ad-pop" | "luxury-gold" | "blueprint-tech" | "retro-synth"`
- **`TransitionType` (`VALID_TRANSITIONS`, 32):** Base 22 + `shared-morph`, `swiss-grid-wipe`, `liquid-blob-wipe`, `clock-wipe`, `cube-spin-3d`, `film-burn`, `portal-zoom`, `tile-flip`, `accordion-fold`, `glitch-slices`
- **`EnterAnim` (`VALID_ENTER_ANIMS`, 28):** Base 18 + `glow-type`, `neon-trace`, `spring-drop`, `elastic-pop`, `blur-zoom-in`, `split-line-rise`, `mask-circle-open`, `card-deal`, `ripple-in`, `kinetic-skew`
- **`SceneEffect` (`VALID_SCENE_EFFECTS`, 23):** Base 11 + `neon-bloom`, `directional-motion-blur`, `liquid-glass`, `anamorphic-flare`, `film-halation`, `film-gate-weave`, `dither-bitmap`, `prism-refract`, `grid-stagger-mask`, `split-tone-grade`, `lens-vignette-breathe`, `radial-zoom-blur`
- **`BackdropVariant` (19):** `"solid" | "grid" | "swiss-grid" | "dots" | "dot-grid" | "gradient" | "halftone" | "noise" | "paper-grain" | "aurora" | "mesh-glow" | "radial-spot" | "scanlines" | "paper" | "image" | "perspective-grid" | "bokeh-particles" | "spotlight-sweep" | "flash-strobe"`
- **`SemanticPoint` (`VALID_SEMANTIC_POINTS`, 9):** `"top-left" | "top-center" | "top-right" | "center-left" | "center" | "center-right" | "bottom-left" | "bottom-center" | "bottom-right"`
- **`MotionPreset` (`VALID_MOTION_PRESETS`, 3):** `"calm" | "snappy" | "bouncy"`
- **`SpacingToken`:** `"none" | "xs" | "sm" | "md" | "lg" | "xl"`

### Sub-Target Registry (`PART_MAP` in `packages/lang/targets.ts`)
- `CommandPill`: `:copy`
- `PromptBox`: `:input`, `:submit`, `:chips`
- `SelectionBox`: `:box`, `:handle-tl`, `:handle-tr`, `:handle-bl`, `:handle-br`
- `NodeFlow`: `:node-0..node-N` (up to 5)
- `BentoGrid`: `:card-0..card-N`

### Complete 73-Component Summary (`SUPPORTED_COMPONENTS`)
- **Core & PostFX (8):** `Video` (`autoSfx`, `autoSfxIntensity`), `Scene` (`autoSfx`, `autoSfxIntensity`), `Camera` (`keyframes`, `follow`, `deadZone`, `damping`, `spotlight`), `Backdrop`, `MediaBg`, `GlowOrb`, `AudioCue`, `SubtitleTrack`
- **Layouts & Precision (11):** `CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `CompareSplit`, `Overlay`, `Pin`, `SafeZone`, `DeviceFrame`, `SketchAnnotate`, `SelectionBox` (`resize`, `hideChromeAt`)
- **Typography, Media & Motion Modules (22):** `KineticText`, `RichText`, `DepthStack`, `Badge`, `Icon`, `LogoRow`, `CommandPill` (`layout`), `PromptBox`, `Callout`, `Ticker`, `MediaCutout`, `VideoClip` (v2: `speedRamp`, `freezeAt`, `crop`, `maskShape`, `pip`, `volume`), `MetricCounter`, `Chart`, `CodeBlock`, `CursorClick` (`name`, `color`), `CursorDrag`, `NodeFlow`, `TimelineUI`, `VectorStage`, `AudioWave`, `ChatBubble`
- **v3.4.7 Batch A — Neon/AI/SaaS UI (8):** `NeonBorderBox`, `AIGlowPrompt`, `SparkleMorph`, `HorizonBeam`, `ChecklistCard`, `ContextActionBar`, `CTABanner`, `GlassCard`
- **v3.4.7 Batch B — 3D Spatial & Carousels (6):** `OrbitCarousel`, `CylinderCarousel`, `InspectorPanel`, `CardFan3D`, `ParallaxLayer`, `TiltStage3D`
- **v3.4.7 Batch C — Kinetic Type & Swiss Editorial (8):** `VariableType`, `EchoTypeStack`, `WaveText`, `MaskRevealText`, `MotionTrailShape`, `SwissGridFrame`, `KineticCounter`, `StaggeredGridMask`
- **v3.4.7 Batch D — Pro Video Editor, YT, Ads & Micro-Icons (10):** `MicroLoader` (30+ variants), `LowerThird`, `ChapterCard`, `HookBanner`, `WordHighlightCaptions`, `ProgressRibbon`, `PiPFrame`, `SplitScreenClip`, `SocialProofCard`, `WatermarkBadge`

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
window.__KINTAX_INSPECT__(): KintaxInspectResult // includes elements[].subTargets & elements[].timing
```

- `getAspectDimensions`: `"16:9"` → `1920×1080`, `"9:16"` → `1080×1920`, `"1:1"` → `1080×1080`.
- `window.__KINTAX_SEEK__` calls React `flushSync`, updates `VideoClip` frames synchronously via `useLayoutEffect`, and awaits `waitForStageMediaReady(2500)` (`document.fonts.ready` + `<img>` decode + `<video>` readyState) plus post-layout `requestAnimationFrame` frames.
- `window.__KINTAX_AUDIT__()` inspects the active `sole` scene for text clipping, safe-area violations (`6%`), `TEXT_TOO_SMALL`, pairwise text overlaps, and bottom `14%` caption-zone overlaps (ignoring sub-part `id:part` nodes, parent/child pairs, `data-audit-ignore="true"` elements, cursors, SketchAnnotate strokes, decorative layers, and active transition frames).

---

## 5. Build, Render & Test Commands

- Go render pipeline (`internal/render/ffmpeg.go`, `internal/render/pipeline.go`, `cmd/kintax/main.go`) supports optional `--motion-blur` (`2..8`, default `4` when bare flag passed) streaming shutter-angle sub-frames through FFmpeg `tmix`.

```bash
npm install
npm test        # runs all 20 node:test suites via tsx (incl. brand, no-hardcoded-colors, motion-presets, skill-sync)
npm run lint    # tsc --noEmit
npm run build   # Vite build -> dist/ (with _redirects & dist/src/assets/)
```
