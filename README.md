# KINTAX (`kintax`)

**A lightweight, CLI-first [OpenUI Lang 1.0](https://github.com/thesysdev/openui) motion-graphics AND video-editing engine in Go.**

An `.oui` program (plus optional screenshots or screen recordings) goes in; a broadcast-mastered MP4 (`-14 LUFS`, 48 kHz stereo audio, `bt709` color, `CREDITS.txt`, and optional `.srt`) comes out. Built for both humans and AI coding agents — zero headless browsers, zero GPU requirements, zero PNG sequences on disk, and zero API keys required for rendering.

![KINTAX Demo](docs/demo.gif)

---

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh
```

Requires `ffmpeg` (and `ffprobe`) on `PATH` for final H.264/AAC encoding and streaming media clips. Builds and runs as a single static binary (`CGO_ENABLED=0`) on Linux and macOS (`amd64` / `arm64`).

Or build from source:

```sh
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o ~/.local/bin/kintax ./cmd/kintax
```

---

## Quickstart & Asset Search

```sh
kintax init video.oui --pull-starter   # Pulls ~21 MB CC0 SFX (337 sounds), mockups, vectors & grain
kintax assets search whoosh --type sfx --json
kintax validate video.oui --json
kintax preview-sheet video.oui -o sheet.png
kintax render video.oui -o video.mp4 --preset youtube --srt
```

- **Agent-friendly discovery:** AI agents never need to read raw manifests. `kintax assets search <query>` indexes all 337+ pack SFX, 35 direct CC0 SFX, 8 DSP recipes, 20 BGM tracks, 20 fonts, 5 icon collections, 3 emoji sets, 15 vectors/mockups, 6 textures, and 5 themes into compact snippets.
- **Auto-fetch & attribution:** Uncached manifest assets encountered in `.oui` files are fetched on demand (unless `--offline`) to `~/.kintax/cache` and written automatically to `CREDITS.txt` beside the rendered MP4.

---

## 5 Built-In Design System Themes

Apply with `Video([scenes], music, "16:9", 30, null, null, "nothing-light")` or `--theme <name>`:

| Theme ID | Look & Polarity | Accent | Typography Pairing (Embedded Offline) |
| --- | --- | --- | --- |
| `linear-dark` (default) | Deep dark `#08090A`, crisp borders | `#5E6AD2` | Inter + JetBrains Mono |
| `nothing-light` | Warm off-white `#F7F7F5`, dot-matrix accent | `#FF3B30` | Doto + Geist Sans |
| `anthropic-editorial` | Cream paper `#FAF9F5`, editorial serif | `#D97757` | Instrument Serif + Inter + JetBrains Mono |
| `swiss-bold` | Warm stone `#F4F3EF`, stark ink borders | `#E62E2D` | Space Grotesk (on-demand) + Inter |
| `terminal-mono` | True black `#000000`, phosphor terminal | `#00FF66` | JetBrains Mono |

---

## Showcase Examples

### 1. Pro Studio Technical Explainer (`examples/how-llms-work-v2.oui`)

Uses `linear-dark`, free `edge-tts` neural voiceover (`WordBoundary` timestamps), active-word karaoke `Captions`, `MaskText`, `WordMorph`, sliding-highlight `CodeBlock`, `NodeGraph` with animated data packets + `CameraFocus` + `Annotate`, `BentoGrid` (`Odometer` + `AreaChart`), `SplitBar`, blue-noise film grain, and CC0 SFX (`~674` tokens — **74% fewer tokens** than equivalent Remotion JSX).

### 2. Hybrid User Video + Motion Editing (`examples/product-clip-edit.oui`)

Combines real user `.mp4` footage (`VideoClip` streamed directly via scoped `ffmpeg` RGBA/PCM pipes) inside `DeviceFrame("macbook-pro-14", [clip1])`, overlaid `ZoomLens`, `Annotate`, karaoke `Captions`, and Ken Burns pan/zoom `Image` stills (`~380` tokens — **81% fewer tokens** than Remotion JSX):

```openui
root = Video([intro, device_scene, zoom_scene, kb_scene], music, "16:9", 30, null, null, "nothing-light", true)
device_scene = Scene([bg, dev, ann1, v1, cap1, sfx2], "auto", "slide-up")
dev = DeviceFrame("macbook-pro-14", [clip1], "product-demo.mp4", "center")
clip1 = VideoClip("examples/demo-clip.mp4", 0.0, 3.0, 1.0, 0.7, "cover", 8, "center")
zoom_scene = Scene([fullclip, lens, badge1, sfx3], 2.5, "cut")
lens = ZoomLens("fullclip", 1.75, 0.30, 0.45, 0.72, 0.52, 92, "center", 0.1)
```

### 3. 10-line Launch Intro & 60s Classic Explainer

- [`examples/launch-15s.oui`](examples/launch-15s.oui) — 15s (`~378` tokens vs `~2,125` Remotion JSX, **82% fewer**)
- [`examples/explainer-60s.oui`](examples/explainer-60s.oui) — 60s (`~1,098` tokens vs `~5,260` Remotion JSX, **79% fewer**)
- [`examples/social-10s.oui`](examples/social-10s.oui) — 10s `9:16` vertical social reel

---

## AI Agent Integration (`SKILL.md` + MCP)

KINTAX ships an embedded Director Playbook (`internal/agent/SKILL.md`) covering asset discovery rules, motion pacing beats, layered SFX design, user footage editing, and mandatory visual contact-sheet QA:

```sh
# Detect Claude Code, Antigravity, Codex, OpenCode, or Cursor and install SKILL.md
# (asks confirmation and creates backups before overwriting)
kintax agent --install

# Print the machine-generated OpenUI 1.0 system prompt (~25.3 KB / ~6,337 tokens)
kintax prompt

# Start the stdio JSON-RPC 2.0 MCP server (10 tools: kintax_search_assets,
# kintax_pull_assets, kintax_probe_media, kintax_schema, kintax_validate,
# kintax_patch, kintax_cut, kintax_hook, kintax_preview_sheet, kintax_render)
kintax mcp
```

---

## CLI Reference

| Command | Description |
| --- | --- |
| `kintax init [file.oui]` | Initialize starter `.oui`, `~/.kintax/config.json` (`0600`), optional `--pull-starter` |
| `kintax doctor` | Check `ffmpeg`, `ffprobe`, `espeak-ng`, embedded fonts, cache, config, keys |
| `kintax new [file.oui]` | Create from template (`--template launch\|explainer\|social\|minimal`) |
| `kintax gen "<prompt>"` | Generate `.oui` via configured LLM provider (`-o out.oui`) |
| `kintax -e "<prompt>" -f file.oui` | Edit `.oui` via LLM OpenUI edit-mode patch |
| `kintax patch file.oui --set ...` | Merge statements deterministically without an LLM (`name=null` deletes) |
| `kintax cut file.oui` | Trim, `--split scene=sec`, `--speed scene=1.5`, `--clip-trim clip=start:end`, remove, reorder |
| `kintax hook file.oui` | Attach `--sfx`, `--bgm`, `--transition`, `--zoom`, `--annotate`, `--captions` |
| `kintax probe <media_file>` | Inspect video/image/audio resolution, fps, duration, codecs |
| `kintax validate <file.oui>` | Validate syntax, component prop order, and references |
| `kintax render <file.oui>` | Render MP4 (`--1080p`, `--fps`, `--aspect`, `--theme`, `--preset youtube\|reels\|x`, `--srt`, `--preview`, `--offline`) |
| `kintax thumb <file.oui>` | Export high-contrast PNG thumbnail (`--at 1.5s`, `-o thumb.png`) |
| `kintax frame <file.oui> --at 2.5s` | Render single PNG frame at timestamp |
| `kintax preview-sheet <file.oui>` | Render multi-frame contact sheet PNG for layout QA |
| `kintax stats <file.oui>` | Report scene/component counts and `.oui` vs Remotion JSX token savings |
| `kintax assets search\|pull\|list` | Search indexed manifest/cache assets and install starter/optional packs |
| `kintax config [show\|set\|path]` | Manage `~/.kintax/config.json` (`0600`; keys masked cleanly) |
| `kintax prompt` | Print OpenUI 1.0 system prompt generated from `LibrarySpec` |
| `kintax agent` / `kintax mcp` | Install agent `SKILL.md` or run stdio MCP server |

---

## Architecture, Measured Benchmarks & Limits

- **2D Renderer (`fogleman/gg` + `srwiley/oksvg`):** Pure Go (`CGO_ENABLED=0`), direct `*image.RGBA.Pix` piping to `ffmpeg` stdin, multi-pass soft card shadows, 2.5% tileable blue-noise grain, and vignette.
- **Zero-Disk `VideoClip` Streaming:** Scoped `ffmpeg` RGBA/PCM pipe reader with an 8-slot worker ring buffer streams user video frames cleanly without extracting PNG sequences to disk.
- **Audio Engine:** 48 kHz stereo mixer with decoded CC0 `.ogg`/`.wav`/`.mp3` packs, deterministic `±4%` pitch / `±1.5 dB` gain micro-variation on UI clicks/taps, 8 procedural DSP recipes + 20 built-in SFX + 4 BGM loops, 35ms/350ms sidechain ducking (`-11 dB` under voice), brickwall limiter, and `-14 LUFS` `loudnorm` mastering.
- **TTS & Captions:** Default free `edge-tts` (Sec-MS-GEC v2 with native millisecond `WordBoundary` karaoke alignment), plus `openai-compat` (`/v1/audio/speech` for DeepInfra Kokoro-82M, Groq Orpheus, OpenAI, local Kokoro-FastAPI), `elevenlabs` (`/with-timestamps`), and offline `espeak-ng`.
- **Measured Benchmarks (Linux amd64, 2-core i5):**
  - `examples/explainer-60s.oui` (60s, 1280x720 @ 30fps, 1800 frames, cold cache): **53.43s** render time, **158.9 MB** peak `kintax` RSS.
  - `examples/how-llms-work-v2.oui` (32.24s with live `edge-tts`, 967 frames, `bt709`, `--preset youtube --srt`, cold cache): **98.16s** render time (`136.14s` total incl. live neural TTS & `-14 LUFS` pass; **-15.3 LUFS** measured via `ebur128`; **760.0 MB** combined child+x264 lookahead RSS).
  - `examples/product-clip-edit.oui` (11.34s hybrid clip+DevFrame+ZoomLens+KenBurns, 340 frames, `bt709`): **76.81s** render time (**799.3 MB** combined child+ffmpeg RSS).
  - `kintax assets pull --starter`: **21.2 MB** (`23 MB` on disk) across 19 cached starter assets (`barty-motion-sfx`, `brag-kenney-sfx`, device mockups, vectors, textures; external `incompetech.com`/`freepd.com` URLs fall back cleanly to built-in BGM when offline or rate-limited).
- **OpenUI 1.0 Conformance (`testdata/openui-1.0`):**
  - **Level-1 program & validation suite:** **59 / 59 passing**.
  - **Level-2 `interactions.json` (DOM click/input replay):** Not applicable (`0` run) — renders deterministic video timelines.
  - Queries/Mutations/Actions parse cleanly without crashing and perform no network side effects during render.

---

## License

MIT — see [LICENSE](LICENSE). Embedded starter fonts (`Inter`, `Geist Sans`, `JetBrains Mono`, `Instrument Serif`, `Doto`) are licensed under SIL OFL 1.1; every `kintax render` writes `CREDITS.txt` next to the output MP4. Default emojis use Noto Emoji (Apache-2.0) with optional Twemoji (`CC-BY-4.0`) and OpenMoji (`CC-BY-SA-4.0`) prefixes.
