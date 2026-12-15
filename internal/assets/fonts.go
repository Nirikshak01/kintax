package assets

import (
	"embed"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
)

//go:embed fonts/*.ttf fonts/LICENSE.txt
var fontFS embed.FS

// FontFamily identifies an embedded or manifest font face.
type FontFamily string

const (
	FontInterRegular           FontFamily = "Inter-Regular"
	FontInterSemiBold          FontFamily = "Inter-SemiBold"
	FontInterBold              FontFamily = "Inter-Bold"
	FontGeistRegular           FontFamily = "Geist-Regular"
	FontGeistBold              FontFamily = "Geist-Bold"
	FontJetBrainsRegular       FontFamily = "JetBrainsMono-Regular"
	FontJetBrainsBold          FontFamily = "JetBrainsMono-Bold"
	FontInstrumentSerifRegular FontFamily = "InstrumentSerif-Regular"
	FontDotoRegular            FontFamily = "Doto-Regular"
	FontDotoBold               FontFamily = "Doto-Bold"
	FontOswaldRegular          FontFamily = "Oswald-Regular"
	FontOswaldBold             FontFamily = "Oswald-Bold"
)

var (
	parsedOnce  sync.Once
	parsedFonts map[FontFamily]*opentype.Font
	parseErr    error

	dynamicFontMu    sync.Mutex
	dynamicFontCache = make(map[string]*opentype.Font)
)

