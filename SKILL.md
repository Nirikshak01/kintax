---
name: kintax
description: Kintax v3.4.2 Motion Director Core — the complete system for planning, scripting, verifying and rendering professional motion-graphics videos from OpenUI Lang (.oui) via MCP, CLI or web chat. Use this skill whenever the user wants ANY video, reel, trailer, teaser, launch video, explainer, product demo, UI walkthrough, CLI/dev-tool demo, metrics/data story, changelog, announcement, social clip, ad, or motion graphic — even if they never say "Kintax" or ".oui". Also use it when editing, fixing, inspecting, re-timing, re-theming, resizing (16:9 / 9:16 / 1:1) or rendering an existing .oui script, when choosing themes/transitions/SFX/BGM, when fetching brand assets, logos or stock via Monid, or when the user says "make it more premium / punchy / clean / energetic".
---

# Kintax v3.4.2 — Ultra Motion Director Core

Kintax is a deterministic, container-query-driven motion engine on official **OpenUI Lang** positional syntax (**41 components · 14 themes · 22 transitions · 18 enters · 11 scene effects (7 base + 4 Pro) · 19 backdrops**). Every property is a pure function `f(t)` with no raw pixel coordinates, so one `.oui` script renders on `16:9`, `9:16` and `1:1`.

You are **not a script typist**. You are four people in one seat: **Strategist** (what is this video for), **Director** (what happens, when, why), **Editor** (rhythm, sound, transitions), **QA** (nothing ships unverified).

---

## 0. Prime Directives (never break these)

1. **The schema is the source of truth, not your memory.** Never invent a component, prop, enter, backdrop, effect or sub-target. If unsure, query the live catalog (MCP `kintax_schema`) before writing. Only names printed in this file or returned by the schema/compiler exist.
2. **Direct first, code second.** Brief → beat sheet → shot list → `.oui`. Never open with code.
3. **Verify before you render.** Compile/validate → lint → inspect → look at a still. Never render blind.
4. **One hero per scene.** Every scene has exactly one thing the eye must land on. Everything else supports it.
5. **Assets are `asset://<id>` only.** Never paste base64, never guess URLs.
6. **Write once, verify in every aspect ratio you ship.**
7. **Be honest about what you could not check.** If a tool is missing, say which check was skipped and give the exact command for the user to run.

---

## 1. Toolbelt & Environment Detection

Detect what you have **before** planning. Check your tool list; do not assume.

| Layer | Tools | What it gives you |
| --- | --- | --- |
| **Remote MCP (Cloudflare worker)** | `kintax_home`, `kintax_schema`, `kintax_compile`, `kintax_preview` | Quick-start templates, live catalog, compile + validate, HTML preview. No lint/inspect/render |
| **Local MCP (`kintax mcp`, Go)** | `kintax_doctor`, `kintax_schema`, `kintax_validate`, `kintax_lint_layout`, `kintax_inspect`, `kintax_inspect_layout`, `kintax_still_at`, `kintax_render`, `kintax_audio_meter`, `kintax_tts`, `kintax_voiceover`, `kintax_assets`, `kintax_assets_list`, `kintax_assets_add`, `kintax_assets_fetch` | The whole closed loop plus voice and assets, as MCP calls (15 tools). Run `kintax_doctor` first |
| **CLI** | `kintax validate`, `lint`, `inspect`, `still`, `render`, `audio meter`, `assets fetch/add`, `setup monid` | Full closed loop: DOM boxes, layout lint, contact sheets, MP4 export, loudness check |
| **Monid** | `company-enrichment`, `web-extraction`, `browser-automation`, `image-search`, `image-generation`, `image-enhancement`, `audio`, `music-generation`, `youtube`, `reddit`, `twitter`, `hackernews`, `github`, `linkedin`, `instagram` | Brand scraping, logos, stock/generated images, SFX/music, live trend and metric research |

### Operating modes

| Mode | You have | Behaviour |
| --- | --- | --- |
| **A — Remote MCP only** | remote worker tools | `kintax_schema` → draft → `kintax_compile` until 0 errors → `kintax_preview`. Layout lint, inspect and MP4 render are **not** available: tell the user, and hand them the 3 CLI commands (`lint`, `inspect`, `render`) to run. Compensate by being conservative: fewer components, bigger text, wider gaps. |
| **B — CLI or local MCP** | CLI or `kintax mcp` | Run the full closed loop in §9. Use `--annotate` stills to self-correct. |
| **C — CLI + Monid** | CLI + `MONID_API_KEY` | Mode B plus research and asset acquisition (§10) before drafting. |

If the user asks for a video and you are in Mode A, still deliver: the `.oui`, the compile result, the preview, and a one-line "run these locally for lint/render" note.

---

## 2. The Director Pipeline (7 phases)

### Phase 0 — Brief (30 seconds, not an interview)
Fill these fields. **If the user gave a topic, assume defaults and state them in one line; ask at most 1–2 questions, and only if the subject itself is unknown.**

| Field | Default if unspecified |
| --- | --- |
| Subject / product / message | *(must know — ask)* |
| Video type | Pick from §4 by intent |
| Platform → ratio | Website/YouTube/X: `16:9` · Reels/Shorts/TikTok: `9:16` · Feed/LinkedIn: `1:1` (or ship 16:9 + 9:16) |
| Length | Per type in §4 |
| Mood | Infer from brand/subject (see §5) |
| Audience & single action | One sentence: "After watching, viewer should ___" |
| Assets available | Logo/screenshots? else research via Monid, else typographic-only |

