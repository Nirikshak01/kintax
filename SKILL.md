---
name: kintax
description: Kintax v3.4.8 Motion Director Core — the complete system for planning, branding, scripting, verifying, and rendering clean, professional motion-graphics videos from OpenUI Lang (.oui) via MCP, CLI, or Studio. Use this skill whenever the user wants ANY video, reel, trailer, teaser, launch video, explainer, product demo, UI walkthrough, CLI/dev-tool demo, metrics/data story, changelog, announcement, social clip, ad, or motion graphic — even if they never say "Kintax" or ".oui". Also use it when editing, re-timing, re-branding, resizing (16:9 / 9:16 / 1:1), or rendering an existing .oui script.
---

# Kintax v3.4.8 — Theme Everything, Polish Motion, Advanced Skill

Kintax is a deterministic, container-query-driven motion engine on official **OpenUI Lang** positional syntax:
**73 components · 14 themes · 32 transitions · 28 enter animations · 23 scene effects · 19 backdrops · 3 motion presets**.

Every frame is a pure mathematical function `f(t)` with no raw pixel coordinates on flow elements, so one `.oui` script reflows cleanly across `16:9`, `9:16`, and `1:1`. Every color, font, border, shadow, backdrop, transition, and effect adapts to the active theme and optional `brand` palette.

---

## 0. Prime Directives

1. **The schema is the source of truth.** Never invent a component, prop, enter, backdrop, effect, or sub-target. Query `kintax_schema` (or check §11 below) before writing.
2. **Match the brand first.** Always define a restrained palette: **1 bg + 1 ink + 1 accent** via `brand: { bg, ink, accent, ... }`. Leave `glow: 0` (the default when `brand` is set) unless the user explicitly asks for neon/glow.
3. **One idea per scene.** One clear hero per scene; 1–3 supporting elements max. If you need 5 visual elements, split into two scenes.
4. **Verify before you render.** Validate → lint → inspect → capture stills → fix → render. Never claim a check passed if you could not run it.
5. **Assets are `asset://<id>` only.** Never paste base64 or unverified URLs into `.oui`.
6. **Clean, modern motion by default.** Restraint beats decoration: crisp typography, generous margins, smooth transitions, zero gratuitous neon.

---

## 1. Brand & Color System (v3.4.8)

Layer an optional `brand` object on `Video` opts (and override per `Scene` if needed; `Scene.accent` continues to work):

```text
root = Video("16:9", "editorial-light", [s1, s2], {
  motion: "calm",
  brand: { bg: "#F7F4EE", ink: "#1A1614", accent: "#C2410C", fontDisplay: "Instrument Serif", radius: 14, glow: 0 }
})
```

### Brand rules
- **Start minimal:** Pass `bg`, `ink`, and `accent` — Kintax automatically derives `surface`, `surfaceBorder`, `muted`, `accentInk`, `highlight`, `pattern`, shadows, code surface, and bloom tokens.
- **Contrast enforcement:** Body text targets **4.5:1**, large text **3:1**. Derived colors auto-correct; user-given low-contrast pairs emit `BRAND_LOW_CONTRAST` warnings in `validate` / `lint`.
- **`glow` (`0..1`):** Scales every glow, bloom, and neon effect. Defaults to **`0`** when `brand` is present. Only raise `glow` (e.g., `0.35–0.85`) when the subject is explicitly cyber/neon/glowing.
- **Fonts:** Bundled/offline-safe fonts work reliably in headless MP4 renders (`Inter`, `Plus Jakarta Sans`, `Space Grotesk`, `Instrument Serif`, `Playfair Display`, `Syne`, `Anton`, `JetBrains Mono`, `Space Mono`). Unsupported families emit `BRAND_FONT_FALLBACK`.
- **Theme pairing:** Pick a base theme matching light/dark polarity (`editorial-light` or `swiss-minimal` for light brands; `linear-obsidian`, `midnight-saas`, or `luxury-gold` for dark brands), then override with `brand`.

---

## 2. Motion Presets (`calm` | `snappy` | `bouncy`)

