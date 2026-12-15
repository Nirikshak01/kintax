package assets

import (
	"archive/zip"
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"
)

var pullHTTPClient = &http.Client{
	Timeout: 180 * time.Second,
	Transport: &http.Transport{
		Proxy:                 http.ProxyFromEnvironment,
		ResponseHeaderTimeout: 30 * time.Second,
		IdleConnTimeout:       90 * time.Second,
	},
}

// PullOptions configures which manifest assets to download and cache.
type PullOptions struct {
	Starter     bool
	AllMedia    bool
	WithLocalAI bool
	PackID      string
	BGM         string // track ID or mood
	FontID      string
	CacheDir    string
}

// PullItem reports one downloaded or cached asset item.
type PullItem struct {
	Label   string `json:"label"`
	Kind    string `json:"kind"`
	License string `json:"license"`
	Bytes   int64  `json:"bytes"`
	Cached  bool   `json:"cached"`
	Error   string `json:"error,omitempty"`
}

// PullSummary summarizes a pull operation.
type PullSummary struct {
	CacheDir   string     `json:"cacheDir"`
	TotalBytes int64      `json:"totalBytes"`
	Items      []PullItem `json:"items"`
	Licenses   []string   `json:"licenses"`
}

// PullAssets downloads requested manifest packs/tracks/fonts into cacheDir.
func PullAssets(opts PullOptions, onProgress func(step, total int, msg string)) (*PullSummary, error) {
	m, err := LoadManifest()
	if err != nil {
		return nil, err
	}
	cacheDir := opts.CacheDir
	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}
	if !opts.Starter && !opts.AllMedia && !opts.WithLocalAI && opts.PackID == "" && opts.BGM == "" && opts.FontID == "" {
		opts.Starter = true
	}

	type job struct {
		label   string
		kind    string
		license string
		fn      func(context.Context) (int64, error)
	}
	var jobs []job

	// Starter or AllMedia SFX Packs
	for _, pk := range m.SFX.Packs {
		pk := pk
		include := (opts.Starter && pk.StarterPack) || (opts.AllMedia && pk.ID != "mechvibes-keyboards") || strings.EqualFold(opts.PackID, pk.ID)
		if !include {
			continue
		}
		jobs = append(jobs, job{
			label:   fmt.Sprintf("SFX Pack: %s", pk.Name),
			kind:    "sfx-pack",
			license: pk.License,
			fn: func(ctx context.Context) (int64, error) {
				return pullAndExtractZipCtx(ctx, pk.URL, filepath.Join(cacheDir, "sfx", "packs", pk.ID))
			},
		})
	}

	// BGM Tracks
	for _, bgm := range m.BGM {
		bgm := bgm
		include := (opts.Starter && bgm.StarterPack) || opts.AllMedia ||
			(opts.BGM != "" && (strings.EqualFold(opts.BGM, bgm.ID) || strings.EqualFold(opts.BGM, bgm.Mood)))
		if !include {
			continue
		}
		jobs = append(jobs, job{
			label:   fmt.Sprintf("BGM: %s (%s)", bgm.Name, bgm.Mood),
			kind:    "bgm",
			license: bgm.License,
			fn: func(ctx context.Context) (int64, error) {
				dest := filepath.Join(cacheDir, "bgm", bgm.ID+".mp3")
				return downloadFileCachedCtx(ctx, bgm.URL, dest)
			},
		})
	}

	// Fonts
	for _, f := range m.Fonts {
		f := f
		include := (opts.AllMedia && !isStarterEmbeddedFont(f.ID)) || strings.EqualFold(opts.FontID, f.ID)
		if !include {
			continue
		}
		jobs = append(jobs, job{
			label:   fmt.Sprintf("Font: %s", f.Name),
			kind:    "font",
			license: f.License,
			fn: func(ctx context.Context) (int64, error) {
				var total int64
				for w, u := range f.Files {
					if w == "variable" {
						continue
					}
					n, err := downloadFileCachedCtx(ctx, u, filepath.Join(cacheDir, "fonts", f.ID, w+".ttf"))
					if err == nil {
						total += n
					}
				}
				return total, nil
			},
		})
	}

	// Vectors & Device Mockups
	if opts.Starter || opts.AllMedia {
		for _, v := range m.Vectors.DeviceMockups {
			v := v
			jobs = append(jobs, job{
				label:   fmt.Sprintf("Mockup: %s", v.Name),
				kind:    "vector",
				license: v.License,
				fn: func(ctx context.Context) (int64, error) {
					return downloadFileCachedCtx(ctx, v.URL, filepath.Join(cacheDir, "vectors", v.ID+".svg"))
				},
			})
		}
		for _, v := range m.Vectors.HandDrawn {
			v := v
			if v.URL == "" {
				continue
			}
			jobs = append(jobs, job{
				label:   fmt.Sprintf("Vector: %s", v.Name),
				kind:    "vector",
				license: v.License,
				fn: func(ctx context.Context) (int64, error) {
					return downloadFileCachedCtx(ctx, v.URL, filepath.Join(cacheDir, "vectors", v.ID+".svg"))
				},
			})
		}
		for _, v := range m.Vectors.AbstractShapes {
			v := v
			if v.URL == "" {
				continue
			}
			jobs = append(jobs, job{
				label:   fmt.Sprintf("Shape: %s", v.Name),
				kind:    "vector",
				license: v.License,
				fn: func(ctx context.Context) (int64, error) {
					return downloadFileCachedCtx(ctx, v.URL, filepath.Join(cacheDir, "vectors", v.ID+".svg"))
				},
			})
		}
		for _, tx := range m.Textures {
			tx := tx
			if !opts.AllMedia && !tx.StarterPack {
				continue
			}
			jobs = append(jobs, job{
				label:   fmt.Sprintf("Texture: %s", tx.Name),
				kind:    "texture",
				license: tx.License,
				fn: func(ctx context.Context) (int64, error) {
					return downloadFileCachedCtx(ctx, tx.URL, filepath.Join(cacheDir, "textures", tx.ID+"."+tx.Format))
				},
			})
		}
	}

	// Opt-in Local AI models (Piper + Whisper GGML tiny)
	if opts.WithLocalAI {
		if binURL := piperBinaryURL(m); binURL != "" {
			jobs = append(jobs, job{
				label:   "Local AI: Piper TTS binary",
				kind:    "local-ai",
				license: "MIT",
				fn: func(ctx context.Context) (int64, error) {
					return downloadFileCachedCtx(ctx, binURL, filepath.Join(cacheDir, "ai", "piper.tar.gz"))
				},
			})
		}
		if len(m.TTSVoices.PiperLocalONNX.Voices) > 0 {
			pv := m.TTSVoices.PiperLocalONNX.Voices[0]
			jobs = append(jobs, job{
				label:   "Local AI Voice: " + pv.ID,
				kind:    "local-ai",
				license: pv.License,
				fn: func(ctx context.Context) (int64, error) {
					n1, err := downloadFileCachedCtx(ctx, pv.ONNXURL, filepath.Join(cacheDir, "ai", "piper", pv.ID+".onnx"))
					if err != nil {
						return 0, err
					}
					n2, err := downloadFileCachedCtx(ctx, pv.ConfigURL, filepath.Join(cacheDir, "ai", "piper", pv.ID+".onnx.json"))
					return n1 + n2, err
				},
			})
		}
		if len(m.TTSVoices.WhisperAlignment.LocalGGMLModels) > 0 {
			wm := m.TTSVoices.WhisperAlignment.LocalGGMLModels[0]
			jobs = append(jobs, job{
				label:   "Local AI Whisper: " + wm.ID,
				kind:    "local-ai",
				license: wm.License,
				fn: func(ctx context.Context) (int64, error) {
					return downloadFileCachedCtx(ctx, wm.URL, filepath.Join(cacheDir, "ai", "whisper", wm.ID+".bin"))
				},
			})
		}
	}

	summary := &PullSummary{CacheDir: cacheDir, Items: make([]PullItem, len(jobs))}
	licSet := make(map[string]bool)
	total := len(jobs)

	type jobResult struct {
		idx   int
		item  PullItem
		n     int64
		label string
		err   error
	}
	results := make(chan jobResult, total)
	workers := 8
	if workers > total {
		workers = total
	}
	sem := make(chan struct{}, workers)
	for i, j := range jobs {
		i, j := i, j
		go func() {
			sem <- struct{}{}
			defer func() { <-sem }()

			// Bound each item: huge optional packs get 180s total, while BGM
			// streaming from rate-limited mirrors falls back to built-in loops
			// after 20s instead of stalling onboarding for minutes.
			timeout := 180 * time.Second
			if j.kind == "bgm" {
				timeout = 20 * time.Second
			}
			ctx, cancel := context.WithTimeout(context.Background(), timeout)
			defer cancel()

			n, jErr := j.fn(ctx)
			item := PullItem{
				Label:   j.label,
				Kind:    j.kind,
				License: j.license,
				Bytes:   n,
				Cached:  jErr == nil,
			}
			if jErr != nil {
				item.Error = jErr.Error()
			}
			results <- jobResult{idx: i, item: item, n: n, label: j.label, err: jErr}
		}()
	}

	done := 0
	for ; done < total; done++ {
		r := <-results
		summary.Items[r.idx] = r.item
		summary.TotalBytes += r.n
		if r.item.License != "" {
			licSet[r.item.License] = true
		}
		if onProgress != nil {
			pct := int(float64(done+1) / float64(total) * 100)
			if r.err != nil {
				onProgress(done+1, total, fmt.Sprintf("[%d/%d %3d%%] %s -> fallback (%v)", done+1, total, pct, r.label, r.err))
			} else {
				onProgress(done+1, total, fmt.Sprintf("[%d/%d %3d%%] %s -> cached (%s)", done+1, total, pct, r.label, formatBytes(r.n)))
			}
		}
	}
	for l := range licSet {
		summary.Licenses = append(summary.Licenses, l)
	}
	sort.Strings(summary.Licenses)
	return summary, nil
}

