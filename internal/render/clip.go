package render

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/voice"
)

// MediaProbeInfo holds video/audio dimensions and duration probed via ffprobe.
type MediaProbeInfo struct {
	DurationSec float64 `json:"durationSec"`
	Width       int     `json:"width"`
	Height      int     `json:"height"`
	HasVideo    bool    `json:"hasVideo"`
	HasAudio    bool    `json:"hasAudio"`
}

// ClipSegment represents an active (non-silent) media time range [Start, End] in source seconds.
type ClipSegment struct {
	Start    float64 `json:"start"`
	End      float64 `json:"end"`
	Duration float64 `json:"duration"`
}

// ClipWordCue mirrors WordHighlightCaptions cue objects on the trimmed output timeline.
type ClipWordCue struct {
	Text     string  `json:"text"`
	Start    float64 `json:"start"`
	End      float64 `json:"end"`
	Emphasis bool    `json:"emphasis,omitempty"`
}

// ClipCameraKeyframe mirrors CameraKeyframe objects emitted for --auto-zoom.
type ClipCameraKeyframe struct {
	At   float64 `json:"at"`
	Zoom float64 `json:"zoom"`
	Ease string  `json:"ease,omitempty"`
}

// ClipOptions configures `kintax clip` and the `kintax_clip` MCP tool.
type ClipOptions struct {
	InputPath     string `json:"inputPath"`
	OutputOUIPath string `json:"outputOuiPath"`
	RenderOutPath string `json:"renderOutPath,omitempty"`
	Aspect        string `json:"aspect,omitempty"`
	Theme         string `json:"theme,omitempty"`
	CaptionStyle  string `json:"captionStyle,omitempty"`
	TrimSilence   bool   `json:"trimSilence,omitempty"`
	AutoZoom      bool   `json:"autoZoom,omitempty"`
	AssetDir      string `json:"assetDir,omitempty"`
}

// ClipResult summarizes the generated .oui clip project and optional MP4 render.
type ClipResult struct {
	InputPath        string        `json:"inputPath"`
	OutputOUIPath    string        `json:"outputOuiPath"`
	RenderOutPath    string        `json:"renderOutPath,omitempty"`
	Aspect           string        `json:"aspect"`
	Theme            string        `json:"theme"`
	CaptionStyle     string        `json:"captionStyle"`
	TrimSilence      bool          `json:"trimSilence"`
	AutoZoom         bool          `json:"autoZoom"`
	SourceDuration   float64       `json:"sourceDuration"`
	OutputDuration   float64       `json:"outputDuration"`
	SourceWidth      int           `json:"sourceWidth"`
	SourceHeight     int           `json:"sourceHeight"`
	SegmentCount     int           `json:"segmentCount"`
	WordCount        int           `json:"wordCount"`
	Segments         []ClipSegment `json:"segments"`
	Warnings         []string      `json:"warnings,omitempty"`
	RenderedBytes    int64         `json:"renderedBytes,omitempty"`
	RenderDurationMs int64         `json:"renderDurationMs,omitempty"`
}

var (
	reSilenceStart = regexp.MustCompile(`silence_start:\s*([0-9]+(?:\.[0-9]+)?)`)
	reSilenceEnd   = regexp.MustCompile(`silence_end:\s*([0-9]+(?:\.[0-9]+)?)`)
)

