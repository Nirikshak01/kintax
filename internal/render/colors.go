package render

import (
	"fmt"
	"image/color"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
)

// ThemePalette holds design-system colors and typography pairings.
type ThemePalette struct {
	Name        string
	Bg          color.RGBA
	Surface     color.RGBA
	Border      color.RGBA
	Text        color.RGBA
	Muted       color.RGBA
	Accent      color.RGBA
	AccentFg    color.RGBA
	AccentSoft  color.RGBA
	Success     color.RGBA
	Danger      color.RGBA
	DisplayFont string
	BodyFont    string
	MonoFont    string
	IsDark      bool
}

// DefaultPalette builds one of the 5 manifest design-system palettes (or monochrome fallback).
func DefaultPalette(theme, accentHex, bgHex string) ThemePalette {
	tKey := strings.ToLower(strings.TrimSpace(theme))
	if tKey == "" || tKey == "dark" {
		tKey = "linear-dark"
	} else if tKey == "light" {
		tKey = "nothing-light"
	}

	var pal ThemePalette
	if m, err := assets.LoadManifest(); err == nil {
		if th, ok := m.Themes[tKey]; ok {
			pal = ThemePalette{
				Name:        tKey,
				DisplayFont: th.Fonts.Display,
				BodyFont:    th.Fonts.Body,
				MonoFont:    th.Fonts.Mono,
			}
			if c, ok := ParseHexColor(th.Bg); ok {
				pal.Bg = c
			}
			if c, ok := ParseHexColor(th.Surface); ok {
				pal.Surface = c
			}
			if c, ok := ParseHexColor(th.Border); ok {
				pal.Border = c
			}
			if c, ok := ParseHexColor(th.TextPrimary); ok {
				pal.Text = c
			}
			if c, ok := ParseHexColor(th.TextMuted); ok {
				pal.Muted = c
			}
			if c, ok := ParseHexColor(th.Accent); ok {
				pal.Accent = c
			}
			if c, ok := ParseHexColor(th.AccentSoft); ok {
				pal.AccentSoft = c
			} else {
				pal.AccentSoft = color.RGBA{pal.Accent.R, pal.Accent.G, pal.Accent.B, 36}
			}
			if c, ok := ParseHexColor(th.Success); ok {
				pal.Success = c
			} else {
				pal.Success = color.RGBA{34, 197, 94, 255}
			}
			if c, ok := ParseHexColor(th.Danger); ok {
				pal.Danger = c
			} else {
				pal.Danger = color.RGBA{239, 68, 68, 255}
			}
			lum := 0.299*float64(pal.Bg.R) + 0.587*float64(pal.Bg.G) + 0.114*float64(pal.Bg.B)
			pal.IsDark = lum < 128
		}
	}

	if pal.Name == "" {
		isDark := !strings.EqualFold(theme, "light")
		if isDark {
			pal = ThemePalette{
				Name:        "linear-dark",
				Bg:          color.RGBA{8, 9, 10, 255},
				Surface:     color.RGBA{18, 19, 22, 255},
				Border:      color.RGBA{35, 37, 42, 255},
				Text:        color.RGBA{247, 248, 248, 255},
				Muted:       color.RGBA{138, 143, 152, 255},
				Accent:      color.RGBA{94, 106, 210, 255},
				AccentSoft:  color.RGBA{94, 106, 210, 38},
				Success:     color.RGBA{38, 181, 206, 255},
				Danger:      color.RGBA{229, 72, 77, 255},
				DisplayFont: "inter",
				BodyFont:    "inter",
				MonoFont:    "jetbrains-mono",
				IsDark:      true,
			}
		} else {
			pal = ThemePalette{
				Name:        "nothing-light",
				Bg:          color.RGBA{247, 247, 245, 255},
				Surface:     color.RGBA{255, 255, 255, 255},
				Border:      color.RGBA{226, 226, 222, 255},
				Text:        color.RGBA{10, 10, 10, 255},
				Muted:       color.RGBA{107, 107, 104, 255},
				Accent:      color.RGBA{255, 59, 48, 255},
				AccentSoft:  color.RGBA{255, 59, 48, 31},
				Success:     color.RGBA{22, 163, 74, 255},
				Danger:      color.RGBA{215, 25, 33, 255},
				DisplayFont: "doto",
				BodyFont:    "geist-sans",
				MonoFont:    "jetbrains-mono",
				IsDark:      false,
			}
		}
	}

	if bgHex != "" {
		if c, ok := ParseHexColor(bgHex); ok {
			pal.Bg = c
			lum := 0.299*float64(c.R) + 0.587*float64(c.G) + 0.114*float64(c.B)
			pal.IsDark = lum < 128
		}
	}
	if accentHex != "" {
		if c, ok := ParseHexColor(accentHex); ok {
			pal.Accent = c
			pal.AccentSoft = color.RGBA{c.R, c.G, c.B, 38}
		}
	}
	lumA := 0.299*float64(pal.Accent.R) + 0.587*float64(pal.Accent.G) + 0.114*float64(pal.Accent.B)
	if lumA > 165 {
		pal.AccentFg = color.RGBA{9, 9, 11, 255}
	} else {
		pal.AccentFg = color.RGBA{255, 255, 255, 255}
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
