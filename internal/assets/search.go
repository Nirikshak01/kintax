package assets

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// SearchResult is a compact, token-efficient manifest/cache search hit.
type SearchResult struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Category string `json:"category,omitempty"`
	Meta     string `json:"meta,omitempty"`
	Cached   bool   `json:"cached"`
	License  string `json:"license"`
	Snippet  string `json:"snippet"`
	search   string
	score    int
}

// SearchOptions filters and limits asset search results.
type SearchOptions struct {
	Type     string
	Mood     string
	Category string
	Limit    int
	CacheDir string
}

// SearchAssets indexes the embedded manifest + cached extracted pack files and searches them.
func SearchAssets(query string, opts SearchOptions) ([]SearchResult, error) {
	m, err := LoadManifest()
	if err != nil {
		return nil, err
	}
	if opts.CacheDir == "" {
		opts.CacheDir = DefaultCacheDir()
	}
	if opts.Limit <= 0 {
		opts.Limit = 15
	}

	items := buildSearchIndex(m, opts.CacheDir)
	q := strings.ToLower(strings.TrimSpace(query))
	qTokens := strings.Fields(q)
	wantType := strings.ToLower(strings.TrimSpace(opts.Type))
	wantMood := strings.ToLower(strings.TrimSpace(opts.Mood))
	wantCat := strings.ToLower(strings.TrimSpace(opts.Category))

	var matched []SearchResult
	for _, it := range items {
		if wantType != "" && it.Type != wantType {
			continue
		}
		if wantMood != "" && !strings.Contains(strings.ToLower(it.Category), wantMood) {
			continue
		}
		if wantCat != "" && !strings.Contains(strings.ToLower(it.Category), wantCat) {
			continue
		}
		if q != "" {
			score := scoreMatch(it.ID, it.search, q, qTokens)
			if score == 0 {
				continue
			}
			it.score = score
		} else {
			it.score = 1
			if it.Cached {
				it.score = 2
			}
		}
		matched = append(matched, it)
	}

	sort.SliceStable(matched, func(i, j int) bool {
		if matched[i].score != matched[j].score {
			return matched[i].score > matched[j].score
		}
		if matched[i].Cached != matched[j].Cached {
			return matched[i].Cached
		}
		return matched[i].ID < matched[j].ID
	})

	if len(matched) > opts.Limit {
		matched = matched[:opts.Limit]
	}
	return matched, nil
}

func scoreMatch(id, hay, q string, tokens []string) int {
	lid := strings.ToLower(id)
	if lid == q {
		return 100
	}
	if strings.HasPrefix(lid, q) {
		return 80
	}
	if strings.Contains(lid, q) {
		return 60
	}
	if strings.Contains(hay, q) {
		return 40
	}
	all := true
	for _, tok := range tokens {
		if !strings.Contains(hay, tok) {
			all = false
			break
		}
	}
	if all && len(tokens) > 0 {
		return 25
	}
	return 0
}

