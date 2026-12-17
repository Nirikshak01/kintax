package assets

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// MediaRegistrar registers local file paths on the ephemeral HTTP media server
// and returns a local URL supporting HTTP Range requests.
type MediaRegistrar interface {
	RegisterMedia(localPath string) (string, error)
}

// CacheStats summarizes cached asset storage under ~/.kintax/cache.
type CacheStats struct {
	CacheDir   string  `json:"cache_dir"`
	FileCount  int     `json:"file_count"`
	TotalBytes int64   `json:"total_bytes"`
	TotalMB    float64 `json:"total_mb"`
}

// Manager handles lazy asset resolution, caching, DSP synthesis, and CREDITS.txt tracking.
type Manager struct {
	CacheDir   string
	Manifest   *Manifest
	HTTPClient *http.Client
	Registrar  MediaRegistrar
	Registry   *Registry

	creditsMu sync.Mutex
}

// DefaultCacheDir returns ~/.kintax/cache.
func DefaultCacheDir() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("resolve home dir: %w", err)
	}
	return filepath.Join(home, ".kintax", "cache"), nil
}

// NewManager creates an asset Manager using the given cache directory (or ~/.kintax/cache if empty).
func NewManager(cacheDir string, registrar MediaRegistrar) (*Manager, error) {
	if cacheDir == "" {
		var err error
		cacheDir, err = DefaultCacheDir()
		if err != nil {
			return nil, err
		}
	}
	m, err := LoadManifest("")
	if err != nil {
		return nil, err
	}
	return &Manager{
		CacheDir: cacheDir,
		Manifest: m,
		HTTPClient: &http.Client{
			Timeout: 12 * time.Second,
		},
		Registrar: registrar,
		Registry:  NewRegistry("."),
	}, nil
}

// SetAssetDir configures the project-local asset registry directory (containing assets.lock.json).
func (mgr *Manager) SetAssetDir(dir string) {
	mgr.Registry = NewRegistry(dir)
}

// Search delegates to the manifest Search returning up to 10 compact results.
func (mgr *Manager) Search(query, kind string) []SearchResult {
	return mgr.Manifest.Search(query, kind)
}

// v25AudioAliases maps semantic v2.5 preset SFX/BGM tags to verified manifest IDs or DSP recipes.
var v25AudioAliases = map[string]string{
	"sub-drop":             "impact_sub_boom",
	"bass-drop":            "dsp_sub_boom",
	"riser-hit":            "riser_short_2s",
	"whoosh-tech":          "whoosh_whip_chop",
	"whoosh-soft":          "whoosh_fast_air",
	"click-confirm":        "ui_click_crisp",
	"pop-crisp":            "ui_pop_button",
	"servo-whir":           "dsp_hover_tick",
	"chime-warm":           "dsp_success_chord",
	"hyper-katana-drive":   "cyborg_ninja",
	"titanium-keynote-pad": "floating_cities",
	"warm-analog-pulse":    "digital_lemonade",
	"deep-synth-pulse":     "neon_laser_horizon",
}