func loadParsedFonts() error {
	parsedOnce.Do(func() {
		parsedFonts = make(map[FontFamily]*opentype.Font)
		families := []FontFamily{
			FontInterRegular,
			FontInterSemiBold,
			FontInterBold,
			FontGeistRegular,
			FontGeistBold,
			FontJetBrainsRegular,
			FontJetBrainsBold,
			FontInstrumentSerifRegular,
			FontDotoRegular,
			FontDotoBold,
			FontOswaldRegular,
			FontOswaldBold,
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

// ResolveManifestFont loads a font by manifest ID and weight ("400"|"700"),
// returning an embedded starter font when available, or fetching on-demand to cacheDir/fonts/.
func ResolveManifestFont(fontID, weight, cacheDir string, offline bool) (*opentype.Font, *AssetCredit, error) {
	if err := loadParsedFonts(); err != nil {
		return nil, nil, err
	}
	id := strings.ToLower(strings.TrimSpace(fontID))
	bold := weight == "700" || weight == "bold" || weight == "800" || weight == "900"
	semi := weight == "600" || weight == "semibold"

	switch id {
	case "", "inter":
		if bold {
			return parsedFonts[FontInterBold], nil, nil
		}
		if semi {
			return parsedFonts[FontInterSemiBold], nil, nil
		}
		return parsedFonts[FontInterRegular], nil, nil
	case "geist-sans", "geist":
		if bold || semi {
			return parsedFonts[FontGeistBold], nil, nil
		}
		return parsedFonts[FontGeistRegular], nil, nil
	case "jetbrains-mono", "jetbrains":
		if bold || semi {
			return parsedFonts[FontJetBrainsBold], nil, nil
		}
		return parsedFonts[FontJetBrainsRegular], nil, nil
	case "instrument-serif":
		return parsedFonts[FontInstrumentSerifRegular], nil, nil
	case "doto":
		if bold || semi {
			return parsedFonts[FontDotoBold], nil, nil
		}
		return parsedFonts[FontDotoRegular], nil, nil
	case "oswald", "condensed":
		if bold || semi {
			return parsedFonts[FontOswaldBold], nil, nil
		}
		return parsedFonts[FontOswaldRegular], nil, nil
	}

	m, err := LoadManifest()
	if err != nil {
		return parsedFonts[FontInterRegular], nil, nil
	}
	var entry *FontEntry
	for i := range m.Fonts {
		if m.Fonts[i].ID == id {
			entry = &m.Fonts[i]
			break
		}
	}
	if entry == nil {
		return parsedFonts[FontInterRegular], nil, nil
	}

	wKey := "400"
	if bold {
		for _, cand := range []string{"700", "800", "900", "600", "400"} {
			if entry.Files[cand] != "" {
				wKey = cand
				break
			}
		}
	} else if entry.Files["400"] == "" {
		for k := range entry.Files {
			if k != "variable" {
				wKey = k
				break
			}
		}
	}
	dlURL := entry.Files[wKey]
	if dlURL == "" {
		dlURL = entry.Files["variable"]
	}

	credit := &AssetCredit{
		Kind:        "font",
		Name:        entry.Name,
		SourceURL:   dlURL,
		License:     entry.License,
		Attribution: entry.Attribution,
	}

	cacheKey := id + ":" + wKey
	dynamicFontMu.Lock()
	if f, ok := dynamicFontCache[cacheKey]; ok {
		dynamicFontMu.Unlock()
		return f, credit, nil
	}
	dynamicFontMu.Unlock()

	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}
	ttfPath := filepath.Join(cacheDir, "fonts", id, wKey+".ttf")
	data, err := os.ReadFile(ttfPath)
	if err != nil {
		if offline || dlURL == "" {
			return parsedFonts[FontInterRegular], nil, nil
		}
		resp, gErr := httpClient.Get(dlURL)
		if gErr != nil || resp.StatusCode >= 300 {
			if resp != nil {
				resp.Body.Close()
			}
			return parsedFonts[FontInterRegular], nil, nil
		}
		data, err = io.ReadAll(io.LimitReader(resp.Body, 8*1024*1024))
		resp.Body.Close()
		if err != nil || len(data) < 256 {
			return parsedFonts[FontInterRegular], nil, nil
		}
		_ = os.MkdirAll(filepath.Dir(ttfPath), 0755)
		_ = os.WriteFile(ttfPath, data, 0644)
	}

	otf, err := opentype.Parse(data)
	if err != nil {
		return parsedFonts[FontInterRegular], nil, nil
	}
	dynamicFontMu.Lock()
	dynamicFontCache[cacheKey] = otf
	dynamicFontMu.Unlock()
	return otf, credit, nil
}

// FontCache provides goroutine-local font.Face instances (since font.Face is not thread-safe).
type FontCache struct {
	faces    map[faceKey]font.Face
	dynFaces map[dynFaceKey]font.Face
	cacheDir string
	offline  bool
}

type faceKey struct {
	family FontFamily
	size   int
}

type dynFaceKey struct {
	id     string
	weight string
	size   int
}

// NewFontCache creates a per-worker font face cache.
func NewFontCache() (*FontCache, error) {
	if err := loadParsedFonts(); err != nil {
		return nil, err
	}
	return &FontCache{
		faces:    make(map[faceKey]font.Face),
		dynFaces: make(map[dynFaceKey]font.Face),
		cacheDir: DefaultCacheDir(),
	}, nil
}

// SetOffline toggles network font fetching for this cache.
func (fc *FontCache) SetOffline(offline bool, cacheDir string) {
	fc.offline = offline
	if cacheDir != "" {
		fc.cacheDir = cacheDir
	}
}

// Face returns a font.Face for the given embedded family and point size.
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

// FaceByID returns a font.Face for any manifest font ID ("inter", "doto", "geist-sans", "space-grotesk", etc.).
func (fc *FontCache) FaceByID(fontID, weight string, size float64) font.Face {
	if size < 6 {
		size = 6
	}
	key := dynFaceKey{id: fontID, weight: weight, size: int(size * 2)}
	if f, ok := fc.dynFaces[key]; ok {
		return f
	}
	otf, _, _ := ResolveManifestFont(fontID, weight, fc.cacheDir, fc.offline)
	if otf == nil {
		return fc.Face(FontInterRegular, size)
	}
	f, err := opentype.NewFace(otf, &opentype.FaceOptions{
		Size:    size,
		DPI:     72,
		Hinting: font.HintingFull,
	})
	if err != nil {
		return fc.Face(FontInterRegular, size)
	}
	fc.dynFaces[key] = f
	return f
}

// FaceByStyle returns a font.Face for a high-level typographic style ("condensed", "sans", "mono", "serif", "doto") and weight ("400"|"600"|"700").
func (fc *FontCache) FaceByStyle(style, weight string, size float64) font.Face {
	s := strings.ToLower(strings.TrimSpace(style))
	bold := weight == "700" || weight == "bold" || weight == "800" || weight == "900"
	semi := weight == "600" || weight == "semibold" || weight == "medium"
	switch s {
	case "condensed", "oswald", "display":
		if bold || semi {
			return fc.Face(FontOswaldBold, size)
		}
		return fc.Face(FontOswaldRegular, size)
	case "mono", "jetbrains", "jetbrains-mono", "code":
		if bold || semi {
			return fc.Face(FontJetBrainsBold, size)
		}
		return fc.Face(FontJetBrainsRegular, size)
	case "serif", "instrument-serif":
		return fc.Face(FontInstrumentSerifRegular, size)
	case "doto", "pixel":
		if bold || semi {
			return fc.Face(FontDotoBold, size)
		}
		return fc.Face(FontDotoRegular, size)
	case "geist", "geist-sans":
		if bold || semi {
			return fc.Face(FontGeistBold, size)
		}
		return fc.Face(FontGeistRegular, size)
	default: // "sans", "inter", ""
		if bold {
			return fc.Face(FontInterBold, size)
		}
		if semi {
			return fc.Face(FontInterSemiBold, size)
		}
		return fc.Face(FontInterRegular, size)
	}
}

// Close releases cached faces.
func (fc *FontCache) Close() {
	for _, f := range fc.faces {
		_ = f.Close()
	}
	for _, f := range fc.dynFaces {
		_ = f.Close()
	}
	fc.faces = nil
	fc.dynFaces = nil
}

// ensure unused http import isn't flagged when net/http is used above.
var _ = http.MethodGet

// EmbeddedFontSummary lists every embedded offline font family and the weights
// shipped inside the binary. Used by `kintax doctor` and tests to stay in sync.
func EmbeddedFontSummary() []string {
	return []string{
		"Inter (400/600/700)",
		"Geist (400/700)",
		"JetBrains Mono (400/700)",
		"Instrument Serif (400)",
		"Doto (400/700)",
		"Oswald (400/700)",
	}
}
