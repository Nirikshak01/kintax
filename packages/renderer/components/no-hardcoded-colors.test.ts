import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = [
  path.join(ROOT, "packages/renderer/components"),
  path.join(ROOT, "packages/renderer/core"),
];

/**
 * Intentional, explicitly allowlisted non-theme color literals.
 * Each entry must have a clear architectural reason.
 */
const ALLOWLIST: Array<{ file: string; pattern: RegExp; reason: string }> = [
  {
    file: "packages/renderer/components/KintaxLogo.tsx",
    pattern: /^#(141413|F7F5F0)$/i,
    reason: "Official Kintax brand logo mark ink tones",
  },
  {
    file: "packages/renderer/components/DeviceFrame.tsx",
    pattern: /^#(FF5F56|FFBD2E|27C93F)$/i,
    reason: "Standard macOS window chrome traffic-light dots",
  },
  {
    file: "packages/renderer/components/CodeBlock.tsx",
    pattern: /^#(FF5F56|FFBD2E|27C93F)$/i,
    reason: "Standard macOS window chrome traffic-light dots",
  },
  {
    file: "packages/renderer/components/Stage.tsx",
    pattern: /^(#22D3EE|#FF6B4A|#09090B|rgba\(34,211,238,0\.08\)|rgba\(255,107,74,0\.07\))$/i,
    reason: "AnnotateOverlay debug bounding boxes (never exported in MP4)",
  },
];

// Optical pure neutrals allowed for CSS masks, shadows, vignettes, letterbox bars, and specular highlights
const OPTICAL_NEUTRAL_RE =
  /^(#(?:000|000000|fff|ffffff)|rgba?\(\s*(?:0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\s*(?:,\s*[\d.]+)?\s*\))$/i;

const COLOR_LITERAL_RE =
  /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;

const violations: string[] = [];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full));
    } else if (
      /\.(ts|tsx|css)$/.test(entry.name) &&
      !entry.name.includes(".test.") &&
      entry.name !== "themes.ts"
    ) {
      out.push(full);
    }
  }
  return out;
}

for (const dir of SCAN_DIRS) {
  for (const filePath of walk(dir)) {
    const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split("\n");

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
        return;
      }

      if (line.includes("--kx-font-sans")) {
        violations.push(`${rel}:${idx + 1} uses undefined --kx-font-sans (use --kx-font-body)`);
      }

      const matches = line.match(COLOR_LITERAL_RE);
      if (!matches) return;

      for (const token of matches) {
        if (OPTICAL_NEUTRAL_RE.test(token)) continue;
        // Skip template expressions inside rgba() like rgba(255,255,255,${alpha})
        if (
          /^rgba\(\s*(?:0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\s*,/i.test(token)
        ) {
          continue;
        }
        // Skip SVG element IDs or URL hashes like url(#foo)
        if (/^#[a-zA-Z]/.test(token) && !/^#[0-9a-fA-F]{3,8}$/.test(token)) continue;
        const allowed = ALLOWLIST.some(
          (rule) => rule.file === rel && rule.pattern.test(token)
        );
        if (!allowed) {
          violations.push(`${rel}:${idx + 1} un-allowlisted color literal "${token}"`);
        }
      }
    });
  }
}

assert.equal(
  violations.length,
  0,
  `Found un-allowlisted hardcoded colors / font vars:\n${violations.join("\n")}`
);

console.log("no-hardcoded-colors tests passed: 0 violations across renderer components & core.");