// ResolveAudio resolves an SFX or BGM identifier or local file path to a local audio file path.
// It lazily downloads matched catalog entries into ~/.kintax/cache/{sfx,bgm}/ and falls back
// to pure-Go procedural DSP WAV synthesis for unknown/offline SFX.
func (mgr *Manager) ResolveAudio(idOrPath string) (string, error) {
	trimmed := strings.TrimSpace(idOrPath)
	if trimmed == "" {
		return "", errors.New("empty audio identifier")
	}

	// 0. External asset:// URI
	if strings.HasPrefix(trimmed, AssetURIPrefix) {
		if mgr.Registry == nil {
			return "", fmt.Errorf("missing asset %q: asset registry is not initialized", trimmed)
		}
		return mgr.Registry.ResolvePath(trimmed)
	}

	// 1. Direct local file path
	if info, err := os.Stat(trimmed); err == nil && !info.IsDir() {
		return filepath.Abs(trimmed)
	}
	if mgr.Registry != nil && !filepath.IsAbs(trimmed) {
		candidate := filepath.Join(mgr.Registry.Dir, trimmed)
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			return filepath.Abs(candidate)
		}
	}

	// Map semantic v2.5 preset audio tags to verified catalog IDs or DSP recipes.
	if mapped, ok := v25AudioAliases[strings.ToLower(trimmed)]; ok {
		trimmed = mapped
	}

	// 2. Direct procedural DSP recipe match
	if IsDSPRecipe(trimmed) {
		recipeID := normalizeKey(trimmed)
		outPath := filepath.Join(mgr.CacheDir, "sfx", recipeID+".wav")
		if isNonEmptyFile(outPath) {
			return outPath, nil
		}
		if err := SynthesizeDSPToWAV(recipeID, outPath); err != nil {
			return "", err
		}
		return outPath, nil
	}

	// 3. Match against sfx.direct_files
	if sfx := mgr.findBestSFX(trimmed); sfx != nil {
		ext := strings.TrimPrefix(sfx.Format, ".")
		if ext == "" {
			ext = "ogg"
		}
		outPath := filepath.Join(mgr.CacheDir, "sfx", sfx.ID+"."+ext)
		if isNonEmptyFile(outPath) {
			return outPath, nil
		}
		if err := mgr.downloadFile(sfx.URL, outPath); err == nil {
			if sfx.AttributionRequired || sfx.Attribution != "" {
				_ = mgr.appendCredit(sfx.ID, sfx.License, sfx.Attribution)
			}
			return outPath, nil
		}
		// Offline/network failure fallback -> synthesize procedural DSP WAV
		return mgr.synthesizeFallback(trimmed)
	}

	// 4. Match against bgm tracks
	if bgm := mgr.findBestBGM(trimmed); bgm != nil {
		ext := strings.TrimPrefix(filepath.Ext(bgm.URL), ".")
		if ext == "" || len(ext) > 5 {
			ext = "mp3"
		}
		outPath := filepath.Join(mgr.CacheDir, "bgm", bgm.ID+"."+ext)
		if isNonEmptyFile(outPath) {
			return outPath, nil
		}
		if err := mgr.downloadFile(bgm.URL, outPath); err != nil {
			return "", fmt.Errorf("download bgm %q: %w", bgm.ID, err)
		}
		if bgm.AttributionRequired || bgm.Attribution != "" {
			_ = mgr.appendCredit(bgm.ID, bgm.License, bgm.Attribution)
		}
		return outPath, nil
	}

	// 5. Unknown SFX ID -> procedural DSP fallback so render never crashes
	return mgr.synthesizeFallback(trimmed)
}

