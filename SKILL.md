# Kintax v2.5 — Agentic Motion Director Skill (`SKILL.md`)

Use this skill whenever generating, editing, or rendering a Kintax v2.5 `.oui` motion graphics video via MCP, CLI, or web chat.

Kintax is a deterministic, container-query-driven motion engine powered by official **OpenUI Lang** positional syntax. Every visual property, spring, velocity blur, camera shake, and PostFX layer is a pure mathematical function `f(t)` with zero raw pixel coordinates—meaning a single `.oui` script renders cleanly across `16:9` widescreen, `9:16` vertical reels, and `1:1` square formats.

---

## 1. Official OpenUI Lang Syntax Rules (Strict Rule 5 Compliance)

1. **Positional Arguments + Trailing `opts`:** Pass primary arguments positionally in signature order, with optional properties inside a single trailing `{ ... }` object (never `prop=value` inside parentheses).
   - `root = Video("16:9", "katana-crimson", [s1, s2], { fps: 60, bgm: "hyper-katana-drive" })`
   - `s1 = Scene(2.8, [Backdrop("swiss-grid"), hero], { transition: "wipe-up", transitionDuration: 0.45 })`
   - `hero = KineticText("Ship fast.", "hero", { delay: 0.15 })`
2. **Plain-Number Seconds:** All durations, delays, `transitionDuration`, `clickAt`, `shakeAt`, and `SubtitleCue` `start`/`end` values are plain numbers in seconds (e.g. `2.8`, `0.45`, min scene duration `0.35`). Never write `2.8s` or `450ms`.
3. **Statement Assignment IDs:** Assign identifiers via top-level OpenUI statements (`copyBtn = Badge("Copy")`, referenced as `[copyBtn]`) rather than passing `id=...` props or `=` inside `[...]`.
4. **Zero Unresolved References:** Every identifier referenced inside `[s1, s2]` or `subtitles` must be defined as a statement (`root !== null`, `errors.length === 0`, `unresolved.length === 0`).

---

## 2. Core Director Workflow (Mandatory Self-Verification Loop)

Never treat a first draft `.oui` script as final. Always execute this closed loop:

1. **Draft `.oui` Script:** Call `getOpenUISystemPrompt(sfxCatalogSummary)` (via `kintax_schema`) to load the library-generated OpenUI Lang spec (27 components, 7 themes, 14 transitions, 14 enter animations, `postFx`, and `Camera` shake) and select **Profile A** or **Profile B**.
2. **Validate (`kintax_validate`):** Compile the script via `compileOpenUI(source)`.
   - Must satisfy Rule 5 (`valid === true`, `errors.length === 0`, `unresolved.length === 0`).
   - Check `warnings` for clamped transitions, missing `MediaCutout` sources, or invalid enum fallbacks.
   - Verify `audioCues`, `videoClips`, `bgm`, and `imageAssets` look intentional.
3. **Inspect (`kintax_inspect`):** Capture the **8-frame contact sheet** (`F1..F8`) at the target aspect ratio (and check `9:16` portrait reflow if targeting multi-aspect). Visually verify:
   - No empty opening frames at `t = 0.25`.
   - Zero vertical/horizontal text clipping or card overflow (`poster-slam`, `NodeFlow`, `TimelineUI`, `CompareSplit`).
   - Subtitles never collide with hero metrics, charts, or cutouts.
   - Hand-drawn `SketchAnnotate` shapes and `CursorClick` ripples settle cleanly before the scene exits.
4. **Refine:** Fix any density, word-count, timing, or contrast defects directly in the `.oui` source, then re-run `kintax_validate` + `kintax_inspect`.
5. **Render (`kintax_render`):** Dispatch the verified `.oui` script + resolved `assetMap` to the single-tab Chromium CDP -> zero-disk FFmpeg render worker to output the final MP4 with mixed SFX and ducked BGM.

---

## 3. Two Explicit Director Profiles (Choose Before Writing)

