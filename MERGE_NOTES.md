# Kintax v3.0.1 — Bugfix & Hardening Notes

> **Archived historical log (superseded by Kintax v3.4.2).** For current architecture, schema, and setup, see `README.md`, `ENGINE_CONTEXT.md`, and `SKILL.md`.

**Scope:** Renderer & layout engine (`packages/renderer/`), CSS stage geometry (`packages/renderer/core/stage.css`), DOM audit & Go parity (`packages/renderer/core/audit.ts`, `internal/render/`), OpenUI compiler, schema docs & prompt (`packages/lang/`), manifest & skill guide (`assets-manifest.json`, `SKILL.md`), Go CLI & FFmpeg pipeline (`cmd/kintax/`, `internal/render/`, `internal/mcp/`), and regression tests.  
**Preserved Untouched:** `<AnnouncementBanner />`, `public/logos/*`, `public/favicon.svg`, `public/_redirects`, the curl install pill, and positional `@openuidev/lang-core` Zod schemas in `packages/lang/library.ts`.

## v3.0.1 Bugfix Summary (19 Confirmed Issues Resolved)

### P0 — Typography & Auto-Fit Core
1. **`useAutoFitText` Inline `fontSize` Preservation (`packages/renderer/components/context.tsx`):**
   - Removed the destructive `el.style.fontSize = ""` reset inside `useLayoutEffect` that wiped React inline `fontSize` (`KineticText`, `RichText`, `Chart`, `DeviceFrame`) down to `16px`.
   - Reads and restores explicit `baseFontSize` (`data-base-font-size` or inline `fontSize`) before measuring and only shrinks when `scrollWidth > clientWidth` or `scrollHeight > clientHeight`.
2. **Realistic Typography Floors & Container Widths (`KineticText.tsx`, `RichText.tsx`, `Chart.tsx`, `DeviceFrame.tsx`, `CommandPill.tsx`, `RendererRegistry.tsx`, `stage.css`):**
   - Raised `--kx-text-*` floors (`hero`: `48px`, `title`: `32px`, `subtitle`: `22px`, `body`: `18px`), swapped unconstrained `width: "fit-content"` flex squeezing for `width: "100%"` / `minWidth: 0`, and scoped a compact `@container kintax-stage (max-width: 520px)` override (`--kx-floor-*: 4px`) so `LandingView` preview cards remain proportional.

### P1 — Layout, Geometry & Visual Rendering
3. **`NodeFlow` Split-Column Overflow (`NodeFlow.tsx`):** Removed hardcoded `minWidth: "54cqw"` in vertical/split mode (`minWidth: 0`, `width: "100%"`, `boxSizing: "border-box"`).
4. **`CodeBlock` Line Wrapping (`CodeBlock.tsx`):** Switched default wrapping to `whiteSpace: "pre-wrap"`, `overflowWrap: "anywhere"` with `minWidth: 0; overflow: hidden` so long lines never overflow `Split` columns.
5. **9:16 Portrait `Split` Height Budget (`Layouts.tsx`, `stage.css`):** Constrained stacked portrait split panes (`.kx-split-auto` / `[data-split-pane]`) to `max-height: 43cqh; overflow: hidden` to prevent tall sibling stacks from colliding.
6. **`Backdrop` `aurora` / `mesh-glow` Outer Blur Clip (`Backdrop.tsx`):** Moved `.kx-pattern-aurora` / gradient meshes onto an inner `inset: "-12%"` blurred layer (`filter: blur(...)`) while keeping the outer stage container unclipped.
7. **`Overlay` `space="screen"` Audit Visibility (`Overlay.tsx`, `audit.ts`):** Included `space="screen"` overlays in `__KINTAX_AUDIT__()` and `__KINTAX_INSPECT__()` DOM scans instead of blind-ignoring screen overlays.
8. **`SelectionBox` Scaled Padding & Margins (`SelectionBox.tsx`):** Scaled dimension badge spacing and top/bottom reserved margins proportionally with stage min-dimension so labels do not overlap neighbors.
9. **`Callout` Pill Ellipsis Clamping & Floor (`Callout.tsx`):** Clamped multi-word callout pill copy with single-line ellipsis (`maxWidth` + `18px` font floor) within stage bounds.

