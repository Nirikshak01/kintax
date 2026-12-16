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

## Why Kintax?

LLMs struggle with After Effects–style coordinate math (`x`, `y`, `width`, `height`) and brittle CSS keyframes. Kintax compiles a compact, coordinate-free **OpenUI Lang v2** (`.oui`) script into a **pure mathematical function of time `f(t)`**:

1. **Zero Coordinates, Infinite Reflow:** Semantic layouts (`CenterStack`, `Split`, `BentoGrid`, `PosterGrid`) driven by CSS Container Queries (`cqw` / `cqh`) automatically adapt the exact same `.oui` script across `16:9`, `9:16`, and `1:1`.
2. **100% Deterministic Frame Rendering:** Analytical harmonic springs, Rough.js SVG strokes, scramble typography, SVG charts, and `<video>` trims are computed purely from `t`—zero CSS `@keyframes`, zero `requestAnimationFrame` drift inside scenes.
3. **Zero-Disk CDP → FFmpeg Pipe:** Headless Chromium seeks `?headless=1` frame-by-frame via `window.__KINTAX_SEEK__(t)` and pipes MJPEG frames directly into FFmpeg `stdin` (`0 KB` temp PNGs) with mixed SFX (`adelay` + `amix`), ducked BGM, and synced voiceover.

---

## OpenUI Lang v2 Example

```oui
root = Video(aspect="9:16", theme="editorial-light", fps=30, bgm="warm-analog-pulse", scenes=[s1, s2])

s1 = Scene(
  duration=3.2s,
  transition="cut",
  sfx="whoosh-soft",
  children=[
    Camera(motion="push-in", intensity=0.45),
    Backdrop(variant="paper-grain"),
    CenterStack(
      gap="md",
      children=[
        Badge("ISSUE 04", tone="accent", delay=0.05s),
        SketchAnnotate(
          shape="underline",
          color="#D97757",
          delay=0.35s,
          children=[
            KineticText(
              "Craft motion that feels human.",
              variant="hero",
              highlight="feels human",
              enter="mask-rise",
              delay=0.15s
            )
          ]
        )
      ]
    )
  ]
)

s2 = Scene(
  duration=3.5s,
  transition="wipe-up",
  transitionDuration=450ms,
  sfx="shutter-click",
  children=[
    Backdrop(variant="swiss-grid"),
    Split(
      ratio="50-50",
      direction="auto",
      left=[MediaCutout(query="minimalist ceramic studio travertine desk", shape="polaroid", tilt=-2.5, kenBurns=true)],
      right=[MetricCounter(from=0, to=60, suffix="fps", label="Deterministic Render")]
    )
  ]
)
```

---

## Works With Your AI Agent (MCP)

Connect `kintax mcp` to **Antigravity (AGY)**, **Claude Code**, **Codex**, **OpenCode**, or **Hermes**, and pair with [`SKILL.md`](./SKILL.md):

| MCP Tool | Purpose |
| --- | --- |
| `kintax_schema` | Compact (~650 tokens) OpenUI Lang v2 spec & 20-component cheat-sheet |
| `kintax_validate` | Streaming-safe AST validation, coordinate checks, and timing diagnostics |
| `kintax_inspect` | Renders an 8-frame `4x2` Contact Sheet for autonomous visual QA |
| `kintax_render` | Zero-disk Chromium CDP → FFmpeg 1080p MP4 export with SFX, BGM & voiceover |
| `kintax_assets` | Queries 300+ SFX, 20+ BGM tracks & cutout photography from your audio manifest |
| `kintax_voiceover` | Generates Edge-TTS narration + word-level karaoke `SubtitleTrack` timings |

---

## 20 Built-in Components · 4 Curated Themes · 8 Transitions

- **Core & Environment:** `Video`, `Scene`, `Camera`, `Backdrop`, `GlowOrb`, `SubtitleTrack`
- **Container-Query Layouts:** `CenterStack`, `Split`, `BentoGrid`, `PosterGrid`
- **Typography, Media & Data:** `KineticText`, `Badge`, `Ticker`, `SketchAnnotate`, `MediaCutout`, `VideoClip`, `MetricCounter`, `Chart`, `DeviceFrame`, `CodeBlock`
- **Themes:** `editorial-light` · `nothing-mono` · `midnight-saas` · `poster-pop`
- **Transitions:** `cut` · `fade` · `wipe-up` · `wipe-left` · `iris` · `blinds` · `zoom-punch` · `morph-blur`

---

## Local Development & Build

```sh
# Install dependencies
npm install

# Start web product site + interactive Studio Playground on http://localhost:3000
npm run dev

# Run unit tests (language compiler, physics, transitions, presets)
npx --yes tsx --test \
  packages/lang/lang.test.ts \
  packages/renderer/core/core.test.ts \
  packages/renderer/components/batch1.test.ts \
  packages/renderer/components/batch2.test.ts \
  packages/renderer/presets.test.ts

# Typecheck & build production bundle (dist/ for Cloudflare Pages or Go embed)
npm run lint && npm run build
```

---

## Documentation & Architecture

- [`ENGINE_CONTEXT.md`](./ENGINE_CONTEXT.md) — Ground-truth architecture, exact types, CDP bridge contract, and Go embed spec
- [`CLI_MCP_CONTRACT.md`](./CLI_MCP_CONTRACT.md) — Chromium CDP + FFmpeg `image2pipe` & `adelay`/`amix` worker specification
- [`SKILL.md`](./SKILL.md) — Motion-director choreography and self-QA rules for AI agents

---

MIT License
