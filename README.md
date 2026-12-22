<p align="center">
  <img src="public/kintax-logo.svg" alt="Kintax mascot logo" width="112" height="112" />
</p>

# Kintax v3.4.8

**Deterministic OpenUI Lang motion graphics engine your AI agent can direct — live in the browser or zero-disk 1080p MP4 via MCP, powered by Monid (`asset://`).**

Built for the **Burn The Chat OpenUI Buildathon**.

> **Live Studio:** `https://kintax.pages.dev` *(deploy `dist/` on Cloudflare Pages)*
> **Web MCP:** `https://kintax-mcp.kintax-mcp.workers.dev/mcp`

---

## Quick Install

**Linux / macOS:**

```sh
curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh
```

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.ps1 | iex
```

**Web MCP (Remote Connector URL):**

```text
https://kintax-mcp.kintax-mcp.workers.dev/mcp
```

Both installers verify SHA256 `checksums.txt`, register `kintax mcp` with detected AI agents, and offer interactive **Monid** setup (`https://app.monid.ai/?aid=RJPNVMUC` for $1 free signup credit; fallback promo code `MONID-SIGNUP`). You can also connect anytime via `kintax setup monid` or `MONID_API_KEY`.

---

## Why Kintax v3.4.8?

LLMs struggle with After Effects–style coordinate math (`x`, `y`, `width`, `height`) and brittle CSS keyframes. Kintax uses the official **`@openuidev/lang-core`** positional **OpenUI Lang** dialect (`.oui`) and compiles it into a **pure mathematical function of time `f(t)`**:

