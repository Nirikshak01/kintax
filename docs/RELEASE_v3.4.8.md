# KINTAX v3.4.8 — Release Notes

**Theme Everything, Polish Motion, Advanced Skill**

## Summary of Changes

### Phase 0 — Color & Theme Audit
- Wrote `/docs/color-audit.md` cataloging 489 hardcoded color occurrences across components, core, presets, and CSS with file, line, purpose, and replacement `--kx-*` tokens.

### Phase 1 — Brand Tokens & Contrast Enforcement
- Added optional `brand` object on `Video` opts with per-scene `Scene.brand` override support (preserving legacy `Scene.accent`).
- Added `/packages/lang/brand.ts` deriving `bgElevated`, `surface`, `surfaceBorder`, `muted`, `accentInk`, `highlight`, `pattern`, `codeBg`, `codeInk`, `bloom`, and shadows from user-supplied brand colors.
- Enforced WCAG contrast checks (`4.5:1` body text, `3:1` large/accent text): derived colors auto-correct; low-contrast user-supplied pairs emit `BRAND_LOW_CONTRAST` warnings; unbundled font families emit `BRAND_FONT_FALLBACK`; out-of-range `glow` clamps to `[0, 1]` with `BRAND_GLOW_CLAMPED`.
- Added `glow` (`0..1`) scaling every glow, bloom, and neon effect. Defaults to **`0`** when `brand` is provided; themes without `brand` preserve their existing look (`glow = 1`).
- Added `/packages/renderer/core/brand.test.ts`.

### Phase 2 — Full Tokenization
- Replaced hardcoded chromatic color literals across 40 component files and `/packages/renderer/core/stage.css` with `--kx-*` CSS variables, `color-mix()`, semantic status tokens (`--kx-success`, `--kx-success-ink`, `--kx-warning`, `--kx-danger`), and `--kx-glow` scaling.
- Fixed `--kx-font-sans` → `--kx-font-body` and invalid hex-alpha concatenations.
- Added `/packages/renderer/components/no-hardcoded-colors.test.ts` to prevent regressions.

### Phase 3 — Motion Presets, Transition Audit, Component Polish & `--motion-blur`
- Wired `motion: "calm" | "snappy" | "bouncy"` through `/packages/renderer/core/physics.ts` (`MOTION_PRESETS`, `resolveMotionPreset`, motion-aware `getEnterStyle`), `/packages/renderer/components/context.tsx`, `/packages/renderer/components/Scene.tsx`, and core components (`HookBanner`, `SocialProofCard`, `ChapterCard`, `LowerThird`, `CylinderCarousel`, `CardFan3D`, `SplitScreenClip`, `Layouts`, `KineticText`).
- Fixed `rgb-glitch-cut` / `glitch-slices` residual transform/filter/clipPath cleanup by `p >= 0.88`, `shared-morph` cleanup of `borderRadius` / `transformOrigin`, `flash-slam` light-theme blend mode (`multiply` at `0.55` opacity), and missing `zIndex: state.zIndex` in `CylinderCarousel`.
- Added optional `--motion-blur` (`2..8`, bare flag defaults to `4`) to the Go render pipeline (`internal/render/ffmpeg.go`, `internal/render/pipeline.go`, `cmd/kintax/main.go`), streaming shutter-angle sub-frames directly through FFmpeg `tmix` without Go-side frame buffering.
- Added `/packages/renderer/core/motion-presets.test.ts` auditing all 32 transitions at `0/25/50/75/100%` in `16:9` and `9:16`.

### Phase 4 — Advanced `SKILL.md` & Version Sync (`3.4.7` → `3.4.8`)
- Rewrote `/SKILL.md` with exact live schema counts (**73 components, 14 themes, 32 transitions, 28 enter animations, 23 scene effects, 19 backdrops, 3 motion presets**), brand-first guidance, preferred workhorse components, closed-loop workflow, transition mood matrix, and **6 verified `openui` recipes** compiling with 0 errors and 0 warnings.
- Fixed positional recipe signatures discovered by `skill-sync.test.ts` (`SocialProofCard` and `HookBanner`).
- Added `/packages/renderer/core/skill-sync.test.ts`.
- Synced version `3.4.8` and live metadata across `package.json`, `workers/mcp/package.json`, `workers/mcp/src/app.ts` (exposing `motionPresets` and `brandTokens` in `kintax_schema`), `packages/lang/prompt.ts`, `cmd/kintax/main.go`, `packages/renderer/site/DocsView.tsx`, `README.md`, and `ENGINE_CONTEXT.md`.
- Updated test assertions in `core.test.ts`, `workers/mcp/mcp.test.ts`, and `packages/renderer/site/w4.test.ts`, and wired all 4 new test files into `package.json` `"test"`.

## Verification Results (Exact)
- **`npm test`:** PASSED — **127 / 127 tests passed, 0 failed** (`20` test files including `brand.test.ts`, `no-hardcoded-colors.test.ts`, `motion-presets.test.ts`, and `skill-sync.test.ts`).
- **`tsc --noEmit` (`lint_applet`):** PASSED — 0 errors.
- **`vite build` (`compile_applet`):** PASSED — production build succeeded.
- **3-Brand SSR Contrast Verification:** PASSED across all 3 palettes with `--kx-glow:0`:
  - `warm-editorial` (`#F7F4EE` / `#1A1614` / `#C2410C`): `ink=16.37:1`, `muted=4.88:1`, `accentInk=5.18:1`, `glow=0`
  - `navy-sky` (`#0B1220` / `#F1F5F9` / `#38BDF8`): `ink=17.09:1`, `muted=7.04:1`, `accentInk=9.24:1`, `glow=0`
  - `obsidian-lime` (`#09090B` / `#FAFAFA` / `#A3E635`): `ink=19.06:1`, `muted=7.43:1`, `accentInk=13.13:1`, `glow=0`
- **Synthetic `ffmpeg` `--motion-blur` Filtergraph Check:** PASSED (`tmix=frames=4:weights=1 1 1 1,select=eq(mod(n\,4)\,3),setpts=N/30/TB`; `ffprobe` verified `r_frame_rate=30/1`, `duration=0.466667`, `nb_read_frames=14`).

## Environment Limitations (Not Run in This Container)
- **Git branch/commits (`v3.4.8`):** Not run — workspace is not a git repository (`fatal: not a git repository`).
- **`go build` / `go test` / `make build`:** Not run — `go` toolchain is not installed in this container.
- **Headless Chromium MP4 / still captures ("before"/"after" PNGs):** Not run — Chromium/Chrome is not installed in this container.