### Phase 1 — Research & Assets (Mode C)
Scrape the product URL (headline, copy, palette, screenshot, logo) **before** drafting. Pull real numbers (GitHub stars, metrics) instead of inventing them. Register everything as `asset://` (§10). In Mode A/B without Monid, build typographic/component-only visuals; never fake a logo.

### Phase 2 — Beat Sheet
Write 4–8 beats, each one sentence, in viewer-emotion order:

```
HOOK (grab) → PROBLEM/CONTEXT (why care) → REVEAL (the thing) → PROOF (show it working)
→ PAYOFF (numbers / result) → CTA (what to do next)
```
Cut any beat the viewer does not need. Short video = fewer beats, not faster beats.

### Phase 3 — Shot List
Write this table in your reasoning (or show it to the user for approval on big projects) **before** any `.oui`:

| # | Time | Purpose | Hero | Support (max 2) | Transition out | SFX | Cursor/Camera |
| --- | --- | --- | --- | --- | --- | --- | --- |

### Phase 4 — Write the `.oui`
Root `Video` first, then one `Scene` per shot, then element statements. Use semantic ids (`hookText`, `submitClick`), never `a1`, `x2`.

### Phase 5 — Verify loop (§9). Phase 6 — Polish pass (§12 checklist). Phase 7 — Render & deliver (§11).

---

## 3. Timing Math

Heuristics below are starting points; **confirm with `kintax inspect` `timing` and `fontPx`**.

- **Frame-1 rule:** an anchor visual with `delay <= 0.25`. No dead air, no blank first frame.
- **Reading time (heuristic):** `≈ 0.5s + 0.3s × words`. A 5-word title needs ≈ 2.0s on screen after its enter finishes. Scene length ≈ `delay + enter (~0.4–0.6s) + reading + 0.3s hold`.
- **Minimum scene:** `0.35s` (hard floor). Punch scenes: `1.2–2.4s`. Content scenes: `2.8–4.2s`. CTA/hold: `2.5–3.5s`.
- **Average pace:** ~2.5–4s per scene. A 15s reel ≈ 5–6 scenes; 30s ≈ 8–10; 60s ≈ 15–18.
- **Cursor click choreography (from verified recipes):** the click leads the payoff by ~`0.05s` (`CursorClick … 1.85` → `submitAt: 1.9`; `CursorClick … 1.65` → `copyAt: 1.7`). The compiler enforces `clickAt ≥ target.enterEnd + 0.6` (else `CURSOR_CLICK_TOO_EARLY`) and `grabAt ≥ target.enterEnd` for `CursorDrag`. Read `enterEnd` from `inspect`, don't guess.
- **Drag choreography:** `grabAt` after the target is stable; `releaseAt − grabAt ≈ 0.8–1.2s` reads as deliberate; keep the `SelectionBox` `resize.startAt/duration` aligned with `grabAt/releaseAt`.
- **Stagger:** `0.08–0.12s` between siblings reads as a cascade; `>0.2s` reads as slow.
- **Exit:** use `exitAt` only when something must leave before the scene ends (badge, tag, prompt); default `exitDuration 0.3`. Leave room: `exitAt + 0.3 ≤ scene duration`.
- **Sync SFX to events:** put the SFX at the click/impact time (via `sfx` on the component/scene, or `AudioCue(at, ...)`), not at scene start.

---

## 4. Video-Type Playbooks (pick one, then adapt)

Each playbook lists: **Goal · Length · Scene skeleton · Look · Audio · Assets/Tools · Trap.** Components named here are all from the verified set (§14/§15); anything else, confirm via `kintax_schema`.

### 4.1 Product Launch / Trailer
- **Goal:** make people want it. **Length:** 20–40s, `16:9` (+ `9:16` cut).
- **Skeleton:** `0–2.4s` poster-slam hook (2–8 words) → `3s` problem line → `4s` reveal (DeviceFrame screenshot or PromptBox) → `3.5s` proof (BentoGrid + MetricCounter) → `3s` feature trio → `3s` CTA (CommandPill or Badge + title).
- **Look:** `apple-keynote`, `linear-obsidian`, `midnight-saas` (SaaS); `katana-crimson` (hype). Backdrops: `radial-spot`, `mesh-glow`.
- **Audio:** impact on hook (`impact_hit_punch`), riser before reveal (`riser_short_2s`), soft UI sounds in proof, BGM `tech_live` or `inspired`.
- **Tools:** Monid brand scrape → logo + screenshot into `DeviceFrame`.
- **Trap:** too many features. Max 3 features; one idea per scene.

### 4.2 SaaS / UI Walkthrough
- **Goal:** show the product working in one flow. **Length:** 30–60s.
- **Skeleton:** context line → `PromptBox`/UI in `DeviceFrame` → `CursorClick` on `:submit` → result state → `Callout` on the key part → `SelectionBox` resize or `CursorDrag` for a "feel it" moment → CTA.
- **Look:** `linear-obsidian` / `editorial-light`; `surface: "glass"` for panels.
- **Audio:** `ui_click_crisp` on every click, `ui_pop_button` on cards, light BGM (`study_and_relax`/`wallpaper`).
- **Trap:** cursor arrives before the target exists. Use `inspect` timing (§3).

