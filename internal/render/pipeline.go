package render

import (
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/server"
)

// Engine orchestrates the embedded HTTP server, asset manager, persistent headless
// browser tab, and zero-disk FFmpeg encoder.
type Engine struct {
	mu      sync.Mutex
	srv     *server.Server
	assets  *assets.Manager
	browser *Browser
}

// NewEngine initializes the embedded web server and asset manager.
// The Chromium tab is launched lazily on first Validate/Inspect/Render call.
func NewEngine() (*Engine, error) {
	srv, err := server.Start()
	if err != nil {
		return nil, err
	}
	mgr, err := assets.NewManager("", srv)
	if err != nil {
		_ = srv.Close()
		return nil, err
	}
	return &Engine{
		srv:    srv,
		assets: mgr,
	}, nil
}

// Close shuts down the persistent browser tab and loopback HTTP server.
func (e *Engine) Close() {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.browser != nil {
		e.browser.Close()
		e.browser = nil
	}
	if e.srv != nil {
		_ = e.srv.Close()
		e.srv = nil
	}
}

// Assets returns the engine's Asset Manager.
func (e *Engine) Assets() *assets.Manager {
	return e.assets
}

// SetAssetDir configures the project-local asset registry directory (containing assets.lock.json).
func (e *Engine) SetAssetDir(dir string) {
	if strings.TrimSpace(dir) != "" {
		e.assets.SetAssetDir(dir)
	}
}

func (e *Engine) ensureBrowser() (*Browser, error) {
	if e.browser != nil {
		return e.browser, nil
	}
	b, err := LaunchBrowser(e.srv.HeadlessURL())
	if err != nil {
		return nil, err
	}
	e.browser = b
	return b, nil
}

// ValidateResult holds the output of kintax validate.
type ValidateResult struct {
	Valid bool `json:"valid"`
	*LoadResult
	BGM           string   `json:"bgm,omitempty"`
	VideoClipSrcs []string `json:"videoClipSrcs,omitempty"`
}

// Validate compiles ouiSource inside the headless stage and returns diagnostics.
func (e *Engine) Validate(ouiSource string) (*ValidateResult, error) {
	return e.ValidateWithAssetDir(ouiSource, "")
}

// ValidateWithAssetDir compiles ouiSource and validates asset:// references against assetDir.
func (e *Engine) ValidateWithAssetDir(ouiSource, assetDir string) (*ValidateResult, error) {
	e.mu.Lock()
	defer e.mu.Unlock()

	if strings.TrimSpace(assetDir) != "" {
		e.assets.SetAssetDir(assetDir)
	}

	b, err := e.ensureBrowser()
	if err != nil {
		return nil, err
	}

	res, err := b.Load(ouiSource, nil)
	if err != nil {
		return nil, err
	}
	if missing := e.validateExternalAssets(res); len(missing) > 0 {
		res.Errors = append(res.Errors, missing...)
		res.Valid = false
	}
	seenClips := make(map[string]struct{})
	var clipSrcs []string
	for _, clip := range res.VideoClips {
		if clip.Src != "" {
			if _, ok := seenClips[clip.Src]; !ok {
				seenClips[clip.Src] = struct{}{}
				clipSrcs = append(clipSrcs, clip.Src)
			}
		}
	}
	valid := res.Valid && len(res.Errors) == 0 && len(res.Unresolved) == 0
	return &ValidateResult{
		Valid:         valid,
		LoadResult:    res,
		BGM:           res.BGM,
		VideoClipSrcs: clipSrcs,
	}, nil
}

// InspectOptions configures kintax inspect.
type InspectOptions struct {
	OuiSource  string
	Aspect     string
	Frames     int
	Timestamps []float64
	AssetDir   string
	AssetMap   map[string]string
}

// InspectResult contains the 4x2 contact sheet JPEG bytes and metadata.
type InspectResult struct {
	SheetJPEG  []byte               `json:"-"`
	Timestamps []float64            `json:"timestamps"`
	Width      int                  `json:"width"`
	Height     int                  `json:"height"`
	Duration   float64              `json:"duration"`
	Aspect     string               `json:"aspect"`
	Theme      string               `json:"theme"`
	SceneCount int                  `json:"sceneCount"`
	Warnings   []CompilerDiagnostic `json:"warnings"`
	Errors     []CompilerDiagnostic `json:"errors"`
	Audits     []AuditResult        `json:"audits,omitempty"`
}

