# Kintax v2 — Ground-Truth Engine Context (`ENGINE_CONTEXT.md`)

Authoritative technical blueprint derived directly from the repository source files for Phase 2 Go CLI + MCP Server integration (`kintax mcp`, `kintax render`, `kintax inspect`) and `go:embed` bundling.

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
   - Optional `?preset=<preset-id>` query param preloads one of the 3 presets (`editorial-cutout`, `midnight-saas-launch`, `koto-01-spec`); omitting `preset` mounts an empty `<Stage />` waiting for `window.__KINTAX_LOAD__`.
   - Renders `HeadlessApp`: a chromeless `100vw × 100vh` (`backgroundColor: "#000000"`, `overflow: "hidden"`) flex container wrapping `<StageClockProvider assets={PRESET_ASSET_MAP} registerCdpBridge={true}><Stage /></StageClockProvider>`.
   - Stage root DOM element selector: `[data-kintax-stage]` (with `data-theme="<ThemeName>"`, `data-aspect="<AspectRatio>"`, `.kintax-stage`, and `.aspect-16-9` | `.aspect-9-16` | `.aspect-1-1`).
   - Scene layer attributes: `.kx-scene-layer[data-scene-id="<id>"][data-scene-role="sole|incoming|outgoing"]`.
2. **Standard Web App Mode (No `headless=1`):**
   - `/` (default): `LandingView` — editorial product website with live auto-playing `<Stage />`, `16:9`/`9:16` switcher, 3-step architecture, 6-tool MCP grid, and 3 clickable `<Stage />` preset previews.
   - `/studio` (or `/?preset=<id>`): `StudioPlayground` — `← Back` + `Docs` navigation, `script.oui` live editor + diagnostics drawer, 3 preset tabs, `16:9` | `9:16` | `1:1` aspect switcher, `Stage` / `Inspect Sheet` (8-frame `F1..F8` contact sheet), `Simulate AI Streaming`, and timeline scrubber with scene + SFX cue markers.
   - `/docs`: `DocsView` — Quick Install, interactive MCP Agent Config tabs (`Antigravity (AGY)`, `Claude Code`, `Codex`, `OpenCode`, `Hermes`), 20-component OpenUI Lang reference, and Zero-Disk Render & Audio Pipeline guide.

---

## 2. Complete File Tree & Responsibility Map

### Root Config & Contracts
- `/package.json` — Scripts (`dev`, `build`, `preview`, `clean`, `lint`) and runtime/dev dependencies.
- `/tsconfig.json` — TypeScript `ES2022` / `ESNext` / `react-jsx` config with `@/*` path alias and `noEmit: true`.
- `/vite.config.ts` — Vite + Tailwind v4 build config and `copy-unbundled-src-assets` `dist/src/assets/` copy hook.
- `/index.html` — HTML entry point with Google Fonts preload and `/src/main.tsx` script tag.
- `/metadata.json` — Application metadata and capability declarations.
- `/public/_redirects` — Cloudflare Pages SPA rewrite rule (`/* /index.html 200`).
- `/SKILL.md` — Agentic Motion Director choreography guide (self-verification loop, pacing, transitions, typography safe zones, SFX/asset pairing).
- `/CLI_MCP_CONTRACT.md` — Reference Phase 2 worker architecture (Chromium flags, `Page.captureScreenshot` → FFmpeg `image2pipe`, `adelay` + `amix` audio filter graph, CLI/MCP schemas).
- `/ENGINE_CONTEXT.md` — This ground-truth architecture and Go handoff specification.
- `/README.md` — Repository landing documentation.

### App Entry (`src/`)
- `/src/main.tsx` — Mounts React `createRoot` on `#root` and imports `./index.css`.
- `/src/App.tsx` — Re-exports `KintaxApp` from `../packages/renderer/App`.
- `/src/index.css` — Imports `tailwindcss`, `../packages/renderer/core/stage.css`, configures `@custom-variant dark`, sets base font (`Plus Jakarta Sans`).
- `/src/assets/images/editorial_cutout_studio_1797432696738.jpg` — Preset asset for `Editorial Cutout`.
- `/src/assets/images/koto_hardware_device_1797432696458.jpg` — Preset asset for `KOTO-01 Spec Sheet`.
- `/src/assets/images/koto_poster_detail_1797432696352.jpg` — Preset asset for `KOTO-01 Spec Sheet`.

