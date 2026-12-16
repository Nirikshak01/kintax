package assets

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	embedassets "github.com/Nirikshak01/kintax/internal/embed"
)

const MaxSearchResults = 10

type Manifest struct {
	SchemaVersion string           `json:"schema_version"`
	Engine        string           `json:"engine"`
	GeneratedAt   string           `json:"generated_at"`
	CacheDir      string           `json:"cache_dir"`
	CreditsFile   string           `json:"credits_file"`
	SFX           SFXSection       `json:"sfx"`
	BGM           []BGMTrack       `json:"bgm"`
	Icons         IconsSection     `json:"icons"`
	Vectors       VectorsSection   `json:"vectors"`
	Textures      []TextureItem    `json:"textures"`
	TTSVoices     TTSVoicesSection `json:"tts_voices"`
}

type SFXSection struct {
	DirectFiles          []SFXFile   `json:"direct_files"`
	ProceduralDSPRecipes []DSPRecipe `json:"procedural_dsp_recipes"`
}

type SFXFile struct {
	ID                  string  `json:"id"`
	Category            string  `json:"category"`
	URL                 string  `json:"url"`
	Format              string  `json:"format"`
	DurationS           float64 `json:"duration_s"`
	License             string  `json:"license"`
	AttributionRequired bool    `json:"attribution_required"`
	Attribution         string  `json:"attribution"`
}

type DSPRecipe struct {
	ID          string `json:"id"`
	Description string `json:"description"`
}

type BGMTrack struct {
	ID                  string `json:"id"`
	Name                string `json:"name"`
	Mood                string `json:"mood"`
	BPM                 int    `json:"bpm"`
	Duration            string `json:"duration"`
	URL                 string `json:"url"`
	StarterPack         bool   `json:"starter_pack"`
	License             string `json:"license"`
	AttributionRequired bool   `json:"attribution_required"`
	Attribution         string `json:"attribution"`
}

type IconsSection struct {
	IconifyAPI string    `json:"iconify_api"`
	Sets       []IconSet `json:"sets"`
}

type IconSet struct {
	ID                  string `json:"id"`
	IconifyPrefix       string `json:"iconify_prefix"`
	DirectURLTemplate   string `json:"direct_url_template"`
	RawGithubTemplate   string `json:"raw_github_template"`
	License             string `json:"license"`
	AttributionRequired bool   `json:"attribution_required"`
	Attribution         string `json:"attribution"`
}

type VectorsSection struct {
	HandDrawn      []VectorItem `json:"hand_drawn"`
	AbstractShapes []VectorItem `json:"abstract_shapes"`
	DeviceMockups  []VectorItem `json:"device_mockups"`
}

type VectorItem struct {
	ID                  string   `json:"id"`
	Name                string   `json:"name"`
	URL                 string   `json:"url"`
	URLTemplate         string   `json:"url_template"`
	SampleURLs          []string `json:"sample_urls"`
	License             string   `json:"license"`
	AttributionRequired bool     `json:"attribution_required"`
	Attribution         string   `json:"attribution"`
}

type TextureItem struct {
	ID                  string `json:"id"`
	Name                string `json:"name"`
	URL                 string `json:"url"`
	Format              string `json:"format"`
	StarterPack         bool   `json:"starter_pack"`
	License             string `json:"license"`
	AttributionRequired bool   `json:"attribution_required"`
	Attribution         string `json:"attribution"`
}

type TTSVoicesSection struct {
	EdgeTTS EdgeTTSSection `json:"edge_tts"`
}

type EdgeTTSSection struct {
	Voices []EdgeVoice `json:"voices"`
}

type EdgeVoice struct {
	ID     string `json:"id"`
	Locale string `json:"locale"`
	Gender string `json:"gender"`
	Style  string `json:"style"`
}

// SearchResult is a compact representation returned to CLI and MCP callers.
type SearchResult struct {
	Kind    string `json:"kind"`
	ID      string `json:"id"`
	Label   string `json:"label"`
	Meta    string `json:"meta,omitempty"`
	License string `json:"license,omitempty"`
}