### Profile A — Editorial / Keynote Mode
Best for product launches, SaaS walkthroughs, hardware specs, and storytelling explainers.
- **Pacing:** **`2.2–4.0`** seconds per scene; `transitionDuration: 0.4..0.55` (never >50% of adjacent scenes).
- **Themes:** `editorial-light`, `apple-keynote`, `midnight-saas`, `nothing-mono`.
- **Transitions & Optics:** `wipe-up`, `split-curtain`, `morph-blur`, `iris`, `fade`; `Camera("push-in", 0.35, { rackBlurFrom: 5, rackBlurTo: 0 })` for smooth focus pulls.
- **Components:** `Split`, `CompareSplit`, `BentoGrid`, `Chart`, `SketchAnnotate`, `MediaCutout(query, "polaroid"|"cutout")`, `DeviceFrame`, `CodeBlock`, `AudioWave("oscilloscope"|"radial")`, `CursorClick`.
- **PostFX:** Subtle polish (`postFx: { bloom: 0.22, vignette: 0.25, grain: 0.02 }`).

### Profile B — Hyper-Kinetic Hype Mode
Best for viral developer hooks, brutalist trailers, AI drops, and high-energy launch reels (Katana / Higgsfield energy).
- **Pacing:** Rapid **`0.5–1.8`** second cuts (`min 0.35` scene duration; `fps: 60` recommended); `transitionDuration: 0.18..0.28`.
- **Themes:** `katana-crimson`, `poster-pop`, `cyber-terminal`.
- **Transitions & Optics:** `flash-slam` (`flashColor: "#FF2A3B"`), `whip-left`, `whip-right`, `whip-up` (automatic SVG directional velocity motion blur), `shutter-slice`, `zoom-punch`. Pair impact beats with `Camera("whip-zoom", 0.75, { shakeAt: 0.12, shakeIntensity: 0.7, shakeDuration: 0.25 })`.
- **Components & Motion:** `KineticText("...", "poster-slam", { enter: "stretch-x", viewfinder: true, bloom: true })`, `Backdrop("perspective-grid"|"bokeh-particles"|"spotlight-sweep"|"flash-strobe")`, `ChatBubble`, `NodeFlow(..., { beamStyle: "pulse" })`, `TimelineUI`, `VectorStage("bezier-editor"|"starburst"|"radar")`, `Ticker(..., "ribbon")`.
- **PostFX & Audio:** `postFx: { bloom: 0.45, grain: 0.14, vignette: 0.4, letterbox: true }` and heavy SFX hits (`sub-drop`, `riser-hit`, `whoosh-tech`, `bass-drop`) on every scene boundary.

---

## 4. Pacing, Zero Coordinates & Layout Alternation

- **Zero Dead Air on Frame 1:** Always stage an anchor element (`Badge`, `KineticText`, `Ticker`, or `Backdrop` + `GlowOrb`) with `delay <= 0.25` so the first frame of every scene is immediately alive.
- **Layered Stagger Beats:**
  - `0.00`: `Backdrop` + `Camera` + scene `sfx`
  - `0.04–0.15`: `Badge` eyebrow or `Ticker`
  - `0.10–0.28`: Primary `KineticText`, `ChatBubble`, `NodeFlow`, or `MediaCutout`
  - `0.35–0.65`: `SketchAnnotate` stroke draw or `MetricCounter` count-up
  - `1.20+` (`targetEnteredAt + 0.6`s): `CursorClick(target, clickAt, label, opts)` — target statement ID in the same scene, traveling `0.8`s before `clickAt` with post-click label & click press scale (`0.96`)
- **Alternate Layouts & Transitions:** Avoid repeating the same container (`CenterStack` -> `Split` -> `BentoGrid` -> `DeviceFrame` -> `CompareSplit`) or transition twice in a row.
- **Zero Coordinates:** NEVER emit `x`, `y`, `width`, `height`, `top`, `bottom`, `left`, or `right` inside `opts`. Let CSS Container Queries (`cqw`/`cqh`) reflow `16:9`, `9:16`, and `1:1` automatically.

---

## 5. Theme & Surface Direction (All 7 Curated Themes)