### Language Package (`packages/lang/`)
- `/packages/lang/types.ts` — Exports all AST node types (`AstValue`, `ParsedProgram`), 20 `ComponentTypeName` / `SUPPORTED_COMPONENTS`, `VALID_ASPECT_RATIOS`, `VALID_THEMES`, `VALID_TRANSITIONS`, `VALID_ENTER_ANIMS`, `FORBIDDEN_COORDINATE_PROPS`, 18 `ComponentNode` interfaces, `CompiledScene`, `AudioCue`, `ImageAssetRef`, `CompilerDiagnostic`, and `CompiledTimeline`.
- `/packages/lang/parser.ts` — Exports `tokenize`, `parseOpenUI`, and `Token`; deterministic, non-throwing streaming parser that auto-recovers broken lines and ignores incomplete trailing statements (`isStreamingPartial`).
- `/packages/lang/compiler.ts` — Exports `compileAst` and `compileOpenUI`; resolves identifier references, detects circular references and forbidden coordinate props, clamps transition overlaps to `<= 50%` of adjacent scenes, and collects sorted `audioCues` and `imageAssets`.
- `/packages/lang/prompt.ts` — Exports `getOpenUISystemPrompt` and `OpenUIPromptOptions`; compact (~650–750 token) LLM specification covering all 20 components, rules, enums, choreography, and a valid compilable 2-scene example.
- `/packages/lang/index.ts` — Barrel re-exporting `./types`, `./parser`, `./compiler`, `./prompt`, plus `SAMPLE_COMPLETE_OUI`, `SAMPLE_BROKEN_OUI`, and `SAMPLE_STREAMING_PARTIAL_OUI`.
- `/packages/lang/lang.test.ts` — Node `test` suite verifying compilation, error recovery, character-by-character streaming safety, circular ref handling, and `getOpenUISystemPrompt`.

### Renderer Core (`packages/renderer/core/`)
- `/packages/renderer/core/physics.ts` — Exports analytical damped harmonic `spring()` solver (`SPRING_PRESETS`: `snappy`, `bouncy`, `editorial`, `heavy`), easings (`linear`, `easeOutCubic`, `easeOutExpo`, `easeInOutQuint`, `easeOutBack`), `clamp`, `lerp`, `remap`, `stagger`, deterministic `seededRandom` / `deterministicUnit`, `getEnterStyle`, `enterStyleToCss`, `getTypewriterText`, and `getScrambleText`.
- `/packages/renderer/core/themes.ts` — Exports `ThemeTokens`, `THEMES`, `getTheme`, and `ensureThemeFonts` for `editorial-light`, `nothing-mono`, `midnight-saas`, and `poster-pop`.
- `/packages/renderer/core/clock.tsx` — Exports `StageClockProvider`, `useClock`, `getAspectDimensions`, `getAspectClassName`, `KintaxStageMeta`, `KintaxLoadResult`, `ClockContextValue`, and attaches `window.__KINTAX_LOAD__`, `window.__KINTAX_SEEK__`, and `window.__KINTAX_META__`.
- `/packages/renderer/core/stage.css` — Container-query motion CSS (`container-type: size` on `.kintax-stage`, fluid `--kx-text-*`, `--kx-pad-*`, `--kx-gap-*` tokens, backdrop pattern classes including `.kx-pattern-paper`, `.kx-pattern-grid`, `.kx-pattern-dots`, `.kx-pattern-halftone`, `.kx-pattern-scanlines`, `.kx-pattern-aurora`, `.kx-grain`). Zero `@keyframes` or CSS transitions.
- `/packages/renderer/core/index.ts` — Barrel re-exporting `./physics`, `./themes`, and `./clock`.
- `/packages/renderer/core/core.test.ts` — Node `test` suite verifying spring physics, deterministic RNG, enter styles, typewriter/scramble helpers, themes, and aspect dimensions.