Pass `motion` on `Video` opts to tune spring physics, entrance durations, and stagger rhythm across the whole film:

| Preset | Spring Feel | Duration Scale | Stagger Scale | Best For |
| --- | --- | --- | --- | --- |
| `calm` | Editorial damped | `1.25×` | `1.30×` | Keynotes, luxury, editorial essays, explainers |
| `snappy` | Crisp linear-tight | `0.85×` | `0.80×` | SaaS launches, product demos, dev tools, reels |
| `bouncy` | Playful underdamped | `1.00×` | `0.95×` | Consumer apps, bold ads, celebratory moments |

---

## 3. Preferred Core Components (~20 Reliable Workhorses)

All 73 components exist and remain supported, but start with these ~20 highest-craft components for clean, modern output:

- **Structure & Layout (5):** `Video`, `Scene`, `CenterStack`, `Split`, `BentoGrid`
- **Typography (4):** `KineticText`, `RichText`, `ChapterCard`, `LowerThird`
- **UI & Proof (6):** `GlassCard`, `MetricCounter`, `Badge`, `CommandPill`, `PromptBox`, `SocialProofCard`
- **Media & Motion (5):** `Backdrop`, `Camera`, `DeviceFrame`, `CursorClick`, `CodeBlock`

Use specialty components (`OrbitCarousel`, `CylinderCarousel`, `CardFan3D`, `NodeFlow`, `Chart`, `TimelineUI`, `SelectionBox`, `HookBanner`, `WordHighlightCaptions`, `ProgressRibbon`, `SplitScreenClip`, `VectorStage`, `AudioWave`, `ChatBubble`, `CompareSplit`, `MicroLoader`) only when the beat genuinely calls for them.

---

## 4. Pacing, Timing & Safe Areas

- **Frame-1 anchor:** Show a clear visual by `delay <= 0.25`. No blank openings.
- **Reading time:** `≈ 0.5s + 0.3s × words` after entrance finishes. A 5-word headline needs ~`2.0s` on screen.
- **Scene durations:** Hard minimum `0.35s`. Punch/hook: `1.5–2.4s`. Content/proof: `2.8–4.2s`. CTA hold: `2.5–3.5s`.
- **Energy curve:** `Hook (HIGH) → Build (MED) → Proof (MED) → Peak (HIGH) → CTA (CALM hold)`.
- **Transition discipline:** Keep `transitionDuration` in `0.25–0.45s`. Never repeat the same transition back-to-back. End calm (`fade`, `morph-blur`, or `iris`).
- **Safe areas:** Keep content `60–80%` width inside `6%` margins; reserve bottom `14%` when `SubtitleTrack` or `WordHighlightCaptions` is active; keep text `>= 2.6cqmin`.
- **Cursor choreography:** Compiler checks `clickAt >= target.enterEnd + 0.6`. Lead the visual payoff by ~`0.05s` (`clickAt: 1.85` → `submitAt: 1.9`).
- **Sub-frame motion blur:** For crisp fast cuts or whips in final MP4 renders, run `kintax render script.oui -o out.mp4 --motion-blur` (defaults to 4 sub-frames streamed through FFmpeg `tmix` without buffering frames in RAM).

---

## 5. Mandatory Closed-Loop Workflow

1. **Brief & brand:** Define subject, audience, aspect ratio (`16:9` / `9:16` / `1:1`), `motion` preset, and `brand: { bg, ink, accent, glow: 0 }`.
2. **Beat sheet:** Outline 4–8 single-idea beats before writing `.oui`.
3. **Validate:** `kintax validate script.oui --json` → `valid === true`, `errors.length === 0`, check `BRAND_*` warnings.
4. **Lint:** `kintax lint script.oui --layout --strict --json` → zero collisions, clipping, or `TEXT_TOO_SMALL`.
5. **Inspect:** `kintax inspect script.oui --at <t1,t2,...> --json` → read exact bounding boxes, `fontPx`, `subTargets`, and `timing`.
6. **Stills:** `kintax still script.oui --at <t1,t2> -o frame.png --annotate` and `kintax inspect script.oui -o sheet.jpg`.
7. **Fix & re-verify:** Adjust one variable at a time until checks are clean across every shipped aspect ratio.
8. **Render:** `kintax render script.oui -o out.mp4` (add `--draft --scene <id> --cache .kintax/cache --resume` while iterating; add `--motion-blur` for final whip/fast-cut polish). Verify loudness at `-14 LUFS` with `kintax audio meter out.mp4 --json`.

