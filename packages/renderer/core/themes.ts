import type { CSSProperties } from "react";
import type { BrandTokens, ThemeName } from "../../lang/types";
import { deriveBrandPalette, mergeBrandTokens } from "../../lang/brand";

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
  glow?: number;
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
    "--kx-glow": String(theme.glow ?? 1),
    "--kx-success": theme.isDark ? "#34D399" : "#047857",
    "--kx-success-ink": theme.isDark ? "#03140B" : "#FFFFFF",
    "--kx-warning": theme.isDark ? "#FBBF24" : "#B45309",
    "--kx-danger": theme.isDark ? "#FB7185" : "#DC2626",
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
    muted: "#B4C2D4",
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
    muted: "#C4BFCC",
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
    muted: "#BCBCC2",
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
    muted: "#93E2B5",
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

const LINEAR_OBSIDIAN_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "linear-obsidian",
  label: "Linear Obsidian",
  isDark: true,
  colors: {
    bg: "#0B0B0D",
    bgElevated: "#131318",
    surface: "rgba(255, 255, 255, 0.04)",
    surfaceBorder: "rgba(255, 255, 255, 0.11)",
    ink: "#F4F4F6",
    muted: "#A1A1AA",
    accent: "#A78BFA",
    accentInk: "#0B0B0D",
    secondary: "#E4E4E7",
    highlight: "rgba(167, 139, 250, 0.22)",
    pattern: "rgba(255, 255, 255, 0.06)",
    codeBg: "#111115",
    codeInk: "#E4E4E7",
    bloom: "rgba(167, 139, 250, 0.42)",
  },
  fonts: {
    display: "'Plus Jakarta Sans', 'Inter', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 600,
    bodyWeight: 400,
    displayTracking: "-0.03em",
    bodyTracking: "-0.01em",
    displayLineHeight: 1.03,
  },
  radii: {
    card: "1.4cqmin",
    pill: "999px",
    media: "1.4cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(255, 255, 255, 0.08), 0 1.4cqmin 3.8cqmin rgba(0, 0, 0, 0.55)",
    elevated: "0 2.4cqmin 6cqmin rgba(0, 0, 0, 0.72)",
    cutout: "0 2cqmin 5cqmin rgba(0, 0, 0, 0.68)",
  },
  grainOpacity: 0.025,
};

const SWISS_MINIMAL_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "swiss-minimal",
  label: "Swiss Minimal",
  isDark: false,
  colors: {
    bg: "#F7F7F5",
    bgElevated: "#FFFFFF",
    surface: "#EFEFED",
    surfaceBorder: "rgba(0, 0, 0, 0.14)",
    ink: "#000000",
    muted: "#52524E",
    accent: "#DC2626",
    accentInk: "#FFFFFF",
    secondary: "#141413",
    highlight: "rgba(220, 38, 38, 0.16)",
    pattern: "rgba(0, 0, 0, 0.12)",
    codeBg: "#111111",
    codeInk: "#F7F7F5",
  },
  fonts: {
    display: "'Space Grotesk', 'Inter', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'Space Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=Inter:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap",
  },
  typography: {
    displayWeight: 700,
    bodyWeight: 500,
    displayTracking: "-0.035em",
    bodyTracking: "-0.01em",
    displayLineHeight: 0.98,
  },
  radii: {
    card: "0.4cqmin",
    pill: "999px",
    media: "0.4cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(0, 0, 0, 0.14)",
    elevated: "0 1.2cqmin 2.8cqmin rgba(0, 0, 0, 0.10)",
    cutout: "0 1.4cqmin 3.2cqmin rgba(0, 0, 0, 0.14)",
  },
  grainOpacity: 0.02,
};

const EDITORIAL_SERIF_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "editorial-serif",
  label: "Editorial Serif",
  isDark: false,
  colors: {
    bg: "#FAF8F4",
    bgElevated: "#FFFFFF",
    surface: "rgba(255, 255, 255, 0.90)",
    surfaceBorder: "rgba(24, 22, 18, 0.12)",
    ink: "#181612",
    muted: "#645E55",
    accent: "#B45309",
    accentInk: "#FFFFFF",
    secondary: "#1E3A2F",
    highlight: "rgba(180, 83, 9, 0.18)",
    pattern: "rgba(24, 22, 18, 0.08)",
    codeBg: "#1E1B16",
    codeInk: "#FAF8F4",
  },
  fonts: {
    display: "'Instrument Serif', 'Playfair Display', Georgia, serif",
    body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@0,600;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 500,
    bodyWeight: 500,
    displayTracking: "-0.02em",
    bodyTracking: "-0.008em",
    displayLineHeight: 1.0,
  },
  radii: {
    card: "1.4cqmin",
    pill: "999px",
    media: "1.4cqmin",
  },
  shadows: {
    card: "0 1cqmin 3cqmin rgba(24, 22, 18, 0.06)",
    elevated: "0 2.2cqmin 5.4cqmin rgba(24, 22, 18, 0.11)",
    cutout: "0 2cqmin 4.4cqmin rgba(24, 22, 18, 0.15)",
  },
  grainOpacity: 0.04,
};

