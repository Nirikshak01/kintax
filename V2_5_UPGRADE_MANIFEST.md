# Kintax v2.5 — Surgical Upgrade & Merge Manifest (`V2_5_UPGRADE_MANIFEST.md`)

> **Archived historical log (superseded by Kintax v3.4.2).** For current architecture, schema, and setup, see `README.md`, `ENGINE_CONTEXT.md`, and `SKILL.md`.

Exact ground-truth change inventory for merging Kintax v2.5 into the local Go CLI + MCP repository **without overwriting local landing/docs site customizations**.

---

## 1. Files Created in v2.5

All 7 new studio motion components live inside `packages/renderer/components/` (plus this manifest at repo root):

- `packages/renderer/components/CursorClick.tsx` — Curved quadratic Bezier pointer/crosshair/dot trajectory (`from` → `to`), snappy click dip, dual concentric ripples, and tooltip badge.
- `packages/renderer/components/NodeFlow.tsx` — 2–5 framed pipeline nodes (`horizontal` on `16:9` / auto-vertical on `9:16`), inline SVG connectors with deterministic `strokeDashoffset` + energy pulse dots.
- `packages/renderer/components/TimelineUI.tsx` — Keyframe track timeline editor UI with timecode ruler, staggered layer bars, diamond keyframes, and glowing deterministic playhead.
- `packages/renderer/components/VectorStage.tsx` — 6 zero-WebGL vector/CSS 3D geometry presets (`starburst`, `radar`, `bezier-editor`, `wireframe-cube`, `orbit-rings`, `wave-ribbon`).
- `packages/renderer/components/AudioWave.tsx` — Deterministic multi-frequency harmonic waveform visualizer (`bars`, `oscilloscope`, `radial`).
- `packages/renderer/components/ChatBubble.tsx` — Typewriter prompt reveal → 3-dot thinking indicator → spring-up assistant reply (`dark`/`light` card theme).
- `packages/renderer/components/CompareSplit.tsx` — Sweeping before/after comparison card with animated `clipPath: inset(...)` reveal, handle bar, and labels.
- `V2_5_UPGRADE_MANIFEST.md` — This merge blueprint and Go integration checklist.

---

## 2. Files Modified in v2.5

### Language & Compiler (`packages/lang/`)
- `packages/lang/types.ts` — Expanded to 27 `SUPPORTED_COMPONENTS`, 7 `VALID_THEMES` (+`katana-crimson`, `apple-keynote`, `cyber-terminal`), 14 `VALID_TRANSITIONS` (+`whip-left`, `whip-right`, `whip-up`, `flash-slam`, `split-curtain`, `shutter-slice`), 14 `VALID_ENTER_ANIMS` (+`stretch-x`, `slam-blur`, `flip-3d`, `glitch-cut`), `SemanticPoint`, `PostFxConfig`, `Scene.flashColor`, `Camera` (`whip-zoom`, `shakeAt`, `shakeIntensity`, `shakeDuration`), `Backdrop` (+`perspective-grid`, `bokeh-particles`, `spotlight-sweep`, `flash-strobe`), `KineticText` (+`poster-slam`, `outline-stroke`, `viewfinder`, `bloom`), and all 7 new `ComponentNode` types.
- `packages/lang/compiler.ts` — Compiles `Video.postFx`, `Scene.flashColor`, `Camera` shake props, raises positive scene durations `< 0.35s` to `0.35s`, allows `left`/`right` slots on `CompareSplit`, and compiles all 7 new component node types.
- `packages/lang/prompt.ts` — Updated `getOpenUISystemPrompt()` to document all 27 components, 7 themes, 14 transitions, 14 enters, `PostFX`, `Camera` shake, and Editorial vs Hyper-Kinetic pacing (~750–950 tokens).
- `packages/lang/lang.test.ts` — Added v2.5 compilation assertions and updated `getOpenUISystemPrompt` validation bounds (8 tests).

