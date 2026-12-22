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
	"github.com/Nirikshak01/kintax/internal/voice"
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
	FitPolicy     string
	Scene         string
	Range         string
	Draft         bool
	Scale         float64
	MotionBlur    int
	CacheDir      string
	Chunked       bool
	Resume        bool
	Progress      bool
	AssetDir      string
	AssetMap      map[string]string
	CleanCache    bool
	OnProgress    func(frame, total int)
	OnProgressEvt func(ev RenderProgressEvent)
}

// RenderResult summarizes a completed zero-disk MP4 encode.
type RenderResult struct {
	OutputPath      string               `json:"outputPath"`
	Duration        float64              `json:"duration"`
	TotalFrames     int                  `json:"totalFrames"`
	FPS             int                  `json:"fps"`
	Width           int                  `json:"width"`
	Height          int                  `json:"height"`
	Aspect          string               `json:"aspect"`
	Theme           string               `json:"theme"`
	FitPolicy       string               `json:"fitPolicy,omitempty"`
	AudioFitWarning string               `json:"audioFitWarning,omitempty"`
	Scale           float64              `json:"scale,omitempty"`
	MotionBlur      int                  `json:"motionBlur,omitempty"`
	Draft           bool                 `json:"draft,omitempty"`
	RangeStartSec   float64              `json:"rangeStartSec,omitempty"`
	RangeEndSec     float64              `json:"rangeEndSec,omitempty"`
	CachedScenes    int                  `json:"cachedScenes,omitempty"`
	RenderedScenes  int                  `json:"renderedScenes,omitempty"`
	AudioCuesMixed  int                  `json:"audioCuesMixed"`
	BGMResolved     string               `json:"bgmResolved,omitempty"`
	RenderTimeMs    int64                `json:"renderTimeMs"`
	OutputBytes     int64                `json:"outputBytes"`
	BrowserPath     string               `json:"browserPath"`
	Warnings        []CompilerDiagnostic `json:"warnings,omitempty"`
}

