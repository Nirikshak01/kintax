# KINTAX v3.4.8 — Color Audit & Theme Compliance Baseline

Generated during Phase 0 prior to tokenizing components.

## Environment & Baseline Screenshot Status

- **Repository status:** This workspace is not a Git repository (`fatal: not a git repository`), so branch `v3.4.8` and per-phase commits could not be executed here.
- **Host RAM:** ~4.0 GiB total / ~3.4 GiB available (0 swap).
- **Screenshot baseline (blocked in container):** Neither `go` nor headless Chromium (`chromium`, `chromium-browser`, `google-chrome`) is installed in this environment. Running `kintax regress` or capturing 16:9 / 9:16 PNG stills requires a local build with Go + Chromium:
  ```bash
  make build && ./kintax regress --aspects 16:9,9:16 --out ./baselines/v3.4.7
  ```
- **What WAS audited directly:** Static scan of every hex, `rgb(a)`, `hsl(a)`, and named CSS color across `packages/renderer/components/`, `packages/renderer/core/` (excluding `themes.ts` theme definitions), `packages/renderer/presets.ts`, and `src/index.css`.

## Summary

- **Total hardcoded color occurrences:** 489 lines containing 617 color literals across 49 files.
- **Component/helper files with hardcoded colors:** 45
- **Intentional non-theme exceptions (to allowlist in Phase 2):**
  - `packages/renderer/components/KintaxLogo.tsx` — Official Kintax brand mascot SVG.
  - `packages/renderer/components/AgentLogos.tsx` — Third-party brand logos (if present).
  - `packages/renderer/components/Stage.tsx` — `AnnotateOverlay` developer wireframe debug boxes (`data-annotate-overlay`).
  - `packages/renderer/components/ProEffectsLayer.tsx` — Subtle film/vignette/letterbox optical blacks (`#000000`) & photographic neutral white flares where optically required, though tinted flares & glows must obey `var(--kx-accent)` / `var(--kx-glow)`.
  - `packages/renderer/components/DeviceFrame.tsx` — Physical hardware bezel shadows/traffic-light macOS dots (window chrome semantics; frame surface/screen obeys theme).
  - User-provided media (`VideoClip`, `MediaBg`, `MediaCutout`, `PiPFrame` media pixels).

## Components & Props Ignoring the Active Theme (Pre-Phase 2)

| File | Occurrences | Issue |
| --- | ---: | --- |
| `packages/renderer/components/ProEffectsLayer.tsx` | 40 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/AIGlowPrompt.tsx` | 38 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/OrbitCarousel.tsx` | 26 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/ChecklistCard.tsx` | 21 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/InspectorPanel.tsx` | 21 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/ContextActionBar.tsx` | 20 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/DeviceFrame.tsx` | 19 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/CommandPill.tsx` | 16 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/CardFan3D.tsx` | 14 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/ChatBubble.tsx` | 14 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/surface.ts` | 14 | Does not read `--kx-*` or `themeTokens` directly |
| `packages/renderer/components/CTABanner.tsx` | 13 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/CylinderCarousel.tsx` | 13 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/MetricCounter.tsx` | 13 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/NeonBorderBox.tsx` | 13 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/CodeBlock.tsx` | 12 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/PromptBox.tsx` | 12 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/Badge.tsx` | 11 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/GlassCard.tsx` | 11 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 11 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/CursorClick.tsx` | 10 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/SocialProofCard.tsx` | 10 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/VideoClip.tsx` | 9 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/SubtitleTrack.tsx` | 8 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/HookBanner.tsx` | 7 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/LowerThird.tsx` | 7 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/Scene.tsx` | 7 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/SparkleMorph.tsx` | 7 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/ChapterCard.tsx` | 6 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/SelectionBox.tsx` | 6 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/MediaCutout.tsx` | 5 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/PiPFrame.tsx` | 5 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/Stage.tsx` | 5 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/Backdrop.tsx` | 4 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/HorizonBeam.tsx` | 4 | Does not read `--kx-*` or `themeTokens` directly |
| `packages/renderer/components/Chart.tsx` | 3 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/TimelineUI.tsx` | 3 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/KintaxLogo.tsx` | 2 | Does not read `--kx-*` or `themeTokens` directly |
| `packages/renderer/components/ProgressRibbon.tsx` | 2 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/SplitScreenClip.tsx` | 2 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/SwissGridFrame.tsx` | 2 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/TiltStage3D.tsx` | 2 | Does not read `--kx-*` or `themeTokens` directly |
| `packages/renderer/components/VectorStage.tsx` | 2 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/WatermarkBadge.tsx` | 2 | Uses some theme tokens but still contains hardcoded literals |
| `packages/renderer/components/Callout.tsx` | 1 | Uses some theme tokens but still contains hardcoded literals |

