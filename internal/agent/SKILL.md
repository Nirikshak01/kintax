---
name: kintax
description: Director-grade skill to plan, discover assets, validate, inspect contact sheets, edit user video/images, and render OpenUI Lang 1.0 motion graphics & hybrid videos with kintax v0.1.0.
---

# KINTAX (`kintax` v0.1.0) AI Director Playbook

Use `kintax` to generate, edit, and render deterministic OpenUI Lang 1.0 `.oui` motion-graphics and hybrid video projects into broadcast-grade MP4 (`-14 LUFS`, 48kHz stereo audio, `CREDITS.txt`) — pure Go, zero Chromium/Node.

## 1. Asset Discovery Rule (Strict)

**NEVER read `manifest.json` directly.** Always run the indexed fast search CLI or MCP tool to find verified SFX, BGM, fonts, icons, device mockups, textures, and themes:

```sh
kintax assets search whoosh --type sfx --json
kintax assets search tech --type bgm --json
kintax assets search "" --type theme --json
kintax assets pull --starter   # Downloads 337 CC0 SFX, 4 BGM, mockups, grain (~35MB)
```

MCP equivalents: `kintax_search_assets`, `kintax_pull_assets`, `kintax_schema`.

## 2. EGAKU Graphic Composition & Motion Choreography (< 50 lines/scene)

1. **Scaled Design-Coordinate Canvas**: Set `designW=1280, designH=720, designFit="fit"` (or `"cover"`) on `Scene` so exact coordinates auto-scale cleanly across `16:9`, `9:16`, and `1:1`.
2. **Rich Layered Backgrounds**:
   - Use `MeshBg(["#ff2d6e", "#6366f1", "#06b6d4"], 1.2, "#070912")` for drifting multi-point radial gradients.
   - Layer `PatternRect("hairline_grid" | "dots" | "stripes", ...)` at `0.05-0.10` opacity for Swiss/Bauhaus texture.
3. **Frosted Glass & Vector Craft**:
   - Place `GlassRect(x, y, w, h, radius, blur, tint, tintAlpha, borderAlpha)` over `MeshBg`, gradient `Circle`/`Rect` (`DefGrad`), or live `VideoClip` footage for Jitter-grade frosted glass with 1px inner highlight borders.
   - Accent with `Frame("corners"|"double")`, `Divider("solid"|"double"|"dashed")`, `Pill`, `Barcode`, rotating `Star`/`Polygon` (`spin=72`), and SVG `Path` with animated `trim` (`0 -> 1`).
4. **Editorial Typography**:
   - Use `Text(text, x, y, font, size, weight, color, tracking, lineHeight, align, rot, maxW, op, anim)` with embedded `condensed` (Oswald Bold/Regular), `sans` (Inter), `mono` (JetBrains Mono), `serif` (Instrument Serif), or `doto`.
   - Use `tracking` (`0.04-0.14` em) on uppercase condensed/mono kickers and tight `lineHeight` (`1.0-1.15`) on display slams.
5. **Keyframe & Group Choreography**:
   - Animate `x`, `y`, `dx`, `dy`, `rot`, `scale`, `op`, `trim`, `tracking` via concise `anim`: `{prop: "dy", from: 40, to: 0, dur: 0.45, ease: "easeOutExpo"}` or arrays `[...]`.
   - Group related elements with `Group([a, b, c], x, y, rot, scale, op, "normal"|"screen"|"multiply"|"add"|"overlay", stagger)` for automatic staggered entrances.
   - Use velocity-matched scene transitions: `"zoom-through"`, `"rack-focus"`, `"wipe-diagonal"`.
6. **Layered Sound Design**:
   - Sync `Sfx("dsp_sub_boom", 0.0)`, `Sfx("whoosh_fast_air", 0.0)`, and `Sfx("dsp_bubble_pop", 0.14)` to visual hits.
   - Mix `Bgm` at `0.15-0.24` volume, auto-ducked under `Voice` (`edge-tts`) and mastered to `-14 LUFS`.

## 3. User Footage & Screenshot Editing Playbook (STRICT)

When the user supplies `.mp4/.mov/.webm` screen recordings, `.png/.jpg` photos/screenshots, or `.srt` subtitles:
1. **MANDATORY Probe + Visual Inspection BEFORE writing `.oui`**:
   - Run `kintax probe <file> --json` (or MCP `kintax_probe_media`) on **every** user media file to check exact width, height, orientation, fps, duration, and audio streams.
   - **Visually inspect every user image** (`read_file`) AND extract + visually inspect at least one frame of **every user video** (`ffmpeg -ss 0.5 -i clip.mp4 -vframes 1 /tmp/probe_frame.png` + `read_file`) **before** authoring the `.oui`.
   - From that inspection, verify where the main subject sits (`focalX`, `focalY` in `0..1`, e.g., `focalY=0.22` for top-framed portraits) and choose `fit="cover"`, `"contain"`, or `"blur-fill"` so heads/subjects are never cropped off.