// Render executes the zero-disk Chromium CDP -> FFmpeg pipe render.
func (e *Engine) Render(opts RenderOptions) (*RenderResult, error) {
	start := time.Now()

	if opts.OutputPath == "" {
		return nil, fmt.Errorf("output path is required")
	}
	policy, err := ParseFitPolicy(opts.FitPolicy)
	if err != nil {
		return nil, err
	}
	effScale := opts.Scale
	if effScale < 0 || effScale > 2.0 {
		return nil, fmt.Errorf("invalid scale %.2f (must be in (0, 2.0])", effScale)
	}
	if opts.Draft && effScale == 0 {
		effScale = 0.5
	}
	if effScale == 0 {
		effScale = 1.0
	}
	nBlur := ClampMotionBlurSamples(opts.MotionBlur)

	reqFPS := opts.FPS
	if opts.Draft && reqFPS <= 0 {
		reqFPS = 15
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

	ov := LoadOverrides{Aspect: opts.Aspect, FPS: reqFPS}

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

	// 3b. Duration fit policy vs optional voiceover
	var voDur float64
	if strings.TrimSpace(opts.VoiceoverPath) != "" {
		if _, statErr := os.Stat(opts.VoiceoverPath); statErr != nil {
			return nil, fmt.Errorf("voiceover file %q: %w", opts.VoiceoverPath, statErr)
		}
		if d, probeErr := voice.ProbeDuration(opts.VoiceoverPath); probeErr == nil && d > 0 {
			voDur = d
		}
	}
	targetDur, fitWarn, err := ResolveFitPolicyDuration(res.Duration, voDur, policy)
	if err != nil {
		return nil, err
	}
	if fitWarn != "" {
		res.Warnings = append(res.Warnings, CompilerDiagnostic{
			Severity: "warning",
			Code:     "AUDIO_DURATION_MISMATCH",
			Message:  fitWarn,
		})
		fmt.Fprintf(os.Stderr, "warning: %s\n", fitWarn)
	}

	// 3c. Resolve window (--scene / --range / full)
	winStart, winEnd, err := ResolveRenderWindow(res.Scenes, targetDur, opts.Scene, opts.Range)
	if err != nil {
		return nil, err
	}
	winDur := math.Max(0.05, winEnd-winStart)

	// 4. Resolve audio (BGM + AudioCues + component SFX + optional voiceover)
	windowCues := FilterAudioCuesForWindow(res.AudioCues, winStart, winEnd)
	audioSpec := AudioMixSpec{
		DurationSec:        winDur,
		BGMVolume:          res.BGMVolume,
		VoiceoverPath:      opts.VoiceoverPath,
		VoiceoverVolume:    1.0,
		AudioTrimOffsetSec: winStart,
		FitPolicy:          policy,
	}

	if res.BGM != "" {
		if bgmPath, err := e.assets.ResolveAudio(res.BGM); err == nil && bgmPath != "" {
			audioSpec.BGMPath = bgmPath
		}
	}

	for _, cue := range windowCues {
		sfxPath, err := e.assets.ResolveAudio(cue.SFX)
		if err != nil || sfxPath == "" {
			if strings.HasPrefix(strings.TrimSpace(cue.SFX), assets.AssetURIPrefix) {
				return nil, fmt.Errorf("missing external audio cue asset %q: %v", cue.SFX, err)
			}
			// Fallback procedural DSP WAV inside jobTmpDir if cache/download failed
			recipe := assets.FallbackDSPIDForQuery(cue.SFX)
			tmpWav := filepath.Join(jobTmpDir, fmt.Sprintf("%s_%d.wav", recipe, len(audioSpec.Cues)))
			if synthErr := assets.SynthesizeDSPToWAV(recipe, tmpWav); synthErr == nil {
				sfxPath = tmpWav
			}
		}
		if sfxPath != "" {
			audioSpec.Cues = append(audioSpec.Cues, ResolvedAudioCue{
				Time:      cue.Time,
				FilePath:  sfxPath,
				Volume:    cue.Volume,
				DuckGroup: cue.DuckGroup,
			})
		}
	}

	// 4b. Mix unmuted VideoClip audio tracks that overlap [winStart, winEnd)
	for _, clip := range res.VideoClips {
		if clip.Muted || strings.TrimSpace(clip.Src) == "" || clip.Duration <= 0 {
			continue
		}
		clipStart := clip.StartTime
		clipEnd := clipStart + clip.Duration
		if clipEnd <= winStart+1e-6 || clipStart >= winEnd-1e-6 {
			continue
		}
		localPath := e.resolveLocalClipAudioPath(clip.Src, assetMap)
		if localPath == "" {
			continue
		}
		effStart := math.Max(clipStart, winStart)
		effEnd := math.Min(clipEnd, winEnd)
		effDur := effEnd - effStart
		if effDur <= 0.01 {
			continue
		}
		speed := clip.Speed
		if speed <= 0 {
			speed = 1.0
		}
		trimStart := math.Max(0, clip.TrimStart) + (effStart-clipStart)*speed
		trimEnd := clip.TrimEnd
		if trimEnd > 0 && trimEnd <= trimStart {
			continue
		}
		vol := clip.Volume
		if vol <= 0 {
			vol = 0.85
		}
		audioSpec.ClipAudioTracks = append(audioSpec.ClipAudioTracks, VideoClipAudioTrack{
			FilePath:    localPath,
			StartSec:    math.Max(0, effStart-winStart),
			DurationSec: effDur,
			TrimStart:   trimStart,
			TrimEnd:     trimEnd,
			Speed:       speed,
			Volume:      vol,
		})
	}

	fps := res.FPS
	if fps <= 0 {
		fps = 30
	}

	emitProgress := func(frame, total int, sceneID string) {
		if opts.OnProgress != nil {
			opts.OnProgress(frame, total)
		}
		if opts.OnProgressEvt != nil {
			elapsed := time.Since(start).Seconds()
			eta := 0.0
			if frame > 0 && total > frame {
				eta = math.Round(((elapsed/float64(frame))*float64(total-frame))*100) / 100
			}
			opts.OnProgressEvt(RenderProgressEvent{
				Event:  "progress",
				Frame:  frame,
				Total:  total,
				Scene:  sceneID,
				EtaSec: eta,
			})
		}
	}

	useSceneCache := ShouldUseChunkedRender(opts, targetDur, len(res.Scenes))

	var totalFrames int
	var cachedScenes int
	var renderedScenes int

	if useSceneCache {
		cacheDir := strings.TrimSpace(opts.CacheDir)
		if cacheDir == "" {
			cacheDir = filepath.Join(".kintax", "cache", "scenes")
		}
		if err := os.MkdirAll(cacheDir, 0o755); err != nil {
			return nil, fmt.Errorf("create scene cache dir %q: %w", cacheDir, err)
		}

		assetHashes := make(map[string]string)
		if e.assets != nil && e.assets.Registry != nil {
			if entries, listErr := e.assets.Registry.List(); listErr == nil {
				for _, ent := range entries {
					assetHashes[ent.ID] = ent.SHA256
				}
			}
		}

		segments := PartitionSceneSegments(res.Scenes, targetDur, fps)
		for _, seg := range segments {
			totalFrames += seg.FrameCount
		}

		chunkPaths := make([]string, 0, len(segments))
		framesDone := 0

		for _, seg := range segments {
			key := ComputeSceneCacheKey(seg, res.Aspect, fps, effScale, assetHashes)
			chunkPath := filepath.Join(cacheDir, fmt.Sprintf("scene_%02d_%s_%s.mp4", seg.Index+1, seg.SceneID, key))
			if info, statErr := os.Stat(chunkPath); statErr == nil && info.Size() > 0 {
				cachedScenes++
				chunkPaths = append(chunkPaths, chunkPath)
				framesDone += seg.FrameCount
				emitProgress(framesDone, totalFrames, seg.SceneID)
				continue
			}

			tmpChunk := chunkPath + ".tmp.mp4"
			pipe, err := StartFFmpegPipeWithOptions(fps, tmpChunk, AudioMixSpec{}, effScale, nBlur)
			if err != nil {
				return nil, err
			}
			for f := 0; f < seg.FrameCount; f++ {
				t := float64(seg.StartFrame+f) / float64(fps)
				if err := captureAndStreamFrame(b, pipe, t, fps, targetDur, nBlur); err != nil {
					pipe.Abort()
					_ = os.Remove(tmpChunk)
					return nil, fmt.Errorf("scene %s frame %d: %w", seg.SceneID, f+1, err)
				}
				framesDone++
				emitProgress(framesDone, totalFrames, seg.SceneID)
			}
			if err := pipe.Finish(); err != nil {
				_ = os.Remove(tmpChunk)
				return nil, err
			}
			if err := os.Rename(tmpChunk, chunkPath); err != nil {
				_ = os.Remove(tmpChunk)
				return nil, fmt.Errorf("commit cached chunk %q: %w", chunkPath, err)
			}
			renderedScenes++
			chunkPaths = append(chunkPaths, chunkPath)
		}

		if err := ConcatCachedChunksWithAudio(chunkPaths, opts.OutputPath, audioSpec); err != nil {
			return nil, err
		}
	} else {
		startFrame, frameCount, timestamps := ComputeFrameWindow(winStart, winEnd, fps)
		_ = startFrame
		totalFrames = frameCount
		if strings.TrimSpace(opts.Scene) != "" {
			renderedScenes = 1
		} else if strings.TrimSpace(opts.Range) != "" {
			count := 0
			for _, sc := range res.Scenes {
				if sc.EndTime > winStart && sc.StartTime < winEnd {
					count++
				}
			}
			if count == 0 && len(res.Scenes) > 0 {
				count = 1
			}
			renderedScenes = count
		} else {
			renderedScenes = len(res.Scenes)
		}

		// 5. Spawn single-pass FFmpeg encoder reading MJPEG from stdin (pipe:0)
		pipe, err := StartFFmpegPipeWithOptions(fps, opts.OutputPath, audioSpec, effScale, nBlur)
		if err != nil {
			return nil, err
		}

		for i, t := range timestamps {
			if err := captureAndStreamFrame(b, pipe, t, fps, targetDur, nBlur); err != nil {
				pipe.Abort()
				return nil, fmt.Errorf("frame %d/%d: %w", i+1, totalFrames, err)
			}
			sceneID, _, _ := FindSceneAtTime(res.Scenes, t)
			emitProgress(i+1, totalFrames, sceneID)
		}

		if err := pipe.Finish(); err != nil {
			return nil, err
		}
	}

	var outBytes int64
	if info, err := os.Stat(opts.OutputPath); err == nil {
		outBytes = info.Size()
	}

	if opts.CleanCache {
		_, _ = e.assets.CacheClean()
	}

	outW := evenScaledDim(res.Width, effScale)
	outH := evenScaledDim(res.Height, effScale)

	return &RenderResult{
		OutputPath:      opts.OutputPath,
		Duration:        math.Round(winDur*1000) / 1000,
		TotalFrames:     totalFrames,
		FPS:             fps,
		Width:           outW,
		Height:          outH,
		Aspect:          res.Aspect,
		Theme:           res.Theme,
		FitPolicy:       string(policy),
		AudioFitWarning: fitWarn,
		Scale:           effScale,
		MotionBlur:      nBlur,
		Draft:           opts.Draft,
		RangeStartSec:   math.Round(winStart*1000) / 1000,
		RangeEndSec:     math.Round(winEnd*1000) / 1000,
		CachedScenes:    cachedScenes,
		RenderedScenes:  renderedScenes,
		AudioCuesMixed:  len(audioSpec.Cues),
		BGMResolved:     audioSpec.BGMPath,
		RenderTimeMs:    time.Since(start).Milliseconds(),
		OutputBytes:     outBytes,
		BrowserPath:     b.ExecPath(),
		Warnings:        res.Warnings,
	}, nil
}

// captureAndStreamFrame renders one output frame (or N shutter-angle sub-frames when
// motionBlur >= 2) sequentially directly into ffmpeg stdin without buffering frames in RAM.
func captureAndStreamFrame(b *Browser, pipe *FFmpegPipe, t float64, fps int, maxDur float64, motionBlur int) error {
	if motionBlur < 2 {
		if _, err := b.Seek(t); err != nil {
			return err
		}
		jpegBytes, err := b.CaptureJPEG(92)
		if err != nil {
			return err
		}
		return pipe.WriteFrame(jpegBytes)
	}
	shutter := 0.5 / float64(fps) // 180-degree shutter
	for k := 0; k < motionBlur; k++ {
		offset := ((float64(k) - float64(motionBlur-1)/2.0) / float64(motionBlur)) * shutter
		subT := t + offset
		if subT < 0 {
			subT = 0
		} else if maxDur > 0 && subT > maxDur {
			subT = maxDur
		}
		if _, err := b.Seek(subT); err != nil {
			return err
		}
		jpegBytes, err := b.CaptureJPEG(92)
		if err != nil {
			return err
		}
		if err := pipe.WriteFrame(jpegBytes); err != nil {
			return err
		}
	}
	return nil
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

func (e *Engine) resolveLocalClipAudioPath(src string, assetMap map[string]string) string {
	trimmed := strings.TrimSpace(src)
	if trimmed == "" {
		return ""
	}
	if mapped, ok := assetMap[trimmed]; ok && isLocalExistingFile(mapped) {
		return mapped
	}
	if isLocalExistingFile(trimmed) {
		return trimmed
	}
	if strings.HasPrefix(trimmed, assets.AssetURIPrefix) && e.assets != nil && e.assets.Registry != nil {
		if resolved, err := e.assets.Registry.ResolvePath(trimmed); err == nil && isLocalExistingFile(resolved) {
			return resolved
		}
	}
	if e.assets != nil {
		if resolved, err := e.assets.ResolveImage(trimmed); err == nil && isLocalExistingFile(resolved) {
			return resolved
		}
	}
	return ""
}

func isLocalExistingFile(p string) bool {
	trimmed := strings.TrimSpace(p)
	if trimmed == "" ||
		strings.HasPrefix(trimmed, "http://") ||
		strings.HasPrefix(trimmed, "https://") ||
		strings.HasPrefix(trimmed, "data:") ||
		strings.HasPrefix(trimmed, assets.AssetURIPrefix) {
		return false
	}
	info, err := os.Stat(trimmed)
	return err == nil && !info.IsDir()
}