1. **Official Positional OpenUI Lang & Streaming AST:** Schema-driven parsing via `kintaxLibrary` (`73` typed Zod components), streaming placeholder synthesis, statement-level IDs, and strict Rule 5 validation (`root !== null && errors.length === 0 && unresolved.length === 0`).
2. **Full-Theme Brand Tokens & Motion Presets:** Layer optional `brand: { bg, ink, accent, secondary, fontDisplay, fontBody, fontMono, radius, glow }` onto `Video` or override per `Scene` with WCAG contrast auto-correction and `glow` defaulting to `0` when `brand` is provided. Tune feel with `motion: "calm" | "snappy" | "bouncy"` and optional `--motion-blur` sub-frame blending in `kintax render`.
3. **Semantic Sub-Targets & Live Cursor Choreography:** Target exact interactive sub-parts (`PromptBox:input` / `:submit` / `:chips`, `CommandPill:copy`, `SelectionBox:box` / `:handle-tl|tr|bl|br`, `NodeFlow:node-0..`, `BentoGrid:card-0..`) with `CursorClick`, `CursorDrag`, `Pin`, `Callout`, and `Camera(follow)` — including named Figma-style multiplayer cursor tags (`name`, `color`).
4. **Non-Flow Precision + Zero-Hack Reflow:** Semantic layouts (`CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `CompareSplit`) driven by CSS Container Queries (`cqw` / `cqh`) adapt automatically across `16:9`, `9:16`, and `1:1` (including portrait-native stacked `CommandPill` for long install commands).
5. **Monid `asset://` Registry & 4,500+ Endpoints:** Fetch logos, cutouts, screenshots, and audio via Monid (`kintax assets fetch --provider monid`) into `.kintax/assets/` + `assets.lock.json`, and reference `asset://<id>` cleanly in `.oui`.
6. **Numeric Self-Inspection & Partial Scene Cache:** `kintax inspect --at --json` and `kintax lint --layout --strict` expose exact DOM bounding boxes, `subTargets`, and `timing` (`__KINTAX_INSPECT__()`) so agents fix overlaps/clips numerically before rendering `--scene` / `--draft` / `--cache --resume` chunks.
7. **Built-in TTS, `AudioCue` & EBU R128 Metering:** `kintax tts` (Edge-TTS or ElevenLabs) outputs MP3 + `words.json`, FFmpeg mixes `AudioCue` + sidechain-ducked BGM, and `kintax audio meter --json` verifies `-14 LUFS` broadcast loudness.

---

## OpenUI Lang v3.4 Example

```oui
root = Video("16:9", "linear-obsidian", [s1, s2], {
  fps: 30,
  bgm: "titanium-keynote-pad",
  postFx: { bloom: 0.22, vignette: 0.25, grain: 0.02 }
})

s1 = Scene(3.4, [
  Camera("push-in", 0.3, { follow: "installPill", followZoom: 1.06, followFrom: 0.9 }),
  Backdrop("mesh-glow"),
  CenterStack([heroRich, installPill], { gap: "md" }),
  copyTip,
  copyPointer,
  AudioCue(1.6, "click-confirm")
], { transition: "wipe-up", transitionDuration: 0.35, effects: ["laser-sweep"], sfx: "whoosh-tech" })

heroRich = RichText("**Direct** *cinematic* motion.", { size: "xl", delay: 0.1 })
installPill = CommandPill("curl -fsSL https://raw.githubusercontent.com/Nirikshak01/kintax/main/install.sh | sh", { delay: 0.2 })
copyTip = Pin("installPill", "top-right", [Badge("Copy & Run", "accent")], { gap: 8, delay: 0.35 })
copyPointer = CursorClick("installPill:copy", 1.6, "Copied!", { style: "pointer" })

s2 = Scene(3.0, [
  Backdrop("perspective-grid"),
  CenterStack([LogoRow(["code", "sparkles", "layers"], { style: "pill" }), pipeline])
], { transition: "flash-slam", transitionDuration: 0.3, sfx: "bass-drop" })

pipeline = NodeFlow([
  { label: "Agent", icon: "spark" },
  { label: "Monid", icon: "zap" },
  { label: "FFmpeg", icon: "layers" }
], { beamStyle: "pulse" })
```

---

## Works With Your AI Agent (MCP & CLI)

Connect `kintax mcp` to **Antigravity (AGY)**, **Claude Code**, **Codex**, **OpenCode**, or **Hermes**, and pair with [`SKILL.md`](./SKILL.md):

| CLI / MCP Capability | Purpose |
| --- | --- |
| `kintax doctor --json` / `kintax_doctor` | Verify Chrome/Chromium, FFmpeg filters, Monid key status, and `.kintax/` write access |
| `kintax schema` / `kintax_schema` | Library-generated (`dist/system-prompt.txt`) OpenUI Lang spec & 73-component catalog |
| `kintax validate` / `kintax_validate` | Rule 5 AST validation, coordinate checks, unresolved refs, brand contrast warnings, and timing diagnostics |
| `kintax lint --layout --strict` / `kintax_lint_layout` | Deterministic overlap, clipping, safe-area, and `target`/`follow` checks across all scenes |
| `kintax inspect --at --json` / `kintax_inspect_layout` | Exact `__KINTAX_INSPECT__()` DOM bounding boxes + `4x2` contact sheet QA |
| `kintax still --at <t1,t2>` / `kintax_still_at` | Capture exact-timestamp PNG frames in one warm Chromium session |
| `kintax render` / `kintax_render` | Zero-disk CDP -> FFmpeg MP4 export (`--scene`, `--range`, `--draft`, `--cache`, `--resume`, `--motion-blur`) |
| `kintax assets` / `kintax_assets` | Search 300+ SFX/BGM or fetch live logos/photos/audio via Monid (`asset://`) |
| `kintax tts` / `kintax audio meter` | Edge-TTS or ElevenLabs voiceover + `words.json` and EBU R128 loudness metering |

---

## 73 Components · 14 Themes · 32 Transitions · 28 Enters · 23 Effects · 3 Motion Presets

- **Core & PostFX:** `Video` (`brand`, `motion`, `postFx`, `bpm`, `autoSfx`), `Scene` (`brand`, `motion`, `flashColor`, `bgAsset`, `accent`, `effects`, `autoSfx`), `Camera` (`keyframes`, `whip-zoom`, `shakeAt`, `follow`, `spotlight`), `Backdrop` (19 variants), `MediaBg`, `GlowOrb`, `AudioCue`, `SubtitleTrack`
- **Layouts & Precision:** `CenterStack`, `Split`, `BentoGrid`, `PosterGrid`, `CompareSplit`, `Overlay` (`world` / `screen`), `Pin`, `SafeZone`, `DeviceFrame`, `SketchAnnotate`, `SelectionBox` (`resize`, `hideChromeAt`)
- **Typography, Media & Motion Modules:** `KineticText`, `RichText`, `DepthStack`, `Badge`, `Icon`, `LogoRow`, `CommandPill` (`layout: "auto"|"inline"|"stacked"`), `PromptBox`, `Callout`, `Ticker`, `MediaCutout`, `VideoClip`, `MetricCounter`, `Chart`, `CodeBlock`, `CursorClick` (`name`, `color`), `CursorDrag`, `NodeFlow`, `TimelineUI`, `VectorStage`, `AudioWave`, `ChatBubble`
- **Pro Showcase Packs:** Neon/AI/SaaS UI (`NeonBorderBox`, `AIGlowPrompt`, `SparkleMorph`, `HorizonBeam`, `ChecklistCard`, `ContextActionBar`, `CTABanner`, `GlassCard`), 3D Spatial (`OrbitCarousel`, `CylinderCarousel`, `InspectorPanel`, `CardFan3D`, `ParallaxLayer`, `TiltStage3D`), Kinetic Type & Swiss (`VariableType`, `EchoTypeStack`, `WaveText`, `MaskRevealText`, `MotionTrailShape`, `SwissGridFrame`, `KineticCounter`, `StaggeredGridMask`), and Video Editor/Ads (`MicroLoader`, `LowerThird`, `ChapterCard`, `HookBanner`, `WordHighlightCaptions`, `ProgressRibbon`, `PiPFrame`, `SplitScreenClip`, `SocialProofCard`, `WatermarkBadge`)
- **14 Curated Themes:** `editorial-light` · `apple-keynote` · `midnight-saas` · `katana-crimson` · `nothing-mono` · `poster-pop` · `cyber-terminal` · `linear-obsidian` · `swiss-minimal` · `editorial-serif` · `bold-ad-pop` · `luxury-gold` · `blueprint-tech` · `retro-synth`
- **12 Built-in Presets:** `editorial-cutout` · `midnight-saas-launch` · `koto-01-spec` · `katana-kinetic-hype` · `ai-product-keynote` · `live-agent-workflow` · `canvas-resize-demo` · `v34-motion-reel` · `v342-director-cut` · `v344-neon-spatial` · `v346-kinetic-editor` · `v348-director-cut`

---

## Local Development & Build

```sh
npm install
npm run dev          # Product site + Interactive Studio on http://localhost:3000
npm test             # Run all test suites (OpenUI Lang + Renderer + Presets + SSR)
npm run lint         # tsc --noEmit
npm run build        # Build production bundle -> dist/ (also writes dist/system-prompt.txt)
make prepare-embed   # Sync dist/ + SKILL.md into internal/embed/
go test ./...        # Run all Go CLI, MCP, render, config, and TTS tests
```

---

MIT License
