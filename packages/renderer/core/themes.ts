import type { CSSProperties } from "react";
import type { ThemeName } from "../../lang/types";

export interface ThemeTokens {
  name: ThemeName;
  label: string;
  isDark: boolean;
  colors: {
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
  };
  fonts: {
    display: string;
    body: string;
    mono: string;
    googleFontsUrl: string;
  };
  typography: {
    displayWeight: number;
    bodyWeight: number;
    displayTracking: string;
    bodyTracking: string;
    displayLineHeight: number;
  };
  radii: {
    card: string;
    pill: string;
    media: string;
  };
  shadows: {
    card: string;
    elevated: string;
    cutout: string;
  };
  grainOpacity: number;
  cssVars: CSSProperties;
}

function buildCssVars(theme: Omit<ThemeTokens, "cssVars">): CSSProperties {
  return {
    "--kx-bg": theme.colors.bg,
    "--kx-bg-elevated": theme.colors.bgElevated,
    "--kx-surface": theme.colors.surface,
    "--kx-surface-border": theme.colors.surfaceBorder,
    "--kx-ink": theme.colors.ink,
    "--kx-muted": theme.colors.muted,
    "--kx-accent": theme.colors.accent,
    "--kx-accent-ink": theme.colors.accentInk,
    "--kx-secondary": theme.colors.secondary,
    "--kx-highlight": theme.colors.highlight,
    "--kx-pattern": theme.colors.pattern,
    "--kx-code-bg": theme.colors.codeBg,
    "--kx-code-ink": theme.colors.codeInk,
    "--kx-bloom": theme.colors.bloom ?? theme.colors.highlight,
    "--kx-font-display": theme.fonts.display,
    "--kx-font-body": theme.fonts.body,
    "--kx-font-mono": theme.fonts.mono,
    "--kx-display-weight": String(theme.typography.displayWeight),
    "--kx-body-weight": String(theme.typography.bodyWeight),
    "--kx-display-tracking": theme.typography.displayTracking,
    "--kx-body-tracking": theme.typography.bodyTracking,
    "--kx-display-lh": String(theme.typography.displayLineHeight),
    "--kx-radius-card": theme.radii.card,
    "--kx-radius-pill": theme.radii.pill,
    "--kx-radius-media": theme.radii.media,
    "--kx-shadow-card": theme.shadows.card,
    "--kx-shadow-elevated": theme.shadows.elevated,
    "--kx-shadow-cutout": theme.shadows.cutout,
    "--kx-grain-opacity": String(theme.grainOpacity),
  } as CSSProperties;
}

const EDITORIAL_LIGHT_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "editorial-light",
  label: "Editorial Light",
  isDark: false,
  colors: {
    bg: "#F7F5F0",
    bgElevated: "#FFFFFF",
    surface: "rgba(255, 255, 255, 0.85)",
    surfaceBorder: "rgba(20, 20, 19, 0.10)",
    ink: "#141413",
    muted: "#6B6860",
    accent: "#D97757",
    accentInk: "#FFFFFF",
    secondary: "#2F5E4E",
    highlight: "rgba(217, 119, 87, 0.22)",
    pattern: "rgba(20, 20, 19, 0.08)",
    codeBg: "#1C1B19",
    codeInk: "#F4F1EA",
  },
  fonts: {
    display: "'Instrument Serif', 'Playfair Display', Georgia, serif",
    body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 500,
    bodyWeight: 500,
    displayTracking: "-0.025em",
    bodyTracking: "-0.01em",
    displayLineHeight: 1.02,
  },
  radii: {
    card: "1.6cqmin",
    pill: "999px",
    media: "1.8cqmin",
  },
  shadows: {
    card: "0 1.2cqmin 3.6cqmin rgba(20, 20, 19, 0.07)",
    elevated: "0 2.4cqmin 6cqmin rgba(20, 20, 19, 0.12)",
    cutout: "0 2.2cqmin 4.8cqmin rgba(20, 20, 19, 0.16)",
  },
  grainOpacity: 0.045,
};

const NOTHING_MONO_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "nothing-mono",
  label: "Nothing Mono",
  isDark: false,
  colors: {
    bg: "#F4F4F2",
    bgElevated: "#FFFFFF",
    surface: "#ECECE9",
    surfaceBorder: "rgba(10, 10, 10, 0.16)",
    ink: "#0A0A0A",
    muted: "#5C5C58",
    accent: "#FF3B30",
    accentInk: "#FFFFFF",
    secondary: "#0A0A0A",
    highlight: "rgba(255, 59, 48, 0.18)",
    pattern: "rgba(10, 10, 10, 0.16)",
    codeBg: "#0A0A0A",
    codeInk: "#F4F4F2",
  },
  fonts: {
    display: "'Space Mono', 'JetBrains Mono', monospace",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'Space Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Inter:wght@400;500;600;700&display=swap",
  },
  typography: {
    displayWeight: 700,
    bodyWeight: 500,
    displayTracking: "-0.03em",
    bodyTracking: "0em",
    displayLineHeight: 1.04,
  },
  radii: {
    card: "0.8cqmin",
    pill: "999px",
    media: "1cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(10, 10, 10, 0.14)",
    elevated: "0 1.4cqmin 3.2cqmin rgba(10, 10, 10, 0.12)",
    cutout: "0 1.6cqmin 3.6cqmin rgba(10, 10, 10, 0.18)",
  },
  grainOpacity: 0.03,
};