### P2 — Audit & Go Layout Lint Parity
10. **Computed `fontPx` & `MetricCounter` Targeting (`audit.ts`, `internal/render/types.go`, `inspect_tools.go`):** Included computed `fontPx` on inspected elements (`InspectElement.FontPx`) and targeted visible KPI value spans in `MetricCounter`.
11. **General Visual-Node Pairwise Collisions (`audit.ts`, `internal/render/inspect_tools.go`):** Expanded non-container visual-element pairwise overlap checks (`DeviceFrame`, `Chart`, `NodeFlow`, `CodeBlock`, etc.) in `evaluateAuditBoxes` and synced Go `LintLayout` so `TEXT_TOO_SMALL` and `insp.Collisions` agree between `__KINTAX_AUDIT__()` and `kintax lint --layout --strict`.

### P3 — Compiler, Schema, Manifest, Prompt & Skill
12. **`LogoRow` Icon Diagnostics (`packages/lang/compiler.ts`):** Emits `UNKNOWN_ICON` warning when a non-asset icon name string or `{ name }` object is unrecognized and stops incorrectly setting `src: raw` so valid Lucide icons render properly.
13. **`Scene` `"cut"` Zero-Overlap Enforcement (`packages/lang/compiler.ts`):** Forces `transitionDuration = 0` and `overlap = 0` whenever `transition === "cut"`.
14. **Valid Audio IDs & Range Docs (`packages/lang/prompt.ts`, `packages/lang/library.ts`):** Replaced stale hyphenated SFX/BGM names with real underscore IDs from `assets-manifest.json` (`whoosh_fast_air`, `whoosh_crisp_short`, `ui_pop_button`, `transition_soft_slide`, `digital_lemonade`, etc.), and documented `Overlay` `0..100` stage `%` coordinates, `PostFxConfig` `0..1` ranges, and max 3–4 visual components/scene.
15. **14-Theme Manifest Parity (`assets-manifest.json`):** Updated `"themes"` to list all 14 v3.0.1 themes matching `packages/renderer/core/themes.ts`.
16. **Closed-Loop Workflow & Golden Recipes (`SKILL.md`):** Documented `validate` -> `lint --layout --strict` -> `still` -> `inspect` -> `render`, component caps, `Overlay` / `PostFxConfig` ranges, 14 themes, real SFX/BGM IDs, and 5 copy-paste recipes.

### P4 — Go CLI & FFmpeg Pipeline
17. **FFmpeg Stereo Output Contract (`internal/render/ffmpeg.go`):** Appended `aresample=44100,aformat=channel_layouts=stereo[aout]` after `loudnorm` in `finalChain` so mixed audio reliably outputs stereo `44.1kHz` even from mono stems.
18. **Single `.png` Output & Accurate `--scene`/`--range` Counts (`internal/render/inspect_tools.go`, `internal/render/pipeline.go`):** Supported `-o frame.png` for single-timestamp `CaptureStills` (returning a clear error if `.png` is used with multiple timestamps) and reported exact non-cached `renderedScenes` count under `--scene` / `--range`.
19. **Clean `--help` / `--json` Exits & Version Sync (`cmd/kintax/main.go`, `cmd/kintax/setup.go`, `internal/mcp/server.go`):** Exits `0` cleanly on `flag.ErrHelp` / `help` subcommands (`setup`, `audio`, `cache`, `assets`), suppresses redundant trailing `error:` text for `--json` command failures via `silentExitError`, updated `still -o` help usage, and bumped CLI & MCP server version to `3.0.1`.