// ResolveImage resolves a local path, icon spec (e.g. "lucide:sparkles"), manifest vector/texture ID,
// remote URL, or plain search query into a browser-accessible URL (via MediaRegistrar when local/cached).
// Never fails the render if offline: returns "" gracefully on search/network failure.
func (mgr *Manager) ResolveImage(queryOrSrc string) (string, error) {
	trimmed := strings.TrimSpace(queryOrSrc)
	if trimmed == "" {
		return "", nil
	}

	// 0. External asset:// URI (strict: return error if missing)
	if strings.HasPrefix(trimmed, AssetURIPrefix) {
		if mgr.Registry == nil {
			return "", fmt.Errorf("missing asset %q: asset registry is not initialized", trimmed)
		}
		abs, err := mgr.Registry.ResolvePath(trimmed)
		if err != nil {
			return "", err
		}
		return mgr.registerOrPath(abs)
	}

	// 1. Local file path
	if info, err := os.Stat(trimmed); err == nil && !info.IsDir() {
		abs, err := filepath.Abs(trimmed)
		if err != nil {
			return "", err
		}
		return mgr.registerOrPath(abs)
	}
	if mgr.Registry != nil && !filepath.IsAbs(trimmed) {
		candidate := filepath.Join(mgr.Registry.Dir, trimmed)
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			abs, err := filepath.Abs(candidate)
			if err != nil {
				return "", err
			}
			return mgr.registerOrPath(abs)
		}
	}

	// 2. Explicit HTTP(S), data: URI, or root-relative URL
	if strings.HasPrefix(trimmed, "http://") || strings.HasPrefix(trimmed, "https://") || strings.HasPrefix(trimmed, "data:") || strings.HasPrefix(trimmed, "/") {
		return trimmed, nil
	}

	// 3. Icon syntax: "<set>:<name>" (e.g. "lucide:sparkles", "tabler:bolt", "simple-icons:github")
	if setID, iconName, ok := strings.Cut(trimmed, ":"); ok && iconName != "" {
		if ic := mgr.findIconSet(setID); ic != nil {
			rawURL := ic.DirectURLTemplate
			if rawURL == "" {
				rawURL = mgr.Manifest.Icons.IconifyAPI
			}
			rawURL = strings.ReplaceAll(rawURL, "{prefix}", ic.IconifyPrefix)
			rawURL = strings.ReplaceAll(rawURL, "{name}", iconName)
			rawURL = strings.ReplaceAll(rawURL, "{slug}", iconName)

			cachePath := filepath.Join(mgr.CacheDir, "visuals", fmt.Sprintf("icon_%s_%s.svg", ic.ID, sanitizeFilename(iconName)))
			if isNonEmptyFile(cachePath) {
				return mgr.registerOrPath(cachePath)
			}
			if err := mgr.downloadFile(rawURL, cachePath); err == nil {
				if ic.AttributionRequired || ic.Attribution != "" {
					_ = mgr.appendCredit(ic.ID+":"+iconName, ic.License, ic.Attribution)
				}
				return mgr.registerOrPath(cachePath)
			}
			return "", nil
		}
	}

	// 4. Manifest textures or vectors by ID
	if tex := mgr.findTexture(trimmed); tex != nil && tex.URL != "" {
		ext := strings.TrimPrefix(tex.Format, ".")
		if ext == "" {
			ext = "png"
		}
		cachePath := filepath.Join(mgr.CacheDir, "visuals", tex.ID+"."+ext)
		if !isNonEmptyFile(cachePath) {
			if err := mgr.downloadFile(tex.URL, cachePath); err != nil {
				return "", nil
			}
			if tex.AttributionRequired || tex.Attribution != "" {
				_ = mgr.appendCredit(tex.ID, tex.License, tex.Attribution)
			}
		}
		return mgr.registerOrPath(cachePath)
	}
	if vec := mgr.findVector(trimmed); vec != nil {
		targetURL := vec.URL
		if targetURL == "" && len(vec.SampleURLs) > 0 {
			targetURL = vec.SampleURLs[0]
		}
		if targetURL != "" {
			ext := strings.TrimPrefix(filepath.Ext(targetURL), ".")
			if ext == "" || len(ext) > 5 {
				ext = "svg"
			}
			cachePath := filepath.Join(mgr.CacheDir, "visuals", vec.ID+"."+ext)
			if !isNonEmptyFile(cachePath) {
				if err := mgr.downloadFile(targetURL, cachePath); err != nil {
					return "", nil
				}
				if vec.AttributionRequired || vec.Attribution != "" {
					_ = mgr.appendCredit(vec.ID, vec.License, vec.Attribution)
				}
			}
			return mgr.registerOrPath(cachePath)
		}
	}

	// 5. Plain search query -> Wikimedia Commons public image search with graceful offline fallback
	sum := sha256.Sum256([]byte(strings.ToLower(trimmed)))
	hashKey := hex.EncodeToString(sum[:8])
	for _, ext := range []string{"jpg", "png", "webp"} {
		candidate := filepath.Join(mgr.CacheDir, "visuals", "q_"+hashKey+"."+ext)
		if isNonEmptyFile(candidate) {
			return mgr.registerOrPath(candidate)
		}
	}

	imgURL, ext, credit := mgr.searchWikimediaCommons(trimmed)
	if imgURL == "" {
		return "", nil
	}
	cachePath := filepath.Join(mgr.CacheDir, "visuals", "q_"+hashKey+"."+ext)
	if err := mgr.downloadFile(imgURL, cachePath); err != nil {
		return "", nil
	}
	if credit != "" {
		_ = mgr.appendCredit("query:"+trimmed, "Wikimedia Commons", credit)
	}
	return mgr.registerOrPath(cachePath)
}

