package audio

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
)

// AssetPack describes an optional downloadable CC0/CC-BY audio pack.
type AssetPack struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	URL         string `json:"url"`
	License     string `json:"license"`
	Attribution string `json:"attribution"`
}

// OptionalPacks lists verified optional external audio packs documented in KINTAX.
var OptionalPacks = []AssetPack{
	{
		ID:          "kenney-interface-sounds",
		Name:        "Kenney Interface Sounds",
		URL:         "https://kenney.nl/assets/interface-sounds",
		License:     "CC0 1.0 Universal",
		Attribution: "Kenney (https://kenney.nl)",
	},
	{
		ID:          "kenney-ui-audio",
		Name:        "Kenney UI Audio",
		URL:         "https://kenney.nl/assets/ui-audio",
		License:     "CC0 1.0 Universal",
		Attribution: "Kenney (https://kenney.nl)",
	},
	{
		ID:          "incompetech",
		Name:        "Incompetech Royalty-Free Music",
		URL:         "https://incompetech.com/music/royalty-free/music.html",
		License:     "CC-BY 4.0 (attribution required)",
		Attribution: "Kevin MacLeod (incompetech.com)",
	},
}

// CacheCustomAsset downloads a user-specified audio URL into cacheDir/packs/ for reuse.
func CacheCustomAsset(url, name, cacheDir string) (string, error) {
	if err := os.MkdirAll(filepath.Join(cacheDir, "packs"), 0755); err != nil {
		return "", err
	}
	dest := filepath.Join(cacheDir, "packs", filepath.Base(name))
	resp, err := http.Get(url)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("download HTTP %d", resp.StatusCode)
	}
	f, err := os.Create(dest)
	if err != nil {
		return "", err
	}
	defer f.Close()
	if _, err := io.Copy(f, io.LimitReader(resp.Body, 64*1024*1024)); err != nil {
		return "", err
	}
	return dest, nil
}