### Renderer Core (`packages/renderer/core/`)
- `packages/renderer/core/physics.ts` — Added `stretch-x`, `slam-blur`, `flip-3d`, and `glitch-cut` enter calculators plus `getImpactShake()` and `getVelocityBlur()`.
- `packages/renderer/core/themes.ts` — Added `katana-crimson`, `apple-keynote`, and `cyber-terminal` theme palettes, Google Fonts URLs, and `--kx-bloom` CSS variable.
- `packages/renderer/core/stage.css` — Added `.kx-letterbox-bar` styling for `PostFX.letterbox` while keeping zero `@keyframes` and zero CSS transitions.
- `packages/renderer/core/core.test.ts` — Added tests covering all 7 themes, 14 enter animations, `getImpactShake`, and `getVelocityBlur` (7 tests).

### Renderer Components & Presets (`packages/renderer/`)
- `packages/renderer/components/Stage.tsx` — Added invisible SVG `<defs>` filters (`#kx-blur-x`, `#kx-blur-y`, `#kx-chromatic`) and global `PostFX` overlay layers (`bloom`, `vignette`, `grain`, `letterbox`).
- `packages/renderer/components/Scene.tsx` — Implemented 6 new transitions (`whip-left`, `whip-right`, `whip-up`, `flash-slam` with flash overlay, `split-curtain`, `shutter-slice`) via `getTransitionStyles()`.
- `packages/renderer/components/Camera.tsx` — Added `whip-zoom` preset and deterministic impact shake composition (`shakeAt`, `shakeIntensity`, `shakeDuration`).
- `packages/renderer/components/Backdrop.tsx` — Added deterministic `perspective-grid`, `bokeh-particles`, `spotlight-sweep`, and `flash-strobe` layers.
- `packages/renderer/components/KineticText.tsx` — Added `poster-slam`, `outline-stroke`, `viewfinder` corner brackets, and `bloom` glow support.
- `packages/renderer/components/Layouts.tsx` — Marked `TimelineUI`, `ChatBubble`, `CompareSplit`, and `AudioWave` as `selfFramed` inside `BentoGridView`.
- `packages/renderer/components/RendererRegistry.tsx` — Registered all 7 new components with an exhaustive `switch (node.kind)`.
- `packages/renderer/components/index.ts` — Exported all 7 new component views and pure computation helpers.
- `packages/renderer/components/batch1.test.ts` — Expanded to cover all 14 transitions, `Camera` shake/whip-zoom, `poster-slam`, and `outline-stroke` (5 tests).
- `packages/renderer/components/batch2.test.ts` — Expanded to unit-test all 7 new components and SSR-render `<Stage />` across `16:9` and `9:16` (11 tests).
- `packages/renderer/presets.ts` — Added `katana-kinetic-hype` and `ai-product-keynote` showcase presets (5 total presets).
- `packages/renderer/presets.test.ts` — Updated to verify all 5 presets compile with 0 errors and 0 warnings (1 test).
- `packages/renderer/App.tsx` — Adjusted `StudioPlayground` preset nav strip breakpoint (`lg` → `2xl`) so all 5 preset tabs fit cleanly without squeezing the header on `1280px–1440px` viewports; CDP bridge & `?headless=1` behavior untouched.

### Root Config & Docs
- `package.json` — Added `"test"` script running all 5 `tsx --test` suites.
- `SKILL.md` — Upgraded with **Profile A (Editorial / Keynote Mode)**, **Profile B (Hyper-Kinetic Hype Mode)**, all 7 themes, and 14 transitions while preserving MCP workflow and audio/asset sections.
- `ENGINE_CONTEXT.md` — Refreshed to reflect v2.5 files, exports, types, and 5 presets.
- `README.md` — Updated feature summary, OpenUI Lang v2.5 example, and scripts.

---

## 3. Untouched Protected Paths (Safe Local Merge Guarantee)