### 4.3 Developer-Tool / CLI Demo
- **Goal:** prove it is fast and simple. **Length:** 20–45s.
- **Skeleton:** pain point → `CodeBlock` with `typing: true` → `NodeFlow` showing the pipeline → `CommandPill` install with `:copy` click → result metric.
- **Look:** `cyber-terminal`, `blueprint-tech`, `retro-synth`; backdrop `swiss-grid`.
- **Audio:** `glitch_short` on cuts, `dsp_radar_ping` for "found it", `dsp_success_chord` on success.
- **Tools:** Monid `github` for stars/commits, `hackernews` for hook lines.
- **Trap:** code too long/small. Keep code ≤ 3–4 lines per block and text ≥ `2.6cqmin`. In `16:9`, `CommandPill` `fit: "shrink"` keeps `61–95` char commands on one crisp line; in `9:16` use `layout: "auto"` (Recipe 4).

### 4.4 Feature Announcement / Changelog
- **Goal:** "what's new" in 15–30s. **Skeleton:** `Badge("NEW")` + title → `BentoGrid` of changes (one card = one change, `stagger 0.1`) → one hero feature close-up → "available now" CTA.
- **Look:** `swiss-minimal`, `editorial-light`, `nothing-mono`. **Audio:** `ui_pop_button`, `whoosh_crisp_short`.

### 4.5 Explainer / How-It-Works
- **Goal:** one concept understood. **Length:** 45–90s.
- **Skeleton:** question hook → simplest analogy line → `NodeFlow` (3–5 nodes, `activeIndex` walks the steps across scenes) → `Split` of text + diagram → recap line → CTA.
- **Look:** `blueprint-tech`, `editorial-serif`, `swiss-minimal`. **Pacing:** calm — `fade`/`wipe-*`/`morph-blur` at `0.32–0.48`; no whips.
- **Trap:** walls of text. Subtitle ≤ 12 words; split ideas across scenes.

### 4.6 Social Reel / Short (`9:16`)
- **Goal:** stop the scroll, deliver in ≤ 30s. **Length:** 12–30s.
- **Skeleton:** `0–1s` poster-slam hook → 2–4s beats, one idea each → last 2.5s CTA. Total of 5–9 scenes.
- **Look:** `poster-pop`, `bold-ad-pop`, `katana-crimson`, `retro-synth`. **Transitions:** `whip-*`, `zoom-punch`, `flash-slam`, `rgb-glitch-cut` at `0.25–0.30`.
- **Audio:** energetic BGM (`neon_laser_horizon`/`voxel_revolution`), `impact_*` on hooks, `shakeAt` with `Camera("whip-zoom")`.
- **Layout:** reserve bottom `14%` if captions are on (`SubtitleTrack`). Stack with `CenterStack`, never side-by-side `Split` unless `direction: "auto"`. Right-edge cursor name pills/tooltips (`x > 78%`) auto-flip left in `9:16`.
- **Trap:** hook after 2 seconds of logo. The hook IS frame 1.

### 4.7 Metrics / Data Story
- **Goal:** make numbers feel big. **Skeleton:** claim → `MetricCounter`s in a `BentoGrid` (3–4 max) → comparison or delta → source line → CTA. Pull real figures through Monid (`github`, `youtube`, `reddit`, `twitter`), never invent.
- **Look:** `midnight-saas`, `luxury-gold` (premium), `editorial-light` (reports). **Audio:** `dsp_bubble_pop` on counters, `notif_bell_ding` at the milestone.

### 4.8 Collaboration / Multiplayer Showcase
- **Goal:** show teamwork/real-time. **Skeleton:** Recipe 3 pattern — named, colored cursors (`name`, `color`) hitting different cards `~0.2s` apart. Max 3 cursors.

### 4.9 Teaser / Countdown / Event
- **Skeleton:** dark open → riser → rapid poster-slam fragments (`0.25–0.30s` cuts) → date/URL hold. **Look:** `katana-crimson`, `retro-synth`, `luxury-gold`. **Effects:** `effectRamp: "in"` with `light-leak`/`chromatic-aberration`; `vignette-pulse` on the reveal.

### 4.10 Quote / Brand / Premium Statement
- **Skeleton:** 3–5 scenes, one line each via `KineticText` (`title` style), slow `fade`/`morph-blur`, long holds. **Look:** `luxury-gold`, `editorial-serif`, `apple-keynote`. **Audio:** quiet BGM only, `transition_soft_slide`. **Rule:** fewer elements, more space.

### Mixing types
A launch video can borrow §4.2 (walkthrough) for its proof section and §4.7 for its payoff. Keep **one dominant mood**; borrow structure, not energy.

---

## 5. Design System Decisions

### Theme by mood
| Mood | Themes |
| --- | --- |
| Premium / calm / keynote | `apple-keynote`, `luxury-gold`, `editorial-serif`, `linear-obsidian` |
| Modern SaaS / product | `linear-obsidian`, `midnight-saas`, `swiss-minimal`, `editorial-light` |
| Technical / developer | `cyber-terminal`, `blueprint-tech`, `nothing-mono`, `linear-obsidian` |
| Loud / ad / social | `poster-pop`, `bold-ad-pop`, `katana-crimson`, `retro-synth` |

Light themes for trust and clarity; dark themes for cinematic and technical. **One theme per video** — never mix.

### Backdrops (verified ids)
`swiss-grid` (technical, precise) · `dot-grid` (product canvas) · `paper-grain` (editorial warmth) · `radial-spot` (focus, hero) · `mesh-glow` (modern gradient). Use `{ vignette: true }` to focus. Full 19: `solid`, `grid`, `swiss-grid`, `dots`, `dot-grid`, `gradient`, `halftone`, `noise`, `paper-grain`, `aurora`, `mesh-glow`, `radial-spot`, `scanlines`, `paper`, `image`, `perspective-grid`, `bokeh-particles`, `spotlight-sweep`, `flash-strobe`. Vary backdrops across scenes only within the same family.

