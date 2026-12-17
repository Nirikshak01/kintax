package assets

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	_ "golang.org/x/image/webp"
)

const (
	AssetURIPrefix = "asset://"
	LockFileName   = "assets.lock.json"
)

// AssetEntry represents a single locked external asset in assets.lock.json.
type AssetEntry struct {
	ID          string  `json:"id"`
	Source      string  `json:"source"`
	LocalPath   string  `json:"localPath"`
	SHA256      string  `json:"sha256"`
	MimeType    string  `json:"mimeType,omitempty"`
	Width       int     `json:"width,omitempty"`
	Height      int     `json:"height,omitempty"`
	Duration    float64 `json:"duration,omitempty"`
	Attribution string  `json:"attribution,omitempty"`
	SourceURL   string  `json:"sourceUrl,omitempty"`
	UpdatedAt   string  `json:"updatedAt,omitempty"`
}

// AssetLock is the root schema of assets.lock.json.
type AssetLock struct {
	Version string                `json:"version"`
	Assets  map[string]AssetEntry `json:"assets"`
}

// AddOptions provides optional metadata when adding/replacing an asset.
type AddOptions struct {
	Replace     bool
	Attribution string
	SourceURL   string
	MimeType    string
}

// Registry manages project-local external assets under .kintax/assets/ and assets.lock.json.
type Registry struct {
	Dir        string
	HTTPClient *http.Client
}

// NewRegistry creates a Registry rooted at dir (defaults to "." if empty).
func NewRegistry(dir string) *Registry {
	trimmed := strings.TrimSpace(dir)
	if trimmed == "" {
		trimmed = "."
	}
	return &Registry{
		Dir: trimmed,
		HTTPClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

// ParseAssetURI extracts the asset ID from an "asset://<id>" URI.
func ParseAssetURI(s string) (string, bool) {
	trimmed := strings.TrimSpace(s)
	if !strings.HasPrefix(trimmed, AssetURIPrefix) {
		return "", false
	}
	id := strings.TrimSpace(strings.TrimPrefix(trimmed, AssetURIPrefix))
	if id == "" {
		return "", false
	}
	return id, true
}

// LockPath returns the path to assets.lock.json.
func (r *Registry) LockPath() string {
	return filepath.Join(r.Dir, LockFileName)
}

// AssetsDir returns the path to .kintax/assets/.
func (r *Registry) AssetsDir() string {
	return filepath.Join(r.Dir, ".kintax", "assets")
}

// Load reads assets.lock.json, returning an empty lock if the file does not exist yet.
func (r *Registry) Load() (*AssetLock, error) {
	p := r.LockPath()
	b, err := os.ReadFile(p)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return &AssetLock{
				Version: "1",
				Assets:  make(map[string]AssetEntry),
			}, nil
		}
		return nil, fmt.Errorf("read %s: %w", p, err)
	}
	var lock AssetLock
	if err := json.Unmarshal(b, &lock); err != nil {
		return nil, fmt.Errorf("parse %s: %w", p, err)
	}
	if lock.Version == "" {
		lock.Version = "1"
	}
	if lock.Assets == nil {
		lock.Assets = make(map[string]AssetEntry)
	}
	return &lock, nil
}

// Save writes assets.lock.json atomically.
func (r *Registry) Save(lock *AssetLock) error {
	if lock == nil {
		return errors.New("nil asset lock")
	}
	if lock.Version == "" {
		lock.Version = "1"
	}
	if lock.Assets == nil {
		lock.Assets = make(map[string]AssetEntry)
	}
	if err := os.MkdirAll(r.Dir, 0o755); err != nil {
		return fmt.Errorf("create registry dir: %w", err)
	}
	b, err := json.MarshalIndent(lock, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal %s: %w", LockFileName, err)
	}
	b = append(b, '\n')
	tmp := r.LockPath() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return fmt.Errorf("write %s: %w", tmp, err)
	}
	return os.Rename(tmp, r.LockPath())
}