// NormalizeClipOptions validates and applies defaults for aspect, theme, and caption style.
func NormalizeClipOptions(opts ClipOptions) (ClipOptions, error) {
	opts.InputPath = strings.TrimSpace(opts.InputPath)
	if opts.InputPath == "" {
		return opts, fmt.Errorf("input video path is required")
	}
	opts.Aspect = strings.TrimSpace(opts.Aspect)
	if opts.Aspect == "" {
		opts.Aspect = "9:16"
	}
	switch opts.Aspect {
	case "9:16", "16:9", "1:1":
	default:
		return opts, fmt.Errorf("invalid aspect %q (expected 9:16, 16:9, or 1:1)", opts.Aspect)
	}
	opts.CaptionStyle = strings.TrimSpace(opts.CaptionStyle)
	if opts.CaptionStyle == "" {
		opts.CaptionStyle = "hormozi"
	}
	switch opts.CaptionStyle {
	case "hormozi", "clean-pill", "neon-pop", "karaoke-bar", "editorial":
	default:
		return opts, fmt.Errorf("invalid caption-style %q (expected hormozi, clean-pill, neon-pop, karaoke-bar, or editorial)", opts.CaptionStyle)
	}
	opts.Theme = strings.TrimSpace(opts.Theme)
	if opts.Theme == "" {
		opts.Theme = "midnight-saas"
	}
	if strings.TrimSpace(opts.OutputOUIPath) == "" {
		base := strings.TrimSuffix(filepath.Base(opts.InputPath), filepath.Ext(opts.InputPath))
		opts.OutputOUIPath = base + ".clip.oui"
	}
	return opts, nil
}

// ParseFFprobeMediaInfo parses ffprobe JSON containing format duration and stream dimensions.
func ParseFFprobeMediaInfo(rawJSON []byte) (*MediaProbeInfo, error) {
	var parsed struct {
		Format struct {
			Duration string `json:"duration"`
		} `json:"format"`
		Streams []struct {
			CodecType string `json:"codec_type"`
			Width     int    `json:"width"`
			Height    int    `json:"height"`
			Duration  string `json:"duration"`
		} `json:"streams"`
	}
	if err := json.Unmarshal(rawJSON, &parsed); err != nil {
		return nil, fmt.Errorf("parse ffprobe media json: %w", err)
	}
	info := &MediaProbeInfo{}
	if d, err := strconv.ParseFloat(strings.TrimSpace(parsed.Format.Duration), 64); err == nil && d > 0 {
		info.DurationSec = round3(d)
	}
	for _, st := range parsed.Streams {
		if d, err := strconv.ParseFloat(strings.TrimSpace(st.Duration), 64); err == nil && d > info.DurationSec {
			info.DurationSec = round3(d)
		}
		switch st.CodecType {
		case "video":
			info.HasVideo = true
			if st.Width > info.Width {
				info.Width = st.Width
			}
			if st.Height > info.Height {
				info.Height = st.Height
			}
		case "audio":
			info.HasAudio = true
		}
	}
	return info, nil
}

// ProbeMediaInfo inspects duration and video resolution using ffprobe.
func ProbeMediaInfo(mediaPath string) (*MediaProbeInfo, error) {
	if _, err := os.Stat(mediaPath); err != nil {
		return nil, fmt.Errorf("media file %q: %w", mediaPath, err)
	}
	ffprobePath, err := exec.LookPath("ffprobe")
	if err != nil {
		return nil, fmt.Errorf("ffprobe not found in PATH: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	out, err := exec.CommandContext(ctx, ffprobePath,
		"-v", "error",
		"-show_entries", "format=duration",
		"-show_entries", "stream=codec_type,width,height,duration",
		"-of", "json",
		mediaPath,
	).CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("ffprobe %q failed: %w\n%s", mediaPath, err, strings.TrimSpace(string(out)))
	}
	return ParseFFprobeMediaInfo(out)
}

// ParseSilenceDetect extracts [start, end] silence intervals from FFmpeg silencedetect logs.
func ParseSilenceDetect(ffmpegOutput string, totalDur float64) [][2]float64 {
	var intervals [][2]float64
	hasStart := false
	start := 0.0

	for _, line := range strings.Split(ffmpegOutput, "\n") {
		if m := reSilenceStart.FindStringSubmatch(line); len(m) >= 2 {
			if v, err := strconv.ParseFloat(m[1], 64); err == nil {
				start = math.Max(0, v)
				hasStart = true
			}
			continue
		}
		if m := reSilenceEnd.FindStringSubmatch(line); len(m) >= 2 && hasStart {
			if end, err := strconv.ParseFloat(m[1], 64); err == nil {
				if totalDur > 0 && end > totalDur {
					end = totalDur
				}
				if end > start {
					intervals = append(intervals, [2]float64{round3(start), round3(end)})
				}
				hasStart = false
			}
		}
	}
	if hasStart && totalDur > start {
		intervals = append(intervals, [2]float64{round3(start), round3(totalDur)})
	}
	return intervals
}

