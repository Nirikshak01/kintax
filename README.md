# UGOKU (`ugoku`)

**A lightweight, CLI-only [OpenUI Lang 1.0](https://github.com/thesysdev/openui) motion-graphics video engine in Go.**

An `.oui` program goes in, a deterministic MP4 with 48kHz stereo audio and `CREDITS.txt` comes out. Built for both humans and AI coding agents — zero browsers, zero GPU requirements, zero PNG sequences on disk, and zero API keys required for rendering.

![UGOKU Demo](docs/demo.gif)

---

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/Nirikshak01/ugoku/main/install.sh | sh
```

Requires `ffmpeg` on `PATH` for final H.264/AAC encoding. Builds and runs as a single static binary (`CGO_ENABLED=0`) on Linux and macOS (`amd64` / `arm64`).

Or build from source:

```sh
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o ~/.local/bin/ugoku ./cmd/ugoku
```

---

## Quickstart

```sh
ugoku init video.oui
ugoku validate video.oui
ugoku preview-sheet video.oui -o sheet.png
ugoku render video.oui -o video.mp4
```

---

## 3 Examples

### 1. 10-line Launch Intro (`examples/launch-15s.oui` — 15s, 720p30)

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

Full 15-second multi-scene launch reel: [`examples/launch-15s.oui`](examples/launch-15s.oui) (~376 tokens).

### 2. 60-second Product Explainer (`examples/explainer-60s.oui` — 60s, 720p30)

Uses `Voice`, `Captions`, `CodeBlock`, `TerminalWindow`, `BarChart`, `LineChart`, `Card`, `ChatBubble`, `BrowserFrame`, `PhoneMockup`, `Counter`, `Keycap`, `Cursor`, `Icon`, `Emoji`, and `UnderlineDraw`: [`examples/explainer-60s.oui`](examples/explainer-60s.oui) (~1,092 tokens).

### 3. Vertical Social Reel (`examples/social-10s.oui` — 10s, 9:16)

Same component language adapted automatically to vertical `9:16` (`720x1280` or `1080x1920`) via safe margins, anchors, and auto-fit typography: [`examples/social-10s.oui`](examples/social-10s.oui).

---

## AI Agent Setup

UGOKU embeds `SKILL.md` inside the binary (`write -> validate -> preview-sheet -> fix -> render`) and prints its OpenUI 1.0 schema prompt via `ugoku prompt`.

```sh
# Detect Claude Code, Antigravity, Codex, OpenCode, or Cursor and install SKILL.md
# (asks for confirmation and backs up any existing SKILL.md before overwriting)
ugoku agent --install

# Non-interactive install for a specific agent
ugoku agent --install --target claude --yes

# Print the machine-generated OpenUI 1.0 system prompt
ugoku prompt

# Run the built-in stdio MCP server
ugoku mcp
```

---

## CLI Reference

| Command | Description |
| --- | --- |
| `ugoku init [file.oui]` | Create a starter `.oui` file and default `~/.ugoku/config.json` (`0600`) |
| `ugoku doctor` | Check `ffmpeg`, `ffprobe`, `espeak-ng`, fonts, cache, config permissions, env keys |
| `ugoku new [file.oui]` | Generate a starter template (`--template launch\|explainer\|social`) |
| `ugoku gen "<prompt>"` | Generate `.oui` via configured LLM provider (`-o out.oui`) |
| `ugoku -e "<prompt>" -f file.oui` | Edit an existing `.oui` file via LLM OpenUI edit-mode patch |
| `ugoku patch file.oui --set ...` | Deterministically merge OpenUI statements (`name=null` deletes) without an LLM |
| `ugoku cut file.oui` | `--remove`, `--reorder`, `--trim` scenes without an LLM |
| `ugoku hook file.oui` | Attach `--sfx`, `--bgm`, or `--transition` without an LLM |
| `ugoku validate <file.oui>` | Validate syntax, component prop order, and references |
| `ugoku render <file.oui>` | Render MP4 (`--1080p`, `--fps`, `--aspect 16:9\|9:16\|1:1`, `--no-cache`) |
| `ugoku frame <file.oui> --at 2.5s` | Render a single PNG frame at timestamp |
| `ugoku preview-sheet <file.oui>` | Render a multi-frame contact sheet PNG for layout review |
| `ugoku assets` | List the 20 offline SFX, 4 loopable BGM tracks, and optional external packs |
| `ugoku config [show\|set\|path]` | Manage `~/.ugoku/config.json` (mode `0600`; keys never printed unmasked) |
| `ugoku prompt` | Print the OpenUI 1.0 system prompt generated from UGOKU's `LibrarySpec` |
| `ugoku agent` | Detect coding agents and install `SKILL.md` |
| `ugoku mcp` | Start stdio JSON-RPC 2.0 MCP server |

All commands support `--json` and deterministic exit codes (`0` = ok, `1` = validation/runtime error, `2` = usage/IO error).

---

## Architecture & Measured Benchmarks

- **2D Renderer (`fogleman/gg`):** Chosen over `tdewolff/canvas` after spiking both. `fogleman/gg` builds cleanly with `CGO_ENABLED=0`, has zero X11/TeX/PDF/multi-MB font bundle dependencies, exposes `*image.RGBA.Pix` directly for raw RGBA piping to `ffmpeg` stdin, and pairs cleanly with `srwiley/oksvg` for Iconify and Twemoji SVGs.
- **Bounded Worker Pool & Scene Cache:** Frames render concurrently across up to `min(NumCPU, 4)` workers, stream in exact frame order into `ffmpeg`, and cache compressed scene frames by content SHA-256 in `~/.ugoku/cache/scenes/`.
- **Offline Audio Engine:** 20 synthesized SFX + 4 loopable synth BGM tracks mixed at 48kHz stereo with voice ducking, fades, and soft-knee brickwall limiting. Cursor clicks and typing components auto-trigger matching SFX.
- **Measured 60s Render (`examples/explainer-60s.oui`, 1280x720 @ 30fps, 1800 frames, audio mixed):**
  - Render time: **53.43s** (`53.76s` wall time, cold cache)
  - Peak RSS RAM (`ugoku` process): **158.9 MB**
- **Measured Prompt & Example Token Counts (approx. `len(bytes)/4`):**
  - System prompt (`ugoku prompt`): `13,008` bytes (~`3,252` tokens)
  - `examples/launch-15s.oui`: `1,504` bytes (~`376` tokens)
  - `examples/explainer-60s.oui`: `4,368` bytes (~`1,092` tokens)

---

## OpenUI 1.0 Conformance & Limits

- **Conformance Fixtures (`testdata/openui-1.0`):**
  - **Level-1 program & validation suite:** **59 / 59 passing** (`grammar`, `entry`, `evaluation`, `errors`, `streaming`, `editing`, `state`, `actions` program-level checks).
  - **Level-2 `interactions.json` (interactive UI click/input/tool replay):** **Not applicable (0 run)** — UGOKU renders deterministic video timelines rather than interactive DOM forms.
- **Queries / Mutations / Actions:** Parsed cleanly without crashing per OpenUI 1.0 grammar (`Query` resolves to its default arg, `Mutation` resolves to `{status: "idle", data: null, error: null}`, `Action` values pass through), and do not execute network side effects during video rendering.
- **No Web UI / No TUI in v0.0.1:** CLI and stdio MCP only.

---

## License

MIT — see [LICENSE](LICENSE). Embedded fonts (`Inter`, `JetBrains Mono`) are licensed under SIL OFL 1.1; every `ugoku render` writes `CREDITS.txt` next to the output MP4.