func piperBinaryURL(m *Manifest) string {
	switch runtime.GOOS + "/" + runtime.GOARCH {
	case "linux/amd64":
		return m.TTSVoices.PiperLocalONNX.Binaries["linux_x86_64"]
	case "linux/arm64":
		return m.TTSVoices.PiperLocalONNX.Binaries["linux_arm64"]
	case "darwin/arm64":
		return m.TTSVoices.PiperLocalONNX.Binaries["macos_arm64"]
	case "darwin/amd64":
		return m.TTSVoices.PiperLocalONNX.Binaries["macos_x64"]
	}
	return ""
}

func downloadFileCached(url, destPath string) (int64, error) {
	return downloadFileCachedCtx(context.Background(), url, destPath)
}

func downloadFileCachedCtx(ctx context.Context, url, destPath string) (int64, error) {
	if st, err := os.Stat(destPath); err == nil && st.Size() > 0 {
		return st.Size(), nil
	}
	if url == "" {
		return 0, fmt.Errorf("empty url")
	}
	if err := os.MkdirAll(filepath.Dir(destPath), 0755); err != nil {
		return 0, err
	}
	partPath := destPath + ".part"
	var lastErr error
	backoffs := []time.Duration{time.Second, 2 * time.Second, 4 * time.Second}

	for attempt := 0; attempt < 3; attempt++ {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return 0, ctx.Err()
			case <-time.After(backoffs[attempt-1]):
			}
		}
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		var offset int64
		if st, err := os.Stat(partPath); err == nil && st.Size() > 0 {
			offset = st.Size()
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return 0, err
		}
		req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; kintax/0.2.0; +https://github.com/Nirikshak01/kintax)")
		if offset > 0 {
			req.Header.Set("Range", fmt.Sprintf("bytes=%d-", offset))
		}
		resp, err := pullHTTPClient.Do(req)
		if err != nil {
			lastErr = err
			if ctx.Err() != nil {
				return 0, ctx.Err()
			}
			continue
		}

		if resp.StatusCode == http.StatusRequestedRangeNotSatisfiable && offset > 0 {
			resp.Body.Close()
			if err := os.Rename(partPath, destPath); err == nil {
				return offset, nil
			}
			_ = os.Remove(partPath)
			continue
		}
		if resp.StatusCode >= 300 {
			lastErr = fmt.Errorf("HTTP %d", resp.StatusCode)
			resp.Body.Close()
			if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
				break
			}
			continue
		}

		var f *os.File
		var openErr error
		var startBytes int64
		if resp.StatusCode == http.StatusPartialContent && offset > 0 {
			f, openErr = os.OpenFile(partPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
			startBytes = offset
		} else {
			f, openErr = os.Create(partPath)
		}
		if openErr != nil {
			resp.Body.Close()
			return 0, openErr
		}

		n, copyErr := io.Copy(f, io.LimitReader(resp.Body, 128*1024*1024))
		closeErr := f.Close()
		resp.Body.Close()
		if copyErr != nil {
			// Keep .part file so next retry resumes cleanly via Range
			lastErr = copyErr
			continue
		}
		if closeErr != nil {
			lastErr = closeErr
			continue
		}
		total := startBytes + n
		if total <= 0 {
			_ = os.Remove(partPath)
			lastErr = fmt.Errorf("empty response body")
			continue
		}
		if err := os.Rename(partPath, destPath); err != nil {
			_ = os.Remove(partPath)
			return 0, err
		}
		return total, nil
	}
	return 0, lastErr
}