### Verification (`v3.0.1`)
- `npm test` — `74/74` passing subtests across all 9 TypeScript/Node test suites (`lang.test.ts`, `core.test.ts`, `batch1.test.ts`, `batch2.test.ts`, `phase4.test.ts`, `v3.test.ts`, `w3.test.ts`, `presets.test.ts`, `w4.test.ts`).
- `npm run lint` (`tsc --noEmit`) — clean exit `0`.
- `npm run build` (`vite build`) — clean exit `0`; regenerated `dist/system-prompt.txt` and `dist/schema-catalog.json`.
- `/usr/bin/ffmpeg` (`4.4.2`) + `/usr/bin/ffprobe` — executed the exact `amix=...apad...,atrim...,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[aout]` filtergraph with mono lavfi inputs; confirmed `44100 Hz`, `2 channels`, `stereo` output.
- **Environment Note:** Neither Go (`go`) nor Chromium (`chromium` / `google-chrome`) is installed in this container, so `go test ./...` and headless browser visual/DOM captures could not be executed locally and must be run in an environment with Go + Chromium installed.

---

# Kintax v3.0.0 — Web/Renderer Bugfix Notes

**Scope:** Web/React language & renderer packages (`packages/lang/`, `packages/renderer/`), regression tests, and `MERGE_NOTES.md`.  
**Preserved Untouched:** Go CLI/MCP code (`cmd/`, `internal/`), `<AnnouncementBanner />`, `public/logos/*`, `public/favicon.svg`, `public/_redirects`, and the curl install pill.

## v3.0.0 Bugfix Summary (7 Confirmed Bugs Resolved)

1. **Typography Floor & `fit-content` Guard (`KineticText.tsx`, `RichText.tsx`, `context.tsx`, `packages/lang/*`):**
   - Added explicit stage-relative `cqmin` scales for `KineticText` (`hero >= 8.6cqmin`, `title >= 5.85cqmin`, `subtitle >= 3.45cqmin`, `kicker >= 2.6cqmin`, plus numeric `size` scaled to `1080p` min-dimension) and `RichText` (`xl: 6.3cqmin`, `lg: 4.45cqmin`, `md: 3.15cqmin`, `sm: 2.6cqmin`, plus numeric `size`).
   - Guarded `computeAutoFitFontSize` / `useAutoFitText` via `resolveMaxAvailableWidth()` so unconstrained `fit-content` flex children never shrink below browser default or `2.6cqmin` when their layout container still has available width.

2. **`TEXT_TOO_SMALL`, `fontPx`, and Collision Parity (`audit.ts`, `inspect.ts`):**
   - Added computed `fontPx` to every element in `__KINTAX_INSPECT__()` and audit `boxes` (measuring inner `<code>`/`<pre>`/`[data-callout-pill]` where appropriate).
   - Emits `TEXT_TOO_SMALL` in `__KINTAX_AUDIT__()` when audited visible text renders `< 26px` (or `< 44px` for `hero` / `title` / `xl` on a 1080p-class stage).
   - Shared `computeCollisions()` / `collectDomElementsForCollision()` between `__KINTAX_INSPECT__()` and `__KINTAX_AUDIT__()` so non-ancestor collisions never disagree.

3. **`Split` + `CodeBlock` Horizontal Overflow (`Layouts.tsx`, `stage.css`, `CodeBlock.tsx`):**
   - Updated `.kx-split-auto` and `getSplitColumns()` to use `minmax(0, ...)` tracks and set `minWidth: 0; overflow: hidden` on Split pane wrappers while propagating `inSplit` via `SceneContext`.
   - Enabled `pre-wrap` / `overflowWrap: "anywhere"` inside `CodeBlockView` when rendering in `Split` panes or `9:16` portrait stages while keeping standalone `16:9` `formatCodeLinesForAspect()` behavior verbatim.

4. **`Callout` `dx`/`dy` & `9:16` Safe-Area Clamping (`Callout.tsx`):**
   - Preserved 1:1 stage coordinate mapping for `dx`/`dy` and measured real pill bounds (`pillRef`) in `computeCalloutGeometry()`.
   - Clamps label pills strictly within the `6%` stage safe area and auto-flips horizontal placement (`translate(0%, -50%)` / `translate(-100%, -50%)`) when `top-left`/`bottom-left` or edge offsets would push the pill offscreen.