// LoadManifest loads ~/.kintax/assets-manifest.json if present, otherwise falls
// back to the embedded assets-manifest.json.
func LoadManifest(overridePath string) (*Manifest, error) {
	data := embedassets.AssetsManifestJSON
	if overridePath != "" {
		if b, err := os.ReadFile(overridePath); err == nil && len(b) > 0 {
			data = b
		}
	} else if home, err := os.UserHomeDir(); err == nil {
		p := filepath.Join(home, ".kintax", "assets-manifest.json")
		if b, err := os.ReadFile(p); err == nil && len(b) > 0 {
			data = b
		}
	}

	var m Manifest
	if err := json.Unmarshal(data, &m); err != nil {
		return nil, fmt.Errorf("parse assets-manifest.json: %w", err)
	}
	return &m, nil
}

// Search queries the manifest across sfx, bgm, icons, vectors, textures, and voices,
// returning at most MaxSearchResults (10) compact items.
func (m *Manifest) Search(query, kind string) []SearchResult {
	q := strings.ToLower(strings.TrimSpace(query))
	k := strings.ToLower(strings.TrimSpace(kind))

	type scored struct {
		res   SearchResult
		score int
	}
	var matches []scored

	add := func(itemKind, id, label, meta, license string) {
		if k != "" && k != "all" && k != itemKind {
			return
		}
		s := matchScore(q, id, label, meta)
		if s > 0 {
			matches = append(matches, scored{
				res: SearchResult{
					Kind:    itemKind,
					ID:      id,
					Label:   label,
					Meta:    meta,
					License: license,
				},
				score: s,
			})
		}
	}

	for _, f := range m.SFX.DirectFiles {
		add("sfx", f.ID, f.ID, fmt.Sprintf("%s %.2fs %s", f.Category, f.DurationS, f.Format), f.License)
	}
	for _, d := range m.SFX.ProceduralDSPRecipes {
		add("sfx", d.ID, d.ID, "procedural-dsp: "+d.Description, "CC0-1.0")
	}
	for _, b := range m.BGM {
		add("bgm", b.ID, b.Name, fmt.Sprintf("%s %dbpm %s", b.Mood, b.BPM, b.Duration), b.License)
	}
	for _, ic := range m.Icons.Sets {
		add("icons", ic.ID, ic.ID, "prefix:"+ic.IconifyPrefix+" usage:"+ic.ID+":<name>", ic.License)
	}
	for _, v := range m.Vectors.HandDrawn {
		add("vectors", v.ID, v.Name, "hand_drawn", v.License)
	}
	for _, v := range m.Vectors.AbstractShapes {
		add("vectors", v.ID, v.Name, "abstract_shapes", v.License)
	}
	for _, v := range m.Vectors.DeviceMockups {
		add("vectors", v.ID, v.Name, "device_mockups", v.License)
	}
	for _, t := range m.Textures {
		add("textures", t.ID, t.Name, t.Format, t.License)
	}
	for _, v := range m.TTSVoices.EdgeTTS.Voices {
		add("voices", v.ID, v.ID, fmt.Sprintf("%s %s %s", v.Locale, v.Gender, v.Style), "Edge-TTS")
	}

	sort.SliceStable(matches, func(i, j int) bool {
		if matches[i].score != matches[j].score {
			return matches[i].score > matches[j].score
		}
		return matches[i].res.ID < matches[j].res.ID
	})

	limit := MaxSearchResults
	if len(matches) < limit {
		limit = len(matches)
	}
	out := make([]SearchResult, 0, limit)
	for i := 0; i < limit; i++ {
		out = append(out, matches[i].res)
	}
	return out
}

func matchScore(query string, fields ...string) int {
	if query == "" {
		return 10
	}
	normQ := normalizeKey(query)
	best := 0
	for idx, f := range fields {
		lf := strings.ToLower(f)
		nf := normalizeKey(f)
		weight := 1
		if idx == 0 {
			weight = 3 // boost ID matches
		}
		if lf == query || nf == normQ {
			return 100 * weight
		}
		if strings.HasPrefix(lf, query) || strings.HasPrefix(nf, normQ) {
			if s := 60 * weight; s > best {
				best = s
			}
		} else if strings.Contains(lf, query) || strings.Contains(nf, normQ) {
			if s := 30 * weight; s > best {
				best = s
			}
		}
	}
	return best
}

func normalizeKey(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.ReplaceAll(s, "-", "_")
	s = strings.ReplaceAll(s, " ", "_")
	return s
}