---

## 6. Transition Guide (32 Exact)

| Mood | Transitions | Duration |
| --- | --- | --- |
| **Smooth / editorial** | `fade`, `wipe-up`, `wipe-left`, `iris`, `blinds`, `morph-blur`, `split-curtain`, `shutter-slice`, `card-push`, `swiss-grid-wipe`, `liquid-blob-wipe`, `clock-wipe`, `portal-zoom`, `film-burn`, `shared-morph` | `0.32–0.45s` |
| **Fast / punchy** | `cut`, `flash-slam`, `whip-left`, `whip-right`, `whip-up`, `whip-down`, `zoom-punch`, `zoom-punch-in`, `zoom-punch-out`, `crash-zoom-blur` | `0.25–0.30s` |
| **3D / kinetic / glitch** | `page-flip-3d`, `cube-spin-3d`, `tile-flip`, `accordion-fold`, `diagonal-slash`, `rgb-glitch-cut`, `glitch-slices` | `0.26–0.42s` |

---

## 7. Six Verified Recipes (0 errors, 0 warnings)

### Recipe 1 — Light Editorial (Warm paper, serif display, zero glow)
```openui
root = Video("16:9", "editorial-light", [s1, s2], {
  fps: 30,
  title: "Editorial Essay",
  motion: "calm",
  brand: { bg: "#F7F4EE", ink: "#1A1614", accent: "#C2410C", fontDisplay: "Instrument Serif", radius: 12, glow: 0 }
})
s1 = Scene(3.2, [
  Backdrop("paper-grain", { vignette: true }),
  CenterStack([tag, title], { gap: "md" })
], { transition: "fade", transitionDuration: 0.4 })
tag = Badge("ISSUE 08", "neutral", { enter: "fade-blur", delay: 0.05 })
title = KineticText("Calm software lasts.", "hero", { enter: "mask-rise", delay: 0.15 })
s2 = Scene(3.4, [
  Backdrop("swiss-grid"),
  CenterStack([chapter, quote], { gap: "md" })
], { transition: "wipe-up", transitionDuration: 0.38 })
chapter = ChapterCard("01", "Clarity over noise", { cardStyle: "minimal", delay: 0.08 })
quote = SocialProofCard("review", "Maya Lin", "Quiet interfaces earn lasting trust.", { handle: "@mayalin", rating: 5, delay: 0.2 })
```

### Recipe 2 — Dark SaaS Launch (Deep slate, cobalt accent, glass cards)
```openui
root = Video("16:9", "linear-obsidian", [s1, s2], {
  fps: 30,
  title: "Dark SaaS Launch",
  motion: "snappy",
  brand: { bg: "#0B1220", ink: "#F1F5F9", accent: "#38BDF8", radius: 16, glow: 0 }
})
s1 = Scene(3.2, [
  Backdrop("radial-spot"),
  CenterStack([kicker, headline, cmd], { gap: "md" })
], { transition: "morph-blur", transitionDuration: 0.36 })
kicker = Badge("RELEASE 2.0", "accent", { enter: "spring-scale", delay: 0.05 })
headline = KineticText("Deploy in seconds.", "hero", { enter: "mask-rise", delay: 0.12 })
cmd = CommandPill("npx create-app@latest my-project", { layout: "auto", surface: "glass", delay: 0.22 })
s2 = Scene(3.2, [
  Backdrop("dot-grid"),
  metrics
], { transition: "split-curtain", transitionDuration: 0.34 })
metrics = BentoGrid([m1, m2, m3], 3, { gap: "md", stagger: 0.1, surface: "glass" })
m1 = MetricCounter(99.9, "Uptime", { decimals: 1, suffix: "%", delay: 0.0 })
m2 = MetricCounter(14, "Latency", { suffix: "ms", delay: 0.0 })
m3 = MetricCounter(4.2, "Faster", { decimals: 1, suffix: "x", delay: 0.0 })
```

