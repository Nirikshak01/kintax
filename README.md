# Kintax

**Deterministic OpenUI Lang motion graphics engine your AI agent can direct — live in the browser or zero-disk 1080p MP4 via MCP.**

Built for the **Burn The Chat OpenUI Buildathon**.

> **Live Studio:** `https://kintax.pages.dev`  
> **Showcase Examples:** [`examples/editorial-cutout.oui`](./examples/editorial-cutout.oui) (`9:16` & `16:9` auto-reflow) · [`examples/midnight-saas-launch.oui`](./examples/midnight-saas-launch.oui) (`16:9`) · [`examples/koto-01-spec.oui`](./examples/koto-01-spec.oui) (`16:9`)

---

## Quick Install

Install the Kintax CLI & MCP server (macOS / Linux):

```sh
curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh
```

---

## Why Kintax v2.5?

LLMs struggle with After Effects–style coordinate math (`x`, `y`, `width`, `height`) and brittle CSS keyframes. Kintax compiles a compact, coordinate-free **OpenUI Lang v2.5** (`.oui`) script into a **pure mathematical function of time `f(t)`**:

1. **Zero Coordinates, Infinite Reflow:** Semantic layouts (`CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `CompareSplit`) driven by CSS Container Queries (`cqw` / `cqh`) automatically adapt one `.oui` script across `16:9`, `9:16`, and `1:1`.
2. **100% Deterministic Motion & Velocity Blur:** Analytical harmonic springs, deterministic camera impact micro-shake, SVG directional velocity blur (`whip-left`, `whip-right`, `whip-up`), `flash-slam`, Rough.js SVG strokes, CSS 3D `wireframe-cube`, and `<video>` trims are computed purely from `t` — zero CSS `@keyframes`, zero `requestAnimationFrame` drift inside scenes.
3. **Cinema PostFX Pipeline:** Scene-wide `bloom`, RGB `chromatic` aberration, `grain`, `vignette`, and `letterbox` bars composited deterministically inside `<Stage />`.
4. **Zero-Disk CDP → FFmpeg Pipe:** Headless Chromium seeks `?headless=1` frame-by-frame via `window.__KINTAX_SEEK__(t)` and pipes MJPEG frames directly into FFmpeg `stdin` (`0 KB` temp PNGs) with mixed SFX (`adelay` + `amix`), ducked BGM, and synced voiceover.

---

## OpenUI Lang v2.5 Example

```oui
root = Video(
  aspect="16:9",
  theme="katana-crimson",
  fps=60,
  postFx={ bloom: 0.45, grain: 0.14, vignette: 0.4, letterbox: true },
  scenes=[s1, s2]
)

s1 = Scene(
  duration=1.2s,
  transition="cut",
  sfx="sub-drop",
  children=[
    Camera(motion="whip-zoom", intensity=0.75, shakeAt=0.18s, shakeIntensity=0.6),
    Backdrop(variant="perspective-grid"),
    CenterStack(children=[
      Badge("KINTAX V2.5", tone="accent", delay=0.05s),
      KineticText("KATANA VELOCITY", variant="poster-slam", enter="stretch-x", viewfinder=true, bloom=true)
    ])
  ]
)

s2 = Scene(
  duration=2.0s,
  transition="whip-left",
  transitionDuration=240ms,
  sfx="whoosh-tech",
  children=[
    Backdrop(variant="spotlight-sweep"),
    NodeFlow(nodes=[{ label: "Agent", icon: "spark" }, { label: "MCP", icon: "zap" }, { label: "FFmpeg", icon: "layers" }], beamStyle="pulse")
  ]
)
```

---

## Works With Your AI Agent (MCP)

Connect `kintax mcp` to **Antigravity (AGY)**, **Claude Code**, **Codex**, **OpenCode**, or **Hermes**, and pair with [`SKILL.md`](./SKILL.md) (featuring both **Profile A — Editorial/Keynote** and **Profile B — Hyper-Kinetic Hype**):

| MCP Tool | Purpose |
| --- | --- |
| `kintax_schema` | Compact (~750–950 tokens) OpenUI Lang v2.5 spec & 27-component cheat-sheet |
| `kintax_validate` | Streaming-safe AST validation, coordinate checks, and timing diagnostics |
| `kintax_inspect` | Renders an 8-frame `4x2` Contact Sheet for autonomous visual QA |
| `kintax_render` | Zero-disk Chromium CDP → FFmpeg 1080p MP4 export with SFX, BGM & voiceover |
| `kintax_assets` | Queries 300+ SFX, 20+ BGM tracks & cutout photography from your audio manifest |
| `kintax_voiceover` | Generates Edge-TTS narration + word-level karaoke `SubtitleTrack` timings |

---

## 27 Components · 7 Themes · 14 Transitions · 5 Showcase Presets

- **Core & PostFX:** `Video` (`postFx`), `Scene` (`flashColor`), `Camera` (`whip-zoom` + `shakeAt`), `Backdrop` (`perspective-grid`, `bokeh-particles`, `spotlight-sweep`, `flash-strobe`, etc.), `GlowOrb`, `SubtitleTrack`
- **Layouts:** `CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `CompareSplit`
- **Typography, Media & Motion Modules:** `KineticText` (`poster-slam`, `outline-stroke`, `viewfinder`, `bloom`), `Badge`, `Ticker`, `SketchAnnotate`, `MediaCutout`, `VideoClip`, `MetricCounter`, `Chart`, `DeviceFrame`, `CodeBlock`, `CursorClick`, `NodeFlow`, `TimelineUI`, `VectorStage`, `AudioWave`, `ChatBubble`
- **7 Curated Themes:** `editorial-light` · `apple-keynote` · `midnight-saas` · `katana-crimson` · `nothing-mono` · `poster-pop` · `cyber-terminal`
- **14 Transitions (`cut` + 13 animated):** `cut` · `fade` · `wipe-up` · `wipe-left` · `iris` · `blinds` · `zoom-punch` · `morph-blur` · `whip-left` · `whip-right` · `whip-up` · `flash-slam` · `split-curtain` · `shutter-slice`
- **5 Built-in Presets:** `editorial-cutout` · `midnight-saas-launch` · `koto-01-spec` · `katana-kinetic-hype` · `ai-product-keynote`

---

## Local Development & Build

```sh
npm install
npm run dev     # Product site + Interactive Studio on http://localhost:3000
npm test        # Run all 5 test suites (32 unit/compile/SSR tests)
npm run lint    # tsc --noEmit
npm run build   # Build production bundle -> dist/
```

---

## Documentation

- [`ENGINE_CONTEXT.md`](./ENGINE_CONTEXT.md) — Ground-truth architecture, exact types, CDP bridge contract, and Go embed spec
- [`V2_5_UPGRADE_MANIFEST.md`](./V2_5_UPGRADE_MANIFEST.md) — Surgical file manifest & Go CLI/MCP merge blueprint
- [`CLI_MCP_CONTRACT.md`](./CLI_MCP_CONTRACT.md) — Chromium CDP + FFmpeg `image2pipe` & `adelay`/`amix` worker specification
- [`SKILL.md`](./SKILL.md) — Agentic Motion Director profiles & self-QA rules

---

MIT License