const MIDNIGHT_SAAS_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "midnight-saas",
  label: "Midnight SaaS",
  isDark: true,
  colors: {
    bg: "#07090F",
    bgElevated: "#0E1320",
    surface: "rgba(255, 255, 255, 0.05)",
    surfaceBorder: "rgba(255, 255, 255, 0.12)",
    ink: "#F8FAFC",
    muted: "#94A3B8",
    accent: "#22D3EE",
    accentInk: "#041218",
    secondary: "#10B981",
    highlight: "rgba(34, 211, 238, 0.20)",
    pattern: "rgba(255, 255, 255, 0.08)",
    codeBg: "rgba(15, 23, 42, 0.85)",
    codeInk: "#E2E8F0",
  },
  fonts: {
    display: "'Space Grotesk', 'Inter', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 700,
    bodyWeight: 500,
    displayTracking: "-0.03em",
    bodyTracking: "0.005em",
    displayLineHeight: 1.05,
  },
  radii: {
    card: "1.8cqmin",
    pill: "999px",
    media: "1.8cqmin",
  },
  shadows: {
    card: "0 1.4cqmin 4cqmin rgba(0, 0, 0, 0.45)",
    elevated: "0 2.6cqmin 6.4cqmin rgba(0, 0, 0, 0.65)",
    cutout: "0 2cqmin 5cqmin rgba(0, 0, 0, 0.6)",
  },
  grainOpacity: 0.035,
};

const POSTER_POP_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "poster-pop",
  label: "Poster Pop",
  isDark: false,
  colors: {
    bg: "#FFFFFF",
    bgElevated: "#F8FAFC",
    surface: "#FFFFFF",
    surfaceBorder: "#0A0A0A",
    ink: "#0A0A0A",
    muted: "#475569",
    accent: "#2563EB",
    accentInk: "#FFFFFF",
    secondary: "#BEF264",
    highlight: "#BEF264",
    pattern: "rgba(10, 10, 10, 0.12)",
    codeBg: "#0A0A0A",
    codeInk: "#BEF264",
  },
  fonts: {
    display: "'Syne', 'Anton', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'Space Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Anton&family=Inter:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap",
  },
  typography: {
    displayWeight: 800,
    bodyWeight: 600,
    displayTracking: "-0.035em",
    bodyTracking: "-0.01em",
    displayLineHeight: 0.96,
  },
  radii: {
    card: "1.2cqmin",
    pill: "999px",
    media: "1.2cqmin",
  },
  shadows: {
    card: "0.7cqmin 0.7cqmin 0 #0A0A0A",
    elevated: "1.1cqmin 1.1cqmin 0 #E11D48",
    cutout: "0.9cqmin 0.9cqmin 0 #2563EB",
  },
  grainOpacity: 0.025,
};

const KATANA_CRIMSON_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "katana-crimson",
  label: "Katana Crimson",
  isDark: true,
  colors: {
    bg: "#070608",
    bgElevated: "#120D10",
    surface: "rgba(255, 255, 255, 0.045)",
    surfaceBorder: "rgba(255, 42, 59, 0.28)",
    ink: "#F8FAFC",
    muted: "#A19CA8",
    accent: "#FF2A3B",
    accentInk: "#FFFFFF",
    secondary: "#F59E0B",
    highlight: "rgba(255, 42, 59, 0.24)",
    pattern: "rgba(255, 42, 59, 0.16)",
    codeBg: "#0D0A0C",
    codeInk: "#FFE4E6",
    bloom: "rgba(255, 42, 59, 0.55)",
  },
  fonts: {
    display: "'Anton', 'Syne', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Anton&family=Syne:wght@700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 800,
    bodyWeight: 500,
    displayTracking: "-0.02em",
    bodyTracking: "0em",
    displayLineHeight: 0.94,
  },
  radii: {
    card: "0.7cqmin",
    pill: "999px",
    media: "0.9cqmin",
  },
  shadows: {
    card: "0 1.4cqmin 4.2cqmin rgba(0, 0, 0, 0.65)",
    elevated: "0 2.4cqmin 6.4cqmin rgba(255, 42, 59, 0.22)",
    cutout: "0 2cqmin 5.2cqmin rgba(0, 0, 0, 0.72)",
  },
  grainOpacity: 0.045,
};