5. **`CommandPill` `fit: "shrink"` & `CursorClick` `"Copied!"` Deduplication (`CommandPill.tsx`, `CursorClick.tsx`, `packages/lang/*`):**
   - Added `fit?: "wrap" | "shrink"` (default `"shrink"`) to `CommandPill` `opts`, scaling long 80+ character commands cleanly onto 1–2 left-aligned lines while staying `>= 26px` at `1080p`.
   - Added `shouldSuppressCursorLabel()` and `.closest('[data-component="CommandPill"]')` detection in `CursorClickView` so targeting a `CommandPill` or `*:copy` id with no custom label (or `"Copied!"`) suppresses the duplicate floating cursor pill.

6. **`LogoRowItem` Schema Compatibility (`library.ts`, `compiler.ts`, `LogoRow.tsx`):**
   - Accepts both `{ src, label?, rounded? }` and `{ name, label?, rounded? }` across Zod schema, compiler asset extraction, and `LogoRow.tsx` (resolving Lucide icons via `resolveIconComponent(name)` or `asset://${name}` without emitting bogus image assets).

7. **`SelectionBox` Spacing & `v3-showcase.oui` Verification (`SelectionBox.tsx`, `examples/v3-showcase.oui`):**
   - Reserved outer top/bottom margins on `SelectionBox` for its floating label and `W × H` dimension pill (lifting pill font ceiling to `34px`), and added unit/SSR tests covering `examples/v3-showcase.oui` in `16:9` and `9:16`.

### Verification
- `npm test` — `72/72` tests passing (`lang.test.ts`, `core.test.ts`, `batch1.test.ts`, `batch2.test.ts`, `v3.test.ts`, `w3.test.ts`, `presets.test.ts`, `w4.test.ts`).
- `npm run lint` (`tsc --noEmit`) — clean exit 0.
- `npm run build` (`vite build`) — clean exit 0; regenerated `dist/system-prompt.txt` (`21 KB`) and `dist/schema-catalog.json` (`10 KB`).

---

# Kintax v2.5.1 — Merge Notes

**Scope:** Web side only (`packages/`, `SKILL.md`, `ENGINE_CONTEXT.md`, `MERGE_NOTES.md`).  
**Preserved Untouched:** `packages/renderer/site/*` and `public/*` (zero edits).

---

## Wave 3 (`W3`) — Layout, Timing, Contrast & Visual Audit (`__KINTAX_AUDIT__()`)

### Dependencies Added
- None (no changes to `package.json`).

### Key Changes
- `packages/renderer/core/audit.ts` & `packages/renderer/core/clock.tsx` — Implemented `runKintaxAudit()`, `evaluateAuditBoxes()`, and `window.__KINTAX_AUDIT__()` returning `{ sceneId, issues[] }` for `text-clipped` (stage bounds, `6%` safe area, overflow clipping), `text-overlap`, and `caption-zone-overlap` (bottom `14%` when captions are active), while ignoring parent/child pairs, opposite `CompareSplit` panes, `CursorClick` + labels, `SketchAnnotate` strokes, decorative layers, and transition frames (`data-audit-ignore="true"`).
- `packages/renderer/components/NodeFlow.tsx` — Added explicit directional `<polygon>` arrowheads (`data-connector-arrow="horizontal" | "vertical"`) on every horizontal and vertical connector.
- `packages/renderer/components/MetricCounter.tsx` — Capped counting duration at `<= 0.8s` (`computeMetricCounterValue`) and hardened dark-theme contrast for trend badges and labels.
- `packages/renderer/components/Layouts.tsx` — Coordinated `BentoGrid` / `PosterGrid` card + content entrances (`inGrid` + `computeGridCardTiming`) so every card and child completes by `0.7s`, and constrained main content blocks to `60–80%` width (`60–80cqw`).
- `packages/renderer/components/DeviceFrame.tsx` — Sized content-wrapping frames directly to their children (`data-sized-to-content="true"`) with no oversized empty window.
- `packages/renderer/core/stage.css` & `packages/renderer/components/KineticText.tsx` — Enforced `2.6cqmin` (`>= 28px` at 1080p in both `16:9` and `9:16`) minimum text scale without `cqw` shrinkage.
- `packages/renderer/components/CodeBlock.tsx` — Preserved `16:9` lines verbatim (`nowrap`) and added `formatCodeLinesForAspect()` semantic line breaking (preferring before `|`) in `9:16`.
- `packages/renderer/components/Scene.tsx`, `Camera.tsx`, `SubtitleTrack.tsx`, `Backdrop.tsx`, `GlowOrb.tsx`, `Stage.tsx`, `SketchAnnotate.tsx`, `CompareSplit.tsx`, `MediaCutout.tsx`, `VideoClip.tsx` — Enforced `6%` safe area, `14%` bottom caption reservation, `0.25–0.45s` transition durations without near-blank frames, bounded `ken-burns` camera motion, karaoke word spacing, and `data-audit-ignore="true"` markings.
- `packages/renderer/components/w3.test.ts` — Unit tests for W3 layout, timing, CodeBlock wrapping, transition non-blankness, Camera ken-burns bounds, and `evaluateAuditBoxes()` (`43/43` unit tests passing, `80/80` headless browser audit checks across all 5 presets × `16:9` & `9:16` with `0` issues).