// Add copies or downloads source into .kintax/assets/<id><ext>, hashes it, and updates assets.lock.json.
func (r *Registry) Add(id, source string, opts AddOptions) (*AssetEntry, error) {
	id = sanitizeAssetID(id)
	if id == "" {
		return nil, errors.New("asset id is required")
	}
	source = strings.TrimSpace(source)
	if source == "" {
		return nil, errors.New("asset source (file path or URL) is required")
	}

	lock, err := r.Load()
	if err != nil {
		return nil, err
	}
	if existing, exists := lock.Assets[id]; exists && !opts.Replace {
		return nil, fmt.Errorf("asset %q already exists (localPath=%s); use 'kintax assets replace %s <file-or-url>' to overwrite", id, existing.LocalPath, id)
	}

	if err := os.MkdirAll(r.AssetsDir(), 0o755); err != nil {
		return nil, fmt.Errorf("create assets dir: %w", err)
	}

	isRemote := strings.HasPrefix(source, "http://") || strings.HasPrefix(source, "https://")
	ext := inferExtension(source, opts.MimeType)
	tmpDest := filepath.Join(r.AssetsDir(), id+".tmp")
	defer os.Remove(tmpDest)

	var detectedMime string
	if isRemote {
		detectedMime, err = r.downloadToFile(source, tmpDest)
		if err != nil {
			return nil, fmt.Errorf("download %q: %w", source, err)
		}
		if ext == "" {
			ext = extFromMime(detectedMime)
		}
	} else {
		if err := copyFile(source, tmpDest); err != nil {
			return nil, fmt.Errorf("copy %q: %w", source, err)
		}
	}

	if ext == "" {
		ext = inferExtFromBytes(tmpDest)
	}
	if ext == "" {
		ext = ".bin"
	}

	finalName := id + ext
	finalAbs := filepath.Join(r.AssetsDir(), finalName)
	// Remove previous file if replacing with a different extension
	if prev, exists := lock.Assets[id]; exists && prev.LocalPath != "" {
		prevAbs := prev.LocalPath
		if !filepath.IsAbs(prevAbs) {
			prevAbs = filepath.Join(r.Dir, prevAbs)
		}
		if prevAbs != finalAbs {
			_ = os.Remove(prevAbs)
		}
	}

	if err := os.Rename(tmpDest, finalAbs); err != nil {
		return nil, fmt.Errorf("finalize asset file: %w", err)
	}

	sum, err := sha256File(finalAbs)
	if err != nil {
		return nil, fmt.Errorf("hash asset file: %w", err)
	}

	mimeType, w, h, dur := inspectMediaFile(finalAbs, opts.MimeType, detectedMime)
	relPath := filepath.ToSlash(filepath.Join(".kintax", "assets", finalName))

	sourceURL := strings.TrimSpace(opts.SourceURL)
	if sourceURL == "" && isRemote {
		sourceURL = source
	}

	entry := AssetEntry{
		ID:          id,
		Source:      source,
		LocalPath:   relPath,
		SHA256:      sum,
		MimeType:    mimeType,
		Width:       w,
		Height:      h,
		Duration:    dur,
		Attribution: strings.TrimSpace(opts.Attribution),
		SourceURL:   sourceURL,
		UpdatedAt:   time.Now().UTC().Format(time.RFC3339),
	}

	lock.Assets[id] = entry
	if err := r.Save(lock); err != nil {
		return nil, err
	}
	return &entry, nil
}

// Replace updates an existing asset entry (or creates it if absent) with a new file or URL.
func (r *Registry) Replace(id, source string, opts AddOptions) (*AssetEntry, error) {
	opts.Replace = true
	return r.Add(id, source, opts)
}

// List returns all locked assets sorted by ID.
func (r *Registry) List() ([]AssetEntry, error) {
	lock, err := r.Load()
	if err != nil {
		return nil, err
	}
	out := make([]AssetEntry, 0, len(lock.Assets))
	for _, entry := range lock.Assets {
		out = append(out, entry)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].ID < out[j].ID
	})
	return out, nil
}

// Get returns a single asset entry by ID or asset:// URI.
func (r *Registry) Get(idOrURI string) (*AssetEntry, error) {
	id := strings.TrimSpace(idOrURI)
	if parsed, ok := ParseAssetURI(id); ok {
		id = parsed
	}
	lock, err := r.Load()
	if err != nil {
		return nil, err
	}
	entry, ok := lock.Assets[id]
	if !ok {
		return nil, fmt.Errorf("missing asset %q (not found in %s; run 'kintax assets add <file-or-url> --id %s')", AssetURIPrefix+id, r.LockPath(), id)
	}
	return &entry, nil
}

// ResolvePath resolves an asset:// URI or asset ID to an existing absolute file path on disk.
func (r *Registry) ResolvePath(idOrURI string) (string, error) {
	entry, err := r.Get(idOrURI)
	if err != nil {
		return "", err
	}
	p := entry.LocalPath
	if !filepath.IsAbs(p) {
		p = filepath.Join(r.Dir, filepath.FromSlash(p))
	}
	abs, err := filepath.Abs(p)
	if err != nil {
		return "", fmt.Errorf("resolve asset path for %q: %w", entry.ID, err)
	}
	info, err := os.Stat(abs)
	if err != nil || info.IsDir() || info.Size() == 0 {
		return "", fmt.Errorf("missing asset file for %q at %s (run 'kintax assets replace %s <file-or-url>')", AssetURIPrefix+entry.ID, abs, entry.ID)
	}
	return abs, nil
}

func (r *Registry) downloadToFile(rawURL, destPath string) (string, error) {
	req, err := http.NewRequest(http.MethodGet, rawURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "Kintax/2.5 (https://github.com/Nirikshak01/kintax)")
	resp, err := r.HTTPClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("http %d from %s", resp.StatusCode, rawURL)
	}

	f, err := os.Create(destPath)
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(f, resp.Body); err != nil {
		_ = f.Close()
		return "", err
	}
	if err := f.Close(); err != nil {
		return "", err
	}
	ct := resp.Header.Get("Content-Type")
	if mediaType, _, err := mime.ParseMediaType(ct); err == nil {
		ct = mediaType
	}
	return ct, nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}

