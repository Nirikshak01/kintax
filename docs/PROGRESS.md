# KINTAX v3.4.8 Final Hardening — Progress Log

Branch: `main` (backup branch created at `backup-before-v348` -> `f4bd484`)
Working repo: `~/openui-hackathon/Kintax_global`
Upstream compared: `https://github.com/Nirikshak01/3.4.7` (HEAD `a1e16e0`)

## Completed
- [x] **Step 0: Compare, back up, and merge upstream v3.4.8**
  - Created backup branch `backup-before-v348` at `f4bd484`.
  - Checked real GitHub Actions CI logs:
    - `Nirikshak01/kintax` CI run `5096355...` PASSED (`package-lock.json` present).
    - `Nirikshak01/3.4.7` CI run `50992397721` FAILED at `Setup Node.js`: `Dependencies lock file is not found`.
  - Merged upstream v3.4.8 source/tests/docs/examples selectively while preserving global fixes:
    - Kept `public/assets/` deleted (commit `f4bd484`).
    - Kept lazy dynamic import in `workers/mcp/src/index.ts` (commit `3107536`, CF error 10021 fix).
    - Kept `internal/render/render_test.go` stereo parity assertion (`aformat=channel_layouts=stereo[aout]`).
    - Kept `package-lock.json`, `bun.lock`, `workers/mcp/package-lock.json`, and executable bit on `install.sh`.
    - Also synced `cmd/kintax/main.go` (version `3.4.8`, `clip`, `--motion-blur`, `--chunked`).
  - Baseline check: `npm run lint` passed (0 errors), `npm test` passed (127/127 tests).

## Next Steps
- [x] **Step 1: Transitions — smooth and fast**
  - Diagnosed causes in code:
    - Full-scene CSS `blur(10..24px)` on `zoom-punch`, `morph-blur`, `zoom-punch-in`, `zoom-punch-out`, `crash-zoom-blur`, `portal-zoom`.
    - Full-scene SVG `url(#kx-blur-x)` / `url(#kx-blur-y)` (`feGaussianBlur` with per-frame `stdDeviation` invalidation) on `whip-left/right/up/down`, and full-stage `url(#kx-chromatic)` on `rgb-glitch-cut` / `flash-slam` / `glitch-burst`.
    - Per-frame CSS color filters (`contrast`/`saturate`/`brightness`/`sepia`) on `rgb-glitch-cut`, `glitch-slices`, `film-burn`.
    - Late mounting: incoming scene only mounted at `t >= curr.startTime` (frame-1 mount/layout spike).
    - Edge gaps: `card-push` outgoing shrunk while sliding `-100%`; wipe defaults shrunk outgoing to `scale(0.97)`; `rgb-glitch-cut`/`glitch-slices` shifted horizontally without bleed scale; `blinds`/`shutter-slice` kept mask until exact `p === 1`.
  - Fixed:
    - Added `previewMode` on `ClockContextValue` / `StageClockProvider` (default `false` for headless MP4/still renders, `true` in `ScaledStageFrame` Studio preview).
    - Added `getTransitionStyles(..., { preview })`: preview mode strips all heavy CSS/SVG blur and color filters while final render (`preview: false`) keeps full high-quality blur/SVG filters.
    - Added `Stage.tsx` `resolvePreloadScene(scenes, t, activeEntries, 0.65)` and `role="preload"` off-visibility mount reusing the same React `key` across `preload -> incoming -> sole`.
    - Fixed edge gaps across `card-push`, `whip-*`, `rgb-glitch-cut`, `glitch-slices`, `swiss-grid-wipe`, default wipe outgoing, and collapsed `blinds`/`shutter-slice` masks at `p >= 0.995`.
    - Added `contain: layout style paint` on `.kx-scene-layer`.
    - Added unit tests in `packages/renderer/core/motion-presets.test.ts` (all 9/9 tests pass across `motion-presets.test.ts` + `batch1.test.ts`).
    - SSR serialization timing check (not GPU raster): `16:9` avg `preview=3.06ms`, `full=2.22ms`; `9:16` avg `preview=2.38ms`, `full=2.15ms`. Browser/MP4 frame capture NOT available in this container (no Chromium/Chrome installed).
- [x] **Step 2: Agent can control every part**
  - Added `packages/lang/parts.ts` with `COMPONENT_PARTS_MAP` covering all **73/73** `SUPPORTED_COMPONENTS` (7 universal parts: `box`, `background`, `border`, `shadow`, `button`, `label`, `icon` + component-specific parts).
  - Added `VALID_PART_STYLE_OPTIONS` and `VALID_BASE_CONTROL_OPTIONS`, `parsePartsConfig` in `packages/lang/compiler.ts` emitting clear `UNKNOWN_PART` and `UNKNOWN_PART_OPTION` lint errors with valid option lists.
  - Added universal `parts`, `color`, `opacity`, `background`, `border`, `shadow`, and `position` (stored on `offset` to avoid colliding with `SubtitleTrack`/`GlowOrb`/`ProgressRibbon`/`WatermarkBadge` string anchors) on `BaseComponentProps`.
  - Wired scoped CSS injection in `RendererRegistry.tsx` (`TargetIdWrapper`) ONLY when `node.parts` is present (defaults 100% untouched).
  - Added first-class semantic `parts` support in `PromptBox.tsx` (e.g. `submit: { variant: "icon", icon: "send" }` icon-only button, `chips: false`, `box: false`), `AIGlowPrompt.tsx` (`glow: false`, `pills: false`, `submit: { icon: "send" }`), and `OrbitCarousel.tsx` (`box: false`, `background: false`, `border: false`, `shadow: false`, `centerTitle: false`).
  - Exposed `componentParts`, `partOptions`, and `baseControlOptions` from `workers/mcp/src/app.ts` `kintax_schema` while preserving the 5-key cursor `partMap`.
  - Added `packages/renderer/core/parts.test.ts` and wired it into `package.json` `"test"`. Verified: `tsc --noEmit` 0 errors, `13/13` tests passed across `parts.test.ts`, `no-hardcoded-colors.test.ts`, and `workers/mcp/mcp.test.ts`.