// CacheStatus inspects ~/.kintax/cache and returns file count and size metrics.
func (mgr *Manager) CacheStatus() (CacheStats, error) {
	stats := CacheStats{CacheDir: mgr.CacheDir}
	if _, err := os.Stat(mgr.CacheDir); errors.Is(err, os.ErrNotExist) {
		return stats, nil
	}
	err := filepath.WalkDir(mgr.CacheDir, func(_ string, d os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return nil
		}
		stats.FileCount++
		stats.TotalBytes += info.Size()
		return nil
	})
	stats.TotalMB = float64(stats.TotalBytes) / (1024.0 * 1024.0)
	return stats, err
}

// CacheClean deletes the cache directory and returns the number of freed bytes.
func (mgr *Manager) CacheClean() (int64, error) {
	stats, err := mgr.CacheStatus()
	if err != nil {
		return 0, err
	}
	if _, err := os.Stat(mgr.CacheDir); errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	if err := os.RemoveAll(mgr.CacheDir); err != nil {
		return 0, fmt.Errorf("remove cache dir: %w", err)
	}
	return stats.TotalBytes, nil
}

func (mgr *Manager) synthesizeFallback(sfxID string) (string, error) {
	recipeID := FallbackDSPIDForQuery(sfxID)
	outPath := filepath.Join(mgr.CacheDir, "sfx", recipeID+".wav")
	if isNonEmptyFile(outPath) {
		return outPath, nil
	}
	if err := SynthesizeDSPToWAV(recipeID, outPath); err != nil {
		return "", err
	}
	return outPath, nil
}

func (mgr *Manager) registerOrPath(absPath string) (string, error) {
	if mgr.Registrar != nil {
		return mgr.Registrar.RegisterMedia(absPath)
	}
	return absPath, nil
}

func (mgr *Manager) findBestSFX(query string) *SFXFile {
	nq := normalizeKey(query)
	var best *SFXFile
	bestScore := 0
	for i := range mgr.Manifest.SFX.DirectFiles {
		item := &mgr.Manifest.SFX.DirectFiles[i]
		s := matchScore(nq, item.ID, item.Category)
		if s > bestScore {
			bestScore = s
			best = item
		}
	}
	if bestScore >= 30 {
		return best
	}
	return nil
}

func (mgr *Manager) findBestBGM(query string) *BGMTrack {
	nq := normalizeKey(query)
	var best *BGMTrack
	bestScore := 0
	for i := range mgr.Manifest.BGM {
		item := &mgr.Manifest.BGM[i]
		s := matchScore(nq, item.ID, item.Name, item.Mood)
		if s > bestScore {
			bestScore = s
			best = item
		}
	}
	if bestScore >= 30 {
		return best
	}
	return nil
}

func (mgr *Manager) findIconSet(setID string) *IconSet {
	nq := normalizeKey(setID)
	for i := range mgr.Manifest.Icons.Sets {
		if normalizeKey(mgr.Manifest.Icons.Sets[i].ID) == nq ||
			normalizeKey(mgr.Manifest.Icons.Sets[i].IconifyPrefix) == nq {
			return &mgr.Manifest.Icons.Sets[i]
		}
	}
	return nil
}

func (mgr *Manager) findTexture(id string) *TextureItem {
	nq := normalizeKey(id)
	for i := range mgr.Manifest.Textures {
		if normalizeKey(mgr.Manifest.Textures[i].ID) == nq {
			return &mgr.Manifest.Textures[i]
		}
	}
	return nil
}