### Props That Historically Ignored Active Theme / Glow Scaling
- `AIGlowPrompt`: Hardcoded cool blue/purple/cyan border gradient & halo ignores `--kx-accent` / `--kx-glow`.
- `NeonBorderBox`: Box-shadow glow intensity ignores `--kx-glow` scaling (should default to crisp border when `brand.glow === 0`).
- `HorizonBeam`: Radial/linear beam uses fixed rgba glows instead of `--kx-accent` / `--kx-secondary` scaled by `--kx-glow`.
- `SparkleMorph`: Star tint / glow shadows ignore `--kx-glow`.
- `Video`: No `brand` token override object and no `motion` preset (`"calm" | "snappy" | "bouncy"`).
- `Scene`: Supports single `accent` string only; no full `brand` override object.
- `stage.css`: `.kx-pattern-paper`, `.kx-vignette`, `.kx-pattern-aurora`, `.kx-viewfinder`, `.kx-outline-stroke` contain literal fallback colors or fixed terracotta paper tint (`rgba(217, 119, 87, 0.08)`).
- `presets.ts`: `flashColor`, `color`, `accent`, and `glowColor` literals inside demo scripts (intentional per-preset styling vs. theme defaults).

## Full Hardcoded Color Inventory

| File | Line | Color(s) | Purpose | Target Token |
| --- | ---: | --- | --- | --- |
| `packages/renderer/components/AIGlowPrompt.tsx` | 44 | `#3B82F6` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 54 | `rgba(20, 22, 29, 0.9), rgba(12, 13, 18, 0.94)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 55 | `rgba(255, 255, 255, 0.94), rgba(248, 250, 252, 0.98)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 59 | `rgba(255, 255, 255, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 60 | `rgba(15, 23, 42, 0.09)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 62 | `rgba(0, 0, 0, 0.48), rgba(255,255,255,0.12)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 63 | `rgba(15, 23, 42, 0.08), rgba(255,255,255,0.95)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 107 | `#F8FAFC, #0F172A` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 117 | `#FFFFFF, #0F172A` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 152 | `rgba(255, 255, 255, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 153 | `rgba(15, 23, 42, 0.07)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 164 | `rgba(255, 255, 255, 0.07), rgba(15, 23, 42, 0.04)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 165 | `rgba(255, 255, 255, 0.12), rgba(15, 23, 42, 0.08)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 166 | `#CBD5E1, #475569` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 182 | `rgba(255, 255, 255, 0.06), rgba(15, 23, 42, 0.04)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 183 | `rgba(255, 255, 255, 0.11), rgba(15, 23, 42, 0.08)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 184 | `#E2E8F0, #1E293B` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 202 | `rgba(255, 255, 255, 0.06), rgba(15, 23, 42, 0.04)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 203 | `rgba(255, 255, 255, 0.11), rgba(15, 23, 42, 0.08)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 204 | `#CBD5E1, #475569` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/AIGlowPrompt.tsx` | 222 | `rgba(255, 255, 255, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 223 | `rgba(15, 23, 42, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/AIGlowPrompt.tsx` | 224 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/Backdrop.tsx` | 168 | `rgba(255,42,59,0.28)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/components/Backdrop.tsx` | 169 | `rgba(255,42,59,0.28)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/components/Backdrop.tsx` | 207 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Backdrop.tsx` | 248 | `rgba(255,255,255,0.16)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/Badge.tsx` | 42 | `#10B981` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/Badge.tsx` | 43 | `#03140B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/Badge.tsx` | 45 | `#03140B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Badge.tsx` | 48 | `rgba(245, 158, 11, 0.15)` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/Badge.tsx` | 49 | `#D97706` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/Badge.tsx` | 50 | `rgba(245, 158, 11, 0.35)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/Badge.tsx` | 51 | `#F59E0B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Badge.tsx` | 54 | `rgba(239, 68, 68, 0.14)` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/Badge.tsx` | 55 | `#EF4444` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/Badge.tsx` | 56 | `rgba(239, 68, 68, 0.35)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/Badge.tsx` | 57 | `#EF4444` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CTABanner.tsx` | 19 | `#2563EB, #3B82F6, #60A5FA` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/CTABanner.tsx` | 33 | `rgba(37, 99, 235, 0.42), rgba(255,255,255,0.4)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CTABanner.tsx` | 52 | `rgba(255,255,255,0.34)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/CTABanner.tsx` | 76 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CTABanner.tsx` | 78 | `rgba(255,255,255,0.9)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CTABanner.tsx` | 99 | `#FFFFFF` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CTABanner.tsx` | 106 | `rgba(255,255,255,0.75)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CTABanner.tsx` | 110 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CTABanner.tsx` | 124 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CTABanner.tsx` | 136 | `rgba(255, 255, 255, 0.86)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/Callout.tsx` | 380 | `#FFFFFF` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CardFan3D.tsx` | 8 | `#0F172A` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 9 | `#1D4ED8` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 10 | `#7C3AED` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 11 | `#BE123C` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 12 | `#0F766E` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 13 | `#EA580C` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 102 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CardFan3D.tsx` | 112 | `rgba(255, 255, 255, 0.42)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 113 | `rgba(255, 255, 255, 0.16)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 116 | `rgba(0, 0, 0, 0.45), rgba(0, 0, 0, 0.2)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 117 | `rgba(0, 0, 0, 0.28)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CardFan3D.tsx` | 153 | `rgba(15,23,42,0.06), rgba(15,23,42,0.72)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ChapterCard.tsx` | 27 | `#070B12` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChapterCard.tsx` | 70 | `rgba(255,255,255,0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChapterCard.tsx` | 71 | `rgba(15,23,42,0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChapterCard.tsx` | 72 | `#CBD5E1` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/ChapterCard.tsx` | 87 | `#F8FAFC` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/ChapterCard.tsx` | 99 | `#94A3B8` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/Chart.tsx` | 110 | `#F59E0B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Chart.tsx` | 111 | `#8B5CF6` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Chart.tsx` | 447 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 92 | `rgba(12, 13, 18, 0.88), rgba(255, 255, 255, 0.92)` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/ChatBubble.tsx` | 94 | `rgba(255, 255, 255, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 95 | `rgba(20, 20, 19, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 97 | `#F8FAFC, #141413` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/ChatBubble.tsx` | 124 | `#94A3B8, #6B6860` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/ChatBubble.tsx` | 176 | `rgba(255, 255, 255, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 177 | `rgba(20, 20, 19, 0.06)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 229 | `rgba(255, 255, 255, 0.07)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 230 | `rgba(20, 20, 19, 0.05)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 232 | `rgba(255, 255, 255, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChatBubble.tsx` | 233 | `rgba(20, 20, 19, 0.1)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 25 | `#FFFFFF, rgba(18, 19, 24, 0.94)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/ChecklistCard.tsx` | 27 | `rgba(255, 255, 255, 0.1)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 28 | `rgba(15, 23, 42, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 30 | `rgba(0, 0, 0, 0.52)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 31 | `rgba(15, 23, 42, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 47 | `#F8FAFC, #0F172A` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/ChecklistCard.tsx` | 50 | `rgba(255, 255, 255, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 51 | `rgba(15, 23, 42, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 84 | `rgba(255, 255, 255, 0.05)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 85 | `rgba(15, 23, 42, 0.04)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 90 | `rgba(255, 255, 255, 0.1)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 91 | `rgba(15, 23, 42, 0.1)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 105 | `rgba(255, 255, 255, 0.34)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 106 | `rgba(15, 23, 42, 0.28)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ChecklistCard.tsx` | 120 | `#FFFFFF` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/ChecklistCard.tsx` | 141 | `#F8FAFC, #111827` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/ChecklistCard.tsx` | 155 | `#F8FAFC, #111827` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CodeBlock.tsx` | 53 | `#64748B` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CodeBlock.tsx` | 55 | `#34D399` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CodeBlock.tsx` | 57 | `#FBBF24` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CodeBlock.tsx` | 59 | `#38BDF8` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CodeBlock.tsx` | 61 | `#C084FC` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CodeBlock.tsx` | 214 | `rgba(255, 255, 255, 0.14)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CodeBlock.tsx` | 236 | `rgba(255, 255, 255, 0.08)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CodeBlock.tsx` | 237 | `rgba(255, 255, 255, 0.03)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CodeBlock.tsx` | 246 | `#FF5F56` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CodeBlock.tsx` | 255 | `#FFBD2E` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CodeBlock.tsx` | 264 | `#27C93F` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/CodeBlock.tsx` | 325 | `rgba(56, 189, 248, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 116 | `#141413, #FFFFFF` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/CommandPill.tsx` | 117 | `#F7F5F0, #141413` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 119 | `rgba(247, 245, 240, 0.16)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 120 | `rgba(20, 20, 19, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 121 | `#D97757` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/components/CommandPill.tsx` | 124 | `rgba(16, 185, 129, 0.22)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 127 | `rgba(16, 185, 129, 0.18)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 129 | `rgba(255, 255, 255, 0.09)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 130 | `rgba(20, 20, 19, 0.06)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 132 | `rgba(16, 185, 129, 0.45)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 136 | `rgba(255, 255, 255, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 137 | `rgba(20, 20, 19, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 139 | `#10B981` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CommandPill.tsx` | 141 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 30 | `rgba(20, 22, 28, 0.88), rgba(255, 255, 255, 0.88)` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/ContextActionBar.tsx` | 32 | `rgba(255, 255, 255, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 33 | `rgba(15, 23, 42, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 35 | `rgba(0, 0, 0, 0.45), rgba(255,255,255,0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 36 | `rgba(15, 23, 42, 0.09), rgba(255,255,255,0.95)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 53 | `#2563EB` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/ContextActionBar.tsx` | 73 | `rgba(255, 255, 255, 0.05)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 74 | `rgba(15, 23, 42, 0.035)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 78 | `rgba(255, 255, 255, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 79 | `rgba(15, 23, 42, 0.06)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 81 | `rgba(255,255,255,${isDark ? "0.18" : "0.85"})` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/ContextActionBar.tsx` | 84 | `#FFFFFF, #0F172A` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 85 | `#CBD5E1, #475569` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ContextActionBar.tsx` | 93 | `#E2E8F0, #334155` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CursorClick.tsx` | 222 | `rgba(0,0,0,0.45)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CursorClick.tsx` | 253 | `#FFFFFF` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CursorClick.tsx` | 255 | `rgba(0,0,0,0.35)` | CSS fallback (highlight) | var(--kx-highlight) |
| `packages/renderer/components/CursorClick.tsx` | 272 | `rgba(0,0,0,0.42)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CursorClick.tsx` | 277 | `#FFFFFF` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/CursorClick.tsx` | 278 | `#FFFFFF, #0A0A0A` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CursorClick.tsx` | 316 | `#0A0A0A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CursorClick.tsx` | 317 | `rgba(255,255,255,0.88)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CursorClick.tsx` | 318 | `rgba(0,0,0,0.35)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CylinderCarousel.tsx` | 8 | `#0F172A` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 9 | `#1E293B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 10 | `#334155` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 11 | `#1D4ED8` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 12 | `#0E7490` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 13 | `#7C3AED` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 14 | `#BE123C` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 15 | `#047857` | Color literal | var(--kx-*) token |
| `packages/renderer/components/CylinderCarousel.tsx` | 121 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CylinderCarousel.tsx` | 129 | `rgba(255, 255, 255, 0.2)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CylinderCarousel.tsx` | 130 | `rgba(0, 0, 0, 0.36)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/CylinderCarousel.tsx` | 164 | `#020617` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/CylinderCarousel.tsx` | 179 | `rgba(255,255,255,0)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/DeviceFrame.tsx` | 64 | `#0B0E14, #FFFFFF` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/DeviceFrame.tsx` | 65 | `#141923, #F1F5F9` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/DeviceFrame.tsx` | 67 | `rgba(255, 255, 255, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/DeviceFrame.tsx` | 68 | `rgba(15, 23, 42, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/DeviceFrame.tsx` | 69 | `#F8FAFC, #0F172A` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/DeviceFrame.tsx` | 92 | `#1E293B, #CBD5E1` | Color literal | var(--kx-*) token |
| `packages/renderer/components/DeviceFrame.tsx` | 95 | `rgba(0, 0, 0, 0.28), rgba(0, 0, 0, 0.16)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/DeviceFrame.tsx` | 123 | `rgba(255,255,255,0.16), rgba(255,255,255,0.02)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/DeviceFrame.tsx` | 144 | `#020617, #0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/DeviceFrame.tsx` | 166 | `#FF5F56` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/DeviceFrame.tsx` | 174 | `#FFBD2E` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/DeviceFrame.tsx` | 182 | `#27C93F` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/GlassCard.tsx` | 19 | `rgba(18, 22, 34, 0.48), rgba(255, 255, 255, 0.52)` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/GlassCard.tsx` | 30 | `rgba(255,255,255,${(borderOp * 0.85), rgba(255,255,255,0.02), rgba(255,255,255,${(borderOp * 0.45)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/GlassCard.tsx` | 33 | `rgba(255, 255, 255, ${borderOp.toFixed(3)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/GlassCard.tsx` | 35 | `rgba(255,255,255,0.32), rgba(0,0,0,0.44)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/GlassCard.tsx` | 36 | `rgba(255,255,255,0.88), rgba(15,23,42,0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/GlassCard.tsx` | 53 | `rgba(255,255,255,0.5)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/HookBanner.tsx` | 15 | `#EF4444` | Color literal | var(--kx-*) token |
| `packages/renderer/components/HookBanner.tsx` | 17 | `#00F5FF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/HookBanner.tsx` | 21 | `rgba(239, 68, 68, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/HookBanner.tsx` | 23 | `rgba(0, 245, 255, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/HookBanner.tsx` | 43 | `rgba(0, 0, 0, 0.22)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/HookBanner.tsx` | 58 | `#05070B, #FFFFFF` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/HorizonBeam.tsx` | 12 | `#3B82F6, #93C5FD, #60A5FA` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/HorizonBeam.tsx` | 55 | `rgba(255,255,255,0.92)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/InspectorPanel.tsx` | 35 | `rgba(17, 19, 24, 0.96), rgba(255, 255, 255, 0.97)` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/InspectorPanel.tsx` | 36 | `rgba(255, 255, 255, 0.1), rgba(15, 23, 42, 0.1)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/InspectorPanel.tsx` | 37 | `#F3F4F6, #0F172A` | Color literal | var(--kx-*) token |
| `packages/renderer/components/InspectorPanel.tsx` | 38 | `rgba(203, 213, 225, 0.62), rgba(51, 65, 85, 0.65)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/InspectorPanel.tsx` | 39 | `rgba(255, 255, 255, 0.1), rgba(15, 23, 42, 0.1)` | Surface tint / overlay | var(--kx-surface) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/InspectorPanel.tsx` | 52 | `rgba(0, 0, 0, 0.52), rgba(255,255,255,0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/InspectorPanel.tsx` | 53 | `rgba(15, 23, 42, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/InspectorPanel.tsx` | 89 | `rgba(255,255,255,0.2), rgba(15,23,42,0.18)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/InspectorPanel.tsx` | 97 | `rgba(255,255,255,0.2), rgba(15,23,42,0.18)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/InspectorPanel.tsx` | 197 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/InspectorPanel.tsx` | 198 | `rgba(0,0,0,0.45)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/InspectorPanel.tsx` | 234 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/InspectorPanel.tsx` | 235 | `rgba(0,0,0,0.35)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/KintaxLogo.tsx` | 19 | `#141413, #F7F5F0` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 21 | `rgba(15, 23, 42, 0.65)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 22 | `rgba(255, 255, 255, 0.72)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 27 | `#0B0E14` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 28 | `#FAF9F6` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 30 | `rgba(15, 17, 23, 0.94)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 31 | `rgba(255, 255, 255, 0.96)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/LowerThird.tsx` | 61 | `rgba(0, 0, 0, 0.28)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MediaCutout.tsx` | 164 | `rgba(0, 0, 0, 0.24), rgba(0, 0, 0, 0.14)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/MediaCutout.tsx` | 242 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MediaCutout.tsx` | 248 | `rgba(20, 20, 19, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MediaCutout.tsx` | 321 | `#141413` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/MetricCounter.tsx` | 56 | `#34D399, #047857` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 57 | `#FDA4AF, #DC2626` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 102 | `rgba(16, 185, 129, 0.22)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 103 | `rgba(16, 185, 129, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 106 | `rgba(244, 63, 94, 0.22)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 107 | `rgba(239, 68, 68, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 112 | `rgba(52, 211, 153, 0.45)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 113 | `rgba(5, 150, 105, 0.3)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 116 | `rgba(253, 164, 175, 0.45)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 117 | `rgba(220, 38, 38, 0.3)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/MetricCounter.tsx` | 134 | `#CBD5E1` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/NeonBorderBox.tsx` | 9 | `#60A5FA` | Color literal | var(--kx-*) token |
| `packages/renderer/components/NeonBorderBox.tsx` | 10 | `#3B82F6` | Color literal | var(--kx-*) token |
| `packages/renderer/components/NeonBorderBox.tsx` | 11 | `#93C5FD` | Color literal | var(--kx-*) token |
| `packages/renderer/components/NeonBorderBox.tsx` | 12 | `#64748B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/NeonBorderBox.tsx` | 13 | `#3B82F6` | Color literal | var(--kx-*) token |
| `packages/renderer/components/NeonBorderBox.tsx` | 73 | `rgba(20, 22, 29, 0.9), rgba(12, 13, 18, 0.94)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/NeonBorderBox.tsx` | 74 | `rgba(255, 255, 255, 0.92), rgba(248, 250, 252, 0.96)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/NeonBorderBox.tsx` | 78 | `rgba(255,255,255,0.14), rgba(0,0,0,0.42)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/NeonBorderBox.tsx` | 79 | `rgba(255,255,255,0.92), rgba(15,23,42,0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 8 | `#E11D48` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 9 | `#111827` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 10 | `#2563EB` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 11 | `#D9F99D` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 12 | `#0F172A` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 13 | `#F97316` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 14 | `#64748B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 15 | `#14B8A6` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 16 | `#9333EA` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 17 | `#F43F5E` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 18 | `#1E293B` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 19 | `#FACC15` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 126 | `#D9F99D` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/OrbitCarousel.tsx` | 127 | `#FACC15` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/OrbitCarousel.tsx` | 128 | `#FFFFFF` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/OrbitCarousel.tsx` | 129 | `#F8FAFC` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/OrbitCarousel.tsx` | 130 | `#E2E8F0` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/OrbitCarousel.tsx` | 143 | `#0F172A, #FFFFFF` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/OrbitCarousel.tsx` | 151 | `rgba(0, 0, 0, 0.28), rgba(0, 0, 0, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 152 | `rgba(0, 0, 0, 0.12)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 219 | `rgba(9, 10, 15, 0.72)` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/OrbitCarousel.tsx` | 220 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/OrbitCarousel.tsx` | 256 | `rgba(0,0,0,0.65)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/OrbitCarousel.tsx` | 257 | `rgba(255,255,255,0.85)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PiPFrame.tsx` | 72 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/PiPFrame.tsx` | 75 | `rgba(255,255,255,0.65)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/PiPFrame.tsx` | 77 | `rgba(0,0,0,0.45)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PiPFrame.tsx` | 78 | `rgba(0,0,0,0.45)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PiPFrame.tsx` | 104 | `rgba(255,255,255,0.7)` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 195 | `#000` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 197 | `#000` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 213 | `rgba(255,255,255,0.85)` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 228 | `rgba(255,0,76,0.12), rgba(0,228,255,0.12)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 241 | `rgba(255,146,72,0.34), rgba(255,94,98,0.16), rgba(168,85,247,0.22)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 255 | `rgba(0,0,0,0.24), rgba(0,0,0,0.24), rgba(255,0,0,0.025), rgba(0,255,0,0.025), rgba(0,120,255,0.025)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 268 | `rgba(0,0,0,0.78)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 294 | `rgba(255,0,85,0.22), rgba(0,240,255,0.22)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 304 | `rgba(255,255,255,0.06), rgba(255,255,255,0.06)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 328 | `rgba(255,255,255,0.12)` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 411 | `rgba(255,255,255,0.45)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ProEffectsLayer.tsx` | 427 | `rgba(56,189,248,0.42), rgba(255,255,255,0.92), rgba(251,191,36,0.42)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 442 | `rgba(255,104,48,0.22), rgba(220,38,38,0.14)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 443 | `rgba(255,90,40,0.22)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 461 | `rgba(0,0,0,0.24), rgba(0,0,0,0.24)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 476 | `rgba(255,0,102,0.18), rgba(255,214,0,0.12), rgba(0,224,255,0.16), rgba(124,58,237,0.22)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 490 | `rgba(255,255,255,0.08), rgba(255,255,255,0.08)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 504 | `rgba(251,146,60,0.18), rgba(14,116,144,0.24)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 517 | `rgba(0,0,0,0.74)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 529 | `rgba(255,255,255,0.11)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 531 | `#000` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProEffectsLayer.tsx` | 533 | `#000` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/ProgressRibbon.tsx` | 68 | `rgba(255,255,255,0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/ProgressRibbon.tsx` | 69 | `rgba(15,23,42,0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PromptBox.tsx` | 136 | `rgba(18, 19, 26, 0.92), rgba(255, 255, 255, 0.96)` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/PromptBox.tsx` | 137 | `#F8FAFC, #141413` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PromptBox.tsx` | 141 | `rgba(255, 255, 255, 0.16)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PromptBox.tsx` | 142 | `rgba(20, 20, 19, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PromptBox.tsx` | 248 | `rgba(255, 255, 255, 0.08)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PromptBox.tsx` | 249 | `rgba(20, 20, 19, 0.06)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/PromptBox.tsx` | 250 | `rgba(255, 255, 255, 0.12), rgba(20, 20, 19, 0.1)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/PromptBox.tsx` | 283 | `#10B981` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/components/PromptBox.tsx` | 284 | `#03140B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/components/Scene.tsx` | 70 | `#000` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Scene.tsx` | 71 | `#000` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Scene.tsx` | 85 | `#000` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Scene.tsx` | 86 | `#000` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Scene.tsx` | 685 | `#000, #000` | Color literal | var(--kx-*) token |
| `packages/renderer/components/Scene.tsx` | 715 | `#000` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/SelectionBox.tsx` | 224 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SelectionBox.tsx` | 227 | `rgba(0,0,0,0.22)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/SelectionBox.tsx` | 244 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SelectionBox.tsx` | 250 | `rgba(0,0,0,0.18)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/SelectionBox.tsx` | 268 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SelectionBox.tsx` | 275 | `rgba(0,0,0,0.18)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/SocialProofCard.tsx` | 7 | `#E2E8F0` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SocialProofCard.tsx` | 8 | `#EF4444` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SocialProofCard.tsx` | 9 | `#F97316` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SocialProofCard.tsx` | 10 | `#FACC15` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SocialProofCard.tsx` | 36 | `rgba(17, 20, 28, 0.94)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SocialProofCard.tsx` | 37 | `rgba(255, 255, 255, 0.97)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SocialProofCard.tsx` | 41 | `rgba(0, 0, 0, 0.24)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/SocialProofCard.tsx` | 58 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SocialProofCard.tsx` | 109 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SocialProofCard.tsx` | 117 | `#FACC15` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SparkleMorph.tsx` | 70 | `#FFFFFF` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/SparkleMorph.tsx` | 71 | `#3B82F6` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/components/SparkleMorph.tsx` | 101 | `#FFFFFF` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/SparkleMorph.tsx` | 155 | `#2563EB` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/SparkleMorph.tsx` | 156 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SparkleMorph.tsx` | 157 | `rgba(255,255,255,0.28)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/SparkleMorph.tsx` | 161 | `rgba(255,255,255,0.32)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/SplitScreenClip.tsx` | 31 | `rgba(9, 10, 15, 0.76)` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/components/SplitScreenClip.tsx` | 32 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/Stage.tsx` | 74 | `#22D3EE, #FF6B4A` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/Stage.tsx` | 75 | `rgba(34,211,238,0.08), rgba(255,107,74,0.07)` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/components/Stage.tsx` | 101 | `#09090B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SubtitleTrack.tsx` | 51 | `rgba(10, 12, 18, 0.82)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SubtitleTrack.tsx` | 52 | `rgba(20, 20, 19, 0.86)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SubtitleTrack.tsx` | 87 | `rgba(255, 255, 255, 0.14)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SubtitleTrack.tsx` | 89 | `rgba(0, 0, 0, 0.25)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SubtitleTrack.tsx` | 96 | `#F8FAFC` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/SubtitleTrack.tsx` | 98 | `rgba(0,0,0,0.65)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SubtitleTrack.tsx` | 124 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SubtitleTrack.tsx` | 125 | `rgba(255, 255, 255, 0.72)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SwissGridFrame.tsx` | 20 | `rgba(255, 255, 255, ${hairlineOp})` | Color literal | var(--kx-*) token |
| `packages/renderer/components/SwissGridFrame.tsx` | 21 | `rgba(15, 23, 42, ${hairlineOp})` | Color literal | var(--kx-*) token |
| `packages/renderer/components/TiltStage3D.tsx` | 78 | `rgba(0,0,0,0.34), rgba(0,0,0,0)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/TimelineUI.tsx` | 23 | `#38BDF8` | Color literal | var(--kx-*) token |
| `packages/renderer/components/TimelineUI.tsx` | 24 | `#A855F7` | Color literal | var(--kx-*) token |
| `packages/renderer/components/TimelineUI.tsx` | 244 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/VectorStage.tsx` | 293 | `#FFFFFF` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/VectorStage.tsx` | 381 | `#FFFFFF` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/VideoClip.tsx` | 33 | `#1E1D1B, #141413, #26211D` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/VideoClip.tsx` | 34 | `#F7F5F0` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/VideoClip.tsx` | 60 | `#D97757` | Color literal | var(--kx-*) token |
| `packages/renderer/components/VideoClip.tsx` | 68 | `#F7F5F0` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/VideoClip.tsx` | 77 | `#D97757` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/components/VideoClip.tsx` | 88 | `rgba(0, 0, 0, ${dim})` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/VideoClip.tsx` | 260 | `rgba(0, 0, 0, ${node.dim})` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/components/WatermarkBadge.tsx` | 33 | `rgba(9, 10, 15, 0.5)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WatermarkBadge.tsx` | 34 | `rgba(255, 255, 255, 0.55)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 60 | `rgba(9, 10, 15, 0.82)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 91 | `#FACC15` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 93 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 96 | `#00F5FF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 97 | `#E2E8F0` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 103 | `#FFFFFF` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 105 | `rgba(255,255,255,0.9)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 106 | `rgba(255,255,255,0.52)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 140 | `rgba(0, 245, 255, 0.78)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/WordHighlightCaptions.tsx` | 142 | `rgba(0,0,0,0.85), rgba(0,0,0,0.5)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/surface.ts` | 138 | `rgba(255,255,255,0.10), rgba(255,255,255,0.03), rgba(14,16,24,0.48)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/surface.ts` | 139 | `rgba(255,255,255,0.68), rgba(255,255,255,0.34)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/components/surface.ts` | 145 | `rgba(255,255,255,0.16)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/surface.ts` | 146 | `rgba(255,255,255,0.55)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/surface.ts` | 148 | `rgba(255,255,255,0.28), rgba(255,255,255,0.04), rgba(0,0,0,0.42)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/surface.ts` | 149 | `rgba(255,255,255,0.85), rgba(15,23,42,0.10)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/surface.ts` | 158 | `rgba(255,255,255,0.24)` | Color literal | var(--kx-*) token |
| `packages/renderer/components/surface.ts` | 159 | `rgba(15,23,42,0.22)` | Color literal | var(--kx-*) token |
| `packages/renderer/core/camera.ts` | 318 | `rgba(0, 0, 0, ${(clampedDim * 0.55), rgba(0, 0, 0, ${clampedDim.toFixed(3)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/core/stage.css` | 16 | `#F7F5F0` | CSS fallback (bg) | var(--kx-bg) |
| `packages/renderer/core/stage.css` | 17 | `#141413` | CSS fallback (ink) | var(--kx-ink) |
| `packages/renderer/core/stage.css` | 169 | `rgba(0, 0, 0, 0.08)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 170 | `rgba(0, 0, 0, 0.08)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 178 | `rgba(10, 10, 10, 0.18)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 188 | `rgba(10, 10, 10, 0.15)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 200 | `rgba(0, 0, 0, 0.07)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 201 | `rgba(0, 0, 0, 0.07)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 208 | `rgba(255, 255, 255, 0.55)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/core/stage.css` | 209 | `rgba(217, 119, 87, 0.08)` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/core/stage.css` | 212 | `rgba(20, 20, 19, 0.015)` | Color literal | var(--kx-*) token |
| `packages/renderer/core/stage.css` | 213 | `rgba(20, 20, 19, 0.015)` | Color literal | var(--kx-*) token |
| `packages/renderer/core/stage.css` | 222 | `#22D3EE` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 223 | `#10B981` | CSS fallback (secondary) | var(--kx-secondary) |
| `packages/renderer/core/stage.css` | 224 | `rgba(34, 211, 238, 0.15)` | CSS fallback (highlight) | var(--kx-highlight) |
| `packages/renderer/core/stage.css` | 236 | `rgba(0, 0, 0, 0.28)` | Color literal | var(--kx-*) token |
| `packages/renderer/core/stage.css` | 278 | `#F8FAFC` | CSS fallback (ink) | var(--kx-ink) |
| `packages/renderer/core/stage.css` | 293 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 298 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 299 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 300 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 301 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 306 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 307 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 308 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 309 | `#FF2A3B` | CSS fallback (accent) | var(--kx-accent) |
| `packages/renderer/core/stage.css` | 318 | `#000000` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/core/stage.css` | 328 | `#070608` | CSS fallback (bg) | var(--kx-bg) |
| `packages/renderer/core/stage.css` | 331 | `rgba(255, 42, 59, 0.2)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/stage.css` | 332 | `rgba(255, 42, 59, 0.2)` | CSS fallback (pattern) | var(--kx-pattern) |
| `packages/renderer/core/video.ts` | 178 | `rgba(255,255,255,0.22)` | Border / stroke | var(--kx-surface-border) or color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/core/video.ts` | 212 | `rgba(0, 0, 0, 0.45)` | Shadow / elevation | var(--kx-shadow-*) / color-mix(in srgb, var(--kx-ink) ...) |
| `packages/renderer/presets.ts` | 47 | `#D97757` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 138 | `#22D3EE, #10B981` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 165 | `#10B981` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 263 | `#FF3B30` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 312 | `#FF2A3B` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 367 | `#FF2A3B` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 397 | `#0A84FF, #BF5AF2` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 508 | `#10FF88` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 581 | `#5E6AD2` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 588 | `#5E6AD2` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 654 | `#5E6AD2` | Background / fill | var(--kx-bg-elevated) / var(--kx-surface) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 655 | `#FFFFFF` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 713 | `#5E6AD2, #22D3EE` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 731 | `#5E6AD2` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 753 | `#22D3EE` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 758 | `#D97757` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 773 | `#10B981` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 791 | `#10B981` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 813 | `#F43F5E, #22D3EE` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 850 | `#22D3EE` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 872 | `#22D3EE` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 878 | `#D97757` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 894 | `#10B981` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 913 | `#10B981` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 949 | `#3B82F6, #93C5FD, #60A5FA` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 950 | `#FFFFFF, #3B82F6` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 953 | `#60A5FA, #3B82F6, #93C5FD, #475569` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 966 | `#3B82F6` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 988 | `#3B82F6` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 989 | `#60A5FA` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 990 | `#94A3B8` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 994 | `#2563EB, #3B82F6, #60A5FA` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1017 | `rgba(18, 22, 32, 0.56)` | Color literal | var(--kx-*) token |
| `packages/renderer/presets.ts` | 1022 | `#111827` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1023 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1024 | `#F1F5F9` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1025 | `#1E293B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1026 | `#334155` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1027 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1045 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1046 | `#1E293B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1047 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1048 | `#334155` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1060 | `#3B82F6` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1071 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1072 | `#1E293B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1073 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1074 | `#334155` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1085 | `#2563EB, #3B82F6, #60A5FA` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1136 | `#475569` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1170 | `#0F172A, #2563EB, #64748B` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1179 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1207 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1209 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1246 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1277 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1278 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1279 | `#475569` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1280 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1281 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1282 | `#64748B` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1300 | `#0F172A` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1309 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1321 | `#FFFFFF, #3B82F6` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1322 | `#3B82F6, #93C5FD, #60A5FA` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1324 | `#3B82F6` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1326 | `#60A5FA, #3B82F6, #93C5FD, #475569` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1341 | `#60A5FA` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 1342 | `#3B82F6` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 1343 | `#3B82F6` | Preset script color literal | brand tokens / remove hardcoded accent |
| `packages/renderer/presets.ts` | 1347 | `#2563EB, #3B82F6, #60A5FA` | Glow / gradient / bloom | color-mix(in srgb, var(--kx-accent) ...) * var(--kx-glow) |
| `packages/renderer/presets.ts` | 1363 | `#111827` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1364 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1365 | `#1E293B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1366 | `#334155` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1374 | `#3B82F6` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1384 | `#111827` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1385 | `#2563EB` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1386 | `#F1F5F9` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1387 | `#1E293B` | Foreground / dark ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1388 | `#334155` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1391 | `#3B82F6` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1399 | `#E2E8F0` | Foreground / light ink | var(--kx-ink) / var(--kx-accent-ink) |
| `packages/renderer/presets.ts` | 1400 | `#3B82F6` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1401 | `#60A5FA` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
| `packages/renderer/presets.ts` | 1403 | `#3B82F6` | Text / icon color | var(--kx-ink) / var(--kx-muted) / var(--kx-accent) |
