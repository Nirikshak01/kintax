package render

import (
	"fmt"
	"image/color"
	"strconv"
	"strings"
)

// ThemePalette holds monochrome black/white + single accent colors.
type ThemePalette struct {
	Bg       color.RGBA
	Surface  color.RGBA
	Border   color.RGBA
	Text     color.RGBA
	Muted    color.RGBA
	Accent   color.RGBA
	AccentFg color.RGBA
	IsDark   bool
}

// DefaultPalette builds the clean monochrome + single accent palette.
func DefaultPalette(theme, accentHex, bgHex string) ThemePalette {
	isDark := !strings.EqualFold(theme, "light")
	var pal ThemePalette
	if isDark {
		pal = ThemePalette{
			Bg:       color.RGBA{9, 9, 11, 255},       // #09090b
			Surface:  color.RGBA{24, 24, 27, 255},     // #18181b
			Border:   color.RGBA{63, 63, 70, 255},     // #3f3f46
			Text:     color.RGBA{250, 250, 250, 255},  // #fafafa
			Muted:    color.RGBA{161, 161, 170, 255},  // #a1a1aa
			Accent:   color.RGBA{59, 130, 246, 255},   // #3b82f6
			AccentFg: color.RGBA{255, 255, 255, 255},
			IsDark:   true,
		}
	} else {
		pal = ThemePalette{
			Bg:       color.RGBA{250, 250, 250, 255}, // #fafafa
			Surface:  color.RGBA{255, 255, 255, 255}, // #ffffff
			Border:   color.RGBA{212, 212, 216, 255}, // #d4d4d8
			Text:     color.RGBA{9, 9, 11, 255},      // #09090b
			Muted:    color.RGBA{113, 113, 122, 255}, // #71717a
			Accent:   color.RGBA{37, 99, 235, 255},   // #2563eb
			AccentFg: color.RGBA{255, 255, 255, 255},
			IsDark:   false,
		}
	}
	if bgHex != "" {
		if c, ok := ParseHexColor(bgHex); ok {
			pal.Bg = c
		}
	}
	if accentHex != "" {
		if c, ok := ParseHexColor(accentHex); ok {
			pal.Accent = c
			// Pick readable foreground on accent
			lum := 0.299*float64(c.R) + 0.587*float64(c.G) + 0.114*float64(c.B)
			if lum > 165 {
				pal.AccentFg = color.RGBA{9, 9, 11, 255}
			} else {
				pal.AccentFg = color.RGBA{255, 255, 255, 255}
			}
		}
	}
	return pal
}

// ParseHexColor parses #RGB, #RRGGBB, #RRGGBBAA, or named colors ("white", "black").
func ParseHexColor(s string) (color.RGBA, bool) {
	s = strings.TrimSpace(strings.ToLower(s))
	switch s {
	case "white":
		return color.RGBA{255, 255, 255, 255}, true
	case "black":
		return color.RGBA{9, 9, 11, 255}, true
	case "transparent":
		return color.RGBA{0, 0, 0, 0}, true
	}
	s = strings.TrimPrefix(s, "#")
	switch len(s) {
	case 3:
		r, err1 := strconv.ParseUint(s[0:1]+s[0:1], 16, 8)
		g, err2 := strconv.ParseUint(s[1:2]+s[1:2], 16, 8)
		b, err3 := strconv.ParseUint(s[2:3]+s[2:3], 16, 8)
		if err1 == nil && err2 == nil && err3 == nil {
			return color.RGBA{uint8(r), uint8(g), uint8(b), 255}, true
		}
	case 6:
		v, err := strconv.ParseUint(s, 16, 32)
		if err == nil {
			return color.RGBA{uint8(v >> 16), uint8((v >> 8) & 0xff), uint8(v & 0xff), 255}, true
		}
	case 8:
		v, err := strconv.ParseUint(s, 16, 32)
		if err == nil {
			return color.RGBA{uint8(v >> 24), uint8((v >> 16) & 0xff), uint8((v >> 8) & 0xff), uint8(v & 0xff)}, true
		}
	}
	return color.RGBA{}, false
}

// ColorWithAlpha returns c with alpha scaled by a in [0, 1] as non-premultiplied NRGBA.
func ColorWithAlpha(c color.RGBA, a float64) color.NRGBA {
	if a < 0 {
		a = 0
	}
	if a > 1 {
		a = 1
	}
	return color.NRGBA{
		R: c.R,
		G: c.G,
		B: c.B,
		A: uint8(float64(c.A) * a),
	}
}

// ColorHex formats a color as #RRGGBB.
func ColorHex(c color.RGBA) string {
	return fmt.Sprintf("#%02x%02x%02x", c.R, c.G, c.B)
}