### Renderer Components (`packages/renderer/components/`)
- `/packages/renderer/components/Stage.tsx` — Exports `Stage`, `resolveActiveScenes`, `ActiveSceneEntry`. Renders active/overlapping scenes, global `SubtitleTrackView`, and `.kx-grain`.
- `/packages/renderer/components/Scene.tsx` — Exports `SceneView`, `getTransitionStyles`, `SceneRole`, `TransitionStyleResult`. Implements all 8 transitions (`cut`, `fade`, `wipe-up`, `wipe-left`, `iris`, `blinds`, `zoom-punch`, `morph-blur`), subtitle safe bottom padding, and lifts top-level `VideoClip` nodes into full-bleed background layers behind foreground overlays.
- `/packages/renderer/components/context.tsx` — Exports `SceneContext` and `useSceneTime()` (`localT = clock.t - scene.sceneStartTime`).
- `/packages/renderer/components/Camera.tsx` — Exports `CameraRig`; deterministic Ken Burns, zoom, pan, tilt, handheld noise, and rack-focus blur (`rackBlurFrom` → `rackBlurTo`).
- `/packages/renderer/components/Backdrop.tsx` — Exports `BackdropRenderer`; renders backdrop variants (`solid`, `grid`/`swiss-grid`, `dots`/`dot-grid`, `paper`/`paper-grain`, `halftone`, `scanlines`, `aurora`/`mesh-glow`, `gradient`, `radial-spot`, `noise`, `image`) with parallax drift and optional vignette.
- `/packages/renderer/components/Layouts.tsx` — Exports `CenterStackView`, `SplitView`, `BentoGridView`, `PosterGridView`. Auto-reflows portrait `9:16` layouts cleanly via `useSceneTime().aspect`.
- `/packages/renderer/components/KineticText.tsx` — Exports `KineticTextView`; word/char/line/none staggers, `typewriter`, `scramble`, and focal highlight styles (`marker`, `underline`, `pill`, `accent`, `glow`).
- `/packages/renderer/components/Badge.tsx` — Exports `BadgeView`; tonal/outline eyebrow pills with optional deterministic pulse.
- `/packages/renderer/components/Ticker.tsx` — Exports `TickerView`; deterministic looping marquee computed purely from `localT * speed`.
- `/packages/renderer/components/SubtitleTrack.tsx` — Exports `SubtitleTrackView`; `karaoke`, `minimal`, `pill`, and `editorial` caption tracks positioned in safe zones.
- `/packages/renderer/components/MediaCutout.tsx` — Exports `MediaCutoutView`; shapes (`rounded`, `circle`, `pill`, `cutout`, `polaroid`, `arch`, `card`, `full-bleed`, `none`), float/tilt/Ken Burns/blur interpolation, and clean SVG offline fallback.
- `/packages/renderer/components/VideoClip.tsx` — Exports `VideoClipView`; synchronous `useLayoutEffect` `<video>` seek (`trimStart + localT`), `fit`/`muted`/`blur`/`dim`/`rounded`, full-bleed or framed mode, and `OfflineVideoPoster` fallback.
- `/packages/renderer/components/MetricCounter.tsx` — Exports `MetricCounterView`; `tabular-nums` count-up (`from` → `value`) with prefix/suffix/decimals/trend badge.
- `/packages/renderer/components/Chart.tsx` — Exports `ChartView`; pure inline SVG `bar`, `line`, `area`, `donut`, `ring`, `spark` charts animated deterministically with `t`.
- `/packages/renderer/components/DeviceFrame.tsx` — Exports `DeviceFrameView`; CSS 3D device frames (`phone`, `laptop`, `browser`, `terminal`, `tablet`, `watch`) with theme/scroll/nested children.
- `/packages/renderer/components/CodeBlock.tsx` — Exports `CodeBlockView`; monospace code panel with deterministic typing reveal, line numbers, and line highlights.
- `/packages/renderer/components/SketchAnnotate.tsx` — Exports `SketchAnnotateView`, `buildSketchPaths`, `hashStringToSeed`; seeded `roughjs` SVG generator (`underline`, `circle`, `box`, `arrow`, `squiggle`, `highlight`, `bracket`, `strike`) with progressive `stroke-dashoffset` draw.
- `/packages/renderer/components/GlowOrb.tsx` — Exports `GlowOrbView`; ambient multi-stop radial glow orb positioned semantically.
- `/packages/renderer/components/RendererRegistry.tsx` — Exports `RendererRegistry` and `RendererRegistryList` mapping every `ComponentNode` kind to its view.
- `/packages/renderer/components/ComponentRenderer.tsx` — Re-exports `RendererRegistry` as `ComponentNodeRenderer` and `RendererRegistryList` as `ComponentListRenderer` (breaks `Scene` ↔ `Layouts` circular imports).
- `/packages/renderer/components/KintaxLogo.tsx` — Exports `KintaxLogo` SVG aperture/play-frame mark + wordmark.
- `/packages/renderer/components/index.ts` — Barrel exporting all renderer components and helpers.
- `/packages/renderer/components/batch1.test.ts` — Node `test` suite for `resolveActiveScenes`, `getTransitionStyles`, and Batch 1 rendering logic.
- `/packages/renderer/components/batch2.test.ts` — Node `test` suite for `getScrambleText`, `buildSketchPaths` determinism, Batch 2 props, and `VideoClip`.

