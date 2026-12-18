package render

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
)

// ParseTimestamps parses a comma-separated list of non-negative timestamps in seconds.
func ParseTimestamps(spec string) ([]float64, error) {
	trimmed := strings.TrimSpace(spec)
	if trimmed == "" {
		return nil, fmt.Errorf("timestamps list cannot be empty")
	}
	parts := strings.Split(trimmed, ",")
	out := make([]float64, 0, len(parts))
	for _, raw := range parts {
		p := strings.TrimSpace(raw)
		if p == "" {
			return nil, fmt.Errorf("empty timestamp in %q", spec)
		}
		v, err := strconv.ParseFloat(p, 64)
		if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
			return nil, fmt.Errorf("invalid timestamp %q", p)
		}
		if v < 0 {
			return nil, fmt.Errorf("timestamp %v cannot be negative", v)
		}
		out = append(out, v)
	}
	return out, nil
}

// FindSceneAtTime returns the owning scene ID, 0-based scene index, and scene-local time.
func FindSceneAtTime(scenes []SceneMetaSummary, t float64) (string, int, float64) {
	if len(scenes) == 0 {
		return "", 0, math.Max(0, t)
	}
	for i := len(scenes) - 1; i >= 0; i-- {
		s := scenes[i]
		if t >= s.StartTime && t <= s.EndTime {
			return s.ID, i, math.Max(0, t-s.StartTime)
		}
	}
	if t < scenes[0].StartTime {
		return scenes[0].ID, 0, 0
	}
	lastIdx := len(scenes) - 1
	last := scenes[lastIdx]
	return last.ID, lastIdx, math.Max(0, t-last.StartTime)
}

// SceneSampleTimestamps picks mid and near-end timestamps inside each scene's sole-visible window.
func SceneSampleTimestamps(scenes []SceneMetaSummary, totalDuration float64) []float64 {
	if len(scenes) == 0 {
		if totalDuration > 0 {
			return []float64{math.Round(totalDuration*0.5*1000) / 1000}
		}
		return []float64{0}
	}

	out := make([]float64, 0, len(scenes)*2)
	for i, s := range scenes {
		soleStart := s.StartTime + 0.02
		if i > 0 && s.Transition != "" && s.Transition != "cut" {
			soleStart = scenes[i-1].EndTime + 0.02
		} else if i == 0 && s.Transition != "" && s.Transition != "cut" && s.TransitionDuration > 0 {
			soleStart = math.Min(s.Duration*0.5, s.TransitionDuration+0.02)
		}

		soleEnd := s.EndTime - 0.05
		if i+1 < len(scenes) && scenes[i+1].Transition != "" && scenes[i+1].Transition != "cut" {
			soleEnd = scenes[i+1].StartTime - 0.02
		}

		if soleStart < s.StartTime {
			soleStart = s.StartTime
		}
		if soleEnd > s.EndTime {
			soleEnd = s.EndTime
		}
		if soleEnd < soleStart {
			mid := math.Round(((s.StartTime+s.EndTime)*0.5)*1000) / 1000
			out = append(out, mid)
			continue
		}

		mid := math.Round(((soleStart+soleEnd)*0.5)*1000) / 1000
		nearEnd := math.Round((math.Max(soleStart, soleEnd-0.08))*1000) / 1000
		out = append(out, mid)
		if math.Abs(nearEnd-mid) > 0.05 {
			out = append(out, nearEnd)
		}
	}
	return out
}

func (e *Engine) loadForInspection(ouiSource, aspect, assetDir string, userAssets map[string]string, strictCompile bool) (*LoadResult, []CompilerDiagnostic, error) {
	if strings.TrimSpace(assetDir) != "" {
		e.assets.SetAssetDir(assetDir)
	}

	b, err := e.ensureBrowser()
	if err != nil {
		return nil, nil, err
	}

	ov := LoadOverrides{Aspect: aspect}
	preRes, err := b.Load(ouiSource, userAssets, ov)
	if err != nil {
		return nil, nil, err
	}
	missing := e.validateExternalAssets(preRes)

	if strictCompile {
		if len(preRes.Errors) > 0 {
			return preRes, missing, fmt.Errorf("OpenUI compile failed (%s): %s", preRes.Errors[0].Code, preRes.Errors[0].Message)
		}
		if len(preRes.Unresolved) > 0 {
			return preRes, missing, fmt.Errorf("OpenUI unresolved references: %s", strings.Join(preRes.Unresolved, ", "))
		}
		if len(missing) > 0 {
			return preRes, missing, fmt.Errorf("missing external asset (%s): %s", missing[0].Code, missing[0].Message)
		}
	}

	assetMap := e.resolveAssetMap(preRes.ImageAssets, preRes.VideoClips, userAssets)
	res, err := b.Load(ouiSource, assetMap, ov)
	if err != nil {
		return nil, missing, err
	}
	return res, missing, nil
}