---

## Wave 2 (`W2`) — CursorClick Hits the Real Target

### Dependencies Added
- None (no changes to `package.json`).

### Files Added / Changed / Deleted
- **Added:** None.
- **Deleted:** None.
- **Changed:**
  - `packages/lang/types.ts` — Added `target?: string` to `CursorClickNode`.
  - `packages/lang/library.ts` — Updated `CursorClickDef` positional signature to `CursorClick(target?, clickAt?, label?, opts?)` with `from` and `to` retained as fallbacks inside `opts`.
  - `packages/lang/compiler.ts` (surgical edits) — Compiled positional `(target, clickAt, label)` + `opts.{from, to, style, rippleColor}`; aligned `CursorClick` `sfx` cue emission (when `sfxAt` is omitted) to `sceneStartTime + parentDelay + clickAt`; added same-scene target & timing validation emitting `CURSOR_TARGET_NOT_FOUND` (missing or cross-scene target) and `CURSOR_CLICK_TOO_EARLY` (`clickAt < targetEnteredAt + 0.6`).
  - `packages/lang/prompt.ts` — Added `CursorClick(target, clickAt, label, opts)` target & timing rule to `additionalRules` (`dist/system-prompt.txt`: `15,540` bytes / `116` lines).
  - `packages/renderer/components/context.tsx` — Added `ClickTargetsContext` (`useClickTargets()`) and `SceneContextValue.hideTreeCursor`.
  - `packages/renderer/components/DeviceFrame.tsx` — Used definite `cqw` width (`+ maxWidth: "100%"`) so shrink-wrapped `[data-kintax-id]` bounds match the bezel tightly.
  - `packages/renderer/components/RendererRegistry.tsx` — Wrapped rendered foreground nodes with `data-kintax-id={node.id}` and deterministic `0.96` click-press scaling across `[clickAt, clickAt + 0.22]`; suppresses duplicate nested `CursorClick` inside `<CameraRig>` when `hideTreeCursor` is set.
  - `packages/renderer/components/Scene.tsx` — Extracted all scene `CursorClick` nodes to render in a `[data-cursor-overlay="true"]` layer above `<CameraRig>` (`zIndex: 35`) and provided `ClickTargetsContext`.
  - `packages/renderer/components/CursorClick.tsx` — Added `computeTargetAnchorPct` & `computeTargetClickPressScale`; travels starting `0.8s` before `clickAt`; hides `label` before `clickAt`; measures `[data-scene-id] [data-kintax-id="<target>"]` against `[data-kintax-stage]` via `useLayoutEffect` (re-measuring once fonts settle); places `[data-cursor-hotspot="true"]` origin `(0, 0)` cleanly on the exact cursor tip pixel.
  - `packages/renderer/components/index.ts` — Exported `ClickTargetsContext`, `useClickTargets`, `computeTargetAnchorPct`, `computeTargetClickPressScale`, `RectLike`, `StagePointPct`.
  - `packages/renderer/core/clock.tsx` — Updated `window.__KINTAX_SEEK__` to await post-layout animation frames after `waitForStageMediaReady()` so DOM-measured cursor positions are painted before resolving.
  - `packages/renderer/presets.ts` — Updated `katana-kinetic-hype` (`lockCursor` -> `"masterBus"`) and `ai-product-keynote` (`exportCursor` -> `"keynoteBrowser"`) to target real sibling statements (`0` warnings).
  - `packages/lang/lang.test.ts` & `packages/renderer/components/batch2.test.ts` — Updated `CursorClick` tests (`35/35` unit tests passing, including mock-rect anchor geometry and `0.96` press scale tests).
  - `SKILL.md` & `ENGINE_CONTEXT.md` — Updated `CursorClick` syntax and timing documentation.