### Renderer App, Presets & Product Site (`packages/renderer/`)
- `/packages/renderer/presets.ts` — Exports `PRESET_ASSET_MAP`, `PRESETS` (`editorial-cutout`, `midnight-saas-launch`, `koto-01-spec`), and `PresetDefinition`.
- `/packages/renderer/presets.test.ts` — Verifies all 3 showcase presets compile with 0 errors and 0 warnings.
- `/packages/renderer/App.tsx` — Exports `KintaxApp` (default export) hosting `HeadlessApp`, `LandingView`, `StudioPlayground`, and `DocsView`.
- `/packages/renderer/site/AgentLogos.tsx` — Exports `AgentLogoStrip` (`Antigravity (AGY)`, `Claude`, `Codex`, `OpenCode`, `Hermes`) and `CopyButton`.
- `/packages/renderer/site/SiteNavbar.tsx` — Exports `SiteNavbar` and `SiteRoute` (`"landing" | "studio" | "docs"`).
- `/packages/renderer/site/SiteFooter.tsx` — Exports `SiteFooter` (`#141413` dark footer with 3 link columns + oversized `Kintax.` serif mark).
- `/packages/renderer/site/LandingView.tsx` — Exports `LandingView` (Hero + live auto-playing `<Stage />`, Architecture, 6 MCP tools, 3 preset preview cards).
- `/packages/renderer/site/DocsView.tsx` — Exports `DocsView` (Quick Install, Agent MCP config tabs, 20-component OpenUI Lang reference, Render & Audio pipeline).

---

## 3. OpenUI Lang v2 Specification (Exact Truth)

### Grammar & Streaming Rules (`packages/lang/parser.ts` & `compiler.ts`)
- **Statements:** Declarations `ident = Expr(...)` and expressions. Root composition should define `root = Video(..., scenes=[s1, s2, ...])`; if `Video(...)` has not arrived yet while streaming, `compileAst` collects top-level `Scene(...)` declarations and emits `MISSING_ROOT_VIDEO` warning with default `16:9` / `editorial-light` settings.
- **Literals:**
  - Strings: `"..."`, `'...'`, or `` `...` ``
  - Numbers: integers/floats (including negative)
  - Booleans: `true` | `false`
  - Durations: `<num>s` or `<num>ms` (normalized to seconds in AST `AstDurationLiteral.seconds`)
  - Arrays `[...]`, Objects `{ key: value, ... }`, Identifier references (`s1`, `subs`), Calls `Component(...)` with positional or named `key=value` arguments.
  - Comments: `# ...`, `// ...`, and `/* ... */`.
- **Forbidden Props (`FORBIDDEN_COORDINATE_PROPS`):** `x`, `y`, `width`, `height`, `left`, `top`, `right`, `bottom` emit a `FORBIDDEN_COORDINATE_PROP` error on every component — **except** `left` and `right` on `Split(...)`.
- **Streaming Partial Recovery:** `parseOpenUI` never throws; unterminated trailing strings/brackets/calls set `isStreamingPartial: true` and `droppedTrailingFragment`, preserving all complete preceding scenes.
- **Transition Overlap Clamping:** Adjacent scene `i > 0` starts at `prevEnd - overlap`, where `overlap = Math.min(transitionDuration, prev.duration * 0.5, curr.duration * 0.5)`. Exceeding `50%` emits `TRANSITION_DURATION_CLAMPED` warning.

### Enum Values (`packages/lang/types.ts`)
- **`AspectRatio` (`VALID_ASPECT_RATIOS`):** `"16:9" | "9:16" | "1:1"`
- **`ThemeName` (`VALID_THEMES`):** `"editorial-light" | "nothing-mono" | "midnight-saas" | "poster-pop"`
- **`TransitionType` (`VALID_TRANSITIONS`):** `"cut" | "fade" | "wipe-up" | "wipe-left" | "iris" | "blinds" | "zoom-punch" | "morph-blur"`
- **`EnterAnim` (`VALID_ENTER_ANIMS`):** `"none" | "spring-up" | "spring-scale" | "fade-blur" | "mask-rise" | "slide-left" | "slide-right" | "pop-tilt" | "typewriter" | "scramble"`
- **`SpacingToken`:** `"none" | "xs" | "sm" | "md" | "lg" | "xl"`