// StillOptions configures kintax still.
type StillOptions struct {
	OuiSource    string
	FilePrefix   string
	OutDir       string
	Timestamps   []float64
	Aspect       string
	AssetDir     string
	AssetMap     map[string]string
	WriteSidecar bool
	Annotate     bool
}

// StillFrame describes one captured exact-timestamp PNG frame.
type StillFrame struct {
	File       string  `json:"file"`
	GlobalTime float64 `json:"globalTime"`
	LocalTime  float64 `json:"localTime"`
	Frame      int     `json:"frame"`
	SceneID    string  `json:"sceneId"`
	SceneIndex int     `json:"sceneIndex"`
}

// StillResult holds the outputs from kintax still.
type StillResult struct {
	OutDir      string       `json:"outDir"`
	Prefix      string       `json:"prefix"`
	Aspect      string       `json:"aspect"`
	Width       int          `json:"width"`
	Height      int          `json:"height"`
	FPS         int          `json:"fps"`
	Duration    float64      `json:"duration"`
	Stills      []StillFrame `json:"stills"`
	SidecarPath string       `json:"sidecarPath,omitempty"`
}

// CaptureStills seeks each exact timestamp in one headless Chromium session and writes PNG frames.
func (e *Engine) CaptureStills(opts StillOptions) (*StillResult, error) {
	if len(opts.Timestamps) == 0 {
		return nil, fmt.Errorf("at least one timestamp is required")
	}

	e.mu.Lock()
	defer e.mu.Unlock()

	res, _, err := e.loadForInspection(opts.OuiSource, opts.Aspect, opts.AssetDir, opts.AssetMap, true)
	if err != nil {
		return nil, err
	}

	rawOut := strings.TrimSpace(opts.OutDir)
	if rawOut == "" {
		rawOut = "."
	}
	isSingleFileOut := strings.HasSuffix(strings.ToLower(rawOut), ".png")
	if isSingleFileOut && len(opts.Timestamps) != 1 {
		return nil, fmt.Errorf("single-file output %q requires exactly 1 --at timestamp (got %d); pass a directory for multiple stills", rawOut, len(opts.Timestamps))
	}
	outDir := rawOut
	if isSingleFileOut {
		outDir = filepath.Dir(rawOut)
		if outDir == "" {
			outDir = "."
		}
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return nil, fmt.Errorf("create output directory %q: %w", outDir, err)
	}

	prefix := strings.TrimSpace(opts.FilePrefix)
	if prefix == "" {
		prefix = "kintax"
	}

	fps := res.FPS
	if fps <= 0 {
		fps = 30
	}

	if opts.Annotate {
		if err := e.browser.SetAnnotate(true); err != nil {
			return nil, err
		}
		defer func() { _ = e.browser.SetAnnotate(false) }()
	}

	stills := make([]StillFrame, 0, len(opts.Timestamps))
	for _, reqT := range opts.Timestamps {
		settledT, err := e.browser.Seek(reqT)
		if err != nil {
			return nil, err
		}
		pngBytes, err := e.browser.CapturePNG()
		if err != nil {
			return nil, err
		}

		frame := int(math.Round(settledT * float64(fps)))
		sceneID, sceneIdx, localT := FindSceneAtTime(res.Scenes, settledT)
		if inspectRes, inspErr := e.browser.InspectLayout(); inspErr == nil && inspectRes != nil && inspectRes.SceneID != "" {
			sceneID = inspectRes.SceneID
			localT = inspectRes.SceneLocalTime
			for idx, s := range res.Scenes {
				if s.ID == sceneID {
					sceneIdx = idx
					break
				}
			}
		}

		var outPath string
		if isSingleFileOut {
			outPath = rawOut
		} else {
			name := fmt.Sprintf("%s_t%.2fs_f%d_s%d.png", prefix, settledT, frame, sceneIdx+1)
			outPath = filepath.Join(outDir, name)
		}
		if err := os.WriteFile(outPath, pngBytes, 0o644); err != nil {
			return nil, fmt.Errorf("write still %q: %w", outPath, err)
		}

		stills = append(stills, StillFrame{
			File:       outPath,
			GlobalTime: math.Round(settledT*1000) / 1000,
			LocalTime:  math.Round(localT*1000) / 1000,
			Frame:      frame,
			SceneID:    sceneID,
			SceneIndex: sceneIdx + 1,
		})
	}

	out := &StillResult{
		OutDir:   outDir,
		Prefix:   prefix,
		Aspect:   res.Aspect,
		Width:    res.Width,
		Height:   res.Height,
		FPS:      fps,
		Duration: res.Duration,
		Stills:   stills,
	}

	if opts.WriteSidecar {
		sidecarPath := filepath.Join(outDir, prefix+"_stills.json")
		if b, err := json.MarshalIndent(out, "", "  "); err == nil {
			if err := os.WriteFile(sidecarPath, append(b, '\n'), 0o644); err != nil {
				return nil, fmt.Errorf("write sidecar %q: %w", sidecarPath, err)
			}
			out.SidecarPath = sidecarPath
		}
	}

	return out, nil
}