const BOLD_AD_POP_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "bold-ad-pop",
  label: "Bold Ad Pop",
  isDark: false,
  colors: {
    bg: "#FDE047",
    bgElevated: "#FFFFFF",
    surface: "#FFFFFF",
    surfaceBorder: "#09090B",
    ink: "#09090B",
    muted: "#3F3F46",
    accent: "#BE123C",
    accentInk: "#FFFFFF",
    secondary: "#09090B",
    highlight: "#FFFFFF",
    pattern: "rgba(9, 9, 11, 0.14)",
    codeBg: "#09090B",
    codeInk: "#FDE047",
  },
  fonts: {
    display: "'Anton', 'Syne', sans-serif",
    body: "'Plus Jakarta Sans', 'Inter', sans-serif",
    mono: "'Space Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Anton&family=Syne:wght@700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Space+Mono:wght@400;700&display=swap",
  },
  typography: {
    displayWeight: 800,
    bodyWeight: 700,
    displayTracking: "-0.025em",
    bodyTracking: "-0.01em",
    displayLineHeight: 0.94,
  },
  radii: {
    card: "1.1cqmin",
    pill: "999px",
    media: "1.1cqmin",
  },
  shadows: {
    card: "0.7cqmin 0.7cqmin 0 #09090B",
    elevated: "1.1cqmin 1.1cqmin 0 #BE123C",
    cutout: "0.9cqmin 0.9cqmin 0 #09090B",
  },
  grainOpacity: 0.025,
};

const LUXURY_GOLD_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "luxury-gold",
  label: "Luxury Gold",
  isDark: true,
  colors: {
    bg: "#09090B",
    bgElevated: "#141210",
    surface: "rgba(212, 175, 55, 0.07)",
    surfaceBorder: "rgba(212, 175, 55, 0.28)",
    ink: "#FAF6EE",
    muted: "#C8BEA6",
    accent: "#D4AF37",
    accentInk: "#09090B",
    secondary: "#F3E5AB",
    highlight: "rgba(212, 175, 55, 0.22)",
    pattern: "rgba(212, 175, 55, 0.12)",
    codeBg: "#11100E",
    codeInk: "#F3E5AB",
    bloom: "rgba(212, 175, 55, 0.45)",
  },
  fonts: {
    display: "'Playfair Display', 'Instrument Serif', Georgia, serif",
    body: "'Plus Jakarta Sans', 'Inter', sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap",
  },
  typography: {
    displayWeight: 600,
    bodyWeight: 400,
    displayTracking: "-0.015em",
    bodyTracking: "0.005em",
    displayLineHeight: 1.04,
  },
  radii: {
    card: "1.2cqmin",
    pill: "999px",
    media: "1.2cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(212, 175, 55, 0.18), 0 1.6cqmin 4.4cqmin rgba(0, 0, 0, 0.65)",
    elevated: "0 2.6cqmin 6.4cqmin rgba(0, 0, 0, 0.78)",
    cutout: "0 2cqmin 5.2cqmin rgba(0, 0, 0, 0.72)",
  },
  grainOpacity: 0.03,
};

const BLUEPRINT_TECH_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "blueprint-tech",
  label: "Blueprint Tech",
  isDark: true,
  colors: {
    bg: "#0A1628",
    bgElevated: "#0F203A",
    surface: "rgba(56, 189, 248, 0.08)",
    surfaceBorder: "rgba(56, 189, 248, 0.28)",
    ink: "#F0F9FF",
    muted: "#93C5FD",
    accent: "#38BDF8",
    accentInk: "#061322",
    secondary: "#A5F3FC",
    highlight: "rgba(56, 189, 248, 0.22)",
    pattern: "rgba(56, 189, 248, 0.16)",
    codeBg: "#06101E",
    codeInk: "#BAE6FD",
    bloom: "rgba(56, 189, 248, 0.45)",
  },
  fonts: {
    display: "'Space Grotesk', 'JetBrains Mono', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', 'Space Mono', ui-monospace, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
  },
  typography: {
    displayWeight: 700,
    bodyWeight: 500,
    displayTracking: "-0.025em",
    bodyTracking: "0em",
    displayLineHeight: 1.03,
  },
  radii: {
    card: "0.8cqmin",
    pill: "999px",
    media: "0.8cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(56, 189, 248, 0.22), 0 1.2cqmin 3.2cqmin rgba(2, 6, 23, 0.6)",
    elevated: "0 2.2cqmin 5.4cqmin rgba(2, 6, 23, 0.72)",
    cutout: "0 1.8cqmin 4.4cqmin rgba(2, 6, 23, 0.68)",
  },
  grainOpacity: 0.03,
};