func pullAndExtractZip(url, destDir string) (int64, error) {
	return pullAndExtractZipCtx(context.Background(), url, destDir)
}

func pullAndExtractZipCtx(ctx context.Context, url, destDir string) (int64, error) {
	if dirNonEmpty(destDir) {
		return dirDiskSize(destDir), nil
	}
	tmpZip := destDir + ".zip.tmp"
	if err := os.MkdirAll(filepath.Dir(tmpZip), 0755); err != nil {
		return 0, err
	}
	if _, err := downloadFileCachedCtx(ctx, url, tmpZip); err != nil {
		return 0, err
	}
	defer os.Remove(tmpZip)

	zr, err := zip.OpenReader(tmpZip)
	if err != nil {
		return 0, err
	}
	defer zr.Close()

	var total int64
	if err := os.MkdirAll(destDir, 0755); err != nil {
		return 0, err
	}
	for _, zf := range zr.File {
		if zf.FileInfo().IsDir() {
			continue
		}
		ext := strings.ToLower(filepath.Ext(zf.Name))
		if ext != ".ogg" && ext != ".wav" && ext != ".mp3" && ext != ".json" && ext != ".txt" {
			continue
		}
		// Prevent zip-slip
		cleanRel := filepath.Clean(zf.Name)
		if strings.HasPrefix(cleanRel, "..") {
			continue
		}
		// Strip top-level repo folder (e.g. motion-graphics-main/)
		if slash := strings.IndexByte(cleanRel, filepath.Separator); slash >= 0 {
			cleanRel = cleanRel[slash+1:]
		}
		outPath := filepath.Join(destDir, cleanRel)
		_ = os.MkdirAll(filepath.Dir(outPath), 0755)
		rc, err := zf.Open()
		if err != nil {
			continue
		}
		outF, err := os.Create(outPath)
		if err != nil {
			rc.Close()
			continue
		}
		n, _ := io.Copy(outF, io.LimitReader(rc, 32*1024*1024))
		_ = outF.Close()
		_ = rc.Close()
		total += n
	}
	return total, nil
}