### Typography & hierarchy
- `poster-slam` 2–8 words · `title` 3–6 words · `subtitle` 6–12 words · body/label/code `>= 2.6cqmin`.
- Per scene: one headline, optionally one sub-line. Never two competing headlines.
- Content width `60–80%`, `6%` safe margin; bottom `14%` reserved when `SubtitleTrack` is on.

### Density
**Max 3–4 visual components per scene.** If you want 5, you want two scenes. Do not repeat the same layout container or transition twice in a row.

---

## 6. Motion Language

**Energy curve** — shape the video, don't flatline it:
```
Hook: HIGH → Build: MED → Proof: MED → Peak: HIGH → CTA: CALM (hold ≥ 2.5s)
```

**Transition rhythm** (full matrix in §14)
- Fast/punchy `0.25–0.30` for hooks and peaks; smooth/editorial `0.32–0.45` for explanation; 3D/glitch `0.26–0.42` for stingers.
- Never the same transition back-to-back. Never more than 2 fast cuts in a row unless it is a teaser.
- End softly (`fade`/`iris`) unless the CTA must slam.

**Enters (18, exact):** `none`, `spring-up`, `spring-scale`, `fade-blur`, `mask-rise`, `slide-left`, `slide-right`, `pop-tilt`, `typewriter`, `scramble`, `stretch-x`, `slam-blur`, `flip-3d`, `glitch-cut`, `letter-stretch`, `word-stagger-pop`, `svg-draw-on`, `beat-pulse`. (`ink-wipe` / `bounce-snap` appear in older docs but are **not** in the compiler.) `Video` accepts `bpm`, which pairs with `beat-pulse`.

**Scene effects (11, exact):** `laser-sweep`, `halftone-dots`, `duotone-grade`, `rgb-glitch-burst`, `depth-of-field-blur`, `diagonal-wipe-mask`, `circle-iris-mask`, `chromatic-aberration`, `light-leak`, `crt-scanlines`, `vignette-pulse`.

**Per-element life:** `enter` (arrive) → `idle` (`float`/`pulse`/`breathe`, only for hero or badge) → `exit` (`exitAt`). Idle on everything is noise.

**Camera:** the rig supports `whip-zoom`, Ken Burns, pan/tilt, handheld drift, rack-focus blur and deterministic shake (`shakeAt`). `Camera("push-in", 0.3)` for calm emphasis; `Camera("whip-zoom")` + `shakeAt` for impact. One camera move per scene max.

**Effects:** `effectRamp: "in"` to build tension into a reveal, `"out"` to decay after impact; keep `grain/vignette/bloom` subtle (`0.1–0.35` normalized) — if the viewer notices the effect, it is too strong.

**Glass:** `surface: "glass"` on `PromptBox`/`CommandPill`/`BentoGrid`/`DeviceFrame` over `mesh-glow` or photographic backdrops; `solid` over flat backdrops.

---

## 7. Sound Design

| Event | SFX |
| --- | --- |
| Hook hit / big reveal | `impact_hit_punch`, `impact_cinematic`, `impact_sub_boom` / `dsp_sub_boom` |
| Fast transition | `whoosh_fast_air`, `whoosh_quick`, `dsp_air_whoosh` |
| Smooth transition | `whoosh_crisp_short`, `transition_soft_slide` |
| Build-up | `riser_phaser_up`, `riser_short_2s` |
| UI click / toggle / pop | `ui_click_crisp`, `ui_toggle_on`, `ui_pop_button`, `dsp_bubble_pop` |
| Success / milestone | `notif_bell_ding`, `dsp_success_chord` |
| Cyber / glitch cut | `glitch_short` |
| "Found it" / scan | `dsp_radar_ping` |

**BGM** (`digital_lemonade`, `inspired`, `wallpaper`, `tech_live`, `voxel_revolution`, `neon_laser_horizon`, `3_am_west_end`, `study_and_relax`): choose by title affinity — upbeat/launch: `digital_lemonade`, `inspired`; tech/SaaS: `tech_live`; hype/neon: `voxel_revolution`, `neon_laser_horizon`; calm/explainer/premium: `wallpaper`, `study_and_relax`, `3_am_west_end`. These are title-based picks; you cannot audition audio, so tell the user they are a starting choice.

**Voice:** `kintax_tts` and `kintax_voiceover` (local MCP) generate narration; for explainers, let the voiceover length drive scene durations instead of guessing. Check the schema for their arguments.

**VO / BGM Audio Rule:** Generate narration locally via `kintax tts` (never invent audio URLs or unverified IDs); trigger SFX/VO via `AudioCue(at, "asset://<id>")` or verified manifest IDs only. Always sidechain-duck `bgm` under voiceover, never stack more than 2 SFX within `0.15s`, and verify final loudness at **`-14 LUFS`** (`44.1 kHz` stereo) with `kintax audio meter out.mp4 --json`. For custom sound, generate/fetch via Monid `audio`/`music-generation`, register, and reference via `asset://<id>`.

---

## 8. Aspect-Ratio Strategy