// InspectLayoutOptions configures kintax inspect --json.
type InspectLayoutOptions struct {
	OuiSource  string
	File       string
	Timestamps []float64
	Aspect     string
	AssetDir   string
	AssetMap   map[string]string
}

// InspectLayoutBundle holds structured DOM layout measurements across requested timestamps.
type InspectLayoutBundle struct {
	File       string                `json:"file,omitempty"`
	Aspect     string                `json:"aspect"`
	Width      int                   `json:"width"`
	Height     int                   `json:"height"`
	FPS        int                   `json:"fps"`
	Duration   float64               `json:"duration"`
	Theme      string                `json:"theme"`
	SceneCount int                   `json:"sceneCount"`
	Warnings   []CompilerDiagnostic  `json:"warnings,omitempty"`
	Errors     []CompilerDiagnostic  `json:"errors,omitempty"`
	Frames     []LayoutInspectResult `json:"frames"`
}

// InspectLayout runs window.__KINTAX_INSPECT__() at each requested timestamp (or mid/near-end of every scene).
func (e *Engine) InspectLayout(opts InspectLayoutOptions) (*InspectLayoutBundle, error) {
	e.mu.Lock()
	defer e.mu.Unlock()

	res, _, err := e.loadForInspection(opts.OuiSource, opts.Aspect, opts.AssetDir, opts.AssetMap, true)
	if err != nil {
		return nil, err
	}

	timestamps := opts.Timestamps
	if len(timestamps) == 0 {
		timestamps = SceneSampleTimestamps(res.Scenes, res.Duration)
	}

	frames := make([]LayoutInspectResult, 0, len(timestamps))
	for _, t := range timestamps {
		if _, err := e.browser.Seek(t); err != nil {
			return nil, err
		}
		insp, err := e.browser.InspectLayout()
		if err != nil {
			return nil, err
		}
		frames = append(frames, *insp)
	}

	return &InspectLayoutBundle{
		File:       opts.File,
		Aspect:     res.Aspect,
		Width:      res.Width,
		Height:     res.Height,
		FPS:        res.FPS,
		Duration:   res.Duration,
		Theme:      res.Theme,
		SceneCount: res.SceneCount,
		Warnings:   res.Warnings,
		Errors:     res.Errors,
		Frames:     frames,
	}, nil
}

// LintOptions configures kintax lint --layout.
type LintOptions struct {
	OuiSource string
	File      string
	Strict    bool
	Aspect    string
	AssetDir  string
	AssetMap  map[string]string
}

