# Kintax v2.5 — Agentic Motion Director Skill (`SKILL.md`)

Use this skill whenever generating, editing, or rendering a Kintax v2.5 `.oui` motion graphics video via MCP, CLI, or web chat.

Kintax is a deterministic, container-query-driven motion engine. Every visual property, spring, velocity blur, camera shake, and PostFX layer is a pure mathematical function `f(t)` with zero raw pixel coordinates—meaning a single `.oui` script renders cleanly across `16:9` widescreen, `9:16` vertical reels, and `1:1` square formats.

---

## 1. Core Director Workflow (Mandatory Self-Verification Loop)

Never treat a first draft `.oui` script as final. Always execute this closed loop:

1. **Draft `.oui` Script:** Call `getOpenUISystemPrompt(sfxCatalogSummary)` (via `kintax_schema`) to load the compact v2.5 dialect spec (27 components, 7 themes, 14 transitions, 14 enter animations, `postFx`, and `Camera` shake) and select **Profile A** or **Profile B**.
2. **Validate (`kintax_validate`):** Compile the script via `compileOpenUI(source)`.
   - Must return `errors.length === 0`.
   - Check `warnings` for clamped transitions, missing `MediaCutout` sources, or invalid enum fallbacks.
   - Verify `audioCues` timestamps and `imageAssets` queries look intentional.
3. **Inspect (`kintax_inspect`):** Capture the **8-frame contact sheet** (`F1..F8`) at the target aspect ratio (and check `9:16` portrait reflow if targeting multi-aspect). Visually verify:
   - No empty opening frames at `t = 0.25s`.
   - Zero vertical/horizontal text clipping or card overflow (`poster-slam`, `NodeFlow`, `TimelineUI`, `CompareSplit`).
   - Subtitles never collide with hero metrics, charts, or cutouts.
   - Hand-drawn `SketchAnnotate` shapes and `CursorClick` ripples settle cleanly before the scene exits.
4. **Refine:** Fix any density, word-count, timing, or contrast defects directly in the `.oui` source, then re-run `kintax_validate` + `kintax_inspect`.
5. **Render (`kintax_render`):** Dispatch the verified `.oui` script + resolved `assetMap` to the single-tab Chromium CDP -> zero-disk FFmpeg render worker to output the final MP4 with mixed SFX and ducked BGM.

---

## 2. Two Explicit Director Profiles (Choose Before Writing)

### Profile A — Editorial / Keynote Mode
Best for product launches, SaaS walkthroughs, hardware specs, and storytelling explainers.
- **Pacing:** **`2.2s–4.0s`** per scene; `transitionDuration=400ms..550ms` (never >50% of adjacent scenes).
- **Themes:** `editorial-light`, `apple-keynote`, `midnight-saas`, `nothing-mono`.
- **Transitions & Optics:** `wipe-up`, `split-curtain`, `morph-blur`, `iris`, `fade`; `Camera(rackBlurFrom=4..6, rackBlurTo=0)` for smooth focus pulls.
- **Components:** `Split`, `CompareSplit`, `BentoGrid`, `Chart`, `SketchAnnotate`, `MediaCutout("polaroid"|"cutout")`, `DeviceFrame`, `CodeBlock`, `AudioWave("oscilloscope"|"radial")`, `CursorClick`.
- **PostFX:** Subtle polish (`postFx={ bloom: 0.22, vignette: 0.25, grain: 0.02 }`).

### Profile B — Hyper-Kinetic Hype Mode
Best for viral developer hooks, brutalist trailers, AI drops, and high-energy launch reels (Katana / Higgsfield energy).
- **Pacing:** Rapid **`0.5s–1.8s`** cuts (`min 0.35s` scene duration; `60fps` recommended); `transitionDuration=180ms..280ms`.
- **Themes:** `katana-crimson`, `poster-pop`, `cyber-terminal`.
- **Transitions & Optics:** `flash-slam` (`flashColor="#FF2A3B"`), `whip-left`, `whip-right`, `whip-up` (automatic SVG directional velocity motion blur), `shutter-slice`, `zoom-punch`. Pair impact beats with `Camera(motion="whip-zoom", shakeAt=0.12s, shakeIntensity=0.6..0.85, shakeDuration=0.25s)`.
- **Components & Motion:** `KineticText(variant="poster-slam"|"outline-stroke", enter="stretch-x"|"slam-blur", viewfinder=true, bloom=true)`, `Backdrop("perspective-grid"|"bokeh-particles"|"spotlight-sweep"|"flash-strobe")`, `ChatBubble`, `NodeFlow(beamStyle="pulse")`, `TimelineUI`, `VectorStage("bezier-editor"|"starburst"|"radar")`, `Ticker("ribbon")`.
- **PostFX & Audio:** `postFx={ bloom: 0.45, grain: 0.14, vignette: 0.4, letterbox: true }` and heavy SFX hits (`sub-drop`, `riser-hit`, `whoosh-tech`, `bass-drop`) on every scene boundary.

---

## 3. Pacing, Zero Coordinates & Layout Alternation

- **Zero Dead Air on Frame 1:** Always stage an anchor element (`Badge`, `KineticText`, `Ticker`, or `Backdrop` + `GlowOrb`) with `delay <= 0.25s` so the first frame of every scene is immediately alive.
- **Layered Stagger Beats:**
  - `0.00s`: `Backdrop` + `Camera` + scene `sfx`
  - `0.04s–0.15s`: `Badge` eyebrow or `Ticker`
  - `0.10s–0.28s`: Primary `KineticText`, `ChatBubble`, `NodeFlow`, or `MediaCutout`
  - `0.35s–0.65s`: `SketchAnnotate` stroke draw, `CursorClick` ripple, or `MetricCounter` count-up