// InvertSilenceIntervals turns silence intervals into active non-silent ClipSegments with slight padding.
func InvertSilenceIntervals(silences [][2]float64, totalDur, minKeepDur, padSec float64) []ClipSegment {
	if totalDur <= 0 {
		return nil
	}
	if minKeepDur <= 0 {
		minKeepDur = 0.35
	}
	if padSec < 0 {
		padSec = 0
	}
	if len(silences) == 0 {
		return []ClipSegment{{Start: 0, End: round3(totalDur), Duration: round3(totalDur)}}
	}

	var active []ClipSegment
	cursor := 0.0
	for _, iv := range silences {
		s := math.Max(0, iv[0])
		e := math.Min(totalDur, iv[1])
		if s > cursor {
			segStart := math.Max(0, cursor-padSec)
			segEnd := math.Min(totalDur, s+padSec)
			if len(active) > 0 && segStart <= active[len(active)-1].End {
				active[len(active)-1].End = round3(segEnd)
				active[len(active)-1].Duration = round3(active[len(active)-1].End - active[len(active)-1].Start)
			} else if segEnd-segStart >= minKeepDur {
				active = append(active, ClipSegment{
					Start:    round3(segStart),
					End:      round3(segEnd),
					Duration: round3(segEnd - segStart),
				})
			}
		}
		if e > cursor {
			cursor = e
		}
	}
	if cursor < totalDur {
		segStart := math.Max(0, cursor-padSec)
		segEnd := totalDur
		if len(active) > 0 && segStart <= active[len(active)-1].End {
			active[len(active)-1].End = round3(segEnd)
			active[len(active)-1].Duration = round3(active[len(active)-1].End - active[len(active)-1].Start)
		} else if segEnd-segStart >= minKeepDur {
			active = append(active, ClipSegment{
				Start:    round3(segStart),
				End:      round3(segEnd),
				Duration: round3(segEnd - segStart),
			})
		}
	}
	if len(active) == 0 {
		return []ClipSegment{{Start: 0, End: round3(totalDur), Duration: round3(totalDur)}}
	}
	return active
}

// DetectActiveSegments runs FFmpeg silencedetect to return non-silent segments.
func DetectActiveSegments(mediaPath string, totalDur float64) ([]ClipSegment, error) {
	ffmpegPath, err := exec.LookPath("ffmpeg")
	if err != nil {
		return nil, fmt.Errorf("ffmpeg not found in PATH: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	out, err := exec.CommandContext(ctx, ffmpegPath,
		"-i", mediaPath,
		"-af", "silencedetect=noise=-32dB:d=0.45",
		"-f", "null", "-",
	).CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("ffmpeg silencedetect failed: %w\n%s", err, tailString(string(out), 800))
	}
	silences := ParseSilenceDetect(string(out), totalDur)
	return InvertSilenceIntervals(silences, totalDur, 0.35, 0.08), nil
}