func buildSearchIndex(m *Manifest, cacheDir string) []SearchResult {
	var out []SearchResult

	// 1. Direct SFX (35)
	for _, s := range m.SFX.DirectFiles {
		meta := s.Format
		if s.DurationS > 0 {
			meta = fmt.Sprintf("%.2fs %s", s.DurationS, s.Format)
		}
		cached := fileExists(filepath.Join(cacheDir, "sfx", "direct", s.ID+"."+s.Format))
		out = append(out, SearchResult{
			ID:       s.ID,
			Type:     "sfx",
			Category: s.Category,
			Meta:     meta,
			Cached:   cached,
			License:  s.License,
			Snippet:  fmt.Sprintf(`Sfx(%q, 0.0)`, s.ID),
			search:   strings.ToLower(s.ID + " " + s.Category + " " + s.Attribution),
		})
	}

	// 2. DSP recipes (8)
	for _, d := range m.SFX.DSPRecipes {
		out = append(out, SearchResult{
			ID:       d.ID,
			Type:     "sfx",
			Category: "procedural_dsp",
			Meta:     "offline synth",
			Cached:   true,
			License:  "MIT",
			Snippet:  fmt.Sprintf(`Sfx(%q, 0.0)`, d.ID),
			search:   strings.ToLower(d.ID + " dsp procedural " + d.Description),
		})
	}

	// 3. SFX packs + extracted files inside cached pack directories
	for _, p := range m.SFX.Packs {
		packDir := filepath.Join(cacheDir, "sfx", "packs", p.ID)
		cached := dirNonEmpty(packDir)
		cats := strings.Join(p.Categories, ",")
		out = append(out, SearchResult{
			ID:       p.ID,
			Type:     "sfx",
			Category: "pack:" + cats,
			Meta:     fmt.Sprintf("%dKB %s", p.SizeKB, p.Format),
			Cached:   cached,
			License:  p.License,
			Snippet:  fmt.Sprintf(`kintax assets pull --pack %s`, p.ID),
			search:   strings.ToLower(p.ID + " " + p.Name + " " + cats),
		})
		if cached {
			_ = filepath.WalkDir(packDir, func(path string, d os.DirEntry, err error) error {
				if err != nil || d.IsDir() {
					return nil
				}
				ext := strings.ToLower(filepath.Ext(d.Name()))
				if ext != ".ogg" && ext != ".wav" && ext != ".mp3" {
					return nil
				}
				rel, _ := filepath.Rel(packDir, path)
				id := p.ID + "/" + strings.TrimSuffix(filepath.ToSlash(rel), ext)
				out = append(out, SearchResult{
					ID:       id,
					Type:     "sfx",
					Category: filepath.ToSlash(filepath.Dir(rel)),
					Meta:     strings.TrimPrefix(ext, "."),
					Cached:   true,
					License:  p.License,
					Snippet:  fmt.Sprintf(`Sfx(%q, 0.0)`, id),
					search:   strings.ToLower(id + " " + p.ID),
				})
				return nil
			})
		}
	}

	// 4. BGM tracks (20)
	for _, b := range m.BGM {
		meta := b.Duration
		if b.BPM != nil {
			meta = fmt.Sprintf("%d BPM, %s", *b.BPM, b.Duration)
		}
		cached := fileExists(filepath.Join(cacheDir, "bgm", b.ID+".mp3"))
		out = append(out, SearchResult{
			ID:       b.ID,
			Type:     "bgm",
			Category: b.Mood,
			Meta:     meta,
			Cached:   cached,
			License:  b.License,
			Snippet:  fmt.Sprintf(`Bgm(%q, 0.2)`, b.ID),
			search:   strings.ToLower(b.ID + " " + b.Name + " " + b.Mood),
		})
	}

	// 5. Fonts (20)
	for _, f := range m.Fonts {
		cached := isStarterEmbeddedFont(f.ID) || dirNonEmpty(filepath.Join(cacheDir, "fonts", f.ID))
		out = append(out, SearchResult{
			ID:       f.ID,
			Type:     "font",
			Category: f.Category,
			Meta:     fmt.Sprintf("%d weights", len(f.Files)),
			Cached:   cached,
			License:  f.License,
			Snippet:  f.ID,
			search:   strings.ToLower(f.ID + " " + f.Name + " " + f.Category),
		})
	}

	// 6. Icon sets (5)
	for _, ic := range m.Icons.Sets {
		out = append(out, SearchResult{
			ID:       ic.ID,
			Type:     "icon",
			Category: "iconify",
			Meta:     ic.Prefix + ":<name>",
			Cached:   false,
			License:  ic.License,
			Snippet:  fmt.Sprintf(`Icon("%s:zap", 64)`, ic.Prefix),
			search:   strings.ToLower(ic.ID + " " + ic.Prefix + " " + ic.Attribution),
		})
	}

	// 7. Emoji sets (3)
	for _, em := range m.Emojis {
		out = append(out, SearchResult{
			ID:       em.ID,
			Type:     "emoji",
			Category: "svg_emoji",
			Meta:     em.License,
			Cached:   false,
			License:  em.License,
			Snippet:  `Emoji("🚀", 64)`,
			search:   strings.ToLower(em.ID + " " + em.Name),
		})
	}

	// 8. Vectors (15)
	addVec := func(cat string, list []VectorEntry) {
		for _, v := range list {
			cached := fileExists(filepath.Join(cacheDir, "vectors", v.ID+".svg"))
			snip := fmt.Sprintf(`Image(%q, "contain")`, v.ID)
			if cat == "device_mockups" {
				snip = fmt.Sprintf(`DeviceFrame(%q, [child])`, v.ID)
			}
			out = append(out, SearchResult{
				ID:       v.ID,
				Type:     "vector",
				Category: cat,
				Meta:     "svg",
				Cached:   cached,
				License:  v.License,
				Snippet:  snip,
				search:   strings.ToLower(v.ID + " " + v.Name + " " + cat),
			})
		}
	}
	addVec("hand_drawn", m.Vectors.HandDrawn)
	addVec("abstract_shapes", m.Vectors.AbstractShapes)
	addVec("device_mockups", m.Vectors.DeviceMockups)

	// 9. Textures (6)
	for _, tx := range m.Textures {
		cached := fileExists(filepath.Join(cacheDir, "textures", tx.ID+"."+tx.Format))
		out = append(out, SearchResult{
			ID:       tx.ID,
			Type:     "texture",
			Category: "overlay",
			Meta:     tx.Format,
			Cached:   cached,
			License:  tx.License,
			Snippet:  tx.ID,
			search:   strings.ToLower(tx.ID + " " + tx.Name),
		})
	}

	// 10. Themes (5)
	themeKeys := make([]string, 0, len(m.Themes))
	for k := range m.Themes {
		themeKeys = append(themeKeys, k)
	}
	sort.Strings(themeKeys)
	for _, k := range themeKeys {
		th := m.Themes[k]
		out = append(out, SearchResult{
			ID:       k,
			Type:     "theme",
			Category: th.Fonts.Display + "+" + th.Fonts.Mono,
			Meta:     th.Accent,
			Cached:   true,
			License:  "MIT",
			Snippet:  fmt.Sprintf(`Video([scenes], music, "16:9", 30, null, null, %q)`, k),
			search:   strings.ToLower(k + " theme " + th.Fonts.Display + " " + th.Fonts.Body + " " + th.Fonts.Mono),
		})
	}

	return out
}

func isStarterEmbeddedFont(id string) bool {
	switch id {
	case "inter", "geist-sans", "jetbrains-mono", "instrument-serif", "doto":
		return true
	}
	return false
}

func fileExists(path string) bool {
	st, err := os.Stat(path)
	return err == nil && !st.IsDir() && st.Size() > 0
}

func dirNonEmpty(path string) bool {
	ents, err := os.ReadDir(path)
	return err == nil && len(ents) > 0
}