### `CompiledTimeline` Interface (`packages/lang/types.ts`)
```ts
export interface CompiledTimeline {
  duration: number;
  fps: number;
  aspect: AspectRatio;
  theme: ThemeName;
  title?: string;
  bgm?: string;
  bgmVolume: number;           // default 0.35 (clamped 0..1)
  scenes: CompiledScene[];
  subtitles?: SubtitleTrackNode;
  audioCues: AudioCue[];       // sorted ascending by cue.time
  imageAssets: ImageAssetRef[];
  warnings: CompilerDiagnostic[];
  errors: CompilerDiagnostic[];
  isStreamingPartial: boolean;
}

export interface CompiledScene {
  id: string;
  index: number;
  duration: number;
  startTime: number;
  endTime: number;
  transition: TransitionType;
  transitionDuration: number;
  padding: "none" | "sm" | "md" | "lg";
  camera?: CameraNode;
  backdrop?: BackdropNode;
  sfx?: string;
  sfxVolume?: number;
  subtitles?: SubtitleTrackNode;
  children: ComponentNode[];
}
```

### Complete Component Reference (All 20 `SUPPORTED_COMPONENTS`)

Every component supporting `BaseComponentProps` accepts: `id?: string`, `delay?: duration` (default `0s`), `duration?: duration` (component-specific default), `enter?: EnterAnim`, `sfx?: string`, `sfxVolume?: number` (`0..1`), `sfxAt?: duration`.

