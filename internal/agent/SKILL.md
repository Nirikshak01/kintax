---
name: kintax
description: Director-grade skill to plan, discover assets, validate, inspect contact sheets, edit user video/images, and render OpenUI Lang 1.0 motion graphics & hybrid videos with kintax.
---

# KINTAX (`kintax`) AI Director Playbook

Use `kintax` to generate, edit, and render deterministic OpenUI Lang 1.0 `.oui` motion-graphics and hybrid video projects into broadcast-grade MP4 (`-14 LUFS`, 48kHz stereo audio, `CREDITS.txt`).

## 1. Asset Discovery Rule (Strict)

**NEVER read `manifest.json` directly.** Always run the indexed fast search CLI or MCP tool to find verified SFX, BGM, fonts, icons, device mockups, textures, and themes:

```sh
kintax assets search whoosh --type sfx --json
kintax assets search tech --type bgm --json
kintax assets search "" --type theme --json
kintax assets pull --starter   # Downloads 337 CC0 SFX, 4 BGM, mockups, grain (~35MB)
```

MCP equivalents: `kintax_search_assets`, `kintax_pull_assets`, `kintax_schema`.

## 2. Pro Motion Direction Rules

1. **Hook within the first 2 seconds**: Start with bold clipped/spring typography (`MaskText`, `KineticText`, `CipherText`, or `WordMorph`) synced with `whoosh_fast_air` or `dsp_sub_boom` at `0.0s`.
2. **Visual beat change every 3-5 seconds**: Never leave a frozen static frame during voiceover. Use continuous subtle drift (default on `Scene`), `CameraFocus("targetId", 1.25, start, end)`, `NodeGraph` packet flow, `CodeBlock` sliding `highlightLines`, `Odometer`, or `BentoGrid` spotlight.
3. **Layered sound design**:
   - Transition whooshes (`whoosh_fast_air`, `dsp_air_whoosh`) on scene boundaries.
   - UI pop/click (`dsp_bubble_pop`, `ui_click_tap`) on card/stat reveals (`Cursor` and `TypewriterText` auto-trigger clicks/keys cleanly).
   - BGM at `0.15-0.25` volume (`Bgm("digital_lemonade", 0.18)` or offline `tech-pulse`), auto-ducked (`35ms/350ms`, `-11 dB`) under neural `Voice` (`edge-tts` default with native word timestamps) and mastered to `-14 LUFS`.
4. **Design discipline**: Pick **ONE** built-in theme per video (`linear-dark`, `nothing-light`, `anthropic-editorial`, `swiss-bold`, `terminal-mono`). Keep generous safe margins (`8%`) and concise copy (`5-8` words per headline). Never invent raw pixel coordinates; always use anchors (`center`, `top`, `bottom`, `left`, `right`, `top-left`, etc.).

## 3. User Footage & Screenshot Editing Playbook

When the user supplies `.mp4/.mov/.webm` screen recordings or `.png/.jpg` screenshots:
1. Inspect dimensions, fps, duration, and audio: `kintax probe recording.mp4 --json` (or MCP `kintax_probe_media`).
2. Showcase full-bleed (`fit="cover"`, `anchor="center"`) with overlaid `Captions("karaoke")`, `LowerThird`, `Annotate`, `ZoomLens`, and `Sfx` hooks — OR frame inside `DeviceFrame("macbook-pro-14" | "iphone17" | "pixel10" | "nothing-phone-3", [clip1])`.
3. For screenshots, apply Ken Burns pan/zoom: `Image("shot.png", "cover", "caption", "center", "fade-in", 0.0, 1.0, 1.15, 20, -10)`.
4. Trim, split, or speed-ramp without an LLM:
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
- **Timeline/Audio**: `Video(scenes*, music?, aspect?, fps?, accent?, bg?, theme?, grain?)`, `Scene(children*, duration?, transition?, camera?, bg?, layout?)`, `Bgm(track*, volume?, fadeIn?, fadeOut?)`, `Voice(text*, voice?, speed?, volume?, pause?)`, `Sfx(sound*, at?, volume?)`
- **24 Core Visuals**: `KineticText`, `TypewriterText`, `WordHighlight`, `Captions`, `LowerThird`, `BulletList`, `BigStat`, `Counter`, `Badge`, `CodeBlock`, `TerminalWindow`, `BrowserFrame`, `PhoneMockup`, `Card`, `ChatBubble`, `Keycap`, `Cursor`, `BarChart`, `LineChart`, `Icon`, `Emoji`, `Image`, `UnderlineDraw`, `GridPulse`
- **18 Studio Pro & Media**: `VideoClip`, `CameraFocus`, `MaskText`, `CipherText`, `MarkerHighlight`, `WordMorph`, `PathDraw`, `Annotate`, `NodeGraph`, `Odometer`, `AreaChart`, `DonutChart`, `SplitBar`, `BentoGrid`, `CodeDiff`, `CompareSlider`, `ZoomLens`, `DeviceFrame`

Run `kintax prompt` (or MCP `kintax_schema`) for exact positional argument schemas.
