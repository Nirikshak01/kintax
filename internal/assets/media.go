package assets

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"image"
	"image/color"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/srwiley/oksvg"
	"github.com/srwiley/rasterx"
)

// AssetCredit records license and attribution metadata for CREDITS.txt.
type AssetCredit struct {
	Kind        string
	Name        string
	SourceURL   string
	License     string
	Attribution string
}

var httpClient = &http.Client{Timeout: 30 * time.Second}

// ResolveIcon loads an Iconify SVG from cache or fetches https://api.iconify.design/{prefix}/{name}.svg.
func ResolveIcon(name, cacheDir string) ([]byte, *AssetCredit, error) {
	prefix, iconName := splitIconName(name)
	safeName := strings.ReplaceAll(prefix+"--"+iconName, "/", "_")
	cachePath := filepath.Join(cacheDir, "icons", safeName+".svg")

	url := fmt.Sprintf("https://api.iconify.design/%s/%s.svg", prefix, iconName)
	credit := &AssetCredit{
		Kind:        "icon",
		Name:        prefix + ":" + iconName,
		SourceURL:   url,
		License:     iconifyKnownLicense(prefix),
		Attribution: fmt.Sprintf("Iconify (%s set)", prefix),
	}

	if b, err := os.ReadFile(cachePath); err == nil && len(b) > 0 {
		return b, credit, nil
	}

	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, credit, err
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, credit, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, credit, fmt.Errorf("iconify HTTP %d", resp.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 512*1024))
	if err != nil {
		return nil, credit, err
	}
	if !bytes.Contains(b, []byte("<svg")) {
		return nil, credit, fmt.Errorf("invalid svg response")
	}
	_ = os.MkdirAll(filepath.Dir(cachePath), 0755)
	_ = os.WriteFile(cachePath, b, 0644)
	return b, credit, nil
}

func splitIconName(name string) (string, string) {
	name = strings.TrimSpace(name)
	if idx := strings.IndexByte(name, ':'); idx > 0 {
		return name[:idx], name[idx+1:]
	}
	if idx := strings.IndexByte(name, '/'); idx > 0 {
		return name[:idx], name[idx+1:]
	}
	return "lucide", name
}

func iconifyKnownLicense(prefix string) string {
	switch strings.ToLower(prefix) {
	case "lucide", "tabler", "feather", "heroicons", "radix-icons":
		return "MIT (verify per Iconify collection)"
	case "mdi", "material-symbols":
		return "Apache-2.0 (verify per Iconify collection)"
	case "ph", "phosphor":
		return "MIT"
	default:
		return "Iconify collection license (see https://icon-sets.iconify.design/" + prefix + "/)"
	}
}

// ResolveEmoji loads a Noto Emoji (Apache-2.0, default) or Twemoji/OpenMoji SVG from cache or CDN.
// Prefix with "twemoji:" or "openmoji:" to override the default Noto Emoji set.
func ResolveEmoji(ch, cacheDir string) ([]byte, *AssetCredit, error) {
	url, cp, credit, err := emojiURLAndCredit(ch)
	if err != nil {
		return nil, nil, err
	}
	cachePath := filepath.Join(cacheDir, "emoji", credit.Kind+"-"+cp+".svg")

	if b, err := os.ReadFile(cachePath); err == nil && len(b) > 0 {
		cr := credit
		cr.Kind = "emoji"
		return b, &cr, nil
	}
	credit.Kind = "emoji"

	resp, err := httpClient.Get(url)
	if err != nil {
		return nil, &credit, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, &credit, fmt.Errorf("emoji HTTP %d", resp.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 512*1024))
	if err != nil {
		return nil, &credit, err
	}
	if !bytes.Contains(b, []byte("<svg")) {
		return nil, &credit, fmt.Errorf("invalid svg response")
	}
	_ = os.MkdirAll(filepath.Dir(cachePath), 0755)
	_ = os.WriteFile(cachePath, b, 0644)
	return b, &credit, nil
}

