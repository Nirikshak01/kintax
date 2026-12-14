---
name: kintax
description: Create, validate, preview, edit, and render deterministic OpenUI Lang 1.0 motion-graphics videos with the kintax CLI.
---

# KINTAX (`kintax`) Video Skill

Use `kintax` to turn `.oui` OpenUI Lang 1.0 programs into crisp MP4 motion-graphics videos with offline audio.

## Workflow (Always Follow This Loop)

1. **Write** a `.oui` file (`kintax new video.oui` or write directly).
2. **Validate** syntax, component prop order, and references:
   `kintax validate video.oui --json`
3. **Preview** a multi-frame contact sheet to check layout, margins, and overlap:
   `kintax preview-sheet video.oui -o sheet.png`
   (Inspect `sheet.png` or extract a single timestamp with `kintax frame video.oui --at 2.5s -o frame.png`.)
4. **Fix** any overlap, clipped text, or diagnostics using `kintax patch`, `kintax cut`, `kintax hook`, or editing the `.oui` file.
5. **Render** the final MP4 with mixed 48kHz audio and `CREDITS.txt`:
   `kintax render video.oui -o video.mp4`

## OpenUI Lang 1.0 Syntax Rules

- One statement per line: `name = Component(positional args)`
- Entry statement MUST be `root = Video(...)`.
- Forward references (hoisting) are supported: write `root` first, define scenes and elements below.
- Pass `null` to skip an optional middle argument; omit optional trailing arguments.
- Supports arrays `[a, b]`, objects `{k: v}`, expressions `+ - * / % ? :`, `$variables`, and `@` built-ins (`@Count`, `@Sum`, `@Filter`, `@Sort`, `@Round`, `@Each`).

## Example

```openui
root = Video([intro, proof], music, "16:9", 30)
music = Bgm("tech-pulse", 0.2)
intro = Scene([bg, title, voice, hit], "auto", "fade")
bg = GridPulse("#ffffff", 0.08)
title = KineticText("Ship videos in 10 lines.", "center", "xl", "spring-pop")
voice = Voice("Ship videos in ten lines.")
hit = Sfx("whoosh-fast", 0.0)
proof = Scene([stat], 4, "slide-up")
stat = BigStat("60s", "from one file", "center")
```

## Components & Positional Prop Order

Run `kintax prompt` for the exact machine-generated OpenUI 1.0 LibrarySpec prompt.

### Timeline & Audio
- `Video(scenes*, music?, aspect?, fps?, accent?, bg?, theme?)` — aspects: `"16:9"`, `"9:16"`, `"1:1"`; themes: `"dark"`, `"light"`
- `Scene(children*, duration?, transition?, camera?, bg?, layout?)` — duration: seconds or `"auto"`; transitions: `"cut"`, `"fade"`, `"wipe-left"`, `"wipe-right"`, `"zoom-in"`, `"zoom-out"`, `"slide-up"`, `"slide-left"`; camera: `"none"`, `"zoom-in"`, `"zoom-out"`, `"pan-left"`, `"pan-right"`, `"shake"`
- `Bgm(track*, volume?, fadeIn?, fadeOut?)` — offline tracks: `"tech-pulse"`, `"ambient-drift"`, `"focus-beat"`, `"minimal-arp"`
- `Voice(text*, voice?, speed?, volume?)`
- `Sfx(sound*, at?, volume?)` — 20 offline SFX: `key-tap`, `key-soft`, `key-mech`, `click`, `click-soft`, `click-double`, `pop`, `pop-bright`, `pop-deep`, `whoosh-fast`, `whoosh-soft`, `whoosh-deep`, `riser`, `riser-short`, `hit`, `hit-sub`, `ding`, `ding-chime`, `glitch`, `glitch-short`

### 24 Visual Components
- **Typography & Captions**: `KineticText`, `TypewriterText`, `WordHighlight`, `Captions`, `LowerThird`, `BulletList`
- **Data & Metrics**: `BigStat`, `Counter`, `Badge`, `BarChart`, `LineChart`
- **Frames & UI Mockups**: `CodeBlock`, `TerminalWindow`, `BrowserFrame`, `PhoneMockup`, `Card`, `ChatBubble`, `Keycap`, `Cursor`
- **Media & Motifs**: `Icon`, `Emoji`, `Image`, `UnderlineDraw`, `GridPulse`

## Non-Interactive Editing Commands

- `kintax patch file.oui --set title='KineticText("Updated", "center")'` — incremental statement merge (`name=null` deletes)
- `kintax cut file.oui --remove intro --trim proof=3.5` — remove/reorder/trim scenes
- `kintax hook file.oui --scene proof --sfx ding@0.2 --bgm tech-pulse@0.2 --transition fade` — attach SFX/BGM/transition
