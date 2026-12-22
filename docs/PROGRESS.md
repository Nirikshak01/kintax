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
- [ ] **Step 3: Fix visible bugs** (v3.4.4 scene 4 double Maya cursor, v3.4.4 3D cards back-face mirrored text, v3.4.6 last scene badge crowding subtitle pill, CursorDrag slider knob + value sync).
- [ ] **Step 4: Release health** (lockfile version sync + `npm ci` verification, version `3.4.8` everywhere including MCP worker & docs/tests, verify no-auth MCP tools intact).
- [ ] **Step 5: SKILL.md, prompt.ts, and full verification** (update `SKILL.md` + `prompt.ts` with tested examples, run `npm run lint`, `npm test`, `npm run build`, `make build`, `make test`, capture & inspect transition stills one render at a time, report exact verified vs unverified list).