// ResolveManifestSFX resolves a manifest direct SFX ID or cached pack sound path on demand.
func ResolveManifestSFX(id, cacheDir string, offline bool) (string, *AssetCredit, error) {
	m, err := LoadManifest()
	if err != nil {
		return "", nil, err
	}
	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}

	// 1. Cached pack path: "<packID>/<relPath>"
	if strings.Contains(id, "/") {
		parts := strings.SplitN(id, "/", 2)
		packID, rel := parts[0], parts[1]
		for _, ext := range []string{".ogg", ".wav", ".mp3"} {
			cand := filepath.Join(cacheDir, "sfx", "packs", packID, rel+ext)
			if fileExists(cand) {
				credit := &AssetCredit{Kind: "sfx", Name: id, License: "CC0-1.0"}
				for _, pk := range m.SFX.Packs {
					if pk.ID == packID {
						credit.License = pk.License
						credit.Attribution = pk.Attribution
						credit.SourceURL = pk.URL
						break
					}
				}
				return cand, credit, nil
			}
		}
	}

	// 2. Direct SFX ID from manifest
	for _, s := range m.SFX.DirectFiles {
		if strings.EqualFold(s.ID, id) {
			dest := filepath.Join(cacheDir, "sfx", "direct", s.ID+"."+s.Format)
			credit := &AssetCredit{
				Kind:        "sfx",
				Name:        s.ID,
				SourceURL:   s.URL,
				License:     s.License,
				Attribution: s.Attribution,
			}
			if fileExists(dest) {
				return dest, credit, nil
			}
			if offline {
				return "", credit, fmt.Errorf("offline and %s not cached", id)
			}
			if _, err := downloadFileCached(s.URL, dest); err != nil {
				return "", credit, err
			}
			return dest, credit, nil
		}
	}

	// 3. Search extracted files by basename across cached packs
	packsDir := filepath.Join(cacheDir, "sfx", "packs")
	var foundPath string
	var foundPack string
	_ = filepath.WalkDir(packsDir, func(path string, d os.DirEntry, wErr error) error {
		if wErr != nil || d.IsDir() || foundPath != "" {
			return nil
		}
		base := strings.TrimSuffix(d.Name(), filepath.Ext(d.Name()))
		if strings.EqualFold(base, id) {
			foundPath = path
			rel, _ := filepath.Rel(packsDir, path)
			foundPack = strings.SplitN(filepath.ToSlash(rel), "/", 2)[0]
		}
		return nil
	})
	if foundPath != "" {
		credit := &AssetCredit{Kind: "sfx", Name: id, License: "CC0-1.0"}
		for _, pk := range m.SFX.Packs {
			if pk.ID == foundPack {
				credit.License = pk.License
				credit.Attribution = pk.Attribution
				credit.SourceURL = pk.URL
				break
			}
		}
		return foundPath, credit, nil
	}

	return "", nil, fmt.Errorf("sfx %q not found in manifest", id)
}

