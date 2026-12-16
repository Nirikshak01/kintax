# Kintax v2 — Agentic Motion Director Skill (`SKILL.md`)

Use this skill whenever generating, editing, or rendering a Kintax v2 `.oui` motion graphics video via MCP, CLI, or web chat.

Kintax v2 is a deterministic, container-query-driven motion engine. Every visual property is a pure function `f(t)` with zero raw pixel coordinates—meaning a single `.oui` script renders cleanly across `16:9` widescreen, `9:16` vertical reels, and `1:1` square formats.

---

## 1. Core Director Workflow (Mandatory Self-Verification Loop)

Never treat a first draft `.oui` script as final. Always execute this closed loop:

1. **Draft `.oui` Script:** Call `getOpenUISystemPrompt(sfxCatalogSummary)` to load the compact dialect spec and compose your multi-scene script.
2. **Validate (`kintax_validate`):** Compile the script via `compileOpenUI(source)`.
   - Must return `errors.length === 0`.
   - Check `warnings` for clamped transitions, missing `MediaCutout` sources, or invalid enum fallbacks.
   - Verify `audioCues` timestamps and `imageAssets` queries look intentional.
3. **Inspect (`kintax_inspect`):** Capture the **8-frame contact sheet** (`F1..F8`) at the target aspect ratio (and check `9:16` portrait reflow if targeting multi-aspect). Visually verify:
   - No empty opening frames at `t = 0.25s`.
   - Zero vertical/horizontal text clipping or card overflow.
   - Subtitles never collide with hero metrics, charts, or cutouts.
   - Hand-drawn `SketchAnnotate` shapes and highlights settle cleanly before the scene exits.
4. **Refine:** Fix any density, word-count, timing, or contrast defects directly in the `.oui` source, then re-run `kintax_validate` + `kintax_inspect`.
5. **Render (`kintax_render`):** Dispatch the verified `.oui` script + resolved `assetMap` to the single-tab Chromium CDP -> zero-disk FFmpeg render worker to output the final MP4 with mixed SFX and ducked BGM.

---

## 2. Pacing & Timing Choreography

- **Scene Duration:** Keep every scene tight between **`2.2s` and `4.0s`**. Longer scenes feel static unless carrying a multi-step `CodeBlock` or `Chart` reveal (`3.5s–4.5s`).
- **Zero Dead Air on Frame 1:** Always stage an anchor element (`Badge`, `KineticText`, `Ticker`, or `Backdrop` + `GlowOrb`) with `delay <= 0.25s` so the first frame of every scene already feels alive.
- **Layered Stagger Beats:** Cascade elements inside a scene in musical micro-steps:
  - `0.00s`: `Backdrop` + `Camera` + scene `sfx`
  - `0.05s–0.15s`: `Badge` eyebrow or `Ticker`
  - `0.15s–0.30s`: Primary `KineticText` or `MediaCutout`
  - `0.35s–0.60s`: `SketchAnnotate` stroke draw, `MetricCounter` count-up, or secondary subtitle
- **Transition Overlap Discipline:** Use `transitionDuration` between **`350ms` and `550ms`**. Never exceed 50% of either adjacent scene's duration.

---

## 3. Visual Rhythm & Layout Alternation

Human-crafted After Effects and Apple Keynote edits avoid repeating the same framing twice in a row. Alternate both **layout structure** and **scene transitions** on every beat:

- **Layout Cadence Example (4-Scene Reel):**
  1. `s1` (Hook): `CenterStack` + `KineticText(variant="hero")` + `SketchAnnotate("underline")`
  2. `s2` (Proof / Visual): `Split(ratio="50-50", direction="auto")` with `MediaCutout` + `MetricCounter`
  3. `s3` (Data / System): `BentoGrid(columns=2, stagger=0.16s)` with `Chart(type="area")` + `Chart(type="ring")`
  4. `s4` (Product / CTA): `Split(ratio="40-60")` with `DeviceFrame(device="browser"|"phone")` + `CodeBlock` or `PosterGrid`
- **Transition Pairing:**
  - `cut` -> opening scene (`s1`) or sharp beat drop
  - `wipe-up` / `wipe-left` -> energetic editorial or spec shift (`450ms–500ms`)
  - `iris` -> reveal into product/hardware macro (`500ms`)
  - `zoom-punch` -> dramatic metric or chart impact (`400ms–450ms`)
  - `morph-blur` -> smooth atmospheric closing beat (`450ms`)
  - `blinds` -> graphic Swiss/poster grid reveal (`480ms`)
- **Camera Depth:** Pair `Camera(motion="push-in", intensity=0.35..0.5)` on hooks, `ken-burns` on photo scenes, and `rackBlurFrom=4, rackBlurTo=0` for subtle cinematic focus pulls.
- **Zero Coordinates:** NEVER emit `x`, `y`, `width`, `height`, `top`, `bottom`, `left`, or `right` (except `Split(left=[...], right=[...])`). Let CSS Container Queries (`cqw`/`cqh`) handle `16:9`, `9:16`, and `1:1` automatically.

---

## 4. Theme & Surface Direction

Pick one cohesive `theme` per video based on subject matter:

| Theme | Aesthetic | Best For | Recommended Backdrops |
| --- | --- | --- | --- |
| `editorial-light` | Warm cream paper (`#F7F5F0`), terracotta accent, serif + sans | Creator reels, design essays, lifestyle brands | `paper-grain`, `swiss-grid`, `solid` |
| `midnight-saas` | Deep obsidian (`#07080D`), cyan/emerald glow, tabular display | Developer tools, SaaS metrics, AI launches | `mesh-glow`, `swiss-grid`, `radial-spot` |
| `nothing-mono` | Crisp chalk (`#F2F2F2`), signal red (`#D71921`), monospace | Hardware specs, technical teardowns, engineering | `dot-grid`, `scanlines` |
| `poster-pop` | High-contrast ink & vivid yellow/cobalt pop | Bold campaigns, fast social ads, brutalist decks | `halftone`, `swiss-grid` |

---

## 5. Typography & Safe-Zone Rules

- **Word Budget:**
  - `KineticText(variant="hero")`: **3 to 8 words max**. Tight, punchy phrasing prevents multi-line bloat on `9:16`.
  - `KineticText(variant="title")`: **3 to 6 words**.
  - `KineticText(variant="subtitle")`: **6 to 12 words max**.
- **One Focal Emphasis per Headline:** Pair each hero headline with EITHER `highlight="key phrase"` (`highlightStyle="marker" | "underline" | "pill" | "glow"`) OR wrap it inside `SketchAnnotate(shape="underline" | "circle" | "box" | "squiggle")`. Never stack competing highlights.
- **Match Motion to Voice:**
  - `mask-rise` / `spring-up`: clean editorial/Apple reveals
  - `scramble`: hardware, matrix, or tech specs (`duration=0.9s..1.1s`)
  - `typewriter`: terminal/code intros (`typing=true` on `CodeBlock`)
- **Subtitle Safe Zone:** When `SubtitleTrack(position="bottom")` is active, keep scene content concise (`CenterStack` or `Split` with `1–3` focal children) so nothing crowds the bottom `10cqh` caption band. Keep cues synced within `1–2` short sentences per scene.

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