### Go CLI / MCP Side Action Items for W2
- **Re-sync `dist/system-prompt.txt`:** Rebuild produces updated `dist/system-prompt.txt` (`15,540` bytes / `116` lines) documenting `CursorClick(target, clickAt, label, opts)`.
- **No CDP bridge signature changes:** `window.__KINTAX_LOAD__`, `window.__KINTAX_SEEK__`, and `window.__KINTAX_META__` keep the exact Wave 1 contract; `__KINTAX_SEEK__` now settles post-layout `rAF` frames before resolving.
- **Convert any `examples/*.oui` using `CursorClick`:** Ensure `CursorClick` passes a same-scene statement ID (or `null` + `{ to: "..." }` fallback) and `clickAt >= targetEnteredAt + 0.6`.

---

## Wave 1 (`W1`) — Official OpenUI Lang (Previously Merged Reference)

**Scope:** Web side only (`packages/`, `vite.config.ts`, `package.json`, `SKILL.md`, `README.md`, `MERGE_NOTES.md`).  
**Preserved Untouched:** `packages/renderer/site/*` and `public/*` (zero edits).

---

## 1. Dependencies Added

In `package.json` (`dependencies`):
- `@openuidev/lang-core`: `^1.3.0`
- `zod`: `^4.6.7`

Run `npm install` on the main repo after merging.

---

## 2. Files Added, Changed, and Deleted

### Added
- `packages/lang/library.ts` — Official `@openuidev/lang-core` `defineComponent` + `createLibrary({ components, root: "Video", componentGroups })` definitions for all **27** Kintax components using 1–3 positional props + trailing `opts` object, leaf schemas defined before layouts (`ContentNode`, `SceneChild`).
- `MERGE_NOTES.md` — This Wave 1 merge & Go-side handoff note.

### Changed
- `packages/lang/types.ts` — Added `statementId?: string` to `AstCallExpr`; `unresolved?`, `orphaned?`, `hasRoot?` to `ParsedProgram`; `isPlaceholder?: boolean` to `CompiledScene`; `VideoClipRef` interface and `videoClips`, `unresolved`, `orphaned`, `hasRoot`, `valid` fields to `CompiledTimeline`.
- `packages/lang/parser.ts` — Replaced custom lexer/parser with `@openuidev/lang-core`'s `createParser(kintaxLibrary.toJSONSchema(), "Video")` and `createStreamingParser`; added `parseOpenUIWithCore`, `createOpenUIStreamParser`, `isRule5Valid`, `adaptCoreParseResult`; synthesizes streaming placeholder scenes (`__isPlaceholder: true`) for unresolved scene refs while streaming and emits `UNRESOLVED_REFERENCE` / `CIRCULAR_REFERENCE` errors when complete.
- `packages/lang/compiler.ts` — Surgically updated (not rewritten): derives component IDs strictly from `call.statementId` (removed `id=` prop lookup), recursively extracts `videoClips: VideoClipRef[]`, propagates `isPlaceholder`, and populates `unresolved`, `orphaned`, `hasRoot`, and `valid` on `CompiledTimeline`.
- `packages/lang/prompt.ts` — `getOpenUISystemPrompt(sfxCatalogSummary?)` now generates directly from `kintaxLibrary.prompt({ toolCalls: false, bindings: false, builtinFunctions: false, preamble, additionalRules, examples })` plus Kintax motion-direction rules and SFX catalog summary.
  - **Measured output (`dist/system-prompt.txt`):** `15,227` bytes / `115` lines / **`~3,807` estimated tokens** (`Math.ceil(len / 4)`).