func (mgr *Manager) findVector(id string) *VectorItem {
	nq := normalizeKey(id)
	groups := [][]VectorItem{
		mgr.Manifest.Vectors.HandDrawn,
		mgr.Manifest.Vectors.AbstractShapes,
		mgr.Manifest.Vectors.DeviceMockups,
	}
	for _, g := range groups {
		for i := range g {
			if normalizeKey(g[i].ID) == nq {
				return &g[i]
			}
		}
	}
	return nil
}

func (mgr *Manager) downloadFile(rawURL, destPath string) error {
	if rawURL == "" {
		return errors.New("empty download URL")
	}
	req, err := http.NewRequest(http.MethodGet, rawURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Kintax/2.0 (https://github.com/Nirikshak01/kintax)")

	resp, err := mgr.HTTPClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("http %d from %s", resp.StatusCode, rawURL)
	}

	if err := os.MkdirAll(filepath.Dir(destPath), 0o755); err != nil {
		return err
	}
	tmpPath := destPath + ".tmp"
	f, err := os.Create(tmpPath)
	if err != nil {
		return err
	}
	if _, err := io.Copy(f, resp.Body); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return os.Rename(tmpPath, destPath)
}

func (mgr *Manager) appendCredit(id, license, attribution string) error {
	if attribution == "" && license == "" {
		return nil
	}
	mgr.creditsMu.Lock()
	defer mgr.creditsMu.Unlock()

	if err := os.MkdirAll(mgr.CacheDir, 0o755); err != nil {
		return err
	}
	creditsName := mgr.Manifest.CreditsFile
	if creditsName == "" {
		creditsName = "CREDITS.txt"
	}
	creditsPath := filepath.Join(mgr.CacheDir, creditsName)

	line := fmt.Sprintf("[%s] (%s) %s", id, license, attribution)
	if existing, err := os.ReadFile(creditsPath); err == nil {
		if strings.Contains(string(existing), line) {
			return nil
		}
	}

	f, err := os.OpenFile(creditsPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = fmt.Fprintln(f, line)
	return err
}

func (mgr *Manager) searchWikimediaCommons(query string) (imgURL, ext, credit string) {
	endpoint := "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=3&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280&format=json&gsrsearch=" +
		url.QueryEscape(query)

	client := &http.Client{Timeout: 4 * time.Second}
	req, err := http.NewRequest(http.MethodGet, endpoint, nil)
	if err != nil {
		return "", "", ""
	}
	req.Header.Set("User-Agent", "Kintax/2.0 (https://github.com/Nirikshak01/kintax)")

	resp, err := client.Do(req)
	if err != nil {
		return "", "", ""
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", "", ""
	}

	var payload struct {
		Query struct {
			Pages map[string]struct {
				Title     string `json:"title"`
				ImageInfo []struct {
					ThumbURL string `json:"thumburl"`
					URL      string `json:"url"`
					MIME     string `json:"mime"`
				} `json:"imageinfo"`
			} `json:"pages"`
		} `json:"query"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", "", ""
	}

	for _, page := range payload.Query.Pages {
		if len(page.ImageInfo) == 0 {
			continue
		}
		info := page.ImageInfo[0]
		target := info.ThumbURL
		if target == "" {
			target = info.URL
		}
		if target == "" {
			continue
		}
		switch info.MIME {
		case "image/jpeg":
			return target, "jpg", page.Title + " (" + info.URL + ")"
		case "image/png":
			return target, "png", page.Title + " (" + info.URL + ")"
		case "image/webp":
			return target, "webp", page.Title + " (" + info.URL + ")"
		}
	}
	return "", "", ""
}

func isNonEmptyFile(p string) bool {
	info, err := os.Stat(p)
	return err == nil && !info.IsDir() && info.Size() > 0
}

func sanitizeFilename(s string) string {
	var b strings.Builder
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' {
			b.WriteRune(r)
		} else {
			b.WriteByte('_')
		}
	}
	if b.Len() == 0 {
		return "asset"
	}
	return b.String()
}