// RemapWordTimingsToSegments expands SubtitleCues into word-level cues mapped onto the trimmed segment timeline.
func RemapWordTimingsToSegments(cues []voice.SubtitleCue, segs []ClipSegment) []ClipWordCue {
	if len(cues) == 0 || len(segs) == 0 {
		return nil
	}

	var allWords []ClipWordCue
	for _, cue := range cues {
		dur := math.Max(0.05, cue.End-cue.Start)
		estimated := voice.EstimateWordTimings(cue.Text, dur)
		highlightClean := strings.ToLower(strings.Trim(cue.Highlight, ".,!?;:\"'()[]{}"))
		for _, w := range estimated {
			cleaned := strings.ToLower(strings.Trim(w.Word, ".,!?;:\"'()[]{}"))
			emph := highlightClean != "" && cleaned == highlightClean
			allWords = append(allWords, ClipWordCue{
				Text:     w.Word,
				Start:    round3(cue.Start + w.Start),
				End:      round3(cue.Start + w.End),
				Emphasis: emph,
			})
		}
	}

	var mapped []ClipWordCue
	outOffset := 0.0
	for _, seg := range segs {
		for _, w := range allWords {
			if w.End <= seg.Start+1e-4 || w.Start >= seg.End-1e-4 {
				continue
			}
			clampedStart := math.Max(seg.Start, w.Start)
			clampedEnd := math.Min(seg.End, w.End)
			if clampedEnd <= clampedStart {
				continue
			}
			mapped = append(mapped, ClipWordCue{
				Text:     w.Text,
				Start:    round3(outOffset + (clampedStart - seg.Start)),
				End:      round3(outOffset + (clampedEnd - seg.Start)),
				Emphasis: w.Emphasis,
			})
		}
		outOffset += seg.Duration
	}
	return mapped
}

// BuildAutoZoomKeyframes generates periodic Camera zoom pulses (1.0 -> 1.12 -> 1.0)
// aligned to sentence/word boundaries across a clip duration.
func BuildAutoZoomKeyframes(duration float64, words []ClipWordCue) []ClipCameraKeyframe {
	if duration < 2.2 {
		return nil
	}
	var beats []float64
	lastBeat := -10.0
	for _, w := range words {
		if w.Start < 1.2 || w.Start > duration-1.0 {
			continue
		}
		endsSentence := strings.HasSuffix(w.Text, ".") || strings.HasSuffix(w.Text, "!") || strings.HasSuffix(w.Text, "?")
		if (endsSentence || w.Emphasis) && w.Start-lastBeat >= 3.2 {
			beats = append(beats, w.Start)
			lastBeat = w.Start
		}
	}
	if len(beats) == 0 {
		for t := 2.4; t < duration-1.1; t += 4.2 {
			beats = append(beats, round3(t))
		}
	}

	kf := []ClipCameraKeyframe{{At: 0, Zoom: 1.0, Ease: "ease-in-out"}}
	for _, b := range beats {
		inAt := round3(math.Max(0.2, b-0.25))
		peakAt := round3(math.Min(duration-0.4, b+0.35))
		outAt := round3(math.Min(duration-0.05, b+1.55))
		if inAt <= kf[len(kf)-1].At+0.05 {
			continue
		}
		kf = append(kf,
			ClipCameraKeyframe{At: inAt, Zoom: 1.0, Ease: "ease-in-out"},
			ClipCameraKeyframe{At: peakAt, Zoom: 1.12, Ease: "spring"},
			ClipCameraKeyframe{At: outAt, Zoom: 1.0, Ease: "ease-in-out"},
		)
	}
	return kf
}