- `packages/lang/index.ts` — Exported `kintaxLibrary`, `parseOpenUIWithCore`, `createOpenUIStreamParser`, `isRule5Valid`, `CANONICAL_PROMPT_EXAMPLE`, and types; converted `SAMPLE_COMPLETE_OUI`, `SAMPLE_BROKEN_OUI`, and `SAMPLE_STREAMING_PARTIAL_OUI` to official positional OpenUI Lang syntax with plain-number durations and top-level statement assignments.
- `vite.config.ts` — Updated `closeBundle()` plugin to write `dist/system-prompt.txt` via `getOpenUISystemPrompt()`.
- `packages/renderer/core/clock.tsx` — Extended `KintaxStageMeta` and `window.__KINTAX_LOAD__` / `window.__KINTAX_META__` with `bgm`, `bgmVolume`, `videoClips[]`, `unresolved[]`, and `valid`; added optional third parameter `overrides?: { aspect?: AspectRatio; fps?: number }` to `window.__KINTAX_LOAD__`.
- `packages/renderer/App.tsx` — Switched Studio compilation to `createOpenUIStreamParser()` (`set(source, !isStreaming)`), surfaced streaming placeholder count & `unresolved` refs, and enforced Rule 5 (`timeline.valid`) in the editor validation indicator and diagnostics drawer.
- `packages/renderer/presets.ts` — Converted all 5 showcase presets (`editorial-cutout`, `midnight-saas-launch`, `koto-01-spec`, `katana-kinetic-hype`, `ai-product-keynote`) to positional OpenUI Lang syntax, plain-number seconds, and top-level statement assignments.
- `SKILL.md` & `README.md` — Updated syntax examples and workflow rules to official positional OpenUI Lang, plain-number seconds, top-level statement IDs, and Rule 5 validation.
- `packages/lang/lang.test.ts`, `packages/renderer/presets.test.ts`, `packages/renderer/components/batch1.test.ts`, `packages/renderer/components/batch2.test.ts` — Converted scripts to positional OpenUI Lang syntax and added Rule 5 assertions, statement ID tests, streaming placeholder tests, and `videoClips[]` tests.

### Deleted
- None.

---

## 3. Go CLI / MCP Side Action Items

1. **Read `dist/system-prompt.txt`:** `npm run build` now emits `dist/system-prompt.txt` generated directly from `kintaxLibrary.prompt(...)`. Update the embedded/loaded prompt source in the Go MCP `kintax_schema` tool to read `dist/system-prompt.txt` (or splice runtime SFX/BGM catalog text if needed) instead of a hardcoded prompt string.
2. **Convert `examples/*.oui` on `main`:** An `examples/` directory was not present in this AI Studio export. Any `.oui` scripts under `examples/` on `main` must be converted to positional OpenUI Lang syntax (`Comp(pos1, pos2, { opts })`, plain-number seconds without `s`/`ms`, and top-level `id = Comp(...)` assignments).
3. **Rule 5 Validation Check:** `window.__KINTAX_LOAD__` and `window.__KINTAX_META__` now return `valid` and `unresolved[]` alongside `errors[]` and `warnings[]`. Treat a script as valid only when `valid == true` (`len(errors) == 0 && len(unresolved) == 0`).
4. **Consume `overrides`, `bgm`, `bgmVolume`, and `videoClips[]`:**
   - Pass `{ aspect, fps }` as the optional 3rd argument to `window.__KINTAX_LOAD__(source, assetMap, overrides)` when CLI flags override script defaults.
   - Read `bgm`, `bgmVolume`, and `videoClips[]` (`{ id, src, trimStart, muted, fit, blur, dim, rounded, sceneId, startTime, duration }`) from the `__KINTAX_LOAD__` / `__KINTAX_META__` return payload for FFmpeg audio/video muxing.
5. **Follow-up Waves (Not Started in W1):**
   - **W2:** Audio/FFmpeg pipeline consumption of `videoClips[]` + `bgm` + `bgmVolume`.
   - **W3:** `window.__KINTAX_AUDIT__()` layout overlap/clipping audit hook.
   - **W4:** Sync `packages/renderer/site/DocsView.tsx` code snippets and `public/` assets if needed (left untouched in W1 as instructed).