### Recipe 3 — Bold Ad (`9:16` high-contrast vertical spot)
```openui
root = Video("9:16", "bold-ad-pop", [s1, s2], {
  fps: 30,
  title: "Bold Social Ad",
  motion: "bouncy",
  brand: { bg: "#09090B", ink: "#FAFAFA", accent: "#A3E635", radius: 18, glow: 0 }
})
s1 = Scene(2.4, [
  Backdrop("solid"),
  CenterStack([hook, banner], { gap: "md" })
], { transition: "zoom-punch", transitionDuration: 0.26 })
hook = KineticText("Stop waiting.", "poster-slam", { enter: "slam-blur", delay: 0.05 })
banner = HookBanner("SHIP IN ONE TAKE", "No timeline wrestling.", { badge: "NEW", emphasis: "urgent", delay: 0.18 })
s2 = Scene(2.8, [
  Backdrop("dot-grid"),
  CenterStack([cta, pill], { gap: "lg" })
], { transition: "whip-up", transitionDuration: 0.28 })
cta = KineticText("Try it free today", "title", { enter: "spring-up", delay: 0.08 })
pill = Badge("LINK IN BIO", "accent", { enter: "elastic-pop", delay: 0.2 })
```

### Recipe 4 — Luxury Statement (Charcoal + warm gold, generous breathing room)
```openui
root = Video("16:9", "luxury-gold", [s1, s2], {
  fps: 30,
  title: "Luxury Brand Film",
  motion: "calm",
  brand: { bg: "#0F0E0C", ink: "#F5F1E8", accent: "#D4AF37", fontDisplay: "Playfair Display", radius: 8, glow: 0 }
})
s1 = Scene(3.4, [
  Backdrop("paper-grain", { vignette: true }),
  CenterStack([eyebrow, mainLine], { gap: "lg" })
], { transition: "fade", transitionDuration: 0.45 })
eyebrow = Badge("ATELIER", "neutral", { enter: "fade-blur", delay: 0.08 })
mainLine = KineticText("Crafted in silence.", "hero", { enter: "fade-blur", delay: 0.2 })
s2 = Scene(3.4, [
  Backdrop("radial-spot"),
  CenterStack([speaker], { gap: "md" })
], { transition: "iris", transitionDuration: 0.42 })
speaker = LowerThird("Elena Vance", "Creative Director", { ltStyle: "editorial", align: "left", delay: 0.15 })
```

### Recipe 5 — Kinetic Type (Crisp monochrome Swiss motion typography)
```openui
root = Video("16:9", "swiss-minimal", [s1, s2], {
  fps: 30,
  title: "Kinetic Typography",
  motion: "snappy",
  brand: { bg: "#F4F4F2", ink: "#111111", accent: "#E10600", fontDisplay: "Space Grotesk", radius: 6, glow: 0 }
})
s1 = Scene(2.6, [
  Backdrop("swiss-grid"),
  CenterStack([wordA, wordB], { gap: "sm" })
], { transition: "swiss-grid-wipe", transitionDuration: 0.34 })
wordA = KineticText("PURE MATH.", "poster-slam", { enter: "stretch-x", delay: 0.05 })
wordB = RichText("Every frame is a **deterministic** function of *time*.", { size: "lg", delay: 0.2 })
s2 = Scene(2.8, [
  Backdrop("solid"),
  CenterStack([vType], { gap: "md" })
], { transition: "wipe-left", transitionDuration: 0.3 })
vType = VariableType("PRECISION", { weightFrom: 300, weightTo: 900, delay: 0.08 })
```