// Inspect seeks N evenly spaced timestamps and composites a labeled contact sheet JPEG in RAM.
func (e *Engine) Inspect(opts InspectOptions) (*InspectResult, error) {
	e.mu.Lock()
	defer e.mu.Unlock()

	if strings.TrimSpace(opts.AssetDir) != "" {
		e.assets.SetAssetDir(opts.AssetDir)
	}

	b, err := e.ensureBrowser()
	if err != nil {
		return nil, err
	}

	frames := opts.Frames
	if frames <= 0 {
		frames = 8
	}
	ov := LoadOverrides{Aspect: opts.Aspect}

	// Pass 1: discover assets & validate
	preRes, err := b.Load(opts.OuiSource, opts.AssetMap, ov)
	if err != nil {
		return nil, err
	}
	if len(preRes.Errors) > 0 {
		return &InspectResult{
			Warnings: preRes.Warnings,
			Errors:   preRes.Errors,
		}, fmt.Errorf("OpenUI compile failed (%s): %s", preRes.Errors[0].Code, preRes.Errors[0].Message)
	}
	if len(preRes.Unresolved) > 0 {
		return &InspectResult{
			Warnings: preRes.Warnings,
			Errors:   preRes.Errors,
		}, fmt.Errorf("OpenUI unresolved references: %s", strings.Join(preRes.Unresolved, ", "))
	}
	if missing := e.validateExternalAssets(preRes); len(missing) > 0 {
		return &InspectResult{
			Warnings: preRes.Warnings,
			Errors:   append(preRes.Errors, missing...),
		}, fmt.Errorf("missing external asset (%s): %s", missing[0].Code, missing[0].Message)
	}

	assetMap := e.resolveAssetMap(preRes.ImageAssets, preRes.VideoClips, opts.AssetMap)
	res, err := b.Load(opts.OuiSource, assetMap, ov)
	if err != nil {
		return nil, err
	}

	dur := res.Duration
	if dur <= 0 {
		dur = 1.0
	}

	sampleTimes := opts.Timestamps
	if len(sampleTimes) == 0 {
		sampleTimes = make([]float64, 0, frames)
		for i := 0; i < frames; i++ {
			t := ((float64(i) + 0.5) / float64(frames)) * dur
			if t > dur {
				t = dur
			}
			sampleTimes = append(sampleTimes, t)
		}
	}

	captured := make([]ContactFrame, 0, len(sampleTimes))
	timestamps := make([]float64, 0, len(sampleTimes))
	auditByScene := make(map[string]*AuditResult)
	var sceneOrder []string
	issueSeen := make(map[string]struct{})

	for i, t := range sampleTimes {
		if _, err := b.Seek(t); err != nil {
			return nil, err
		}
		if auditRes, auditErr := b.Audit(); auditErr == nil && auditRes != nil && auditRes.SceneID != "" {
			entry, exists := auditByScene[auditRes.SceneID]
			if !exists {
				entry = &AuditResult{SceneID: auditRes.SceneID}
				auditByScene[auditRes.SceneID] = entry
				sceneOrder = append(sceneOrder, auditRes.SceneID)
			}
			for _, iss := range auditRes.Issues {
				key := auditRes.SceneID + "|" + iss.Type + "|" + strings.Join(iss.IDs, ",") + "|" + iss.Detail
				if _, dup := issueSeen[key]; !dup {
					issueSeen[key] = struct{}{}
					entry.Issues = append(entry.Issues, iss)
				}
			}
		}
		jpegBytes, err := b.CaptureJPEG(86)
		if err != nil {
			return nil, err
		}
		captured = append(captured, ContactFrame{
			Index: i,
			Time:  t,
			JPEG:  jpegBytes,
		})
		timestamps = append(timestamps, math.Round(t*1000)/1000)
	}

	audits := make([]AuditResult, 0, len(sceneOrder))
	for _, sid := range sceneOrder {
		audits = append(audits, *auditByScene[sid])
	}

	sheetJPEG, err := ComposeContactSheet(captured)
	if err != nil {
		return nil, err
	}

	return &InspectResult{
		SheetJPEG:  sheetJPEG,
		Timestamps: timestamps,
		Width:      res.Width,
		Height:     res.Height,
		Duration:   res.Duration,
		Aspect:     res.Aspect,
		Theme:      res.Theme,
		SceneCount: res.SceneCount,
		Warnings:   res.Warnings,
		Errors:     res.Errors,
		Audits:     audits,
	}, nil
}

// RenderOptions configures kintax render.
type RenderOptions struct {
	OuiSource     string
	OutputPath    string
	Aspect        string
	FPS           int
	VoiceoverPath string
	AssetDir      string
	AssetMap      map[string]string
	CleanCache    bool
	OnProgress    func(frame, total int)
}