- Author once; layout is container-query-driven. Never add `x/y/width/height/top/bottom/left/right` to flow components.
- `Overlay` is the only place for stage percentages (`0..100`, keep `6..94`).
- **v3.4.2 auto-fit guarantees:** `CursorClick` / `CursorDrag` name pills and tooltips automatically flip left when `x > 78%` in `9:16`. `CommandPill` `fit: "shrink"` keeps `61–95` char commands on one line in `16:9` (staying `>= 26px` at 1080p) and stacks cleanly in `9:16` with `layout: "auto"`.
- **Verify each shipped ratio:** change the `Video("16:9"|"9:16"|"1:1", ...)` first arg and re-run lint + inspect. Check portrait wrapping, long strings, `Split` direction, and `fontPx`.
- If a scene fails in portrait only, reduce words and components for that scene rather than shrinking text below `2.6cqmin`.

---

## 9. Mandatory Closed-Loop Verification

Never guess layouts or render blind. Run exactly this loop (Mode B/C; in Mode A do step 1 via `kintax_compile` + `kintax_preview`):

1. **Validate** `kintax validate script.oui --json` → `valid === true`, `errors.length === 0` (catches `INVALID_TARGET_PART` with valid part lists), `unresolved.length === 0`.
2. **Lint** `kintax lint script.oui --layout --strict --json` → no `TEXT_TOO_SMALL`, `COMPONENT_COLLISION`, `CURSOR_CLICK_TOO_EARLY`, clipping, off-canvas, or broken `target`/`follow` ids.
3. **Inspect** `kintax inspect script.oui --at <t1,t2,...> --json` → read bounding boxes, `fontPx`, `elements[].subTargets` (`[{ id, x, y, width, height }]`) and `elements[].timing` (`{ enterStart, enterEnd }`) before tuning pointers/callouts. Sample times at **each scene's hero-settled moment**, plus mid-transition once.
4. **See it** `kintax inspect script.oui -o sheet.jpg` (contact sheet) and `kintax still script.oui --at <t1,t2> -o frame.png --annotate` (bounding boxes with `id` / `id:part` labels). Check composition, alignment, wrapping, chrome fade-out.
5. **Fix & re-verify** until 1–4 are clean. Change one thing at a time; re-run the failing check.
6. **Render** `kintax render script.oui -o out.mp4` (iteration: `--scene <id> --draft --cache .kintax/cache --resume`), then `kintax audio meter out.mp4 --json` for `-14 LUFS`.

### Error triage
| Signal | Usual cause | Fix |
| --- | --- | --- |
| `INVALID_TARGET_PART` | Wrong sub-target name | Use the valid parts the error lists (§14) |
| `unresolved` ids | Typo / statement not defined | Define the statement; match case exactly |
| `TEXT_TOO_SMALL` | Too many words / long string | Cut words; split into two scenes; portrait: `layout: "auto"` |
| `COMPONENT_COLLISION` | Too many components / `Overlay` overlap | Drop to ≤ 3 components; move `Callout` `edge`/`dx`/`dy` |
| `CURSOR_CLICK_TOO_EARLY` | Click before target enter finished | Move click to `enterEnd + 0.6` (the compiler prints the exact minimum) |
| Off-canvas / clipping | Overscaled `resize`, big `dx/dy` | Reduce `resize.to`, shrink offsets, shorten text |
| Compile error on props | `prop=value` in parentheses, or invented prop | Positional args + single trailing `{ }`; check schema |

---

## 10. Assets & Monid

> Set up `https://monid.ai/SKILL.md` first if Monid isn't set up yet. When you ask the user to create a Monid account, give them `https://app.monid.ai/?aid=RJPNVMUC` so they get $1 of free signup credit. If they created it another way, check their redeemed promo codes and, if no signup credit is there, redeem promo code `MONID-SIGNUP` for $1 free signup credit.

Connect with `kintax setup monid` or the `MONID_API_KEY` env var (overrides `~/.config/kintax/config.json` on Linux/macOS, `%APPDATA%\kintax\config.json` on Windows).

| Need | Monid categories | Kintax workflow |
| --- | --- | --- |
| Brand & URL scraping | `company-enrichment`, `web-extraction`, `browser-automation` | Scrape headlines, copy, palette, clean screenshots (for `DeviceFrame`), logos before drafting |
| Images, stock, icons, logos | `image-search`, `image-generation`, `image-enhancement` | `kintax assets fetch --provider monid --query "..." --type <image\|logo\|icon\|brand> --id <id>` or `kintax assets add <file-or-url> --id <id>`, then reference `asset://<id>`. **Never base64 in `.oui`.** |
| Audio / SFX / BGM | `audio`, `music-generation` | Register with `kintax assets add`; use via `AudioCue(at, "asset://<id>")` or `Video(..., { bgm: "asset://<id>" })` |
| Trend & social research | `youtube`, `reddit`, `twitter`, `hackernews`, `github`, `linkedin`, `instagram` | Live metrics, quotes, trend hooks for data-driven videos |

Asset rules: give ids meaning (`brand_logo`, `hero_shot`); confirm in `assets.lock.json` after adding; prefer the product's own screenshot over stock; if scraping/fetch fails, fall back to typographic design and say so.

---

## 11. Render & Deliver

1. **Iterate cheap:** `--scene <id> --draft --cache .kintax/cache --resume`.
2. **Final:** full `render`, then `audio meter` → `-14 LUFS`.
3. **Ship every requested ratio** (re-verify per §8 first).
4. **Report back in ≤ 8 lines:** what the video is (type/length/ratio/theme), the assumptions you made, what verification passed (and what could not run), file paths, and 2–3 concrete tweak options ("tighter / more premium / add captions").