// ResolveManifestBGM resolves a manifest BGM track ID to a cached .mp3 path (fetching on demand unless offline).
func ResolveManifestBGM(id, cacheDir string, offline bool) (string, *BGMTrack, *AssetCredit, error) {
	m, err := LoadManifest()
	if err != nil {
		return "", nil, nil, err
	}
	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}
	for i := range m.BGM {
		b := &m.BGM[i]
		if strings.EqualFold(b.ID, id) || strings.EqualFold(b.Name, id) {
			dest := filepath.Join(cacheDir, "bgm", b.ID+".mp3")
			credit := &AssetCredit{
				Kind:        "bgm",
				Name:        b.Name,
				SourceURL:   b.URL,
				License:     b.License,
				Attribution: b.Attribution,
			}
			if fileExists(dest) {
				return dest, b, credit, nil
			}
			if offline {
				return "", b, credit, fmt.Errorf("offline and bgm %s not cached", b.ID)
			}
			if _, err := downloadFileCached(b.URL, dest); err != nil {
				return "", b, credit, err
			}
			return dest, b, credit, nil
		}
	}
	return "", nil, nil, fmt.Errorf("bgm %q not in manifest", id)
}

// ResolveManifestVector resolves a vector/mockup ID to SVG bytes and credit metadata.
func ResolveManifestVector(id, cacheDir string, offline bool) ([]byte, *AssetCredit, error) {
	m, err := LoadManifest()
	if err != nil {
		return nil, nil, err
	}
	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}
	all := make([]VectorEntry, 0, len(m.Vectors.HandDrawn)+len(m.Vectors.AbstractShapes)+len(m.Vectors.DeviceMockups))
	all = append(all, m.Vectors.HandDrawn...)
	all = append(all, m.Vectors.AbstractShapes...)
	all = append(all, m.Vectors.DeviceMockups...)
	for _, v := range all {
		if strings.EqualFold(v.ID, id) && v.URL != "" {
			dest := filepath.Join(cacheDir, "vectors", v.ID+".svg")
			credit := &AssetCredit{
				Kind:        "vector",
				Name:        v.Name,
				SourceURL:   v.URL,
				License:     v.License,
				Attribution: v.Attribution,
			}
			if b, rErr := os.ReadFile(dest); rErr == nil && bytes.Contains(b, []byte("<svg")) {
				return b, credit, nil
			}
			if offline {
				return nil, credit, fmt.Errorf("offline and vector %s not cached", v.ID)
			}
			if _, err := downloadFileCached(v.URL, dest); err != nil {
				return nil, credit, err
			}
			b, err := os.ReadFile(dest)
			return b, credit, err
		}
	}
	return nil, nil, fmt.Errorf("vector %q not found", id)
}