const RETRO_SYNTH_BASE: Omit<ThemeTokens, "cssVars"> = {
  name: "retro-synth",
  label: "Retro Synth",
  isDark: true,
  colors: {
    bg: "#120B16",
    bgElevated: "#1B1022",
    surface: "rgba(245, 158, 11, 0.07)",
    surfaceBorder: "rgba(245, 158, 11, 0.26)",
    ink: "#FEF3C7",
    muted: "#E2B78A",
    accent: "#F59E0B",
    accentInk: "#120B16",
    secondary: "#2DD4BF",
    highlight: "rgba(245, 158, 11, 0.24)",
    pattern: "rgba(45, 212, 191, 0.14)",
    codeBg: "#0D0711",
    codeInk: "#FDE68A",
    bloom: "rgba(245, 158, 11, 0.50)",
  },
  fonts: {
    display: "'Syne', 'Space Grotesk', sans-serif",
    body: "'Space Mono', 'JetBrains Mono', monospace",
    mono: "'Space Mono', 'JetBrains Mono', ui-monospace, monospace",
    googleFontsUrl:
      "https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Space+Grotesk:wght@600;700&family=Space+Mono:wght@400;700&family=JetBrains+Mono:wght@400;500&display=swap",
  },
  typography: {
    displayWeight: 800,
    bodyWeight: 500,
    displayTracking: "-0.025em",
    bodyTracking: "0.005em",
    displayLineHeight: 1.0,
  },
  radii: {
    card: "0.9cqmin",
    pill: "999px",
    media: "0.9cqmin",
  },
  shadows: {
    card: "0 0 0 1px rgba(245, 158, 11, 0.24), 0 1.4cqmin 3.6cqmin rgba(0, 0, 0, 0.65)",
    elevated: "0 0 2.8cqmin rgba(245, 158, 11, 0.20), 0 2.2cqmin 5.4cqmin rgba(0, 0, 0, 0.78)",
    cutout: "0 1.8cqmin 4.6cqmin rgba(0, 0, 0, 0.72)",
  },
  grainOpacity: 0.045,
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
  "linear-obsidian": {
    ...LINEAR_OBSIDIAN_BASE,
    cssVars: buildCssVars(LINEAR_OBSIDIAN_BASE),
  },
  "swiss-minimal": {
    ...SWISS_MINIMAL_BASE,
    cssVars: buildCssVars(SWISS_MINIMAL_BASE),
  },
  "editorial-serif": {
    ...EDITORIAL_SERIF_BASE,
    cssVars: buildCssVars(EDITORIAL_SERIF_BASE),
  },
  "bold-ad-pop": {
    ...BOLD_AD_POP_BASE,
    cssVars: buildCssVars(BOLD_AD_POP_BASE),
  },
  "luxury-gold": {
    ...LUXURY_GOLD_BASE,
    cssVars: buildCssVars(LUXURY_GOLD_BASE),
  },
  "blueprint-tech": {
    ...BLUEPRINT_TECH_BASE,
    cssVars: buildCssVars(BLUEPRINT_TECH_BASE),
  },
  "retro-synth": {
    ...RETRO_SYNTH_BASE,
    cssVars: buildCssVars(RETRO_SYNTH_BASE),
  },
};

export function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