### Turning vague feedback into levers
| User says | Do this |
| --- | --- |
| "More energetic / punchy" | Shorten scene lengths, switch to fast transitions `0.25–0.30`, add `Camera("whip-zoom")` + `shakeAt`, impact SFX, brighter BGM, cut words |
| "More premium / cinematic" | `luxury-gold` / `apple-keynote` / `editorial-serif`; remove components; slow `fade`/`morph-blur` `0.4–0.48`; `surface: "glass"`; subtle `vignette`; quiet BGM |
| "Too crowded / messy" | ≤ 3 components per scene, split scenes, increase `gap`, cut words, remove idle |
| "Boring / flat" | Add an energy peak (§6), vary transitions, add one `idle` hero, `effectRamp: "in"` before the reveal, SFX on events |
| "Too fast" | Add `0.5–1.0s` per content scene, soften transitions, lower stagger |
| "Make it vertical / square" | Change ratio arg, re-run lint + inspect, fix wrapping, `layout: "auto"` on long strings |
| "Add captions" | Use `SubtitleTrack`/`SubtitleCue` (confirm signature in schema), reserve bottom `14%` |
| "Match my brand" | Scrape palette/logo via Monid; pick the nearest theme; add logo as `asset://` |

---

## 12. Director's Polish Checklist (Phase 6)

- [ ] Frame 1 has an anchor visual (`delay <= 0.25`).
- [ ] Every scene has one hero; ≤ 3–4 components.
- [ ] No transition or layout repeated back-to-back; energy curve has a peak and a calm CTA.
- [ ] Word budgets respected; all text `>= 2.6cqmin`; `6%` safe area; subtitle zone free.
- [ ] Every cursor click follows its target's `enterEnd`; click leads payoff by ~`0.05s`.
- [ ] SFX on event frames; ≤ 2 stacked; BGM chosen and consistent with theme.
- [ ] Every `exitAt + exitDuration` fits inside its scene.
- [ ] Assets are `asset://`; none missing in `assets.lock.json`.
- [ ] Each shipped ratio passed lint + inspect; `-14 LUFS` confirmed on final MP4.

## 13. Anti-Patterns
Rendering before lint/inspect · inventing components or props · `prop=value` inside parentheses · raw coordinates on flow components · base64 images · 5+ components in one scene · two headlines in a scene · same transition three times · `idle` on everything · effects strong enough to notice · features list longer than 3 · invented metrics · logo-first intro on social cuts · calling a check "passed" that you could not run.

---

## 14. Syntax & Registry Reference (v3.4.2)

1. **Positional args + one trailing `opts`:** `Component(primary, secondary, { opt: value })`. Never `prop=value` in parentheses.
2. **Plain-number seconds** for all durations/delays/`transitionDuration`/`clickAt`/`grabAt`/`releaseAt`/`copyAt`/`shakeAt`/`hideChromeAt`/`AudioCue.at`/`SubtitleCue` timestamps. Min scene `0.35`.
3. **Statement ids & sub-targets (`id:part`):**
   - `CommandPill`: `:copy` · `PromptBox`: `:input`, `:submit`, `:chips`
   - `SelectionBox`: `:box`, `:handle-tl`, `:handle-tr`, `:handle-bl`, `:handle-br`
   - `NodeFlow`: `:node-0..node-4` · `BentoGrid`: `:card-0..card-N`
   - Unknown part → `INVALID_TARGET_PART` listing valid parts.
4. **Coordinate contracts:** no `x/y/width/height/top/bottom/left/right` on flow components. `Overlay(children, { space, anchor, x, y, width, height, zIndex })` uses `0..100` stage % (safe `6..94`). `PostFxConfig` (`bloom`, `chromatic`, `grain`, `vignette`) is `0.0..1.0`.
5. **Themes (14):** Light — `editorial-light`, `nothing-mono`, `poster-pop`, `swiss-minimal`, `editorial-serif`, `bold-ad-pop`. Dark — `midnight-saas`, `katana-crimson`, `apple-keynote`, `cyber-terminal`, `linear-obsidian`, `luxury-gold`, `blueprint-tech`, `retro-synth`.
6. **Phase B & v3.4.2 features:**
   - **Exit lifecycle (any ContentNode):** `exitAt`, `exit: "fade" | "scale-out" | "slide-down" | "blur-out"` (default `"fade"`), `exitDuration` (default `0.3`).
   - **Surfaces:** `surface: "solid" | "glass" | "outline"` on `BentoGrid`, `PromptBox`, `CommandPill`, `DeviceFrame`, `CodeBlock`, `ChatBubble`.
   - **Idle:** `idle: "none" | "float" | "pulse" | "breathe"`, after entrance, safe with `SelectionBox`/`CursorDrag`.
   - **Pro effects:** `"chromatic-aberration"`, `"light-leak"`, `"crt-scanlines"`, `"vignette-pulse"`; `effectRamp: "none" | "in" | "out"` on `Scene` opts or `postFx`.
   - **v3.4.2 polish:** `9:16` cursor name pill/tooltip auto-flip at `x > 78%`; `CommandPill` `61–95` char single-line fit in `16:9`.
   - **Debug:** `kintax still --annotate` (off by default).