// GenerateClipOUI emits a clean, editable OpenUI Lang v3.4.7 .oui script for a clipped video.
func GenerateClipOUI(opts ClipOptions, probe *MediaProbeInfo, segs []ClipSegment, words []ClipWordCue) string {
	var b strings.Builder
	b.WriteString("// Generated by kintax clip (v3.4.7)\n")
	srcPath := opts.InputPath
	if abs, err := filepath.Abs(srcPath); err == nil {
		srcPath = abs
	}
	srcQuoted := strconv.Quote(filepath.ToSlash(srcPath))

	sceneIDs := make([]string, 0, len(segs))
	outCursor := 0.0
	for i, seg := range segs {
		dur := math.Max(0.5, round3(seg.Duration))
		segEnd := outCursor + dur
		clipVar := fmt.Sprintf("clip%d", i+1)
		sceneVar := fmt.Sprintf("s%d", i+1)
		sceneIDs = append(sceneIDs, sceneVar)

		b.WriteString(fmt.Sprintf("%s = VideoClip(%s, { trimStart: %.3f, trimEnd: %.3f, fit: \"cover\", muted: false, volume: 1.0 })\n",
			clipVar, srcQuoted, seg.Start, seg.End))

		children := []string{}
		if opts.AutoZoom {
			var segWords []ClipWordCue
			for _, w := range words {
				if w.End > outCursor && w.Start < segEnd {
					segWords = append(segWords, ClipWordCue{
						Text:     w.Text,
						Start:    round3(math.Max(0, w.Start-outCursor)),
						End:      round3(math.Min(dur, w.End-outCursor)),
						Emphasis: w.Emphasis,
					})
				}
			}
			kfs := BuildAutoZoomKeyframes(dur, segWords)
			if len(kfs) > 1 {
				camVar := fmt.Sprintf("cam%d", i+1)
				parts := make([]string, 0, len(kfs))
				for _, k := range kfs {
					parts = append(parts, fmt.Sprintf("{ at: %.2f, zoom: %.2f, ease: %s }", k.At, k.Zoom, strconv.Quote(k.Ease)))
				}
				b.WriteString(fmt.Sprintf("%s = Camera(\"static\", 0.2, { keyframes: [%s] })\n", camVar, strings.Join(parts, ", ")))
				children = append(children, camVar)
			}
		}

		children = append(children, clipVar)

		var segCapWords []ClipWordCue
		for _, w := range words {
			if w.End <= outCursor+1e-4 || w.Start >= segEnd-1e-4 {
				continue
			}
			segCapWords = append(segCapWords, ClipWordCue{
				Text:     w.Text,
				Start:    round3(math.Max(0, w.Start-outCursor)),
				End:      round3(math.Min(dur, w.End-outCursor)),
				Emphasis: w.Emphasis,
			})
		}
		if len(segCapWords) > 0 {
			capVar := fmt.Sprintf("cap%d", i+1)
			capItems := make([]string, 0, len(segCapWords))
			for _, w := range segCapWords {
				if w.Emphasis {
					capItems = append(capItems, fmt.Sprintf("{ text: %s, start: %.3f, end: %.3f, emphasis: true }",
						strconv.Quote(w.Text), w.Start, w.End))
				} else {
					capItems = append(capItems, fmt.Sprintf("{ text: %s, start: %.3f, end: %.3f }",
						strconv.Quote(w.Text), w.Start, w.End))
				}
			}
			b.WriteString(fmt.Sprintf("%s = WordHighlightCaptions([%s], %s, { maxWordsPerLine: 4, position: \"bottom\" })\n",
				capVar, strings.Join(capItems, ", "), strconv.Quote(opts.CaptionStyle)))
			children = append(children, capVar)
		}

		transition := "cut"
		if i > 0 {
			transition = "zoom-punch"
		}
		autoSfxOpt := ""
		if opts.AutoZoom {
			autoSfxOpt = ", autoSfx: true"
		}
		if i > 0 {
			b.WriteString(fmt.Sprintf("%s = Scene(%.3f, [%s], { transition: %s, transitionDuration: 0.25%s })\n\n",
				sceneVar, dur, strings.Join(children, ", "), strconv.Quote(transition), autoSfxOpt))
		} else {
			b.WriteString(fmt.Sprintf("%s = Scene(%.3f, [%s], { transition: \"cut\"%s })\n\n",
				sceneVar, dur, strings.Join(children, ", "), autoSfxOpt))
		}
		outCursor = segEnd
	}

	title := strings.TrimSuffix(filepath.Base(opts.InputPath), filepath.Ext(opts.InputPath))
	autoSfxRoot := ""
	if opts.AutoZoom {
		autoSfxRoot = ", autoSfx: true"
	}
	b.WriteString(fmt.Sprintf("root = Video(%s, %s, [%s], { fps: 30, title: %s%s })\n",
		strconv.Quote(opts.Aspect), strconv.Quote(opts.Theme), strings.Join(sceneIDs, ", "), strconv.Quote(title), autoSfxRoot))
	return b.String()
}

