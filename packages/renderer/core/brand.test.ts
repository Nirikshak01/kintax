import assert from "node:assert/strict";
import { compileOpenUI } from "../../lang/compiler";
import {
  auditBrandTokens,
  deriveBrandPalette,
  getContrastRatio,
} from "../../lang/brand";
import { getTheme, resolveBrandTheme } from "./themes";

// 1. Without brand: base theme and glow=1 are untouched
const baseEditorial = getTheme("editorial-light");
const untouched = resolveBrandTheme(baseEditorial);
assert.equal(untouched.glow ?? 1, 1, "Theme without brand should keep default glow=1");
assert.equal(
  (untouched.cssVars as Record<string, string>)["--kx-glow"],
  "1"
);
assert.equal(untouched.colors.bg, baseEditorial.colors.bg);

// 2. With brand: glow defaults to 0, full palette derived & CSS vars updated
const customBrand = resolveBrandTheme(baseEditorial, {
  bg: "#F4F4F2",
  ink: "#111111",
  accent: "#E10600",
  secondary: "#1E3A8A",
  fontDisplay: "Inter",
  radius: 16,
});
assert.equal(customBrand.glow, 0, "Brand override should default glow to 0");
assert.equal(
  (customBrand.cssVars as Record<string, string>)["--kx-glow"],
  "0"
);
assert.equal(customBrand.colors.bg, "#F4F4F2");
assert.equal(customBrand.colors.ink, "#111111");
assert.equal(customBrand.colors.accent, "#E10600");
assert.equal(customBrand.colors.secondary, "#1E3A8A");
assert.equal(customBrand.radii.card, "16px");
assert.ok(customBrand.fonts.display.includes("Inter"));
assert.ok(
  getContrastRatio(customBrand.colors.ink, customBrand.colors.bg) >= 4.5,
  "Derived ink/bg contrast must be >= 4.5:1"
);
assert.ok(
  getContrastRatio(customBrand.colors.accentInk, customBrand.colors.accent) >= 4.5,
  "Derived accentInk/accent contrast must be >= 4.5:1"
);

// 3. Precedence: scene.brand > video.brand > theme; legacy scene.accent still overrides accent
const sceneOverride = resolveBrandTheme(
  baseEditorial,
  { bg: "#0B1220", ink: "#F1F5F9", accent: "#38BDF8", glow: 0.4 },
  { bg: "#111827", glow: 0.8 },
  "#A3E635"
);
assert.equal(sceneOverride.colors.bg, "#111827");
assert.equal(sceneOverride.colors.ink, "#F1F5F9");
assert.equal(sceneOverride.colors.accent, "#A3E635");
assert.equal(sceneOverride.glow, 0.8);

// 4. Explicit low-contrast pair triggers audit warning; derived muted auto-corrects to >= 4.5:1
const audit = auditBrandTokens(
  { bg: "#FFFFFF", ink: "#CCCCCC", accent: "#FFE600", fontDisplay: "NonExistentBrandFont" },
  "#FFFFFF",
  "#111111",
  "Video"
);
assert.ok(
  audit.some((w) => w.code === "BRAND_LOW_CONTRAST"),
  "Low-contrast user pair should emit BRAND_LOW_CONTRAST"
);
assert.ok(
  audit.some((w) => w.code === "BRAND_FONT_FALLBACK"),
  "Unbundled font should emit BRAND_FONT_FALLBACK"
);

const derivedDark = deriveBrandPalette(
  {
    isDark: true,
    bg: "#07090F",
    bgElevated: "#0E1320",
    surface: "rgba(255,255,255,0.05)",
    surfaceBorder: "rgba(255,255,255,0.12)",
    ink: "#F8FAFC",
    muted: "#94A3B8",
    accent: "#22D3EE",
    accentInk: "#041218",
    secondary: "#10B981",
    highlight: "rgba(34,211,238,0.2)",
    pattern: "rgba(255,255,255,0.08)",
    codeBg: "#0B0E14",
    codeInk: "#F8FAFC",
    shadowCard: "none",
    shadowElevated: "none",
    shadowCutout: "none",
  },
  { bg: "#09090B", accent: "#A3E635" }
);
assert.ok(
  getContrastRatio(derivedDark.muted, derivedDark.bg) >= 4.5,
  "Derived muted text on dark bg must meet >= 4.5:1"
);

// 5. Compiler integration: parses brand & motion on Video and brand on Scene, emits warnings
const compiled = compileOpenUI(`
t1 = KineticText("Hello Brand", "hero")
s1 = Scene(3.0, [t1], { brand: { accent: "#E10600" } })
root = Video("16:9", "editorial-light", [s1], {
  motion: "snappy",
  brand: { bg: "#F4F4F2", ink: "#111111", fontDisplay: "Inter", radius: 12, glow: 0 }
})
`);
assert.equal(compiled.errors.length, 0, JSON.stringify(compiled.errors));
assert.equal(compiled.motion, "snappy");
assert.equal(compiled.brand?.bg, "#F4F4F2");
assert.equal(compiled.brand?.glow, 0);
assert.equal(compiled.scenes[0]?.brand?.accent, "#E10600");

// 6. Compiler warns on low contrast, unbundled font, and clamped glow
const compiledWarn = compileOpenUI(`
t1 = KineticText("Warn Check", "hero")
s1 = Scene(2.5, [t1])
root = Video("16:9", "editorial-light", [s1], {
  brand: { bg: "#FFFFFF", ink: "#EEEEEE", fontDisplay: "MysteryFontXYZ", glow: 2.5 }
})
`);
const codes = new Set(compiledWarn.warnings.map((w) => w.code));
assert.ok(codes.has("BRAND_LOW_CONTRAST"), `Expected BRAND_LOW_CONTRAST, got ${[...codes]}`);
assert.ok(codes.has("BRAND_FONT_FALLBACK"), `Expected BRAND_FONT_FALLBACK, got ${[...codes]}`);
assert.ok(codes.has("BRAND_GLOW_CLAMPED"), `Expected BRAND_GLOW_CLAMPED, got ${[...codes]}`);
assert.equal(compiledWarn.brand?.glow, 1, "Glow > 1 must clamp to 1");

console.log("brand tests passed: 6 suites verified.");
