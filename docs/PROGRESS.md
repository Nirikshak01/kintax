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
- [ ] **Step 1: Transitions — smooth and fast** (measure frame times, diagnose blur/SVG filter/late mounting, add preview-mode fast path & scene pre-mounting, eliminate gaps/flickers/pops, snappy default durations).
- [ ] **Step 2: Agent can control every part** (unified `parts` option across all existing components, consistent `enter`/`exit`/`transition`/`effect`/`timing`/`color`/`position`, lint errors for unknown part/option names, schema lists parts per component, unchanged defaults).
- [ ] **Step 3: Fix visible bugs** (v3.4.4 scene 4 double Maya cursor, v3.4.4 3D cards back-face mirrored text, v3.4.6 last scene badge crowding subtitle pill, CursorDrag slider knob + value sync).
- [ ] **Step 4: Release health** (lockfile version sync + `npm ci` verification, version `3.4.8` everywhere including MCP worker & docs/tests, verify no-auth MCP tools intact).
- [ ] **Step 5: SKILL.md, prompt.ts, and full verification** (update `SKILL.md` + `prompt.ts` with tested examples, run `npm run lint`, `npm test`, `npm run build`, `make build`, `make test`, capture & inspect transition stills one render at a time, report exact verified vs unverified list).