| Theme | Aesthetic | Best For | Recommended Backdrops |
| --- | --- | --- | --- |
| `editorial-light` | Warm cream paper (`#F7F5F0`), terracotta accent, serif + sans | Creator reels, design essays, lifestyle | `paper-grain`, `swiss-grid`, `solid` |
| `apple-keynote` | Pure obsidian-titanium (`#050507`), electric blue/violet, clean geometric sans | Product keynotes, hardware/AI flagship demos | `radial-spot`, `mesh-glow`, `bokeh-particles` |
| `midnight-saas` | Deep navy (`#07090F`), cyan/emerald glow, tabular display | Developer tools, SaaS metrics, dashboards | `mesh-glow`, `swiss-grid`, `radial-spot` |
| `katana-crimson` | Pitch charcoal (`#070608`), signal crimson (`#FF2A3B`), condensed Anton display | Hyper-kinetic hype reels, AI drops, trailers | `perspective-grid`, `bokeh-particles`, `spotlight-sweep`, `flash-strobe` |
| `nothing-mono` | Crisp chalk (`#F4F4F2`), signal red (`#FF3B30`), monospace | Hardware specs, technical teardowns | `dot-grid`, `scanlines` |
| `poster-pop` | High-contrast white ink, cobalt/lime pop, brutalist shadows | Bold social ads, loud typography decks | `halftone`, `swiss-grid` |
| `cyber-terminal` | Phosphor terminal (`#040A07`), neon mint (`#10FF88`), monospace | CLI workflows, agent pipelines, security telemetry | `scanlines`, `dot-grid`, `perspective-grid` |

---

## 6. Typography & Safe-Zone Rules

- **Word Budget:**
  - `KineticText("...", "poster-slam")`: **2 to 8 words max** so condensed/serif headlines stay bold without wrapping off-canvas on `9:16`.
  - `KineticText("...", "title")`: **3 to 6 words**.
  - `KineticText("...", "subtitle")`: **6 to 12 words max**.
- **One Focal Emphasis per Headline:** Pair each hero headline with EITHER `highlight: "key phrase"` (`highlightStyle: "marker"|"underline"|"pill"|"accent"|"glow"`) OR wrap inside `SketchAnnotate`.
- **Match Enter Animation to Voice:** `mask-rise`/`spring-up` (Editorial/Keynote), `scramble` (Hardware/Terminal), `typewriter` (`CodeBlock`/`ChatBubble`), `stretch-x`/`slam-blur`/`flip-3d`/`glitch-cut` (Hyper-Kinetic Hype).
- **Subtitle Safe Zone:** When `SubtitleTrack(..., { position: "bottom" })` is active, keep scene content concise so nothing crowds the bottom `10cqh` caption band.

---

## 7. Audio & Visual Asset Pairing

### SFX & BGM Cueing
Use tags from your resolved JSON audio manifest (300+ SFX / 20+ BGM catalog). Standard pairing taxonomy:
- **Scene Transitions:** `whoosh`, `whoosh-soft`, `whoosh-tech`, `iris-sweep`, `paper-whoosh`
- **Pops & Badges:** `pop`, `pop-crisp`, `click`, `click-confirm`, `tap-crisp`
- **Hand-Drawn Annotations:** `marker-draw`, `chalk-swipe`, `pencil-circle`
- **Metric & Impact Beats:** `riser`, `riser-hit`, `bass-drop`, `sub-drop`, `counter-tick`, `chime-warm`
- **Hardware / Shutter:** `shutter-click`, `polaroid-snap`, `relay-click`, `servo-whir`
- **BGM Bed:** Pick 1 `bgm` track on `Video(..., { bgm: "...", bgmVolume: 0.32 })` so SFX hits punch cleanly above the music bed.

### MediaCutout & DeviceFrame Queries
- Write concrete, photogenic Unsplash search queries (3–6 descriptive nouns/adjectives, e.g. `"minimalist ceramic studio travertine desk"`, `"brushed titanium audio dial macro"`).
- Avoid generic single words like `"office"` or `"tech"`.
- Pick matching shapes: `MediaCutout(query, "polaroid", { tilt: -2.5 })` for editorial warmth, `"cutout"` with `float: true` for product silhouettes, `"card"` + `kenBurns: true` for macro grids.
