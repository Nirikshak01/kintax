# KINTAX (`kintax`)

**A lightweight, CLI-only [OpenUI Lang 1.0](https://github.com/thesysdev/openui) motion-graphics video engine in Go.**

An `.oui` program goes in, a deterministic MP4 with 48kHz stereo audio and `CREDITS.txt` comes out. Built for both humans and AI coding agents — zero browsers, zero GPU requirements, zero PNG sequences on disk, and zero API keys required for rendering.

![KINTAX Demo](docs/demo.gif)

---

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh
```

Requires `ffmpeg` on `PATH` for final H.264/AAC encoding. Builds and runs as a single static binary (`CGO_ENABLED=0`) on Linux and macOS (`amd64` / `arm64`).

Or build from source:

```sh
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o ~/.local/bin/kintax ./cmd/kintax
```

---

## Quickstart

```sh
kintax init video.oui
kintax validate video.oui
kintax preview-sheet video.oui -o sheet.png
kintax render video.oui -o video.mp4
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

KINTAX embeds `SKILL.md` inside the binary (`write -> validate -> preview-sheet -> fix -> render`) and prints its OpenUI 1.0 schema prompt via `kintax prompt`.

```sh
# Detect Claude Code, Antigravity, Codex, OpenCode, or Cursor and install SKILL.md
# (asks for confirmation and backs up any existing SKILL.md before overwriting)
kintax agent --install

# Non-interactive install for a specific agent
kintax agent --install --target claude --yes

# Print the machine-generated OpenUI 1.0 system prompt
kintax prompt

# Run the built-in stdio MCP server
kintax mcp
```

---

## CLI Reference

| Command | Description |
| --- | --- |
| `kintax init [file.oui]` | Create a starter `.oui` file and default `~/.kintax/config.json` (`0600`) |
| `kintax doctor` | Check `ffmpeg`, `ffprobe`, `espeak-ng`, fonts, cache, config permissions, env keys |
| `kintax new [file.oui]` | Generate a starter template (`--template launch\|explainer\|social`) |
| `kintax gen "<prompt>"` | Generate `.oui` via configured LLM provider (`-o out.oui`) |
| `kintax -e "<prompt>" -f file.oui` | Edit an existing `.oui` file via LLM OpenUI edit-mode patch |
| `kintax patch file.oui --set ...` | Deterministically merge OpenUI statements (`name=null` deletes) without an LLM |
| `kintax cut file.oui` | `--remove`, `--reorder`, `--trim` scenes without an LLM |
| `kintax hook file.oui` | Attach `--sfx`, `--bgm`, or `--transition` without an LLM |
| `kintax validate <file.oui>` | Validate syntax, component prop order, and references |
| `kintax render <file.oui>` | Render MP4 (`--1080p`, `--fps`, `--aspect 16:9\|9:16\|1:1`, `--no-cache`) |
| `kintax frame <file.oui> --at 2.5s` | Render a single PNG frame at timestamp |
| `kintax preview-sheet <file.oui>` | Render a multi-frame contact sheet PNG for layout review |
| `kintax assets` | List the 20 offline SFX, 4 loopable BGM tracks, and optional external packs |
| `kintax config [show\|set\|path]` | Manage `~/.kintax/config.json` (mode `0600`; keys never printed unmasked) |
| `kintax prompt` | Print the OpenUI 1.0 system prompt generated from KINTAX's `LibrarySpec` |
| `kintax agent` | Detect coding agents and install `SKILL.md` |
| `kintax mcp` | Start stdio JSON-RPC 2.0 MCP server |

All commands support `--json` and deterministic exit codes (`0` = ok, `1` = validation/runtime error, `2` = usage/IO error).

---

## Architecture & Measured Benchmarks

- **2D Renderer (`fogleman/gg`):** Chosen over `tdewolff/canvas` after spiking both. `fogleman/gg` builds cleanly with `CGO_ENABLED=0`, has zero X11/TeX/PDF/multi-MB font bundle dependencies, exposes `*image.RGBA.Pix` directly for raw RGBA piping to `ffmpeg` stdin, and pairs cleanly with `srwiley/oksvg` for Iconify and Twemoji SVGs.
- **Bounded Worker Pool & Scene Cache:** Frames render concurrently across up to `min(NumCPU, 4)` workers, stream in exact frame order into `ffmpeg`, and cache compressed scene frames by content SHA-256 in `~/.kintax/cache/scenes/`.
- **Offline Audio Engine:** 20 synthesized SFX + 4 loopable synth BGM tracks mixed at 48kHz stereo with voice ducking, fades, and soft-knee brickwall limiting. Cursor clicks and typing components auto-trigger matching SFX.
- **Measured 60s Render (`examples/explainer-60s.oui`, 1280x720 @ 30fps, 1800 frames, audio mixed):**
  - Render time: **53.43s** (`53.76s` wall time, cold cache)
  - Peak RSS RAM (`kintax` process): **158.9 MB**
- **Measured Prompt & Example Token Counts (approx. `len(bytes)/4`):**
  - System prompt (`kintax prompt`): `13,008` bytes (~`3,252` tokens)
  - `examples/launch-15s.oui`: `1,504` bytes (~`376` tokens)
  - `examples/explainer-60s.oui`: `4,368` bytes (~`1,092` tokens)

---

## OpenUI 1.0 Conformance & Limits

- **Conformance Fixtures (`testdata/openui-1.0`):**
  - **Level-1 program & validation suite:** **59 / 59 passing** (`grammar`, `entry`, `evaluation`, `errors`, `streaming`, `editing`, `state`, `actions` program-level checks).
  - **Level-2 `interactions.json` (interactive UI click/input/tool replay):** **Not applicable (0 run)** — KINTAX renders deterministic video timelines rather than interactive DOM forms.
- **Queries / Mutations / Actions:** Parsed cleanly without crashing per OpenUI 1.0 grammar (`Query` resolves to its default arg, `Mutation` resolves to `{status: "idle", data: null, error: null}`, `Action` values pass through), and do not execute network side effects during video rendering.
- **No Web UI / No TUI in v0.0.1:** CLI and stdio MCP only.

---

## License

MIT — see [LICENSE](LICENSE). Embedded fonts (`Inter`, `JetBrains Mono`) are licensed under SIL OFL 1.1; every `kintax render` writes `CREDITS.txt` next to the output MP4.