func sha256File(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func sanitizeAssetID(id string) string {
	id = strings.TrimSpace(id)
	id = strings.TrimPrefix(id, AssetURIPrefix)
	var b strings.Builder
	for _, r := range id {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' || r == '.' {
			b.WriteRune(r)
		} else {
			b.WriteByte('-')
		}
	}
	return strings.Trim(b.String(), "-.")
}

func inferExtension(source, mimeHint string) string {
	if u, err := url.Parse(source); err == nil && u.Path != "" {
		ext := strings.ToLower(filepath.Ext(u.Path))
		if ext != "" && len(ext) <= 6 && !strings.ContainsAny(ext, "/\\") {
			return ext
		}
	}
	ext := strings.ToLower(filepath.Ext(source))
	if ext != "" && len(ext) <= 6 && !strings.ContainsAny(ext, "/\\") {
		return ext
	}
	return extFromMime(mimeHint)
}

func extFromMime(mt string) string {
	mt = strings.ToLower(strings.TrimSpace(strings.Split(mt, ";")[0]))
	switch mt {
	case "image/png":
		return ".png"
	case "image/jpeg", "image/jpg":
		return ".jpg"
	case "image/webp":
		return ".webp"
	case "image/gif":
		return ".gif"
	case "image/svg+xml":
		return ".svg"
	case "video/mp4":
		return ".mp4"
	case "video/webm":
		return ".webm"
	case "audio/mpeg", "audio/mp3":
		return ".mp3"
	case "audio/wav", "audio/x-wav":
		return ".wav"
	case "audio/ogg":
		return ".ogg"
	default:
		if exts, err := mime.ExtensionsByType(mt); err == nil && len(exts) > 0 {
			return exts[0]
		}
		return ""
	}
}

func inferExtFromBytes(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	buf := make([]byte, 512)
	n, _ := f.Read(buf)
	if n == 0 {
		return ""
	}
	trimmed := strings.TrimSpace(string(buf[:n]))
	if strings.Contains(trimmed, "<svg") {
		return ".svg"
	}
	ct := http.DetectContentType(buf[:n])
	return extFromMime(ct)
}

func inspectMediaFile(absPath string, hints ...string) (mimeType string, width, height int, duration float64) {
	ext := strings.ToLower(filepath.Ext(absPath))
	if ext != "" {
		if byExt := mime.TypeByExtension(ext); byExt != "" {
			mimeType = strings.Split(byExt, ";")[0]
		}
	}
	for _, h := range hints {
		if h != "" && mimeType == "" {
			mimeType = strings.Split(h, ";")[0]
		}
	}
	if mimeType == "" {
		if f, err := os.Open(absPath); err == nil {
			buf := make([]byte, 512)
			n, _ := f.Read(buf)
			_ = f.Close()
			if n > 0 {
				if strings.Contains(string(buf[:n]), "<svg") {
					mimeType = "image/svg+xml"
				} else {
					mimeType = strings.Split(http.DetectContentType(buf[:n]), ";")[0]
				}
			}
		}
	}

	// Image dimensions via stdlib
	if f, err := os.Open(absPath); err == nil {
		if cfg, _, decErr := image.DecodeConfig(f); decErr == nil {
			width = cfg.Width
			height = cfg.Height
		}
		_ = f.Close()
	}

	// Optional ffprobe for audio/video duration & dimensions
	if strings.HasPrefix(mimeType, "video/") || strings.HasPrefix(mimeType, "audio/") {
		if pw, ph, pd := probeWithFFprobe(absPath); pd > 0 || pw > 0 {
			if width == 0 {
				width = pw
			}
			if height == 0 {
				height = ph
			}
			duration = pd
		}
	}
	return mimeType, width, height, duration
}

func probeWithFFprobe(absPath string) (width, height int, duration float64) {
	ffprobePath, err := exec.LookPath("ffprobe")
	if err != nil {
		return 0, 0, 0
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, ffprobePath,
		"-v", "error",
		"-show_entries", "stream=width,height:format=duration",
		"-of", "json",
		absPath,
	).Output()
	if err != nil {
		return 0, 0, 0
	}
	var payload struct {
		Streams []struct {
			Width  int `json:"width"`
			Height int `json:"height"`
		} `json:"streams"`
		Format struct {
			Duration string `json:"duration"`
		} `json:"format"`
	}
	if err := json.Unmarshal(out, &payload); err != nil {
		return 0, 0, 0
	}
	for _, s := range payload.Streams {
		if s.Width > 0 && s.Height > 0 {
			width = s.Width
			height = s.Height
			break
		}
	}
	if payload.Format.Duration != "" {
		if d, err := strconv.ParseFloat(payload.Format.Duration, 64); err == nil {
			duration = d
		}
	}
	return width, height, duration
}
