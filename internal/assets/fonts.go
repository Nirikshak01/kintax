package assets

import (
	"embed"
	"fmt"
	"sync"

	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
)

//go:embed fonts/*.ttf fonts/LICENSE.txt
var fontFS embed.FS

// FontFamily identifies an embedded OFL font face.
type FontFamily string

const (
	FontInterRegular     FontFamily = "Inter-Regular"
	FontInterSemiBold    FontFamily = "Inter-SemiBold"
	FontInterBold        FontFamily = "Inter-Bold"
	FontJetBrainsRegular FontFamily = "JetBrainsMono-Regular"
	FontJetBrainsBold    FontFamily = "JetBrainsMono-Bold"
)

var (
	parsedOnce  sync.Once
	parsedFonts map[FontFamily]*opentype.Font
	parseErr    error
)

func loadParsedFonts() error {
	parsedOnce.Do(func() {
		parsedFonts = make(map[FontFamily]*opentype.Font)
		families := []FontFamily{
			FontInterRegular,
			FontInterSemiBold,
			FontInterBold,
			FontJetBrainsRegular,
			FontJetBrainsBold,
		}
		for _, fam := range families {
			data, err := fontFS.ReadFile("fonts/" + string(fam) + ".ttf")
			if err != nil {
				parseErr = fmt.Errorf("read embedded font %s: %w", fam, err)
				return
			}
			otf, err := opentype.Parse(data)
			if err != nil {
				parseErr = fmt.Errorf("parse embedded font %s: %w", fam, err)
				return
			}
			parsedFonts[fam] = otf
		}
	})
	return parseErr
}

// FontCache provides goroutine-local font.Face instances (since font.Face is not thread-safe).
type FontCache struct {
	faces map[faceKey]font.Face
}

type faceKey struct {
	family FontFamily
	size   int // rounded to 0.5pt * 2 for cache key
}

// NewFontCache creates a per-worker font face cache.
func NewFontCache() (*FontCache, error) {
	if err := loadParsedFonts(); err != nil {
		return nil, err
	}
	return &FontCache{faces: make(map[faceKey]font.Face)}, nil
}

// Face returns a font.Face for the given family and point size.
func (fc *FontCache) Face(family FontFamily, size float64) font.Face {
	if size < 6 {
		size = 6
	}
	key := faceKey{family: family, size: int(size * 2)}
	if f, ok := fc.faces[key]; ok {
		return f
	}
	otf := parsedFonts[family]
	if otf == nil {
		otf = parsedFonts[FontInterRegular]
	}
	f, err := opentype.NewFace(otf, &opentype.FaceOptions{
		Size:    size,
		DPI:     72,
		Hinting: font.HintingFull,
	})
	if err != nil {
		return nil
	}
	fc.faces[key] = f
	return f
}

// Close releases cached faces.
func (fc *FontCache) Close() {
	for _, f := range fc.faces {
		_ = f.Close()
	}
	fc.faces = nil
}