// RenderResult summarizes a completed zero-disk MP4 encode.
type RenderResult struct {
	OutputPath     string               `json:"outputPath"`
	Duration       float64              `json:"duration"`
	TotalFrames    int                  `json:"totalFrames"`
	FPS            int                  `json:"fps"`
	Width          int                  `json:"width"`
	Height         int                  `json:"height"`
	Aspect         string               `json:"aspect"`
	Theme          string               `json:"theme"`
	AudioCuesMixed int                  `json:"audioCuesMixed"`
	BGMResolved    string               `json:"bgmResolved,omitempty"`
	RenderTimeMs   int64                `json:"renderTimeMs"`
	OutputBytes    int64                `json:"outputBytes"`
	BrowserPath    string               `json:"browserPath"`
	Warnings       []CompilerDiagnostic `json:"warnings,omitempty"`
}

// Render executes the zero-disk Chromium CDP -> FFmpeg pipe render.
func (e *Engine) Render(opts RenderOptions) (*RenderResult, error) {
	start := time.Now()

	if opts.OutputPath == "" {
		return nil, fmt.Errorf("output path is required")
	}
	if err := os.MkdirAll(filepath.Dir(opts.OutputPath), 0o755); err != nil {
		return nil, fmt.Errorf("create output directory: %w", err)
	}

	// Per-render isolated temp dir ONLY for transient audio/DSP files if needed; always cleaned up.
	jobTmpDir, err := os.MkdirTemp("", "kintax-job-*")
	if err != nil {
		return nil, fmt.Errorf("create job temp dir: %w", err)
	}
	defer os.RemoveAll(jobTmpDir)

	e.mu.Lock()
	defer e.mu.Unlock()

	if strings.TrimSpace(opts.AssetDir) != "" {
		e.assets.SetAssetDir(opts.AssetDir)
	}

	b, err := e.ensureBrowser()
	if err != nil {
		return nil, err
	}

	ov := LoadOverrides{Aspect: opts.Aspect, FPS: opts.FPS}

	// 1. Pre-resolve pass
	preRes, err := b.Load(opts.OuiSource, opts.AssetMap, ov)
	if err != nil {
		return nil, err
	}
	if len(preRes.Errors) > 0 {
		return nil, fmt.Errorf("OpenUI compile failed (%s): %s", preRes.Errors[0].Code, preRes.Errors[0].Message)
	}
	if len(preRes.Unresolved) > 0 {
		return nil, fmt.Errorf("OpenUI unresolved references: %s", strings.Join(preRes.Unresolved, ", "))
	}
	if missing := e.validateExternalAssets(preRes); len(missing) > 0 {
		return nil, fmt.Errorf("missing external asset (%s): %s", missing[0].Code, missing[0].Message)
	}

	// 2. Resolve imageAssets and VideoClip local files into assetMap
	assetMap := e.resolveAssetMap(preRes.ImageAssets, preRes.VideoClips, opts.AssetMap)

	// 3. Authoritative Load with resolved assetMap
	res, err := b.Load(opts.OuiSource, assetMap, ov)
	if err != nil {
		return nil, err
	}
	if len(res.Errors) > 0 {
		return nil, fmt.Errorf("OpenUI compile failed (%s): %s", res.Errors[0].Code, res.Errors[0].Message)
	}

	// 4. Resolve audio (BGM + SFX cues + optional voiceover)
	audioSpec := AudioMixSpec{
		DurationSec:     res.Duration,
		BGMVolume:       res.BGMVolume,
		VoiceoverPath:   opts.VoiceoverPath,
		VoiceoverVolume: 1.0,
	}

	if res.BGM != "" {
		if bgmPath, err := e.assets.ResolveAudio(res.BGM); err == nil && bgmPath != "" {
			audioSpec.BGMPath = bgmPath
		}
	}

	for _, cue := range res.AudioCues {
		sfxPath, err := e.assets.ResolveAudio(cue.SFX)
		if err != nil || sfxPath == "" {
			// Fallback procedural DSP WAV inside jobTmpDir if cache/download failed
			recipe := assets.FallbackDSPIDForQuery(cue.SFX)
			tmpWav := filepath.Join(jobTmpDir, fmt.Sprintf("%s_%d.wav", recipe, len(audioSpec.Cues)))
			if synthErr := assets.SynthesizeDSPToWAV(recipe, tmpWav); synthErr == nil {
				sfxPath = tmpWav
			}
		}
		if sfxPath != "" {
			audioSpec.Cues = append(audioSpec.Cues, ResolvedAudioCue{
				Time:     cue.Time,
				FilePath: sfxPath,
				Volume:   cue.Volume,
			})
		}
	}

	fps := res.FPS
	if fps <= 0 {
		fps = 30
	}
	totalFrames := int(math.Ceil(res.Duration * float64(fps)))
	if totalFrames < 1 {
		totalFrames = 1
	}

	// 5. Spawn single-pass FFmpeg encoder reading MJPEG from stdin (pipe:0)
	pipe, err := StartFFmpegPipe(fps, opts.OutputPath, audioSpec)
	if err != nil {
		return nil, err
	}

	for i := 0; i < totalFrames; i++ {
		t := float64(i) / float64(fps)
		if _, err := b.Seek(t); err != nil {
			pipe.Abort()
			return nil, fmt.Errorf("frame %d/%d: %w", i+1, totalFrames, err)
		}
		jpegBytes, err := b.CaptureJPEG(92)
		if err != nil {
			pipe.Abort()
			return nil, fmt.Errorf("frame %d/%d: %w", i+1, totalFrames, err)
		}
		if err := pipe.WriteFrame(jpegBytes); err != nil {
			pipe.Abort()
			return nil, fmt.Errorf("frame %d/%d: %w", i+1, totalFrames, err)
		}
		if opts.OnProgress != nil {
			opts.OnProgress(i+1, totalFrames)
		}
	}

	if err := pipe.Finish(); err != nil {
		return nil, err
	}

	var outBytes int64
	if info, err := os.Stat(opts.OutputPath); err == nil {
		outBytes = info.Size()
	}

	if opts.CleanCache {
		_, _ = e.assets.CacheClean()
	}

	return &RenderResult{
		OutputPath:     opts.OutputPath,
		Duration:       res.Duration,
		TotalFrames:    totalFrames,
		FPS:            fps,
		Width:          res.Width,
		Height:         res.Height,
		Aspect:         res.Aspect,
		Theme:          res.Theme,
		AudioCuesMixed: len(audioSpec.Cues),
		BGMResolved:    audioSpec.BGMPath,
		RenderTimeMs:   time.Since(start).Milliseconds(),
		OutputBytes:    outBytes,
		BrowserPath:    b.ExecPath(),
		Warnings:       res.Warnings,
	}, nil
}