// LintIssue represents one structured lint diagnostic.
type LintIssue struct {
	Severity string   `json:"severity"` // "error" | "warning"
	Code     string   `json:"code"`
	SceneID  string   `json:"sceneId,omitempty"`
	Time     float64  `json:"time,omitempty"`
	Frame    int      `json:"frame,omitempty"`
	IDs      []string `json:"ids,omitempty"`
	Message  string   `json:"message"`
}

// LintResult holds the deterministic layout lint summary.
type LintResult struct {
	File          string      `json:"file,omitempty"`
	Passed        bool        `json:"passed"`
	Strict        bool        `json:"strict"`
	Aspect        string      `json:"aspect"`
	Width         int         `json:"width"`
	Height        int         `json:"height"`
	ScenesChecked int         `json:"scenesChecked"`
	FramesChecked int         `json:"framesChecked"`
	Errors        []LintIssue `json:"errors"`
	Warnings      []LintIssue `json:"warnings"`
}

var targetWarningCodes = map[string]bool{
	"CURSOR_TARGET_NOT_FOUND":        true,
	"PIN_TARGET_NOT_FOUND":           true,
	"CALLOUT_TARGET_NOT_FOUND":       true,
	"CAMERA_FOLLOW_TARGET_NOT_FOUND": true,
}

var textElementComponents = map[string]bool{
	"KineticText":   true,
	"RichText":      true,
	"Badge":         true,
	"CommandPill":   true,
	"CodeBlock":     true,
	"ChatBubble":    true,
	"MetricCounter": true,
	"Ticker":        true,
	"SubtitleTrack": true,
	"Callout":       true,
}