The following directories and files were **NOT modified** during the v2.5 upgrade — preserve your local repository versions directly when merging:

- **`packages/renderer/site/*`** (`AgentLogos.tsx`, `SiteNavbar.tsx`, `SiteFooter.tsx`, `LandingView.tsx`, `DocsView.tsx`) — **100% Untouched.**
- **`public/*`** (`public/_redirects`, icons, static site files) — **100% Untouched.**
- **CDP Bridge Global Contract (`packages/renderer/core/clock.tsx`):** `window.__KINTAX_LOAD__`, `window.__KINTAX_SEEK__`, `window.__KINTAX_META__`, and `[data-kintax-stage]` remain 100% backward compatible.

Recommended selective merge strategy in your local repo:
```bash
# Checkout / copy v2.5 updates ONLY for engine, language, presets, App.tsx, package.json, and root docs:
# NEVER overwrite packages/renderer/site/ or public/
```

---

## 4. Go CLI / MCP Integration Notes for v2.5

1. **`kintax_schema` Prompt Sync:**
   - Update the Go MCP schema provider (where `getOpenUISystemPrompt` text is embedded or served via Node/Go) using the updated `packages/lang/prompt.ts` output so AI agents receive all 27 components, 7 themes (`katana-crimson`, `apple-keynote`, `cyber-terminal`), `postFx`, and `Camera` shake props.
2. **Embedded `SKILL.md` Sync:**
   - Re-embed the updated root `SKILL.md` into your Go binary / installer bundle so agents automatically adopt **Profile A (Editorial/Keynote)** vs **Profile B (Hyper-Kinetic Hype)**.
3. **`internal/embed/` Dist Rebuild:**
   - After merging, run `npm run build` and copy the freshly generated `dist/` bundle into your Go `internal/embed/dist/` directory before compiling the Go binary.
   - Note: `katana-crimson` uses `Anton` + `Syne`, `apple-keynote` uses `Plus Jakarta Sans` + `Inter`; `ensureThemeFonts()` injects these dynamically, and `index.html` preloads them. Offline headless renders gracefully fall back to system condensed/sans fonts if network fonts are blocked.
4. **Go `.oui` Validation / `oui_utils.go` Parity:**
   - **Minimum scene duration:** v2.5 allows fast hyper-kinetic cuts down to **`0.35s`** (350ms). If `oui_utils.go` enforces a `>= 0.5s` scene duration clamp, lower that threshold to `0.35s` so `katana-crimson` rapid cuts pass Go pre-checks without warnings.
   - **Forbidden coordinate props exception:** If `oui_utils.go` checks forbidden `left`/`right` props in Go before hitting Chromium, allow `left` and `right` on **both** `Split` and **`CompareSplit`**.
   - **Extended transition / component allowlists:** Add `whip-left`, `whip-right`, `whip-up`, `flash-slam`, `split-curtain`, `shutter-slice` and `CursorClick`, `NodeFlow`, `TimelineUI`, `VectorStage`, `AudioWave`, `ChatBubble`, `CompareSplit` to any Go-side schema allowlists.
   - **Audio / SFX Tags:** Preset 4 & 5 reference SFX keys (`sub-drop`, `riser-hit`, `whoosh-tech`, `click-confirm`, `pop-crisp`, `servo-whir`, `bass-drop`, `chime-warm`, `whoosh-soft`) and BGM tags (`hyper-katana-drive`, `titanium-keynote-pad`) — map or fallback cleanly in your audio manifest resolver if needed.

---

## 5. Verification Commands

```bash
# TypeScript / Renderer / Language Checks
npm test         # Runs all 5 test suites (32 passing assertions)
npm run lint     # tsc --noEmit (0 errors)
npm run build    # Vite build -> dist/ (for Cloudflare Pages & Go internal/embed/)

# Go CLI + MCP Checks (after copying dist/ into internal/embed/)
go test ./...
```