func emojiURLAndCredit(raw string) (string, string, AssetCredit, error) {
	set := "noto"
	ch := strings.TrimSpace(raw)
	if strings.HasPrefix(ch, "twemoji:") {
		set = "twemoji"
		ch = strings.TrimPrefix(ch, "twemoji:")
	} else if strings.HasPrefix(ch, "openmoji:") {
		set = "openmoji"
		ch = strings.TrimPrefix(ch, "openmoji:")
	} else if strings.HasPrefix(ch, "noto:") {
		ch = strings.TrimPrefix(ch, "noto:")
	}

	switch set {
	case "twemoji":
		cp := emojiCodepoints(ch, "-", true)
		if cp == "" {
			return "", "", AssetCredit{}, fmt.Errorf("empty emoji")
		}
		url := fmt.Sprintf("https://cdn.jsdelivr.net/gh/jdecked/twemoji@16.0.1/assets/svg/%s.svg", cp)
		return url, "tw-" + cp, AssetCredit{
			Kind:        "twemoji",
			Name:        ch + " (" + cp + ")",
			SourceURL:   url,
			License:     "CC-BY 4.0",
			Attribution: "Twemoji 16.0.1 (https://github.com/jdecked/twemoji)",
		}, nil
	case "openmoji":
		cp := strings.ToUpper(emojiCodepoints(ch, "-", true))
		if cp == "" {
			return "", "", AssetCredit{}, fmt.Errorf("empty emoji")
		}
		url := fmt.Sprintf("https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@latest/color/svg/%s.svg", cp)
		return url, "om-" + cp, AssetCredit{
			Kind:        "openmoji",
			Name:        ch + " (" + cp + ")",
			SourceURL:   url,
			License:     "CC-BY-SA-4.0",
			Attribution: "OpenMoji (https://openmoji.org)",
		}, nil
	default: // Noto Emoji (Apache-2.0)
		cp := emojiCodepoints(ch, "_", false)
		if cp == "" {
			return "", "", AssetCredit{}, fmt.Errorf("empty emoji")
		}
		url := fmt.Sprintf("https://cdn.jsdelivr.net/gh/googlefonts/noto-emoji@main/svg/emoji_u%s.svg", cp)
		return url, "noto-" + cp, AssetCredit{
			Kind:        "noto",
			Name:        ch + " (" + cp + ")",
			SourceURL:   url,
			License:     "Apache-2.0",
			Attribution: "Noto Emoji by Google (https://github.com/googlefonts/noto-emoji)",
		}, nil
	}
}

func emojiCodepoints(s, sep string, keepFE0FWithZWJ bool) string {
	runes := []rune(strings.TrimSpace(s))
	if len(runes) == 0 {
		return ""
	}
	hasZWJ := false
	for _, r := range runes {
		if r == 0x200d {
			hasZWJ = true
			break
		}
	}
	var parts []string
	for _, r := range runes {
		if r == 0xfe0f && (!keepFE0FWithZWJ || !hasZWJ) {
			continue
		}
		parts = append(parts, fmt.Sprintf("%x", r))
	}
	return strings.Join(parts, sep)
}

// RasterizeSVG renders SVG bytes into a w x h RGBA image, optionally tinting monochrome icons.
func RasterizeSVG(svgBytes []byte, w, h int, tint *color.RGBA) (*image.RGBA, error) {
	if w < 1 {
		w = 1
	}
	if h < 1 {
		h = 1
	}
	if tint != nil {
		hexCol := fmt.Sprintf("#%02x%02x%02x", tint.R, tint.G, tint.B)
		svgBytes = bytes.ReplaceAll(svgBytes, []byte("currentColor"), []byte(hexCol))
	}
	icon, err := oksvg.ReadIconStream(bytes.NewReader(svgBytes))
	if err != nil {
		return nil, err
	}
	icon.SetTarget(0, 0, float64(w), float64(h))
	rgba := image.NewRGBA(image.Rect(0, 0, w, h))
	scanner := rasterx.NewScannerGV(w, h, rgba, rgba.Bounds())
	ras := rasterx.NewDasher(w, h, scanner)
	icon.Draw(ras, 1.0)
	return rgba, nil
}

// LoadImage loads a local PNG/JPEG/SVG or cached HTTP image.
func LoadImage(src, cacheDir string) (image.Image, *AssetCredit, error) {
	if strings.HasPrefix(src, "http://") || strings.HasPrefix(src, "https://") {
		sum := sha256.Sum256([]byte(src))
		cachePath := filepath.Join(cacheDir, "images", hex.EncodeToString(sum[:12]))
		credit := &AssetCredit{
			Kind:      "image",
			Name:      src,
			SourceURL: src,
			License:   "External URL (verify source license)",
		}
		data, err := os.ReadFile(cachePath)
		if err != nil {
			resp, gErr := httpClient.Get(src)
			if gErr != nil {
				return nil, credit, gErr
			}
			defer resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				return nil, credit, fmt.Errorf("image HTTP %d", resp.StatusCode)
			}
			data, err = io.ReadAll(io.LimitReader(resp.Body, 16*1024*1024))
			if err != nil {
				return nil, credit, err
			}
			_ = os.MkdirAll(filepath.Dir(cachePath), 0755)
			_ = os.WriteFile(cachePath, data, 0644)
		}
		img, err := decodeImageOrSVG(data)
		return img, credit, err
	}

	data, err := os.ReadFile(src)
	if err != nil {
		return nil, nil, err
	}
	img, err := decodeImageOrSVG(data)
	return img, &AssetCredit{
		Kind: "image",
		Name: filepath.Base(src),
		License: "Local asset",
	}, err
}

func decodeImageOrSVG(data []byte) (image.Image, error) {
	trimmed := bytes.TrimSpace(data)
	if bytes.HasPrefix(trimmed, []byte("<svg")) || bytes.Contains(trimmed[:minInt(len(trimmed), 256)], []byte("<svg")) {
		return RasterizeSVG(data, 512, 512, nil)
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	return img, err
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