| Component | Positional Args | Props, Types, Enums & Compiler Defaults |
| --- | --- | --- |
| `Video` | `(aspect, theme, scenes...)` | `aspect?: AspectRatio` (`"16:9"`), `theme?: ThemeName` (`"editorial-light"`), `fps?: number` (`30`, clamped `1..120`), `title?: string`, `bgm?: string`, `bgmVolume?: number` (`0.35`), `subtitles?: SubtitleTrack`, `scenes: Scene[]` |
| `Scene` | `(duration?, children...)` | `id?: string`, `duration?: duration` (`4s`, min `0.5s`), `transition?: TransitionType` (`"cut"`), `transitionDuration?: duration` (`0s` for cut, else `0.5s`), `padding?: "none"\|"sm"\|"md"\|"lg"` (`"md"`), `sfx?: string`, `sfxVolume?: number`, `sfxDelay?: duration` (`0s`), `camera?: Camera`, `backdrop?: Backdrop`, `children: ComponentNode[]` |
| `Camera` | `(motion, intensity)` | `id?: string`, `motion?: "static"\|"push-in"\|"pull-out"\|"pan-left"\|"pan-right"\|"handheld"\|"ken-burns"\|"tilt-drift"` (`"push-in"`), `intensity?: number` (`0.5`), `zoomFrom?: number`, `zoomTo?: number`, `panX?: number`, `panY?: number`, `tiltDeg?: number`, `rackBlurFrom?: number`, `rackBlurTo?: number`, `ease?: "linear"\|"ease-in-out"\|"spring"\|"cubic"` (`"ease-in-out"`) |
| `Backdrop` | `(variant)` | `id?: string`, `variant?: "solid"\|"grid"\|"swiss-grid"\|"dots"\|"dot-grid"\|"gradient"\|"halftone"\|"noise"\|"paper-grain"\|"aurora"\|"mesh-glow"\|"radial-spot"\|"scanlines"\|"paper"\|"image"` (`"solid"`), `color?: string`, `accent?: string`, `patternOpacity?: number` (`0.25`), `query?: string`, `src?: string`, `blur?: number` (`0`), `vignette?: boolean` (`false`) |
| `CenterStack` | `(children...)` | Base (`enter="none"`, `duration=0.5s`), `gap?: SpacingToken` (`"md"`), `align?: "start"\|"center"\|"end"` (`"center"`), `maxWidth?: "sm"\|"md"\|"lg"\|"full"` (`"lg"`), `children: ComponentNode[]` |
| `Split` | `(children...)` | Base (`enter="none"`, `duration=0.5s`), `ratio?: "50-50"\|"60-40"\|"40-60"\|"70-30"\|"30-70"` (`"50-50"`), `direction?: "auto"\|"horizontal"\|"vertical"` (`"auto"`), `gap?: SpacingToken` (`"md"`), `align?: "start"\|"center"\|"end"\|"stretch"` (`"center"`), `reverseOnPortrait?: boolean` (`false`), `left?: ComponentNode[]`, `right?: ComponentNode[]`, `children?: ComponentNode[]` |
| `BentoGrid` | `(children...)` | Base (`enter="none"`, `duration=0.5s`), `columns?: number` (`2`, `1..4`), `gap?: SpacingToken` (`"md"`), `stagger?: duration` (`0.12s`), `children: ComponentNode[]` |
| `PosterGrid` | `(children...)` | Base (`enter="none"`, `duration=0.5s`), `columns?: number` (`3`, `1..4`), `gap?: SpacingToken` (`"sm"`), `tilt?: number` (`0`), `stagger?: duration` (`0.1s`), `children: ComponentNode[]` |
| `KineticText` | `(text, variant)` | Base (`enter="spring-up"`, `duration=0.6s`), `text: string` (`""`), `variant?: "hero"\|"title"\|"headline"\|"subtitle"\|"subhead"\|"body"\|"caption"\|"eyebrow"\|"quote"\|"mono"` (`"headline"`), `align?: "left"\|"center"\|"right"` (`"center"`), `highlight?: string`, `highlightStyle?: "marker"\|"underline"\|"pill"\|"accent"\|"glow"` (`"marker"`), `stagger?: "word"\|"char"\|"line"\|"none"` (`"word"`), `emphasis?: "normal"\|"bold"\|"italic"\|"uppercase"` (`"normal"`), `color?: string` |
| `Badge` | `(text, tone)` | Base (`enter="spring-scale"`, `duration=0.45s`), `text?: string` (`"NEW"`), `tone?: "accent"\|"neutral"\|"success"\|"warning"\|"danger"\|"outline"` (`"accent"`), `icon?: string`, `pulse?: boolean` (`false`) |
| `Ticker` | `(items)` | Base (`enter="fade-blur"`, `duration=0.5s`), `items: string[]` (`["KINTAX V2"]`), `speed?: number` (`1`), `direction?: "left"\|"right"` (`"left"`), `separator?: string` (`"•"`), `variant?: "bar"\|"ribbon"\|"minimal"` (`"bar"`) |
| `SubtitleTrack` | `(cues)` | Base (`enter="none"`, `duration=0.3s`), `cues: Array<string\|{text,start,end,highlight?}>` (`[]`), `style?: "karaoke"\|"minimal"\|"pill"\|"editorial"` (`"karaoke"`), `position?: "bottom"\|"top"\|"center"` (`"bottom"`) |
| `MediaCutout` | `(query)` | Base (`enter="spring-scale"`, `duration=0.65s`), `assetId?: string`, `query?: string`, `src?: string`, `alt?: string`, `shape` (or `style`)`?: "rounded"\|"circle"\|"pill"\|"cutout"\|"polaroid"\|"arch"\|"card"\|"full-bleed"\|"none"` (`"rounded"`), `frame?: "none"\|"shadow"\|"border"\|"glass"\|"sticker"` (`"shadow"`), `fit?: "cover"\|"contain"` (`"cover"`), `float?: boolean` (`false`), `tilt?: number` (`0`), `kenBurns?: boolean` (`false`), `blurFrom?: number`, `blurTo?: number`, `caption?: string` |
| `VideoClip` | `(src)` | Base (`enter="none"`, `duration=0.4s`), `src: string` (`""`), `trimStart?: duration` (`0s`), `fit?: "cover"\|"contain"` (`"cover"`), `muted?: boolean` (`true`), `blur?: number` (`0`), `dim?: number` (`0`, `0..1`), `rounded?: boolean` (`true`). Top-level `VideoClip` in `Scene` renders full-bleed behind overlays. |
| `MetricCounter` | `(to, label)` | Base (`enter="spring-up"`, `duration=1.1s`), `value` (or `to`)`: number` (`0`), `from?: number` (`0`), `label?: string` (`"Metric"`), `prefix?: string` (`""`), `suffix?: string` (`""`), `decimals?: number` (`0`, `0..6`), `trend` (or `delta`)`?: string`, `trendTone?: "up"\|"down"\|"neutral"` (`"up"`) |
| `Chart` | `(type, data)` | Base (`enter="spring-up"`, `duration=0.9s`), `type?: "bar"\|"line"\|"area"\|"donut"\|"ring"\|"spark"` (`"bar"`), `title?: string`, `data: Array<number\|[label,value]\|{label,value,color?}>` (fallback Q1–Q4), `showValues?: boolean` (`true`), `showGrid?: boolean` (`true`) |
| `DeviceFrame` | `(device, children...)` | Base (`enter="spring-up"`, `duration=0.7s`), `device?: "phone"\|"laptop"\|"browser"\|"terminal"\|"tablet"\|"watch"` (`"phone"`), `title?: string`, `url?: string`, `query?: string`, `src?: string`, `theme?: "dark"\|"light"` (`"dark"`), `scrollSpeed?: number` (`0`), `children: ComponentNode[]` |
| `CodeBlock` | `(code, language)` | Base (`enter="fade-blur"`, `duration=0.8s`), `code: string` (`""`), `language?: string` (`"ts"`), `filename?: string`, `highlightLines?: number[]` (`[]`), `typing?: boolean` (`true`), `showLineNumbers?: boolean` (`true`) |
| `SketchAnnotate` | `(shape, children...)` | Base (`enter="none"`, `duration=0.6s`), `shape?: "underline"\|"circle"\|"box"\|"arrow"\|"squiggle"\|"highlight"\|"bracket"\|"strike"` (`"underline"`), `label?: string`, `color?: string`, `strokeWidth?: number` (`3`), `roughness?: number` (`1.5`), `children: ComponentNode[]` |
| `GlowOrb` | `(color)` | Base (`enter="fade-blur"`, `duration=0.8s`), `color?: string`, `secondaryColor?: string`, `intensity?: number` (`0.6`, `0..1`), `size?: "sm"\|"md"\|"lg"\|"xl"` (`"lg"`), `placement?: "center"\|"top-left"\|"top-right"\|"bottom-left"\|"bottom-right"` (`"center"`), `pulse?: boolean` (`true`) |

