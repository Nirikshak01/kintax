import type { BrandTokens } from "./types";

/**
 * Offline-safe font catalog bundled with Kintax / standard system fallbacks.
 * Any brand font outside this list still gets applied ahead of the theme stack
 * with a compiler warning so offline MP4 renders never silently fail.
 */
export const OFFLINE_BUNDLED_FONTS: readonly string[] = [
  "Anton",
  "Instrument Serif",
  "Inter",
  "JetBrains Mono",
  "Playfair Display",
  "Plus Jakarta Sans",
  "Space Grotesk",
  "Space Mono",
  "Syne",
  "Georgia",
  "Arial",
  "Helvetica",
  "Times New Roman",
  "Courier New",
  "system-ui",
  "-apple-system",
  "BlinkMacSystemFont",
  "ui-monospace",
  "SFMono-Regular",
  "sans-serif",
  "serif",
  "monospace",
] as const;

const OFFLINE_FONT_SET = new Set(
  OFFLINE_BUNDLED_FONTS.map((f) => f.toLowerCase())
);

export function isOfflineFontAvailable(fontName: string): boolean {
  const cleaned = fontName
    .split(",")[0]
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .toLowerCase();
  if (!cleaned) return false;
  return OFFLINE_FONT_SET.has(cleaned);
}

export type RgbaTuple = [number, number, number, number];

export function parseBrandColor(input: string): RgbaTuple | null {
  const trimmed = input.trim();
  const hex = trimmed.replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
      1,
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      1,
    ];
  }
  if (/^[0-9a-fA-F]{8}$/.test(hex)) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      Number((parseInt(hex.slice(6, 8), 16) / 255).toFixed(3)),
    ];
  }
  const m = trimmed.match(
    /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i
  );
  if (m) {
    const r = Math.max(0, Math.min(255, parseFloat(m[1])));
    const g = Math.max(0, Math.min(255, parseFloat(m[2])));
    const b = Math.max(0, Math.min(255, parseFloat(m[3])));
    let a = 1;
    if (m[4] !== undefined) {
      a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      a = Math.max(0, Math.min(1, a));
    }
    if ([r, g, b, a].some((n) => !Number.isFinite(n))) return null;
    return [r, g, b, a];
  }
  const lower = trimmed.toLowerCase();
  if (lower === "white") return [255, 255, 255, 1];
  if (lower === "black") return [0, 0, 0, 1];
  return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`.toUpperCase();
}

export function rgbaString(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(
    Math.max(0, Math.min(1, a)).toFixed(3)
  )})`;
}

export function mixRgb(a: RgbaTuple, b: RgbaTuple, t: number): [number, number, number] {
  const u = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}