export function parseColorRgba(
  input: string
): [number, number, number, number] | null {
  const trimmed = input.trim();
  const hexRgb = parseHexRgb(trimmed);
  if (hexRgb) {
    return [hexRgb[0], hexRgb[1], hexRgb[2], 1];
  }
  const m = trimmed.match(
    /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i
  );
  if (!m) return null;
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

export function computeContrastRatio(colorA: string, colorB: string): number {
  const rgbaA = parseColorRgba(colorA);
  const rgbaB = parseColorRgba(colorB);
  if (!rgbaA || !rgbaB) return 0;
  const lum = (rgb: [number, number, number]) => {
    const ch = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const l1 = lum([rgbaA[0], rgbaA[1], rgbaA[2]]);
  const l2 = lum([rgbaB[0], rgbaB[1], rgbaB[2]]);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
}

export function getTheme(name: ThemeName): ThemeTokens {
  return THEMES[name] ?? THEMES["editorial-light"];
}

function wrapFontStack(requested: string | undefined, fallbackStack: string): string {
  if (!requested || !requested.trim()) return fallbackStack;
  const clean = requested.trim().replace(/^['"]|['"]$/g, "");
  if (!clean) return fallbackStack;
  if (fallbackStack.toLowerCase().startsWith(`'${clean.toLowerCase()}'`) || fallbackStack.toLowerCase().startsWith(clean.toLowerCase())) {
    return fallbackStack;
  }
  const formatted = /\s/.test(clean) ? `'${clean}'` : `'${clean}'`;
  return `${formatted}, ${fallbackStack}`;
}

/**
 * Resolves a ThemeTokens object layered with optional Video-level `brand`,
 * Scene-level `brand` override, and legacy Scene `accent`.
 * - Without any brand override, preserves the base theme exactly (`glow: 1`).
 * - With any brand override, `glow` defaults to `0` unless explicitly provided in `0..1`.
 */
export function resolveBrandTheme(
  baseTheme: ThemeTokens,
  videoBrand?: BrandTokens,
  sceneBrand?: BrandTokens,
  sceneAccent?: string
): ThemeTokens {
  const merged = mergeBrandTokens(videoBrand, sceneBrand, sceneAccent);
  if (!merged) return baseTheme;

  const derived = deriveBrandPalette(
    {
      isDark: baseTheme.isDark,
      bg: baseTheme.colors.bg,
      bgElevated: baseTheme.colors.bgElevated,
      surface: baseTheme.colors.surface,
      surfaceBorder: baseTheme.colors.surfaceBorder,
      ink: baseTheme.colors.ink,
      muted: baseTheme.colors.muted,
      accent: baseTheme.colors.accent,
      accentInk: baseTheme.colors.accentInk,
      secondary: baseTheme.colors.secondary,
      highlight: baseTheme.colors.highlight,
      pattern: baseTheme.colors.pattern,
      codeBg: baseTheme.colors.codeBg,
      codeInk: baseTheme.colors.codeInk,
      bloom: baseTheme.colors.bloom,
      shadowCard: baseTheme.shadows.card,
      shadowElevated: baseTheme.shadows.elevated,
      shadowCutout: baseTheme.shadows.cutout,
    },
    merged
  );

  const hasRadius = typeof merged.radius === "number" && Number.isFinite(merged.radius);
  const clampedRadius = hasRadius ? Math.max(0, Math.min(64, merged.radius!)) : 0;
  const radii = hasRadius
    ? {
        card: `${clampedRadius}px`,
        pill: clampedRadius === 0 ? "0px" : "999px",
        media: `${Math.round(clampedRadius * 1.1)}px`,
      }
    : baseTheme.radii;

  const nextBase: Omit<ThemeTokens, "cssVars"> = {
    name: baseTheme.name,
    label: baseTheme.label,
    isDark: derived.isDark,
    colors: {
      bg: derived.bg,
      bgElevated: derived.bgElevated,
      surface: derived.surface,
      surfaceBorder: derived.surfaceBorder,
      ink: derived.ink,
      muted: derived.muted,
      accent: derived.accent,
      accentInk: derived.accentInk,
      secondary: derived.secondary,
      highlight: derived.highlight,
      pattern: derived.pattern,
      codeBg: derived.codeBg,
      codeInk: derived.codeInk,
      bloom: derived.bloom,
    },
    fonts: {
      display: wrapFontStack(merged.fontDisplay, baseTheme.fonts.display),
      body: wrapFontStack(merged.fontBody, baseTheme.fonts.body),
      mono: wrapFontStack(merged.fontMono, baseTheme.fonts.mono),
      googleFontsUrl: baseTheme.fonts.googleFontsUrl,
    },
    typography: baseTheme.typography,
    radii,
    shadows: {
      card: derived.shadowCard,
      elevated: derived.shadowElevated,
      cutout: derived.shadowCutout,
    },
    grainOpacity: baseTheme.grainOpacity,
    glow: derived.glow,
  };

  return {
    ...nextBase,
    cssVars: buildCssVars(nextBase),
  };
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