func (e *Engine) resolveAssetMap(refs []ImageAssetRef, videoClips []VideoClipRef, userAssets map[string]string) map[string]string {
	out := make(map[string]string, len(userAssets)+len(refs)+len(videoClips))
	for k, v := range userAssets {
		if resolved, err := e.assets.ResolveImage(v); err == nil && resolved != "" {
			out[k] = resolved
		} else {
			out[k] = v
		}
	}

	for _, ref := range refs {
		if _, already := out[ref.ID]; already {
			continue
		}
		candidate := ref.Src
		if candidate == "" {
			candidate = ref.Query
		}
		if candidate == "" {
			continue
		}
		if resolved, err := e.assets.ResolveImage(candidate); err == nil && resolved != "" {
			out[ref.ID] = resolved
			if strings.HasPrefix(ref.Src, assets.AssetURIPrefix) {
				out[ref.Src] = resolved
			}
			if ref.Query != "" {
				if _, ok := out[ref.Query]; !ok {
					out[ref.Query] = resolved
				}
			}
		}
	}

	for _, clip := range videoClips {
		if clip.Src == "" {
			continue
		}
		if _, already := out[clip.Src]; already {
			continue
		}
		if resolved, err := e.assets.ResolveImage(clip.Src); err == nil && resolved != "" {
			out[clip.Src] = resolved
		}
	}

	return out
}

func (e *Engine) validateExternalAssets(res *LoadResult) []CompilerDiagnostic {
	if res == nil || e.assets == nil || e.assets.Registry == nil {
		return nil
	}
	var diags []CompilerDiagnostic
	seen := make(map[string]struct{})
	checkURI := func(uri string) {
		trimmed := strings.TrimSpace(uri)
		if !strings.HasPrefix(trimmed, assets.AssetURIPrefix) {
			return
		}
		if _, ok := seen[trimmed]; ok {
			return
		}
		seen[trimmed] = struct{}{}
		if _, err := e.assets.Registry.ResolvePath(trimmed); err != nil {
			diags = append(diags, CompilerDiagnostic{
				Severity: "error",
				Code:     "MISSING_ASSET",
				Message:  err.Error(),
			})
		}
	}

	for _, ref := range res.ImageAssets {
		checkURI(ref.Src)
		checkURI(ref.Query)
	}
	for _, clip := range res.VideoClips {
		checkURI(clip.Src)
	}
	checkURI(res.BGM)
	for _, cue := range res.AudioCues {
		checkURI(cue.SFX)
	}
	return diags
}