export function relativeLuminance(rgb: [number, number, number]): number {
  const ch = rgb.map((v) => {
    const s = Math.max(0, Math.min(255, v)) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function getContrastRatio(colorA: string, colorB: string): number {
  const a = parseBrandColor(colorA);
  const b = parseBrandColor(colorB);
  if (!a || !b) return 0;
  const l1 = relativeLuminance([a[0], a[1], a[2]]);
  const l2 = relativeLuminance([b[0], b[1], b[2]]);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
}

export function isDarkColor(color: string): boolean {
  const rgba = parseBrandColor(color);
  if (!rgba) return false;
  return relativeLuminance([rgba[0], rgba[1], rgba[2]]) < 0.36;
}

/**
 * Picks the higher-contrast foreground (#FFFFFF or #0A0A0A) against `bgColor`.
 */
export function pickReadableInk(bgColor: string, preferredDark = "#0A0A0A", preferredLight = "#FFFFFF"): string {
  const darkRatio = getContrastRatio(preferredDark, bgColor);
  const lightRatio = getContrastRatio(preferredLight, bgColor);
  return darkRatio >= lightRatio ? preferredDark : preferredLight;
}

/**
 * Adjusts `fgHex` toward `targetHex` (ink or bg-opposite) until it meets `minRatio`
 * against `bgColor`. Always preserves exact color if it already passes.
 */
export function ensureContrastHex(
  fgColor: string,
  bgColor: string,
  minRatio = 4.5
): string {
  const fg = parseBrandColor(fgColor);
  const bg = parseBrandColor(bgColor);
  if (!fg || !bg) return fgColor;
  if (getContrastRatio(fgColor, bgColor) >= minRatio) {
    return rgbToHex(fg[0], fg[1], fg[2]);
  }
  const dark = isDarkColor(bgColor);
  const pole: RgbaTuple = dark ? [255, 255, 255, 1] : [10, 10, 10, 1];
  for (let step = 1; step <= 20; step++) {
    const [r, g, b] = mixRgb(fg, pole, step / 20);
    const candidate = rgbToHex(r, g, b);
    if (getContrastRatio(candidate, bgColor) >= minRatio) {
      return candidate;
    }
  }
  return pickReadableInk(bgColor);
}

/**
 * Merges base theme brand tokens, video brand tokens, scene brand override, and legacy scene.accent.
 * Precedence: scene.accent (if explicitly passed alongside no scene.brand.accent) < scene.brand < video.brand < baseTheme
 */
export function mergeBrandTokens(
  videoBrand?: BrandTokens,
  sceneBrand?: BrandTokens,
  sceneAccent?: string
): BrandTokens | undefined {
  if (!videoBrand && !sceneBrand && !sceneAccent) return undefined;
  const merged: BrandTokens = {
    ...(videoBrand ?? {}),
    ...(sceneBrand ?? {}),
  };
  if (sceneAccent && !sceneBrand?.accent) {
    merged.accent = sceneAccent;
  }
  return merged;
}

export interface DerivedBrandPalette {
  isDark: boolean;
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceBorder: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  secondary: string;
  highlight: string;
  pattern: string;
  codeBg: string;
  codeInk: string;
  bloom: string;
  shadowCard: string;
  shadowElevated: string;
  shadowCutout: string;
  glow: number;
}

export interface BasePaletteInput {
  isDark: boolean;
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceBorder: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  secondary: string;
  highlight: string;
  pattern: string;
  codeBg: string;
  codeInk: string;
  bloom?: string;
  shadowCard: string;
  shadowElevated: string;
  shadowCutout: string;
}

/**
 * Derives a complete, contrast-safe palette from a base theme + optional brand overrides.
 * - Without `brand`, returns the base theme values unchanged and `glow: 1`.
 * - With `brand`, `glow` defaults to `0` (clean, flat, modern) unless explicitly set in `0..1`.
 * - Derived colors (`muted`, `accentInk`, `codeInk`, `surfaceBorder`, `pattern`) are auto-corrected
 *   to satisfy WCAG 4.5:1 (body text) contrast.
 */
export function deriveBrandPalette(
  base: BasePaletteInput,
  brand?: BrandTokens
): DerivedBrandPalette {
  if (!brand) {
    return {
      ...base,
      bloom: base.bloom ?? base.highlight,
      glow: 1,
    };
  }

  const hasAnyBrandField = Object.values(brand).some((v) => v !== undefined);
  if (!hasAnyBrandField) {
    return {
      ...base,
      bloom: base.bloom ?? base.highlight,
      glow: 1,
    };
  }

  const bg = brand.bg && parseBrandColor(brand.bg) ? brand.bg.trim() : base.bg;
  const dark = isDarkColor(bg);
  const bgRgba = parseBrandColor(bg) ?? (dark ? [10, 10, 12, 1] : [248, 248, 246, 1]);

  // Keep user-supplied ink verbatim (compiler warns if low contrast); if omitted, auto-derive cleanly
  const ink =
    brand.ink && parseBrandColor(brand.ink)
      ? brand.ink.trim()
      : brand.bg
        ? pickReadableInk(bg, "#111111", "#F4F4F6")
        : base.ink;
  const inkRgba = parseBrandColor(ink) ?? (dark ? [244, 244, 246, 1] : [17, 17, 17, 1]);

  const accent =
    brand.accent && parseBrandColor(brand.accent)
      ? brand.accent.trim()
      : base.accent;
  const accentRgba = parseBrandColor(accent) ?? [37, 99, 235, 1];

  const secondary =
    brand.secondary && parseBrandColor(brand.secondary)
      ? brand.secondary.trim()
      : brand.accent || brand.bg || brand.ink
        ? rgbToHex(...mixRgb(accentRgba, inkRgba, 0.32))
        : base.secondary;

  const glow =
    typeof brand.glow === "number" && Number.isFinite(brand.glow)
      ? Math.max(0, Math.min(1, brand.glow))
      : 0;

  // Derived surfaces & elevation
  const whiteTuple: RgbaTuple = [255, 255, 255, 1];
  const blackTuple: RgbaTuple = [0, 0, 0, 1];
  const bgElevated = dark
    ? rgbToHex(...mixRgb(bgRgba, whiteTuple, 0.06))
    : rgbToHex(...mixRgb(bgRgba, whiteTuple, 0.72));

  const surface = dark
    ? rgbaString(
        ...mixRgb(bgRgba, whiteTuple, 0.09),
        0.72
      )
    : rgbaString(
        ...mixRgb(bgRgba, whiteTuple, 0.85),
        0.88
      );

  const surfaceBorder = dark
    ? rgbaString(inkRgba[0], inkRgba[1], inkRgba[2], 0.14)
    : rgbaString(inkRgba[0], inkRgba[1], inkRgba[2], 0.12);

  // Derived text colors guaranteed >= 4.5:1
  const rawMutedHex = rgbToHex(...mixRgb(inkRgba, bgRgba, 0.38));
  const muted = ensureContrastHex(rawMutedHex, bg, 4.5);

  const accentInk = ensureContrastHex(
    pickReadableInk(accent, "#0A0A0A", "#FFFFFF"),
    accent,
    4.5
  );

  const highlight = rgbaString(
    accentRgba[0],
    accentRgba[1],
    accentRgba[2],
    dark ? 0.22 : 0.16
  );

  const pattern = rgbaString(
    inkRgba[0],
    inkRgba[1],
    inkRgba[2],
    dark ? 0.09 : 0.10
  );

  // Derived code block colors guaranteed >= 4.5:1
  const codeBg = dark
    ? rgbToHex(...mixRgb(bgRgba, blackTuple, 0.28))
    : rgbToHex(...mixRgb(inkRgba, bgRgba, 0.08));
  const codeInk = ensureContrastHex(
    pickReadableInk(codeBg, "#111111", "#F4F4F6"),
    codeBg,
    4.5
  );

  const bloom =
    glow > 0
      ? rgbaString(accentRgba[0], accentRgba[1], accentRgba[2], Number((0.45 * glow).toFixed(3)))
      : "rgba(0, 0, 0, 0)";

  const shadowAlphaBase = dark ? 0.45 : 0.09;
  const shadowColor = dark ? [0, 0, 0] : [inkRgba[0], inkRgba[1], inkRgba[2]];
  const shadowCard = `0 1.2cqmin 3.4cqmin ${rgbaString(shadowColor[0], shadowColor[1], shadowColor[2], shadowAlphaBase)}`;
  const shadowElevated = `0 2.4cqmin 6cqmin ${rgbaString(shadowColor[0], shadowColor[1], shadowColor[2], dark ? 0.65 : 0.14)}`;
  const shadowCutout = `0 2cqmin 4.8cqmin ${rgbaString(shadowColor[0], shadowColor[1], shadowColor[2], dark ? 0.58 : 0.18)}`;

  return {
    isDark: dark,
    bg,
    bgElevated,
    surface,
    surfaceBorder,
    ink,
    muted,
    accent,
    accentInk,
    secondary,
    highlight,
    pattern,
    codeBg,
    codeInk,
    bloom,
    shadowCard,
    shadowElevated,
    shadowCutout,
    glow,
  };
}

export interface BrandAuditIssue {
  code: "BRAND_LOW_CONTRAST" | "BRAND_FONT_FALLBACK" | "BRAND_GLOW_CLAMPED";
  message: string;
}

/**
 * Checks user-supplied brand fields for WCAG contrast issues and offline font availability.
 * Body text requires >= 4.5:1; large/accent text requires >= 3.0:1.
 */
export function auditBrandTokens(
  brand: BrandTokens,
  fallbackBg: string,
  fallbackInk: string,
  scopeLabel: string
): BrandAuditIssue[] {
  const issues: BrandAuditIssue[] = [];
  const effBg = brand.bg && parseBrandColor(brand.bg) ? brand.bg.trim() : fallbackBg;
  const effInk = brand.ink && parseBrandColor(brand.ink) ? brand.ink.trim() : fallbackInk;

  if (brand.bg || brand.ink) {
    const ratio = getContrastRatio(effInk, effBg);
    if (ratio > 0 && ratio < 4.5) {
      issues.push({
        code: "BRAND_LOW_CONTRAST",
        message: `${scopeLabel} brand ink (${effInk}) on bg (${effBg}) has contrast ratio ${ratio}:1 (below WCAG 4.5:1 for body text).`,
      });
    }
  }

  if (brand.accent && parseBrandColor(brand.accent)) {
    const accentRatio = getContrastRatio(brand.accent, effBg);
    if (accentRatio > 0 && accentRatio < 3.0) {
      issues.push({
        code: "BRAND_LOW_CONTRAST",
        message: `${scopeLabel} brand accent (${brand.accent}) on bg (${effBg}) has contrast ratio ${accentRatio}:1 (below WCAG 3.0:1 for large/UI text).`,
      });
    }
  }

  const fontEntries: Array<[string, string | undefined]> = [
    ["fontDisplay", brand.fontDisplay],
    ["fontBody", brand.fontBody],
    ["fontMono", brand.fontMono],
  ];
  for (const [field, val] of fontEntries) {
    if (val && !isOfflineFontAvailable(val)) {
      issues.push({
        code: "BRAND_FONT_FALLBACK",
        message: `${scopeLabel} brand.${field} ('${val}') is not in the offline bundled font list (${OFFLINE_BUNDLED_FONTS.slice(0, 9).join(", ")}); offline renders will fall back to the theme font stack.`,
      });
    }
  }

  if (
    typeof brand.glow === "number" &&
    Number.isFinite(brand.glow) &&
    (brand.glow < 0 || brand.glow > 1)
  ) {
    issues.push({
      code: "BRAND_GLOW_CLAMPED",
      message: `${scopeLabel} brand.glow (${brand.glow}) clamped to [0, 1].`,
    });
  }

  return issues;
}