// LintLayout runs deterministic layout, asset, and targetId checks across mid + near-end frames of every scene.
func (e *Engine) LintLayout(opts LintOptions) (*LintResult, error) {
	e.mu.Lock()
	defer e.mu.Unlock()

	res, missingAssets, err := e.loadForInspection(opts.OuiSource, opts.Aspect, opts.AssetDir, opts.AssetMap, false)
	if err != nil {
		return nil, err
	}

	out := &LintResult{
		File:          opts.File,
		Strict:        opts.Strict,
		Aspect:        res.Aspect,
		Width:         res.Width,
		Height:        res.Height,
		ScenesChecked: res.SceneCount,
		Errors:        []LintIssue{},
		Warnings:      []LintIssue{},
	}

	seen := make(map[string]struct{})
	addIssue := func(iss LintIssue) {
		key := fmt.Sprintf("%s|%s|%s|%s|%s", iss.Severity, iss.Code, iss.SceneID, strings.Join(iss.IDs, ","), iss.Message)
		if _, ok := seen[key]; ok {
			return
		}
		seen[key] = struct{}{}
		if iss.Severity == "error" {
			out.Errors = append(out.Errors, iss)
		} else {
			out.Warnings = append(out.Warnings, iss)
		}
	}

	for _, ce := range res.Errors {
		var ids []string
		if ce.NodeID != "" {
			ids = []string{ce.NodeID}
		}
		addIssue(LintIssue{
			Severity: "error",
			Code:     ce.Code,
			IDs:      ids,
			Message:  ce.Message,
		})
	}
	for _, unres := range res.Unresolved {
		addIssue(LintIssue{
			Severity: "error",
			Code:     "UNRESOLVED_REF",
			IDs:      []string{unres},
			Message:  fmt.Sprintf("unresolved reference %q", unres),
		})
	}
	for _, ma := range missingAssets {
		addIssue(LintIssue{
			Severity: "error",
			Code:     ma.Code,
			Message:  ma.Message,
		})
	}
	for _, w := range res.Warnings {
		if targetWarningCodes[w.Code] {
			var ids []string
			if w.NodeID != "" {
				ids = []string{w.NodeID}
			}
			addIssue(LintIssue{
				Severity: "error",
				Code:     "MISSING_TARGET_ID",
				IDs:      ids,
				Message:  w.Message,
			})
		}
	}

	timestamps := SceneSampleTimestamps(res.Scenes, res.Duration)
	for _, t := range timestamps {
		if _, err := e.browser.Seek(t); err != nil {
			return nil, err
		}
		insp, err := e.browser.InspectLayout()
		if err != nil {
			return nil, err
		}
		out.FramesChecked++

		unanchored, _ := e.browser.QueryUnanchoredTargets()
		for _, ua := range unanchored {
			addIssue(LintIssue{
				Severity: "error",
				Code:     "MISSING_TARGET_ID",
				SceneID:  insp.SceneID,
				Time:     insp.Time,
				Frame:    insp.Frame,
				IDs:      []string{ua.TargetID},
				Message:  fmt.Sprintf("%s target %q was not found in active scene DOM", ua.Component, ua.TargetID),
			})
		}

		for _, el := range insp.Elements {
			if el.ClippedByStage && textElementComponents[el.Component] {
				addIssue(LintIssue{
					Severity: "error",
					Code:     "TEXT_OUTSIDE_FRAME",
					SceneID:  insp.SceneID,
					Time:     insp.Time,
					Frame:    insp.Frame,
					IDs:      []string{el.ID},
					Message:  fmt.Sprintf("%s (%s) extends outside stage frame (%dx%d)", el.ID, el.Component, insp.Stage.Width, insp.Stage.Height),
				})
			}
			if el.TextOverflow {
				addIssue(LintIssue{
					Severity: "error",
					Code:     "TEXT_OVERFLOW",
					SceneID:  insp.SceneID,
					Time:     insp.Time,
					Frame:    insp.Frame,
					IDs:      []string{el.ID},
					Message:  fmt.Sprintf("%s (%s) overflows its clipped text container", el.ID, el.Component),
				})
			}
			if el.Component == "KineticText" || el.Component == "RichText" || el.Component == "Badge" || el.Component == "CommandPill" || el.Component == "Callout" {
				fontPx := el.FontPx
				if fontPx <= 0 {
					fontPx = el.FontSize
				}
				if fontPx > 0 && fontPx < 26 {
					addIssue(LintIssue{
						Severity: "error",
						Code:     "TEXT_TOO_SMALL",
						SceneID:  insp.SceneID,
						Time:     insp.Time,
						Frame:    insp.Frame,
						IDs:      []string{el.ID},
						Message:  fmt.Sprintf("%s (%s) computed font size %.1fpx is below 26px minimum", el.ID, el.Component, fontPx),
					})
				}
			}
		}

		for _, col := range insp.Collisions {
			addIssue(LintIssue{
				Severity: "error",
				Code:     "COMPONENT_COLLISION",
				SceneID:  insp.SceneID,
				Time:     insp.Time,
				Frame:    insp.Frame,
				IDs:      []string{col.A, col.B},
				Message:  fmt.Sprintf("%s and %s collide (%.1fpx overlap, %.1fpx² area)", col.A, col.B, col.OverlapPx, col.OverlapArea),
			})
		}

		for _, aud := range insp.Issues {
			switch aud.Type {
			case "text-clipped":
				if strings.Contains(aud.Detail, "outside stage bounds") {
					addIssue(LintIssue{
						Severity: "error",
						Code:     "TEXT_OUTSIDE_FRAME",
						SceneID:  insp.SceneID,
						Time:     insp.Time,
						Frame:    insp.Frame,
						IDs:      aud.IDs,
						Message:  aud.Detail,
					})
				} else if strings.Contains(aud.Detail, "overflows") {
					addIssue(LintIssue{
						Severity: "error",
						Code:     "TEXT_OVERFLOW",
						SceneID:  insp.SceneID,
						Time:     insp.Time,
						Frame:    insp.Frame,
						IDs:      aud.IDs,
						Message:  aud.Detail,
					})
				} else {
					addIssue(LintIssue{
						Severity: "warning",
						Code:     "SAFE_AREA_VIOLATION",
						SceneID:  insp.SceneID,
						Time:     insp.Time,
						Frame:    insp.Frame,
						IDs:      aud.IDs,
						Message:  aud.Detail,
					})
				}
			case "TEXT_TOO_SMALL":
				addIssue(LintIssue{
					Severity: "error",
					Code:     "TEXT_TOO_SMALL",
					SceneID:  insp.SceneID,
					Time:     insp.Time,
					Frame:    insp.Frame,
					IDs:      aud.IDs,
					Message:  aud.Detail,
				})
			case "text-overlap":
				addIssue(LintIssue{
					Severity: "error",
					Code:     "TEXT_OVERLAP",
					SceneID:  insp.SceneID,
					Time:     insp.Time,
					Frame:    insp.Frame,
					IDs:      aud.IDs,
					Message:  aud.Detail,
				})
			case "caption-zone-overlap":
				addIssue(LintIssue{
					Severity: "error",
					Code:     "CAPTION_ZONE_OVERLAP",
					SceneID:  insp.SceneID,
					Time:     insp.Time,
					Frame:    insp.Frame,
					IDs:      aud.IDs,
					Message:  aud.Detail,
				})
			case "low-contrast":
				addIssue(LintIssue{
					Severity: "warning",
					Code:     "LOW_CONTRAST",
					SceneID:  insp.SceneID,
					Time:     insp.Time,
					Frame:    insp.Frame,
					IDs:      aud.IDs,
					Message:  aud.Detail,
				})
			}
		}
	}

	out.Passed = len(out.Errors) == 0
	return out, nil
}