- **Alternate Layouts & Transitions:** Avoid repeating the same container (`CenterStack` -> `Split` -> `BentoGrid` -> `DeviceFrame` -> `CompareSplit`) or transition twice in a row.
- **Zero Coordinates:** NEVER emit `x`, `y`, `width`, `height`, `top`, `bottom`, `left`, or `right` (except `Split(left=[...], right=[...])` and `CompareSplit(left=[...], right=[...])`). Let CSS Container Queries (`cqw`/`cqh`) reflow `16:9`, `9:16`, and `1:1` automatically.

---

## 4. Theme & Surface Direction (All 7 Curated Themes)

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

## 5. Typography & Safe-Zone Rules

- **Word Budget:**
  - `KineticText(variant="hero"|"poster-slam")`: **2 to 8 words max** so condensed/serif headlines stay bold without wrapping off-canvas on `9:16`.
  - `KineticText(variant="title")`: **3 to 6 words**.
  - `KineticText(variant="subtitle")`: **6 to 12 words max**.
- **One Focal Emphasis per Headline:** Pair each hero headline with EITHER `highlight="key phrase"` (`highlightStyle="marker"|"underline"|"pill"|"accent"|"glow"`) OR wrap inside `SketchAnnotate`.
- **Match Enter Animation to Voice:** `mask-rise`/`spring-up` (Editorial/Keynote), `scramble` (Hardware/Terminal), `typewriter` (`CodeBlock`/`ChatBubble`), `stretch-x`/`slam-blur`/`flip-3d`/`glitch-cut` (Hyper-Kinetic Hype).
- **Subtitle Safe Zone:** When `SubtitleTrack(position="bottom")` is active, keep scene content concise so nothing crowds the bottom `10cqh` caption band.

---

## 6. Audio & Visual Asset Pairing

### SFX & BGM Cueing
Use tags from your resolved JSON audio manifest (300+ SFX / 20+ BGM catalog). Standard pairing taxonomy:
- **Scene Transitions:** `whoosh`, `whoosh-soft`, `whoosh-tech`, `iris-sweep`, `paper-whoosh`
- **Pops & Badges:** `pop`, `pop-crisp`, `click`, `click-confirm`, `tap-crisp`
- **Hand-Drawn Annotations:** `marker-draw`, `chalk-swipe`, `pencil-circle`
- **Metric & Impact Beats:** `riser`, `riser-hit`, `bass-drop`, `sub-drop`, `counter-tick`, `chime-warm`
- **Hardware / Shutter:** `shutter-click`, `polaroid-snap`, `relay-click`, `servo-whir`
- **BGM Bed:** Pick 1 `bgm` track on `Video(...)` with `bgmVolume=0.30..0.38` so SFX hits punch cleanly above the music bed.

### MediaCutout & DeviceFrame Queries
- Write concrete, photogenic Unsplash search queries (3–6 descriptive nouns/adjectives, e.g. `"minimalist ceramic studio travertine desk"`, `"brushed titanium audio dial macro"`).
- Avoid generic single words like `"office"` or `"tech"`.
- Pick matching shapes: `"polaroid"` with subtle `tilt=-2.5` for editorial warmth, `"cutout"` with `float=true` for product silhouettes, `"card"` + `kenBurns=true` for macro grids.

---

## MCP Tools, Audio Manifest & Cache Hygiene

When running via `kintax mcp`, use the 6 MCP tools in order instead of guessing component props or asset filenames:

1. **`kintax_schema`** — Call first to load the compact OpenUI Lang v2 specification and available SFX/BGM categories.
2. **`kintax_assets`** — Query `kind` (`sfx` | `bgm` | `icons` | `vectors` | `textures` | `voices`) + `query` to discover exact catalog IDs (e.g. `whoosh_fast_air`, `dsp_bubble_pop`, `digital_lemonade`, `lucide:sparkles`). Never invent unverified asset filenames.
3. **`kintax_voiceover`** — Synthesize Edge-TTS narration (`text`, optional `voice` such as `en-US-AndrewMultilingualNeural` or `hi-IN-MadhurNeural`) or transcribe an existing clip (`media_path` via Whisper). Paste the returned `subtitle_cues` directly into `SubtitleTrack(style="karaoke", cues=[...])` and pass `audio_path` as `voiceover_path` to `kintax_render`.
4. **`kintax_validate`** — Compile `.oui` source and verify `errors.length === 0`.
5. **`kintax_inspect`** — Render the 8-frame `4x2` contact sheet JPEG (returned as both a file path and base64 `image/jpeg` block) to visually verify typography, layout reflow, and safe zones before full export.
6. **`kintax_render`** — Export the final MP4 (`16:9`, `9:16`, or `1:1`) with mixed SFX, BGM, and optional `voiceover_path`.

### Zero-Disk Piping & Cache Cleanup
- All video frames are piped directly from Chromium CDP to FFmpeg `stdin` (`0` temporary frame images on disk).
- Downloaded catalog SFX/BGM/icons are lazily cached in `~/.kintax/cache`. Pass `clean_cache: true` to `kintax_render` (or run `kintax cache clean`) after delivery to reclaim disk space.