const APPLE_KEYNOTE_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "apple-keynote",
  label: "Apple Keynote",
  isDark: true,
  colors: {
    bg: "#050507",
    bgElevated: "#111216",
    surface: "rgba(255, 255, 255, 0.06)",
    surfaceBorder: "rgba(255, 255, 255, 0.14)",
    ink: "#F5F5F7",
    muted: "#A1A1A6",
    accent: "#0A84FF",
    accentInk: "#FFFFFF",
    secondary: "#BF5AF2",
    highlight: "rgba(10, 132, 255, 0.22)",
    pattern: "rgba(255, 255, 255, 0.07)",
    codeBg: "#0D0E12",
    codeInk: "#F5F5F7",
    bloom: "rgba(10, 132, 255, 0.45)",
  },
  fonts: {
    display: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 700,
    bodyWeight: 500,
    displayTracking: "-0.02em",
    bodyTracking: "-0.008em",
    displayLineHeight: 1.02,
  },
  radii: {
    card: "2.0cqmin",
    pill: "999px",
    media: "2.2cqmin",
  },
  shadows: {
    card: "0 1.6cqmin 4.8cqmin rgba(0, 0, 0, 0.55)",
    elevated: "0 3cqmin 7.5cqmin rgba(0, 0, 0, 0.72)",
    cutout: "0 2.2cqmin 5.6cqmin rgba(0, 0, 0, 0.65)",
  },
  grainOpacity: 0.02,
};

const CYBER_TERMINAL_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "cyber-terminal",
  label: "Cyber Terminal",
  isDark: true,
  colors: {
    bg: "#040A07",
    bgElevated: "#091510",
    surface: "rgba(16, 255, 136, 0.05)",
    surfaceBorder: "rgba(16, 255, 136, 0.24)",
    ink: "#E4FCEC",
    muted: "#74A88B",
    accent: "#10FF88",
    accentInk: "#03140B",
    secondary: "#22D3EE",
    highlight: "rgba(16, 255, 136, 0.20)",
    pattern: "rgba(16, 255, 136, 0.14)",
    codeBg: "#020604",
    codeInk: "#10FF88",
    bloom: "rgba(16, 255, 136, 0.48)",
  },
  fonts: {
    display: "'Space Grotesk', 'JetBrains Mono', sans-serif",
    body: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    mono: "'JetBrains Mono', 'Space Mono', ui-monospace, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap",
  },
  typography: {
    displayWeight: 700,
    bodyWeight: 500,
    displayTracking: "-0.025em",
    bodyTracking: "0.01em",
    displayLineHeight: 1.03,
  },
  radii: {
    card: "0.9cqmin",
    pill: "999px",
    media: "0.9cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(16, 255, 136, 0.22), 0 1.4cqmin 3.6cqmin rgba(0, 0, 0, 0.65)",
    elevated: "0 0 2.8cqmin rgba(16, 255, 136, 0.18), 0 2.2cqmin 5.4cqmin rgba(0, 0, 0, 0.78)",
    cutout: "0 1.8cqmin 4.4cqmin rgba(0, 0, 0, 0.7)",
  },
  grainOpacity: 0.035,
};

export const THEMES: Record<ThemeName, ThemeTokens> = {
  "editorial-light": {
    ...EDITORIAL_LIGHT_BASE,
    cssVars: buildCssVars(EDITORIAL_LIGHT_BASE),
  },
  "nothing-mono": {
    ...NOTHING_MONO_BASE,
    cssVars: buildCssVars(NOTHING_MONO_BASE),
  },
  "midnight-saas": {
    ...MIDNIGHT_SAAS_BASE,
    cssVars: buildCssVars(MIDNIGHT_SAAS_BASE),
  },
  "poster-pop": {
    ...POSTER_POP_BASE,
    cssVars: buildCssVars(POSTER_POP_BASE),
  },
  "katana-crimson": {
    ...KATANA_CRIMSON_BASE,
    cssVars: buildCssVars(KATANA_CRIMSON_BASE),
  },
  "apple-keynote": {
    ...APPLE_KEYNOTE_BASE,
    cssVars: buildCssVars(APPLE_KEYNOTE_BASE),
  },
  "cyber-terminal": {
    ...CYBER_TERMINAL_BASE,
    cssVars: buildCssVars(CYBER_TERMINAL_BASE),
  },
};

export function getTheme(name: ThemeName): ThemeTokens {
  return THEMES[name] ?? THEMES["editorial-light"];
}

/**
 * Idempotently injects Google Fonts stylesheet for a theme into document.head.
 */
export function ensureThemeFonts(theme: ThemeTokens): void {
  if (typeof document === "undefined") return;
  const linkId = `kintax-font-${theme.name}`;
  if (document.getElementById(linkId)) return;

  const link = document.createElement("link");
  link.id = linkId;
  link.rel = "stylesheet";
  link.href = theme.fonts.googleFontsUrl;
  document.head.appendChild(link);
}