// DoctorBrowserStatus reports headless Chromium availability without downloading anything.
type DoctorBrowserStatus struct {
	OK      bool   `json:"ok"`
	Path    string `json:"path,omitempty"`
	Version string `json:"version,omitempty"`
	Error   string `json:"error,omitempty"`
}

// DoctorFFmpegFilters reports availability of required audio DSP filters.
type DoctorFFmpegFilters struct {
	SidechainCompress bool `json:"sidechaincompress"`
	Loudnorm          bool `json:"loudnorm"`
}

// DoctorFFmpegStatus reports FFmpeg binary and filter availability.
type DoctorFFmpegStatus struct {
	OK      bool                `json:"ok"`
	Path    string              `json:"path,omitempty"`
	Version string              `json:"version,omitempty"`
	Filters DoctorFFmpegFilters `json:"filters"`
	Error   string              `json:"error,omitempty"`
}

// DoctorMonidStatus reports Monid key configuration status without exposing any secret value.
type DoctorMonidStatus struct {
	Configured bool   `json:"configured"`
	Source     string `json:"source"` // "env" | "file" | "none"
}

// DoctorDirStatus reports write access to .kintax/.
type DoctorDirStatus struct {
	Path     string `json:"path"`
	Exists   bool   `json:"exists"`
	Writable bool   `json:"writable"`
	Error    string `json:"error,omitempty"`
}

// DoctorReport holds the full environment health check output for kintax doctor.
type DoctorReport struct {
	OK        bool                `json:"ok"`
	Version   string              `json:"version"`
	GoVersion string              `json:"goVersion"`
	OS        string              `json:"os"`
	Arch      string              `json:"arch"`
	Browser   DoctorBrowserStatus `json:"browser"`
	FFmpeg    DoctorFFmpegStatus  `json:"ffmpeg"`
	Monid     DoctorMonidStatus   `json:"monid"`
	KintaxDir DoctorDirStatus     `json:"kintaxDir"`
}