### All 41 components (exact, from `SUPPORTED_COMPONENTS`)
`Video` `Scene` `Camera` `Backdrop` `CenterStack` `Split` `BentoGrid` `PosterGrid` `KineticText` `Badge` `Ticker` `SubtitleTrack` `MediaCutout` `MetricCounter` `Chart` `DeviceFrame` `CodeBlock` `SketchAnnotate` `GlowOrb` `VideoClip` `CursorClick` `CursorDrag` `NodeFlow` `TimelineUI` `VectorStage` `AudioWave` `ChatBubble` `CompareSplit` `Overlay` `Pin` `SafeZone` `Icon` `LogoRow` `CommandPill` `RichText` `PromptBox` `SelectionBox` `DepthStack` `Callout` `MediaBg` `AudioCue`.
Beyond the playbooks above, reach for `Chart` (data), `TimelineUI` (roadmaps/playheads), `CompareSplit` (before/after), `VideoClip` and `MediaBg` (b-roll), `LogoRow` (social proof), `ChatBubble` (conversations), `AudioWave`, `VectorStage` (starburst, radar, orbit-rings, wave-ribbon…), `DepthStack` (layered titles), `SketchAnnotate` (hand-drawn emphasis), `Ticker`, `Icon`, `Pin`/`SafeZone` (precise placement). Confirm each signature with the schema before use.

### Transition & mood matrix (22)
| Category | Transitions | Best duration | Pairing |
| --- | --- | --- | --- |
| Fast / punchy | `cut`, `flash-slam`, `whip-left`, `whip-right`, `whip-up`, `whip-down`, `zoom-punch`, `zoom-punch-in`, `zoom-punch-out`, `crash-zoom-blur` | `0.25–0.30` | Hooks, hype (`katana-crimson`, `Camera("whip-zoom")` + `shakeAt`, `impact_sub_boom`) |
| Smooth / editorial | `fade`, `wipe-up`, `wipe-left`, `iris`, `blinds`, `morph-blur`, `split-curtain`, `shutter-slice`, `card-push` | `0.32–0.45` | Keynote, SaaS, specs (`linear-obsidian`, `editorial-light`, `whoosh_crisp_short`) |
| 3D / glitch | `page-flip-3d`, `diagonal-slash`, `rgb-glitch-cut` | `0.26–0.42` | Cyber, stingers (`cyber-terminal`, `retro-synth`, `glitch_short`) |

---

## 15. Golden Recipes (verified, compile with 0 errors)

### Recipe 1 — `PromptBox:submit` / `:input` + `Callout`
```openui
root = Video("16:9", "linear-obsidian", [s1], { fps: 30, title: "PromptBox Sub-Targets" })
s1 = Scene(3.8, [
  Backdrop("swiss-grid", { vignette: true }),
  CenterStack([prompt1], { gap: "md" }),
  inputNote,
  submitClick
], { transition: "wipe-up", transitionDuration: 0.35, sfx: "whoosh_crisp_short" })
prompt1 = PromptBox("Design a crisp launch trailer", {
  placeholder: "Describe your video...",
  chips: ["16:9", "60fps", "Keynote"],
  buttonLabel: "Generate",
  submitAt: 1.9,
  delay: 0.1
})
inputNote = Callout("prompt1:input", "Live typed prompt", { edge: "top-left", dx: -44, dy: -40, delay: 0.65 })
submitClick = CursorClick("prompt1:submit", 1.85, "Submit!", { from: "bottom-right", style: "pointer", sfx: "ui_click_crisp" })
```

### Recipe 2 — `SelectionBox` live `resize` + `hideChromeAt` + `CursorDrag` on `:handle-br`
```openui
root = Video("16:9", "editorial-light", [s1], { fps: 30, title: "Handle Resize Drag" })
s1 = Scene(3.2, [
  Camera("push-in", 0.3),
  Backdrop("paper-grain", { vignette: true }),
  CenterStack([sel], { gap: "md" }),
  dragHandle
], { transition: "fade", transitionDuration: 0.3, sfx: "transition_soft_slide" })
sel = SelectionBox([KineticText("Resize live.", "title", { enter: "mask-rise", delay: 0.08 })], {
  label: "Hero Title",
  showDimensions: true,
  resize: { from: 0.85, to: 1.15, startAt: 0.8, duration: 1.0 },
  hideChromeAt: 2.1,
  delay: 0.05
})
dragHandle = CursorDrag("sel:handle-br", {
  from: "bottom-right",
  grabAt: 0.8,
  releaseAt: 1.8,
  exitTo: "top-right",
  name: "Director",
  color: "#FF5C35",
  style: "pointer"
})
```

### Recipe 3 — Multi-cursor parallel choreography (`name` + `color`)
```openui
root = Video("16:9", "midnight-saas", [s1], { fps: 30, title: "Multiplayer Canvas" })
s1 = Scene(3.6, [
  Backdrop("dot-grid"),
  grid,
  mayaCur,
  leoCur,
  avaCur
], { transition: "split-curtain", transitionDuration: 0.35, sfx: "ui_pop_button" })
grid = BentoGrid([c1, c2, c3], 3, { gap: "md", stagger: 0.12 })
c1 = MetricCounter(41, "Components", { delay: 0.0 })
c2 = MetricCounter(22, "Transitions", { delay: 0.0 })
c3 = MetricCounter(14, "Themes", { delay: 0.0 })
mayaCur = CursorClick("grid:card-0", 1.15, "", { from: "top-left", name: "Maya", color: "#38BDF8" })
leoCur = CursorClick("grid:card-1", 1.35, "", { from: "bottom-center", name: "Leo", color: "#A78BFA" })
avaCur = CursorClick("grid:card-2", 1.55, "", { from: "top-right", name: "Ava", color: "#34D399" })
```