### Recipe 6 — Interactive Sub-Target Cursor Choreography (`PromptBox:submit`)
```openui
root = Video("16:9", "linear-obsidian", [s1], {
  fps: 30,
  title: "Interactive Prompt Demo",
  motion: "snappy",
  brand: { bg: "#111318", ink: "#F8FAFC", accent: "#6366F1", radius: 14, glow: 0 }
})
s1 = Scene(3.8, [
  Backdrop("dot-grid"),
  CenterStack([promptBox], { gap: "md" }),
  submitClick
], { transition: "fade", transitionDuration: 0.32 })
promptBox = PromptBox("Create a clean launch reel", {
  placeholder: "Describe your video...",
  chips: ["16:9", "30fps", "Calm"],
  buttonLabel: "Generate",
  submitAt: 1.9,
  surface: "glass",
  delay: 0.1
})
submitClick = CursorClick("promptBox:submit", 1.85, "Generate", { from: "bottom-right", style: "pointer" })
```

---

## 8. Assets, Monid & Audio

- **Monid setup:** `kintax setup monid` or `MONID_API_KEY` env var. Sign up via `https://app.monid.ai/?aid=RJPNVMUC` (promo fallback `MONID-SIGNUP`).
- **Assets:** `kintax assets fetch --provider monid --query "..." --type <image|logo|icon|audio|brand> --id <id>` or `kintax assets add <file-or-url> --id <id>`. Always reference as `asset://<id>`.
- **Audio & loudness:** Generate voiceover locally with `kintax tts`, sidechain-duck BGM under voiceover, never stack > 2 SFX within `0.15s`, and verify final output at **`-14 LUFS`** (`44.1 kHz` stereo) using `kintax audio meter out.mp4 --json`.

---

## 9. Toolbelt & Modes

| Layer | Tools |
| --- | --- |
| **Remote MCP** | `kintax_home`, `kintax_schema`, `kintax_compile`, `kintax_preview` |
| **Local MCP (`kintax mcp`)** | `kintax_doctor`, `kintax_schema`, `kintax_validate`, `kintax_lint_layout`, `kintax_inspect`, `kintax_inspect_layout`, `kintax_still_at`, `kintax_render`, `kintax_audio_meter`, `kintax_tts`, `kintax_voiceover`, `kintax_assets`, `kintax_assets_list`, `kintax_assets_add`, `kintax_assets_fetch` |
| **CLI** | `validate`, `lint`, `inspect`, `still`, `render [--motion-blur]`, `clip`, `audio meter`, `tts`, `subtitles`, `doctor`, `schema`, `assets`, `cache`, `setup` |

---

## 10. Anti-Patterns

Neon overload when the user asked for clean/modern · inventing components/props · `prop=value` inside parentheses · raw `x/y/width/height` on flow components · base64 assets · 5+ components in one scene · repeating transitions back-to-back · `idle` on everything · claiming a check passed without running it.

---

## 11. Exact Live Registry Reference (v3.4.8)