// RunDoctor checks browser, FFmpeg filters, Monid key presence (never value), and .kintax/ write access.
func RunDoctor(binaryVersion string) DoctorReport {
	report := DoctorReport{
		Version:   binaryVersion,
		GoVersion: runtime.Version(),
		OS:        runtime.GOOS,
		Arch:      runtime.GOARCH,
	}

	// 1. Browser check
	if bPath, err := FindBrowser(); err != nil {
		report.Browser.Error = err.Error()
	} else {
		report.Browser.Path = bPath
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		out, err := exec.CommandContext(ctx, bPath, "--version").CombinedOutput()
		cancel()
		if err != nil {
			report.Browser.Error = fmt.Sprintf("failed to execute %s --version: %v", bPath, err)
		} else {
			report.Browser.OK = true
			report.Browser.Version = strings.TrimSpace(string(out))
		}
	}

	// 2. FFmpeg check + sidechaincompress/loudnorm filters
	if ffPath, err := exec.LookPath("ffmpeg"); err != nil {
		report.FFmpeg.Error = "ffmpeg not found in PATH"
	} else {
		report.FFmpeg.Path = ffPath
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		verOut, verErr := exec.CommandContext(ctx, ffPath, "-version").CombinedOutput()
		cancel()
		if verErr != nil {
			report.FFmpeg.Error = fmt.Sprintf("ffmpeg -version failed: %v", verErr)
		} else {
			firstLine := strings.Split(strings.TrimSpace(string(verOut)), "\n")[0]
			report.FFmpeg.Version = strings.TrimSpace(firstLine)
			report.FFmpeg.OK = true
		}

		ctx2, cancel2 := context.WithTimeout(context.Background(), 3*time.Second)
		filtOut, filtErr := exec.CommandContext(ctx2, ffPath, "-hide_banner", "-filters").CombinedOutput()
		cancel2()
		if filtErr == nil {
			filtStr := string(filtOut)
			report.FFmpeg.Filters.SidechainCompress = strings.Contains(filtStr, "sidechaincompress")
			report.FFmpeg.Filters.Loudnorm = strings.Contains(filtStr, "loudnorm")
		}
	}

	// 3. Monid key presence (status ONLY — never inspect or return secret value)
	if strings.TrimSpace(os.Getenv("MONID_API_KEY")) != "" {
		report.Monid = DoctorMonidStatus{Configured: true, Source: "env"}
	} else if assets.ResolveMonidAPIKey() != "" {
		report.Monid = DoctorMonidStatus{Configured: true, Source: "file"}
	} else {
		report.Monid = DoctorMonidStatus{Configured: false, Source: "none"}
	}

	// 4. Write access to .kintax/
	report.KintaxDir = checkKintaxWritable(".kintax")

	report.OK = report.Browser.OK &&
		report.FFmpeg.OK &&
		report.FFmpeg.Filters.SidechainCompress &&
		report.FFmpeg.Filters.Loudnorm &&
		report.KintaxDir.Writable
	return report
}

func checkKintaxWritable(dir string) DoctorDirStatus {
	status := DoctorDirStatus{Path: dir}
	info, err := os.Stat(dir)
	if err == nil {
		if !info.IsDir() {
			status.Error = fmt.Sprintf("%s exists and is not a directory", dir)
			return status
		}
		status.Exists = true
		f, err := os.CreateTemp(dir, ".kintax-doctor-*")
		if err != nil {
			status.Error = err.Error()
			return status
		}
		name := f.Name()
		_ = f.Close()
		_ = os.Remove(name)
		status.Writable = true
		return status
	}
	if !os.IsNotExist(err) {
		status.Error = err.Error()
		return status
	}
	// Directory does not exist yet: check parent directory writability without leaving artifacts.
	parent := filepath.Dir(dir)
	if parent == "" {
		parent = "."
	}
	f, err := os.CreateTemp(parent, ".kintax-doctor-*")
	if err != nil {
		status.Error = err.Error()
		return status
	}
	name := f.Name()
	_ = f.Close()
	_ = os.Remove(name)
	status.Writable = true
	return status
}

// CompareSemver compares two semantic version strings (e.g. "2.5.1" vs "2.5.0").
// Returns -1 if a < b, 0 if a == b, 1 if a > b.
func CompareSemver(a, b string) int {
	pa := parseSemverParts(a)
	pb := parseSemverParts(b)
	for i := 0; i < 3; i++ {
		if pa[i] < pb[i] {
			return -1
		}
		if pa[i] > pb[i] {
			return 1
		}
	}
	return 0
}

func parseSemverParts(v string) [3]int {
	clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(v), "v"))
	if idx := strings.IndexAny(clean, "-+"); idx >= 0 {
		clean = clean[:idx]
	}
	parts := strings.Split(clean, ".")
	var out [3]int
	for i := 0; i < 3 && i < len(parts); i++ {
		n, err := strconv.Atoi(parts[i])
		if err == nil && n >= 0 {
			out[i] = n
		}
	}
	return out
}

// CheckMinVersion verifies current >= required; empty required is a no-op.
func CheckMinVersion(current, required string) error {
	req := strings.TrimSpace(required)
	if req == "" {
		return nil
	}
	if CompareSemver(current, req) < 0 {
		return fmt.Errorf("kintax v%s is below required minimum v%s — please rebuild or upgrade kintax", strings.TrimPrefix(current, "v"), strings.TrimPrefix(req, "v"))
	}
	return nil
}