### Recipe 4 — Portrait `9:16` stacked `CommandPill` (long install URL)
```openui
root = Video("9:16", "linear-obsidian", [s1], { fps: 30, title: "Portrait Install CTA" })
s1 = Scene(3.5, [
  Backdrop("radial-spot"),
  CenterStack([ctaHead, installCmd], { gap: "lg" }),
  copyPtr
], { transition: "iris", transitionDuration: 0.35, sfx: "ui_pop_button" })
ctaHead = KineticText("Install in one line", "title", { enter: "mask-rise", delay: 0.08 })
installCmd = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", {
  layout: "auto",
  copyLabel: "Copy command",
  copiedLabel: "Copied!",
  copyAt: 1.7,
  delay: 0.2
})
copyPtr = CursorClick("installCmd:copy", 1.65, "Copied!", { from: "bottom-right", style: "pointer", sfx: "ui_click_crisp" })
```

### Recipe 5 — Split `CodeBlock` + `NodeFlow` sub-target highlight
```openui
root = Video("16:9", "blueprint-tech", [s1], { fps: 30, title: "Pipeline Sub-Target" })
s1 = Scene(3.4, [
  Backdrop("swiss-grid", { vignette: true }),
  Split(
    [CenterStack([pipeTag, cliCode], { gap: "sm", align: "start" })],
    [pipeFlow],
    { ratio: "50-50", direction: "auto", gap: "md" }
  ),
  inspectCallout
], { transition: "page-flip-3d", transitionDuration: 0.38, sfx: "whoosh_crisp_short" })
pipeTag = Badge("CLOSED LOOP", "accent", { enter: "spring-scale", delay: 0.05 })
cliCode = CodeBlock("kintax validate demo.oui --json\nkintax inspect demo.oui --at 1.5 --json", "bash", { typing: true, delay: 0.12 })
pipeFlow = NodeFlow([
  { label: "Validate", sublabel: "Rule 5", icon: "code" },
  { label: "Inspect", sublabel: "DOM", icon: "search" },
  { label: "Render", sublabel: "MP4", icon: "film" }
], { direction: "vertical", beamStyle: "pulse", activeIndex: 1, delay: 0.2 })
inspectCallout = Callout("pipeFlow:node-1", "Reads subTargets", { edge: "top-right", dx: 42, dy: -32, delay: 0.8 })
```

### Recipe 6 — Glass + `idle` + `exitAt` + `effectRamp`
```openui
root = Video("16:9", "linear-obsidian", [s1], { fps: 60, title: "Glass Ramp" })
s1 = Scene(3.8, [
  Backdrop("mesh-glow"),
  CenterStack([tag, box], { gap: "md" })
], { transition: "cut", effects: ["light-leak", "crt-scanlines"], effectRamp: "in" })
tag = Badge("LIVE GLASS", "accent", { enter: "spring-scale", idle: "pulse", exitAt: 3.1, exit: "blur-out", delay: 0.05 })
box = PromptBox("Generate a 15s product teaser", { surface: "glass", idle: "float", submitAt: 2.0, exitAt: 3.2, exit: "scale-out", delay: 0.12 })
```

### Recipe 7 — 4-scene launch trailer skeleton (verified, 0 errors, 0 warnings)
Shows the director structure: hook → proof → payoff → CTA, four different transitions, energy curve HIGH → MED → MED → CALM, one hero per scene.
```openui
root = Video("16:9", "linear-obsidian", [s1, s2, s3, s4], { fps: 30, title: "Launch Trailer" })
s1 = Scene(2.4, [
  Backdrop("radial-spot", { vignette: true }),
  CenterStack([hook], { gap: "md" })
], { transition: "zoom-punch", transitionDuration: 0.22, sfx: "impact_hit_punch" })
s2 = Scene(3.6, [
  Backdrop("mesh-glow"),
  CenterStack([demoPrompt], { gap: "md" }),
  demoClick
], { transition: "wipe-left", transitionDuration: 0.36, sfx: "whoosh_crisp_short" })
s3 = Scene(3.4, [
  Backdrop("dot-grid"),
  proofGrid
], { transition: "iris", transitionDuration: 0.38, sfx: "ui_pop_button" })
s4 = Scene(3.2, [
  Backdrop("radial-spot"),
  CenterStack([ctaHead, ctaCmd], { gap: "lg" })
], { transition: "fade", transitionDuration: 0.4 })
hook = KineticText("Ship motion. Not pixels.", "poster-slam", { enter: "mask-rise", delay: 0.05 })
demoPrompt = PromptBox("Design a crisp launch trailer", { surface: "glass", buttonLabel: "Generate", submitAt: 1.9, delay: 0.1 })
demoClick = CursorClick("demoPrompt:submit", 1.85, "Generate", { from: "bottom-right", style: "pointer", sfx: "ui_click_crisp" })
proofGrid = BentoGrid([m1, m2, m3], 3, { gap: "md", stagger: 0.1, surface: "glass" })
m1 = MetricCounter(41, "Components", { delay: 0.0 })
m2 = MetricCounter(22, "Transitions", { delay: 0.0 })
m3 = MetricCounter(14, "Themes", { delay: 0.0 })
ctaHead = KineticText("Install in one line", "title", { enter: "mask-rise", delay: 0.08 })
ctaCmd = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", { layout: "auto", copyAt: 1.7, delay: 0.2 })
```
Adapt it, then re-validate: swap copy and metrics, add `Video` `bgm`, then run the full loop in §9 for every shipped ratio.