2. **Full-Bleed Background Media + Scrim**:
   - Place full-bleed `Image` or `VideoClip` (`fit="cover"` or `"blur-fill"`, `layer="bg"`) with `KineticText`, `LowerThird`, and `Captions` on top — KINTAX automatically draws a directional contrast scrim behind titles/captions.
3. **Captions for User Video**:
   - Import `.srt` directly via `Captions("karaoke", "bottom", "sm", 6, null, "subs.srt")`, OR transcribe speech via configured Whisper (`kintax config set transcribe_provider openai|groq|whisper.cpp` + `Captions("karaoke", "bottom", "sm", 6, null, null, null, true)`).
4. **Narration Safety**:
   - If a scene contains `Voice(...)` and TTS fails or is offline without cache, `kintax render` exits non-zero with a clear fix unless `--allow-silent` is passed.
5. **Trim, Split, or Speed-Ramp Without an LLM**:
   ```sh
   kintax cut video.oui --split demo=4.5s --speed demo_part2=1.5 --clip-trim clip1=1.2:8.0
   kintax hook video.oui --scene demo --zoom clip1@0.5 --annotate circle:clip1@1.0 --sfx dsp_bubble_pop@0.2
   ```

## 4. Mandatory Visual QA Loop

1. Write/update `<file.oui>` (or patch via `kintax patch` / `kintax_patch`).
2. Validate syntax, prop order, and references: `kintax validate video.oui --json`.
3. Render multi-frame contact sheet: `kintax preview-sheet video.oui -o preview-sheet.png` (or `kintax frame video.oui --at 2.5s -o frame.png`).
4. **Visually inspect** the generated PNG for overlapping elements, clipped text, low contrast, or blank frames, and fix before final render.
5. Render final delivery MP4 (`bt709`, `-14 LUFS`, `CREDITS.txt`, optional `.srt`):
   `kintax render video.oui -o out.mp4 --preset youtube --srt`

## 5. OpenUI Lang 1.0 Syntax & Component Catalog

- One statement per line: `name = Component(positional args)` (`root = Video(...)` is entry).
- Forward references hoisted; `null` skips optional middle args; trailing optional args can be omitted.
- **8 Fillable Scene Templates** (`kintax new <file.oui> --template <name>`, each tested in `16:9` & `9:16`):
  `hook`, `video-title`, `photo-story`, `stat-reveal`, `comparison`, `quote`, `code-demo`, `outro`
- **Text Presets** (`KineticText` / `MaskText` / `TypewriterText` / `MarkerHighlight` / `Odometer`): `word-rise`, `masked-reveal`, `type`, `highlight-sweep`, `kinetic-stack`, `number-roll`.
- **Transitions (auto-paired with SFX)**: `whip-pan`, `zoom-through`, `mask-wipe`, `match-cut`, `blur-cut`, `rack-focus`, `wipe-diagonal`, `fade`, `slide-up`, `slide-left`.
- **MotionCard Archetypes**: `MotionCard("title"|"quote"|"stat"|"profile"|"product"|"social", title*, subtitle?, body?, meta?, avatar?, media?, anchor?, animation?, delay?, accent?)`
- **Timeline/Audio**: `Video(scenes*, music?, aspect?, fps?, accent?, bg?, theme?, grain?)`, `Scene(children*, duration?, transition?, camera?, bg?, layout?, designW?, designH?, designFit?)`, `Bgm(track*, volume?, fadeIn?, fadeOut?)`, `Voice(text*, voice?, speed?, volume?, pause?)`, `Sfx(sound*, at?, volume?)`
- **17 Graphic Primitives & Compositor**: `DefGrad`, `MeshBg`, `PatternRect`, `GlassRect`, `Frame`, `Pill`, `Divider`, `Barcode`, `Group`, `Rect`, `Circle`, `Ellipse`, `Star`, `Polygon`, `Line`, `Path`, `Text`
- **24 Core Visuals**: `KineticText`, `TypewriterText`, `WordHighlight`, `Captions`, `LowerThird`, `BulletList`, `BigStat`, `Counter`, `Badge`, `CodeBlock`, `TerminalWindow`, `BrowserFrame`, `PhoneMockup`, `Card`, `ChatBubble`, `Keycap`, `Cursor`, `BarChart`, `LineChart`, `Icon`, `Emoji`, `Image`, `UnderlineDraw`, `GridPulse`
- **19 Studio Pro & Media**: `VideoClip`, `MotionCard`, `CameraFocus`, `MaskText`, `CipherText`, `MarkerHighlight`, `WordMorph`, `PathDraw`, `Annotate`, `NodeGraph`, `Odometer`, `AreaChart`, `DonutChart`, `SplitBar`, `BentoGrid`, `CodeDiff`, `CompareSlider`, `ZoomLens`, `DeviceFrame`

Run `kintax prompt` (or MCP `kintax_schema`) for exact positional argument schemas.
