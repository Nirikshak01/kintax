package assets

import (
	_ "embed"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

//go:embed manifest.json
var embeddedManifestBytes []byte

// DefaultCacheDir returns ~/.kintax/cache (or $KINTAX_CACHE_DIR).
func DefaultCacheDir() string {
	if env := os.Getenv("KINTAX_CACHE_DIR"); env != "" {
		return env
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return filepath.Join(os.TempDir(), ".kintax", "cache")
	}
	return filepath.Join(home, ".kintax", "cache")
}

// Manifest mirrors internal/assets/manifest.json.
type Manifest struct {
	SchemaVersion string                `json:"schema_version"`
	Engine        string                `json:"engine"`
	CacheDir      string                `json:"cache_dir"`
	CreditsFile   string                `json:"credits_file"`
	SFX           SFXCatalog            `json:"sfx"`
	BGM           []BGMTrack            `json:"bgm"`
	Fonts         []FontEntry           `json:"fonts"`
	Icons         IconsCatalog          `json:"icons"`
	Emojis        []EmojiSet            `json:"emojis"`
	Vectors       VectorsCatalog        `json:"vectors"`
	Textures      []TextureEntry        `json:"textures"`
	TTSVoices     TTSVoicesCatalog      `json:"tts_voices"`
	Themes        map[string]ThemeEntry `json:"themes"`
}

type SFXCatalog struct {
	Packs       []SFXPack   `json:"packs"`
	DirectFiles []DirectSFX `json:"direct_files"`
	DSPRecipes  []DSPRecipe `json:"procedural_dsp_recipes"`
}

type SFXPack struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Categories  []string `json:"categories"`
	URL         string   `json:"url"`
	Format      string   `json:"format"`
	SizeKB      int      `json:"size_kb"`
	StarterPack bool     `json:"starter_pack"`
	License     string   `json:"license"`
	Attribution string   `json:"attribution"`
}

type DirectSFX struct {
	ID          string  `json:"id"`
	Category    string  `json:"category"`
	URL         string  `json:"url"`
	Format      string  `json:"format"`
	DurationS   float64 `json:"duration_s"`
	SizeKB      int     `json:"size_kb"`
	License     string  `json:"license"`
	Attribution string  `json:"attribution"`
}

type DSPRecipe struct {
	ID          string `json:"id"`
	Description string `json:"description"`
}

type BGMTrack struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Mood        string `json:"mood"`
	BPM         *int   `json:"bpm"`
	Duration    string `json:"duration"`
	URL         string `json:"url"`
	StarterPack bool   `json:"starter_pack"`
	License     string `json:"license"`
	Attribution string `json:"attribution"`
}

type FontEntry struct {
	ID          string            `json:"id"`
	Name        string            `json:"name"`
	Category    string            `json:"category"`
	StarterPack bool              `json:"starter_pack"`
	License     string            `json:"license"`
	Attribution string            `json:"attribution"`
	Files       map[string]string `json:"files"`
}

type IconsCatalog struct {
	IconifyAPI string    `json:"iconify_api"`
	Sets       []IconSet `json:"sets"`
}

type IconSet struct {
	ID          string `json:"id"`
	Prefix      string `json:"iconify_prefix"`
	License     string `json:"license"`
	Attribution string `json:"attribution"`
}

type EmojiSet struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	URLTemplate string `json:"url_template"`
	Case        string `json:"case"`
	Separator   string `json:"separator"`
	StripFE0F   string `json:"strip_fe0f"`
	License     string `json:"license"`
	Attribution string `json:"attribution"`
}

type VectorsCatalog struct {
	HandDrawn      []VectorEntry `json:"hand_drawn"`
	AbstractShapes []VectorEntry `json:"abstract_shapes"`
	DeviceMockups  []VectorEntry `json:"device_mockups"`
}

type VectorEntry struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	URL         string   `json:"url"`
	URLTemplate string   `json:"url_template"`
	SampleURLs  []string `json:"sample_urls"`
	License     string   `json:"license"`
	Attribution string   `json:"attribution"`
}

type TextureEntry struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	URL         string `json:"url"`
	Format      string `json:"format"`
	StarterPack bool   `json:"starter_pack"`
	License     string `json:"license"`
	Attribution string `json:"attribution"`
}

type TTSVoicesCatalog struct {
	PiperLocalONNX struct {
		Binaries map[string]string `json:"binaries"`
		Voices   []struct {
			ID        string  `json:"id"`
			ONNXURL   string  `json:"onnx_url"`
			ConfigURL string  `json:"config_url"`
			SizeMB    float64 `json:"size_mb"`
			License   string  `json:"license"`
		} `json:"voices"`
	} `json:"piper_local_onnx"`
	WhisperAlignment struct {
		LocalGGMLModels []struct {
			ID      string  `json:"id"`
			URL     string  `json:"url"`
			SizeMB  float64 `json:"size_mb"`
			License string  `json:"license"`
		} `json:"local_ggml_models"`
	} `json:"whisper_alignment"`
}

type ThemeEntry struct {
	Bg          string `json:"bg"`
	Surface     string `json:"surface"`
	Border      string `json:"border"`
	TextPrimary string `json:"textPrimary"`
	TextMuted   string `json:"textMuted"`
	Accent      string `json:"accent"`
	AccentSoft  string `json:"accentSoft"`
	Success     string `json:"success"`
	Danger      string `json:"danger"`
	Fonts       struct {
		Display string `json:"display"`
		Body    string `json:"body"`
		Mono    string `json:"mono"`
	} `json:"fonts"`
}

var (
	manifestOnce sync.Once
	manifestInst *Manifest
	manifestErr  error
)

// LoadManifest parses the embedded manifest.json once.
func LoadManifest() (*Manifest, error) {
	manifestOnce.Do(func() {
		var m Manifest
		if err := json.Unmarshal(embeddedManifestBytes, &m); err != nil {
			manifestErr = err
			return
		}
		manifestInst = &m
	})
	return manifestInst, manifestErr
}