---

## 4. Deterministic Engine & Headless CDP Bridge Contract

Registered by `<StageClockProvider registerCdpBridge={true}>` in `/packages/renderer/core/clock.tsx`:

### Exact Global Signatures & Return Shapes
```ts
export interface AudioCue {
  time: number;     // global timeline timestamp in seconds
  sfx: string;      // SFX key from .oui script
  volume?: number;  // clamped 0..1
  sceneId?: string;
  source?: string;  // scene id or component id
}

export interface ImageAssetRef {
  id: string;       // generated deterministic asset key, e.g. "asset_s1_1"
  query?: string;   // search query string
  src?: string;     // explicit URL or path if given
  sceneId?: string;
}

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
  aspect: "16:9" | "9:16" | "1:1";
  theme: "editorial-light" | "nothing-mono" | "midnight-saas" | "poster-pop";
  warnings: CompilerDiagnostic[];
  errors: CompilerDiagnostic[];
}

window.__KINTAX_LOAD__(
  ouiSource: string,
  assetMap?: Record<string, string>
): KintaxLoadResult

window.__KINTAX_SEEK__(timeInSeconds: number): Promise<number>

window.__KINTAX_META__(): KintaxStageMeta
```

### Exact Resolution Mapping (`getAspectDimensions`)
| `aspect` | `width` | `height` | Stage CSS Class |
| --- | --- | --- | --- |
| `"16:9"` (default) | `1920` | `1080` | `.aspect-16-9` |
| `"9:16"` | `1080` | `1920` | `.aspect-9-16` |
| `"1:1"` | `1080` | `1080` | `.aspect-1-1` |

### Synchronous Commit & Media Readiness (`waitForStageMediaReady`)
1. `window.__KINTAX_LOAD__(ouiSource, assetMap)`:
   - Runs `compileOpenUI(ouiSource)`.
   - Injects theme Google Fonts link tag via `ensureThemeFonts(theme)` (`#kintax-font-<themeName>`).
   - Updates `metaRef.current` synchronously so immediate `__KINTAX_META__()` calls are fresh.
   - Calls React `flushSync(...)` to commit `bridgeTimeline`, `bridgeAssets` (if passed), and resets `bridgeT` to `0`.