- [x] **Step 3: Fix visible bugs**
  - Fixed duplicate named cursor overlap (`Scene.tsx`): active cursor overlay deduplicates concurrent cursors sharing the same `name` (sequential handoff so only the latest-started cursor renders at any `localT`). Updated `examples/v344-neon-spatial.oui` s4 to use a single `"Maya"` `CursorDrag`.
  - Fixed mirrored text on 3D card back faces: changed `CylinderCarousel.showBackface` default from `true` to `false` in both `packages/lang/compiler.ts` and `packages/renderer/components/CylinderCarousel.tsx`, and added `backfaceVisibility: "hidden"` / `WebkitBackfaceVisibility: "hidden"` in `CardFan3D.tsx`.
  - Fixed bottom badge crowding subtitle pill: `Scene.tsx` now includes bottom `WordHighlightCaptions` in `hasSubtitles` safeBottom reserve (`max(14.5cqh, ...)`). Reordered `examples/v346-kinetic-editor.oui` s6 (`CenterStack([outroTag, outroMask])` + `padding: "lg"`).
  - Synced `InspectorPanel` sliders with `CursorDrag`: added `DragTargetsContext` (`context.tsx` + `Scene.tsx`), synced knob + bar + numeric readout via `easeInOutQuint` matching `CursorDrag`'s exact curve, and stamped `data-part="slider"`, `data-part="knob"`, `data-part="value"`, `data-slider-progress`, `data-slider-value`, `data-knob-pct`.
  - Added `packages/renderer/core/v348_bugfixes.test.ts` (wired into `package.json` `"test"`). Verified `5/5` passed.
- [x] **Step 4: Release health**
  - Confirmed `Nirikshak01/3.4.7` CI run `50992397721` failed solely due to missing `package-lock.json` (`npm ci`); `Kintax_global` already commits `package-lock.json` and `npm ci --dry-run` exited 0 (`up to date in 1s`).
  - Synced version to `3.4.8` everywhere: `package.json`, `package-lock.json`, `workers/mcp/package.json`, `workers/mcp/package-lock.json`, `workers/mcp/src/app.ts`, `workers/mcp/README.md`, `cmd/kintax/main.go`, `internal/mcp/server.go`, `internal/render/clip.go`, `CLI_MCP_CONTRACT.md`.
  - Confirmed MCP worker stays no-auth and preserves lazy dynamic import in `workers/mcp/src/index.ts` (CF error 10021 fix).
  - Did NOT deploy live MCP worker (held until user approval).
- [x] **Step 5: SKILL.md, prompt.ts, and full verification**
  - Updated `packages/lang/prompt.ts`: exposed `componentParts`, `partOptions`, `baseControlOptions` in `getOpenUISchemaCatalog()` and added system prompt rules for unified `parts`, cursor single-action handoff, slider drag sync, 3D backface hiding, preview/render transitions, bottom caption spacing, and asset sources.
  - Updated `SKILL.md`: added v3.4.8 hardening section documenting unified `parts`, lint error codes, cursor/3D/caption rules, transitions (preview vs final MP4), asset sources, and 2 tested `openui` recipes (`skill-sync.test.ts` updated from 6 to 8 recipes; all 8 compile with 0 errors and 0 warnings).
  - Synced `packages/renderer/presets.ts` with the fixed `v344-neon-spatial.oui` and `v346-kinetic-editor.oui` scripts.
  - **Verified (passed):**
    - `npm run lint` (`tsc --noEmit`): 0 errors.
    - `npm test`: **139 / 139 passed, 0 failed** (22 test files including `parts.test.ts`, `v348_bugfixes.test.ts`, `motion-presets.test.ts`, `skill-sync.test.ts`, `brand.test.ts`, `no-hardcoded-colors.test.ts`, `presets.test.ts`, `workers/mcp/mcp.test.ts`).
    - `npm run build` (`vite build`): succeeded in 1.47s (`dist/assets/index-BNLwJsPH.js` 1,045.98 kB).
    - `npm ci --dry-run`: exit 0 (`up to date in 1s`).
    - `make build`: succeeded (`./kintax --version` -> `kintax v3.4.8`).
    - `make test` (`go test -v ./...`): all 8 Go packages with tests PASSED (0 failures).
    - `sh -n install.sh`: exit 0.
  - **Not verified in this container (honest limitations):**
    - Headless Chromium/Chrome MP4 renders, real Studio GPU frame times, and PNG stills of transitions at start/middle/end: **no `chromium`, `chromium-browser`, `google-chrome`, or `firefox` installed** in this container.
    - Remote push, git tag, GitHub Release, and live Cloudflare MCP worker deploy: **intentionally NOT run** (awaiting user approval; live worker still reports `3.4.7` until deployed).