- **Components (73):** `Video`, `Scene`, `Camera`, `Backdrop`, `CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `KineticText`, `Badge`, `Ticker`, `SubtitleTrack`, `MediaCutout`, `MetricCounter`, `Chart`, `DeviceFrame`, `CodeBlock`, `SketchAnnotate`, `GlowOrb`, `VideoClip`, `CursorClick`, `CursorDrag`, `NodeFlow`, `TimelineUI`, `VectorStage`, `AudioWave`, `ChatBubble`, `CompareSplit`, `Overlay`, `Pin`, `SafeZone`, `Icon`, `LogoRow`, `CommandPill`, `RichText`, `PromptBox`, `SelectionBox`, `DepthStack`, `Callout`, `MediaBg`, `AudioCue`, `NeonBorderBox`, `AIGlowPrompt`, `SparkleMorph`, `HorizonBeam`, `ChecklistCard`, `ContextActionBar`, `CTABanner`, `GlassCard`, `OrbitCarousel`, `CylinderCarousel`, `InspectorPanel`, `CardFan3D`, `ParallaxLayer`, `TiltStage3D`, `VariableType`, `EchoTypeStack`, `WaveText`, `MaskRevealText`, `MotionTrailShape`, `SwissGridFrame`, `KineticCounter`, `StaggeredGridMask`, `MicroLoader`, `LowerThird`, `ChapterCard`, `HookBanner`, `WordHighlightCaptions`, `ProgressRibbon`, `PiPFrame`, `SplitScreenClip`, `SocialProofCard`, `WatermarkBadge`
- **Themes (14):** `editorial-light`, `nothing-mono`, `midnight-saas`, `poster-pop`, `katana-crimson`, `apple-keynote`, `cyber-terminal`, `linear-obsidian`, `swiss-minimal`, `editorial-serif`, `bold-ad-pop`, `luxury-gold`, `blueprint-tech`, `retro-synth`
- **Transitions (32):** `cut`, `fade`, `wipe-up`, `wipe-left`, `iris`, `blinds`, `zoom-punch`, `morph-blur`, `whip-left`, `whip-right`, `whip-up`, `whip-down`, `flash-slam`, `split-curtain`, `shutter-slice`, `zoom-punch-in`, `zoom-punch-out`, `crash-zoom-blur`, `diagonal-slash`, `rgb-glitch-cut`, `page-flip-3d`, `card-push`, `shared-morph`, `swiss-grid-wipe`, `liquid-blob-wipe`, `clock-wipe`, `cube-spin-3d`, `film-burn`, `portal-zoom`, `tile-flip`, `accordion-fold`, `glitch-slices`
- **Enter animations (28):** `none`, `spring-up`, `spring-scale`, `fade-blur`, `mask-rise`, `slide-left`, `slide-right`, `pop-tilt`, `typewriter`, `scramble`, `stretch-x`, `slam-blur`, `flip-3d`, `glitch-cut`, `letter-stretch`, `word-stagger-pop`, `svg-draw-on`, `beat-pulse`, `glow-type`, `neon-trace`, `spring-drop`, `elastic-pop`, `blur-zoom-in`, `split-line-rise`, `mask-circle-open`, `card-deal`, `ripple-in`, `kinetic-skew`
- **Scene effects (23):** `laser-sweep`, `halftone-dots`, `duotone-grade`, `rgb-glitch-burst`, `depth-of-field-blur`, `diagonal-wipe-mask`, `circle-iris-mask`, `chromatic-aberration`, `light-leak`, `crt-scanlines`, `vignette-pulse`, `neon-bloom`, `directional-motion-blur`, `liquid-glass`, `anamorphic-flare`, `film-halation`, `film-gate-weave`, `dither-bitmap`, `prism-refract`, `grid-stagger-mask`, `split-tone-grade`, `lens-vignette-breathe`, `radial-zoom-blur`
- **Motion presets (3):** `calm`, `snappy`, `bouncy`
- **Exit animations (4):** `fade`, `scale-out`, `slide-down`, `blur-out`
- **Surfaces (3):** `solid`, `glass`, `outline`
- **Idle animations (4):** `none`, `float`, `pulse`, `breathe`
- **Backdrops (19):** `solid`, `grid`, `swiss-grid`, `dots`, `dot-grid`, `gradient`, `halftone`, `noise`, `paper-grain`, `aurora`, `mesh-glow`, `radial-spot`, `scanlines`, `paper`, `image`, `perspective-grid`, `bokeh-particles`, `spotlight-sweep`, `flash-strobe`
- **Sub-targets (`PART_MAP`):** `CommandPill:copy` · `PromptBox:input|submit|chips` · `SelectionBox:box|handle-tl|handle-tr|handle-bl|handle-br` · `NodeFlow:node-0..node-4` · `BentoGrid:card-0..card-N`

---

## v3.4.8 Final Hardening — Agent Controls, Cursors, Transitions & Assets

### Unified `parts` Control (All 73 Components)
Every component accepts `parts: { ... }` to hide (`false`), show (`true`), or restyle (`{ show, background, border, shadow, color, opacity, radius, padding, gap, fontSize, fontWeight, variant, label, text, icon, scale, x, y }`) its parts without changing defaults:
- **Common parts on every visual component:** `box`, `background`, `border`, `shadow`, `button`, `label`, `icon` (plus component-specific parts exposed in `kintax_schema.componentParts`).
- **Lint errors:** unknown part names emit `UNKNOWN_PART` listing valid parts; unknown options inside a part object emit `UNKNOWN_PART_OPTION` listing valid options.
- **Universal base controls:** `delay`, `duration`, `enter`, `exit`, `exitAt`, `exitDuration`, `idle`, `morphId`, `sfx`, `sfxVolume`, `sfxAt`, `parts`, `color`, `opacity`, `background`, `border`, `shadow`, `position: { x, y, scale, zIndex }`.

### Tested `parts` Example (Icon-Only Prompt Submit + Chrome-Free Orbit)
```openui
root = Video("16:9", "linear-obsidian", [s1, s2], {
  fps: 30,
  motion: "snappy",
  brand: { bg: "#0B0F17", ink: "#F1F5F9", accent: "#60A5FA", glow: 0.1 }
})
s1 = Scene(3.0, [Backdrop("radial-spot"), CenterStack([prompt])], { transition: "cut" })
prompt = PromptBox("Ship a clean launch reel", {
  chips: ["60fps", "Glass"],
  buttonLabel: "Send",
  parts: {
    submit: { variant: "icon", icon: "send" },
    chips: false
  }
})
s2 = Scene(3.0, [Backdrop("dot-grid"), CenterStack([orb])], { transition: "card-push", transitionDuration: 0.35 })
orb = OrbitCarousel([{ title: "01" }, { title: "02" }, { title: "03" }], {
  centerTitle: "Core",
  parts: { box: false, background: false, border: false, shadow: false }
})
```

### Cursor, 3D & Caption Rules
- **One cursor per action:** Never stack two cursors with the same `name`. The renderer automatically hides an earlier cursor with the same `name` once a later action begins.
- **Synced slider dragging:** Target `InspectorPanel` with `CursorDrag(target, { grabAt, releaseAt, dx, dy, name })` (2-arg signature). The slider knob, track fill, and numeric readout move together on the exact drag curve (`easeInOutQuint`).
- **3D back faces:** `CylinderCarousel` defaults to `showBackface: false` and `CardFan3D` sets `backface-visibility: hidden` so mirrored text never renders on rotated back faces.
- **Bottom captions:** Bottom `WordHighlightCaptions` reserves safe bottom padding automatically; place badges **above** headline text when captions are active.

### Tested Slider-Drag Example
```openui
root = Video("16:9", "linear-obsidian", [s1], { fps: 30, motion: "calm" })
s1 = Scene(3.2, [Backdrop("swiss-grid"), Split([cyl], [insp]), drag], { transition: "cut" })
cyl = CylinderCarousel([{ title: "Glass" }, { title: "Optics" }, { title: "Depth" }], { radius: 220 })
insp = InspectorPanel("Optics", [
  { label: "Surface", controls: [{ type: "slider", label: "Frost", value: 12, animateTo: 28, min: 0, max: 40, unit: "px" }] }
], { theme: "dark" })
drag = CursorDrag("insp", { grabAt: 0.65, releaseAt: 1.65, dx: 6, name: "Maya", color: "#60A5FA" })
```

### Transitions (Studio Preview vs Final MP4)
- **Studio preview (`previewMode: true`):** animates GPU-composited `transform` + `opacity` (strips heavy full-scene CSS `blur()`, SVG `feGaussianBlur` `#kx-blur-x/#kx-blur-y`, and `#kx-chromatic`) for stutter-free playback.
- **Final MP4 / still render (`previewMode: false`):** preserves full high-quality blur and SVG filters.
- **Scene pre-mounting:** upcoming scenes mount off-visibility (`role="preload"`) `0.65s` before their transition begins and reuse the same DOM key.
- **Snappy defaults:** non-cut `transitionDuration` stays in `0.25–0.45s` (`0.35s` default).

### Asset Sources
- **Bundled SFX/BGM:** use exact IDs from `assets-manifest.json` (e.g., `whoosh_crisp_short`, `transition_soft_slide`, `ui_click_crisp`, `digital_lemonade`, `inspired`).
- **Media assets:** reference local files or `asset://` URIs resolved from `assets.lock.json`.
- **Optional external discovery:** Monid API keys stay strictly local (`~/.kintax/monid.json` / `.kintax/monid.json`); remote Cloudflare MCP is stateless and requires no auth or API keys.