// BuildClipProject executes the `kintax clip` workflow: probe -> optional silencedetect ->
// transcription -> .oui generation -> optional immediate render.
func BuildClipProject(opts ClipOptions) (*ClipResult, error) {
	opts, err := NormalizeClipOptions(opts)
	if err != nil {
		return nil, err
	}
	probe, err := ProbeMediaInfo(opts.InputPath)
	if err != nil {
		return nil, err
	}
	if probe.DurationSec <= 0 {
		return nil, fmt.Errorf("could not determine positive duration for %q", opts.InputPath)
	}

	var warnings []string
	segs := []ClipSegment{{Start: 0, End: probe.DurationSec, Duration: probe.DurationSec}}
	if opts.TrimSilence {
		if probe.HasAudio {
			detected, err := DetectActiveSegments(opts.InputPath, probe.DurationSec)
			if err != nil {
				warnings = append(warnings, fmt.Sprintf("silence detection skipped: %v", err))
			} else if len(detected) > 0 {
				segs = detected
			}
		} else {
			warnings = append(warnings, "input has no audio stream; --trim-silence skipped")
		}
	}

	var words []ClipWordCue
	if probe.HasAudio {
		trRes, trErr := voice.Transcribe(opts.InputPath)
		if trErr != nil {
			warnings = append(warnings, fmt.Sprintf("transcription skipped: %v", trErr))
		} else if trRes != nil {
			words = RemapWordTimingsToSegments(trRes.SubtitleCues, segs)
		}
	} else {
		warnings = append(warnings, "input has no audio stream; captions skipped")
	}

	ouiSource := GenerateClipOUI(opts, probe, segs, words)
	if err := os.MkdirAll(filepath.Dir(opts.OutputOUIPath), 0o755); err != nil {
		return nil, fmt.Errorf("create output directory: %w", err)
	}
	if err := os.WriteFile(opts.OutputOUIPath, []byte(ouiSource), 0o644); err != nil {
		return nil, fmt.Errorf("write %q: %w", opts.OutputOUIPath, err)
	}

	outDur := 0.0
	for _, s := range segs {
		outDur += s.Duration
	}

	res := &ClipResult{
		InputPath:      opts.InputPath,
		OutputOUIPath:  opts.OutputOUIPath,
		RenderOutPath:  opts.RenderOutPath,
		Aspect:         opts.Aspect,
		Theme:          opts.Theme,
		CaptionStyle:   opts.CaptionStyle,
		TrimSilence:    opts.TrimSilence,
		AutoZoom:       opts.AutoZoom,
		SourceDuration: probe.DurationSec,
		OutputDuration: round3(outDur),
		SourceWidth:    probe.Width,
		SourceHeight:   probe.Height,
		SegmentCount:   len(segs),
		WordCount:      len(words),
		Segments:       segs,
		Warnings:       warnings,
	}

	if strings.TrimSpace(opts.RenderOutPath) != "" {
		eng, err := NewEngine()
		if err != nil {
			return nil, err
		}
		defer eng.Close()
		renderRes, err := eng.Render(RenderOptions{
			OuiSource:  ouiSource,
			OutputPath: opts.RenderOutPath,
			Aspect:     opts.Aspect,
			AssetDir:   opts.AssetDir,
		})
		if err != nil {
			return nil, err
		}
		res.RenderedBytes = renderRes.OutputBytes
		res.RenderDurationMs = renderRes.RenderTimeMs
	}

	return res, nil
}
