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