// ResolveManifestTexture resolves a texture ID to cached file bytes + credit.
func ResolveManifestTexture(id, cacheDir string, offline bool) ([]byte, string, *AssetCredit, error) {
	m, err := LoadManifest()
	if err != nil {
		return nil, "", nil, err
	}
	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}
	for _, tx := range m.Textures {
		if strings.EqualFold(tx.ID, id) {
			dest := filepath.Join(cacheDir, "textures", tx.ID+"."+tx.Format)
			credit := &AssetCredit{
				Kind:        "texture",
				Name:        tx.Name,
				SourceURL:   tx.URL,
				License:     tx.License,
				Attribution: tx.Attribution,
			}
			if b, err := os.ReadFile(dest); err == nil && len(b) > 0 {
				return b, tx.Format, credit, nil
			}
			if offline {
				return nil, tx.Format, credit, fmt.Errorf("offline and texture %s not cached", tx.ID)
			}
			if _, err := downloadFileCached(tx.URL, dest); err != nil {
				return nil, tx.Format, credit, err
			}
			b, err := os.ReadFile(dest)
			return b, tx.Format, credit, err
		}
	}
	return nil, "", nil, fmt.Errorf("texture %q not found", id)
}

func dirDiskSize(path string) int64 {
	var sum int64
	_ = filepath.WalkDir(path, func(_ string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		if info, iErr := d.Info(); iErr == nil {
			sum += info.Size()
		}
		return nil
	})
	return sum
}

func formatBytes(b int64) string {
	switch {
	case b >= 1024*1024:
		return fmt.Sprintf("%.1f MB", float64(b)/(1024*1024))
	case b >= 1024:
		return fmt.Sprintf("%.1f KB", float64(b)/1024)
	default:
		return fmt.Sprintf("%d B", b)
	}
}