2. `window.__KINTAX_SEEK__(timeInSeconds)`:
   - Clamps `timeInSeconds` to `[0, duration]`.
   - Calls `flushSync(() => setBridgeT(targetT))`, which executes `VideoClip`'s `useLayoutEffect` synchronously (`video.currentTime = clamp(trimStart + localT)`).
   - Awaits `waitForStageMediaReady(timeoutMs = 2500)`, racing `Promise.all([...])` against a 2500ms safety timeout:
     - `document.fonts.ready`
     - Every `<img>` inside `[data-kintax-stage]` (`img.decode()` if loaded, otherwise `{ load, error }`)
     - Every `<video>` inside `[data-kintax-stage]` with `src` / `currentSrc` (`{ seeked, loadeddata, error }` whenever `video.seeking || video.readyState < 2`)
3. **Go Worker Frame Loop:**
   - Navigate once to `http://127.0.0.1:<port>/?headless=1`.
   - Resolve `imageAssets` (`assetMap` keyed by `asset.id`, `asset.query`, or `asset.src` — `MediaCutout`, `Backdrop`, and `DeviceFrame` look up `assets[assetId] ?? assets[query] ?? src`; `VideoClip` looks up `assets[src] ?? src`).
   - Call `__KINTAX_LOAD__(ouiSource, assetMap)`, read `width`/`height`/`fps`/`duration`/`audioCues`, resize Chromium viewport to `{ width, height }`, loop `i = 0..ceil(duration * fps)-1` calling `await __KINTAX_SEEK__(i / fps)` + CDP `Page.captureScreenshot` → FFmpeg stdin (`pipe:0`, `-f image2pipe -vcodec mjpeg`, `0 KB` temp frames on disk).
   - Resolve `bgm` and each `cue.sfx` from the 300+ SFX / 20+ BGM audio manifest JSON + optional Edge-TTS / Whisper voiceover audio, and pass `cue.time` (seconds) + `cue.volume` into FFmpeg `-filter_complex` (`adelay`, `amix`, `alimiter`) during the single-pass encode.

---

## 5. Existing Agentic Artifacts

- **`/packages/lang/prompt.ts`** (`getOpenUISystemPrompt(sfxCatalogSummary?)`):
  - Generates the compact (~650–750 token) LLM prompt documenting rules, enums, all 20 component signatures, choreography constraints, and a valid compilable 2-scene example.
  - **Go MCP usage (`kintax_schema`):** Serve this prompt verbatim (or keep a synchronized Go embed/copy) injecting live SFX/BGM tags from the user's loaded audio manifest JSON into `sfxCatalogSummary`.
- **`/SKILL.md`**:
  - Motion-director rules: `kintax_validate` → `kintax_inspect` (8-frame QA) → `kintax_render` closed loop, `2.2s–4.0s` scene pacing, `delay <= 0.25s` opening anchor, layout/transition alternation, subtitle safe zones, and Unsplash/SFX naming conventions.
  - **Go CLI / MCP usage:** Bundled via `install.sh` or served via MCP resource/instruction so Antigravity, Claude Code, Codex, OpenCode, and Hermes follow identical visual craft rules.
- **`/CLI_MCP_CONTRACT.md`**:
  - Reference worker implementation for Chromium launch flags (`--headless=new`, `--disable-dev-shm-usage`, `--mute-audio`, etc.), backpressured FFmpeg stdin piping, `buildAudioFilterArgs()` (`adelay` + `amix` + `alimiter`), `kintax inspect` `4x2` contact sheet compositing, and CLI/MCP schemas (`kintax_validate`, `kintax_inspect`, `kintax_render`, plus extended site-documented tools `kintax_schema`, `kintax_assets`, `kintax_voiceover`).

---

## 6. Build & Test Commands

Run from workspace root:

```bash
# 1. Install dependencies
npm install

# 2. Run all 19 unit tests (lang parser/compiler/prompt, physics/themes, Stage/Scene transitions, Batch 2 & VideoClip, Presets)
npx --yes tsx --test \
  packages/lang/lang.test.ts \
  packages/renderer/core/core.test.ts \
  packages/renderer/components/batch1.test.ts \
  packages/renderer/components/batch2.test.ts \
  packages/renderer/presets.test.ts

# 3. Typecheck (tsc --noEmit)
npm run lint

# 4. Build embeddable static bundle for Go (go:embed) and Cloudflare Pages -> dist/
npm run build
```

Output directory `dist/` contains `index.html`, compiled JS/CSS assets, `_redirects`, and `src/assets/images/*` ready to serve over HTTP to headless Chromium (`/?headless=1`) or deploy directly to Cloudflare Pages.
