package render

import (
	"bytes"
	"fmt"
	"io"
	"math"
	"os/exec"
	"path/filepath"
	"strings"
)

// FitPolicy controls how duration mismatches between voiceover and composition are resolved.
type FitPolicy string

const (
	FitPolicyPadAudio FitPolicy = "pad-audio"
	FitPolicyPadVideo FitPolicy = "pad-video"
	FitPolicyTrim     FitPolicy = "trim"
	FitPolicyStrict   FitPolicy = "strict"
)

// ParseFitPolicy validates and normalizes a fit-policy flag value (empty -> pad-audio).
func ParseFitPolicy(raw string) (FitPolicy, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", "pad-audio":
		return FitPolicyPadAudio, nil
	case "pad-video":
		return FitPolicyPadVideo, nil
	case "trim":
		return FitPolicyTrim, nil
	case "strict":
		return FitPolicyStrict, nil
	default:
		return "", fmt.Errorf("invalid fit-policy %q (expected pad-audio, pad-video, trim, or strict)", raw)
	}
}

// ResolveFitPolicyDuration computes the authoritative render duration and mismatch warning/error
// for a composition duration and optional voiceover duration.
func ResolveFitPolicyDuration(compDur, voDur float64, policy FitPolicy) (float64, string, error) {
	if compDur <= 0 {
		compDur = 0.5
	}
	if policy == "" {
		policy = FitPolicyPadAudio
	}
	if voDur <= 0 {
		return compDur, "", nil
	}

	diff := math.Abs(voDur - compDur)
	var warning string
	if diff > 0.25 {
		if policy == FitPolicyStrict {
			return 0, "", fmt.Errorf("strict fit-policy failed: composition duration %.2fs and voiceover duration %.2fs differ by %.2fs (> 0.25s)", compDur, voDur, diff)
		}
		warning = fmt.Sprintf("voiceover duration (%.2fs) differs from composition duration (%.2fs) by %.2fs; applying fit-policy=%s", voDur, compDur, diff, policy)
	}

	switch policy {
	case FitPolicyPadVideo:
		return math.Max(compDur, voDur), warning, nil
	case FitPolicyTrim:
		return math.Min(compDur, voDur), warning, nil
	case FitPolicyPadAudio, FitPolicyStrict:
		return compDur, warning, nil
	default:
		return compDur, warning, nil
	}
}

// ResolvedAudioCue represents a resolved local SFX file scheduled at Time seconds.
type ResolvedAudioCue struct {
	Time      float64
	FilePath  string
	Volume    float64
	DuckGroup string
}

// VideoClipAudioTrack represents an unmuted VideoClip segment whose audio should be mixed into the master bus.
type VideoClipAudioTrack struct {
	FilePath    string
	StartSec    float64
	DurationSec float64
	TrimStart   float64
	TrimEnd     float64
	Speed       float64
	Volume      float64
}

// BuildAtTempoChain builds an FFmpeg atempo filter chain supporting speeds outside [0.5, 2.0].
func BuildAtTempoChain(speed float64) string {
	if speed <= 0 || math.Abs(speed-1.0) < 0.01 {
		return ""
	}
	s := speed
	if s < 0.25 {
		s = 0.25
	} else if s > 4.0 {
		s = 4.0
	}
	var parts []string
	for s > 2.0 {
		parts = append(parts, "atempo=2.0")
		s /= 2.0
	}
	for s < 0.5 {
		parts = append(parts, "atempo=0.5")
		s *= 2.0
	}
	if math.Abs(s-1.0) >= 0.01 {
		parts = append(parts, fmt.Sprintf("atempo=%.3f", s))
	}
	return strings.Join(parts, ",")
}

// AudioMixSpec describes all audio tracks to mix in the single-pass FFmpeg encode.
type AudioMixSpec struct {
	DurationSec        float64
	BGMPath            string
	BGMVolume          float64
	VoiceoverPath      string
	VoiceoverVolume    float64
	AudioTrimOffsetSec float64
	FitPolicy          FitPolicy
	Cues               []ResolvedAudioCue
	ClipAudioTracks    []VideoClipAudioTrack
}

// BuildAudioFilterArgs builds FFmpeg input + filter_complex + AAC encoding arguments
// (BGM loop/trim/fade + voiceover apad/sidechaincompress + adelay SFX + amix + loudnorm).
func BuildAudioFilterArgs(spec AudioMixSpec) []string {
	var inputs []string
	var filterChains []string
	var mixLabels []string

	nextIdx := 1 // 0 is reserved for video pipe:0

	hasBGM := strings.TrimSpace(spec.BGMPath) != ""
	hasVO := strings.TrimSpace(spec.VoiceoverPath) != ""
	dur := spec.DurationSec
	if dur <= 0 {
		dur = 0.5
	}

	duckedCueCount := 0
	for _, cue := range spec.Cues {
		if strings.TrimSpace(cue.FilePath) != "" && strings.EqualFold(strings.TrimSpace(cue.DuckGroup), "vo") {
			duckedCueCount++
		}
	}

	if hasVO {
		voIdx := nextIdx
		nextIdx++
		if spec.AudioTrimOffsetSec > 0 {
			inputs = append(inputs, "-ss", fmt.Sprintf("%.3f", spec.AudioTrimOffsetSec), "-i", spec.VoiceoverPath)
		} else {
			inputs = append(inputs, "-i", spec.VoiceoverPath)
		}
		voVol := spec.VoiceoverVolume
		if voVol <= 0 {
			voVol = 1.0
		}
		scCount := 0
		if hasBGM {
			scCount++
		}
		scCount += duckedCueCount
		if scCount > 0 {
			scLabels := make([]string, 0, scCount+1)
			scLabels = append(scLabels, "[vo_mix]")
			if scCount == 1 {
				scLabels = append(scLabels, "[vo_sc]")
			} else {
				for k := 0; k < scCount; k++ {
					scLabels = append(scLabels, fmt.Sprintf("[vo_sc_%d]", k))
				}
			}
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,volume=%.2f,apad=whole_dur=%.3f,asplit=%d%s",
				voIdx, voVol, dur, len(scLabels), strings.Join(scLabels, ""),
			))
			mixLabels = append(mixLabels, "[vo_mix]")
		} else {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,volume=%.2f,apad=whole_dur=%.3f[vo]",
				voIdx, voVol, dur,
			))
			mixLabels = append(mixLabels, "[vo]")
		}
	}

	nextSC := 0
	totalSC := duckedCueCount
	if hasBGM {
		totalSC++
	}
	nextSidechainLabel := func() string {
		if totalSC == 1 {
			nextSC++
			return "[vo_sc]"
		}
		lbl := fmt.Sprintf("[vo_sc_%d]", nextSC)
		nextSC++
		return lbl
	}

	if hasBGM {
		bgmIdx := nextIdx
		nextIdx++
		inputs = append(inputs, "-stream_loop", "-1", "-i", spec.BGMPath)

		bgmVol := spec.BGMVolume
		if bgmVol <= 0 {
			bgmVol = 0.20
		}
		if hasVO {
			// Duck BGM under voiceover: min(bgm*0.25, 0.08) + sidechaincompress below.
			bgmVol = math.Min(bgmVol*0.25, 0.08)
		}

		fadeDur := math.Min(0.45, dur*0.25)
		fadeOutStart := math.Max(0, dur-fadeDur)
		bgmStart := spec.AudioTrimOffsetSec
		bgmEnd := bgmStart + dur

		if hasVO {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,atrim=%.3f:%.3f,asetpts=PTS-STARTPTS,volume=%.4f,afade=t=out:st=%.3f:d=%.3f[bgm_raw]",
				bgmIdx, bgmStart, bgmEnd, bgmVol, fadeOutStart, fadeDur,
			))
			filterChains = append(filterChains,
				fmt.Sprintf("[bgm_raw]%ssidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[bgm]", nextSidechainLabel()),
			)
		} else {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,atrim=%.3f:%.3f,asetpts=PTS-STARTPTS,volume=%.4f,afade=t=out:st=%.3f:d=%.3f[bgm]",
				bgmIdx, bgmStart, bgmEnd, bgmVol, fadeOutStart, fadeDur,
			))
		}
		mixLabels = append(mixLabels, "[bgm]")
	}

	for i, cue := range spec.Cues {
		if strings.TrimSpace(cue.FilePath) == "" {
			continue
		}
		sfxIdx := nextIdx
		nextIdx++
		delayMs := int(math.Max(0, math.Round(cue.Time*1000.0)))
		vol := cue.Volume
		if vol <= 0 {
			vol = 0.5
		}
		inputs = append(inputs, "-i", cue.FilePath)
		label := fmt.Sprintf("[sfx%d]", i)
		if hasVO && strings.EqualFold(strings.TrimSpace(cue.DuckGroup), "vo") {
			rawLabel := fmt.Sprintf("[sfx_raw_%d]", i)
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,adelay=%d|%d,volume=%.2f%s",
				sfxIdx, delayMs, delayMs, vol, rawLabel,
			))
			filterChains = append(filterChains, fmt.Sprintf(
				"%s%ssidechaincompress=threshold=0.03:ratio=6:attack=20:release=250%s",
				rawLabel, nextSidechainLabel(), label,
			))
		} else {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,adelay=%d|%d,volume=%.2f%s",
				sfxIdx, delayMs, delayMs, vol, label,
			))
		}
		mixLabels = append(mixLabels, label)
	}

	for i, clip := range spec.ClipAudioTracks {
		if strings.TrimSpace(clip.FilePath) == "" || clip.DurationSec <= 0 {
			continue
		}
		clipIdx := nextIdx
		nextIdx++
		trimStart := math.Max(0, clip.TrimStart)
		speed := clip.Speed
		if speed <= 0 {
			speed = 1.0
		}
		trimEnd := clip.TrimEnd
		if trimEnd <= trimStart {
			trimEnd = trimStart + clip.DurationSec*speed
		}
		vol := clip.Volume
		if vol <= 0 {
			vol = 0.85
		}
		delayMs := int(math.Max(0, math.Round(clip.StartSec*1000.0)))
		inputs = append(inputs, "-i", clip.FilePath)
		label := fmt.Sprintf("[clipa%d]", i)
		tempo := BuildAtTempoChain(speed)
		if tempo != "" {
			tempo = "," + tempo
		}
		filterChains = append(filterChains, fmt.Sprintf(
			"[%d:a]atrim=%.3f:%.3f,asetpts=PTS-STARTPTS%s,aresample=44100,aformat=channel_layouts=stereo,adelay=%d|%d,volume=%.2f%s",
			clipIdx, trimStart, trimEnd, tempo, delayMs, delayMs, vol, label,
		))
		mixLabels = append(mixLabels, label)
	}

	if len(mixLabels) == 0 {
		return []string{"-an"}
	}

	finalChain := fmt.Sprintf(
		"apad=whole_dur=%.3f,atrim=0:%.3f,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[aout]",
		dur, dur,
	)

	if len(mixLabels) == 1 {
		filterChains = append(filterChains, fmt.Sprintf("%s%s", mixLabels[0], finalChain))
	} else {
		durationMode := "longest"
		if hasBGM {
			durationMode = "first"
		}
		filterChains = append(filterChains, fmt.Sprintf(
			"%samix=inputs=%d:duration=%s:dropout_transition=0:normalize=0,%s",
			strings.Join(mixLabels, ""), len(mixLabels), durationMode, finalChain,
		))
	}

	// Ensure even dimensions when scaling or capturing arbitrary dimensions
	args := append(inputs,
		"-filter_complex", strings.Join(filterChains, ";"),
		"-map", "0:v",
		"-map", "[aout]",
		"-c:a", "aac",
		"-b:a", "192k",
		"-shortest",
	)
	return args
}

// FilterAudioCuesForWindow returns cues occurring inside [windowStart, windowEnd) shifted relative to windowStart.
func FilterAudioCuesForWindow(cues []AudioCue, windowStart, windowEnd float64) []AudioCue {
	if len(cues) == 0 {
		return nil
	}
	var out []AudioCue
	for _, c := range cues {
		if strings.TrimSpace(c.SFX) == "" {
			continue
		}
		if c.Time+1e-6 < windowStart {
			continue
		}
		if windowEnd > windowStart && c.Time >= windowEnd+1e-6 {
			continue
		}
		shifted := c
		shifted.Time = math.Max(0, math.Round((c.Time-windowStart)*10000.0)/10000.0)
		out = append(out, shifted)
	}
	return out
}

// BuildFFmpegArgs constructs the full single-pass FFmpeg command line.
func BuildFFmpegArgs(fps int, outputPath string, audio AudioMixSpec) []string {
	return BuildFFmpegArgsWithScale(fps, outputPath, audio, 1.0)
}

// ClampMotionBlurSamples normalizes requested sub-frames per output frame (0=off, else [2, 8]).
func ClampMotionBlurSamples(samples int) int {
	if samples < 2 {
		return 0
	}
	if samples > 8 {
		return 8
	}
	return samples
}

// BuildMotionBlurFilter returns an FFmpeg video filter fragment that averages N sequential
// sub-frames with tmix and selects one output frame per N inputs (zero Go-side frame buffering).
func BuildMotionBlurFilter(fps, samples int) string {
	n := ClampMotionBlurSamples(samples)
	if n < 2 {
		return ""
	}
	if fps <= 0 {
		fps = 30
	}
	weights := make([]string, n)
	for i := range weights {
		weights[i] = "1"
	}
	return fmt.Sprintf(
		"tmix=frames=%d:weights=%s,select=eq(mod(n\\,%d)\\,%d),setpts=N/%d/TB",
		n, strings.Join(weights, " "), n, n-1, fps,
	)
}

// BuildFFmpegArgsWithScale constructs the full single-pass FFmpeg command line with optional video scale.
func BuildFFmpegArgsWithScale(fps int, outputPath string, audio AudioMixSpec, scale float64) []string {
	return BuildFFmpegArgsWithOptions(fps, outputPath, audio, scale, 0)
}

// BuildFFmpegArgsWithOptions constructs the single-pass FFmpeg command line with optional scale
// and streaming sub-frame motion blur (0=off, 2..8 sub-frames per output frame).
func BuildFFmpegArgsWithOptions(fps int, outputPath string, audio AudioMixSpec, scale float64, motionBlur int) []string {
	if fps <= 0 {
		fps = 30
	}
	nBlur := ClampMotionBlurSamples(motionBlur)
	inputFPS := fps
	if nBlur >= 2 {
		inputFPS = fps * nBlur
	}
	args := []string{
		"-y",
		"-f", "image2pipe",
		"-vcodec", "mjpeg",
		"-framerate", fmt.Sprintf("%d", inputFPS),
		"-i", "pipe:0",
	}
	args = append(args, BuildAudioFilterArgs(audio)...)
	var vfParts []string
	if nBlur >= 2 {
		vfParts = append(vfParts, BuildMotionBlurFilter(fps, nBlur))
	}
	if scale > 0 && math.Abs(scale-1.0) > 1e-4 {
		vfParts = append(vfParts, fmt.Sprintf("scale=trunc(iw*%.4f/2)*2:trunc(ih*%.4f/2)*2", scale, scale))
	} else {
		vfParts = append(vfParts, "scale=trunc(iw/2)*2:trunc(ih/2)*2")
	}
	args = append(args, "-vf", strings.Join(vfParts, ","))
	if nBlur >= 2 {
		args = append(args, "-r", fmt.Sprintf("%d", fps))
	}
	args = append(args,
		"-c:v", "libx264",
		"-preset", "veryfast",
		"-crf", "18",
		"-threads", "2",
		"-rc-lookahead", "10",
		"-color_range", "tv",
		"-pix_fmt", "yuv420p",
		"-movflags", "+faststart",
		outputPath,
	)
	return args
}

// BuildFFmpegVideoOnlyArgs builds FFmpeg args to encode an MJPEG pipe to a silent H.264 MP4 chunk.
func BuildFFmpegVideoOnlyArgs(fps int, outputPath string, scale float64) []string {
	return BuildFFmpegArgsWithScale(fps, outputPath, AudioMixSpec{}, scale)
}

// StartFFmpegPipeWithScale spawns ffmpeg with stdin open for MJPEG frames and optional scale.
func StartFFmpegPipeWithScale(fps int, outputPath string, audio AudioMixSpec, scale float64) (*FFmpegPipe, error) {
	return StartFFmpegPipeWithOptions(fps, outputPath, audio, scale, 0)
}

// StartFFmpegPipeWithOptions spawns ffmpeg with stdin open for MJPEG frames, optional scale,
// and optional streaming sub-frame motion blur.
func StartFFmpegPipeWithOptions(fps int, outputPath string, audio AudioMixSpec, scale float64, motionBlur int) (*FFmpegPipe, error) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		return nil, fmt.Errorf("ffmpeg not found in PATH: %w", err)
	}
	if ext := strings.ToLower(filepath.Ext(outputPath)); ext == "" {
		outputPath += ".mp4"
	}

	args := BuildFFmpegArgsWithOptions(fps, outputPath, audio, scale, motionBlur)
	cmd := exec.Command("ffmpeg", args...)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("open ffmpeg stdin: %w", err)
	}

	p := &FFmpegPipe{
		cmd:   cmd,
		stdin: stdin,
	}
	cmd.Stderr = &p.stderr

	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("start ffmpeg: %w", err)
	}
	return p, nil
}

// FFmpegPipe manages a running FFmpeg process receiving MJPEG frames over stdin.
type FFmpegPipe struct {
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stderr bytes.Buffer
}

// StartFFmpegPipe spawns ffmpeg with stdin open for MJPEG frames.
func StartFFmpegPipe(fps int, outputPath string, audio AudioMixSpec) (*FFmpegPipe, error) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		return nil, fmt.Errorf("ffmpeg not found in PATH: %w", err)
	}
	if ext := strings.ToLower(filepath.Ext(outputPath)); ext == "" {
		outputPath += ".mp4"
	}

	args := BuildFFmpegArgs(fps, outputPath, audio)
	cmd := exec.Command("ffmpeg", args...)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("open ffmpeg stdin: %w", err)
	}

	p := &FFmpegPipe{
		cmd:   cmd,
		stdin: stdin,
	}
	cmd.Stderr = &p.stderr

	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("start ffmpeg: %w", err)
	}
	return p, nil
}

// WriteFrame writes a complete JPEG frame into FFmpeg stdin.
func (p *FFmpegPipe) WriteFrame(jpegBytes []byte) error {
	if len(jpegBytes) == 0 {
		return fmt.Errorf("empty JPEG frame")
	}
	if _, err := p.stdin.Write(jpegBytes); err != nil {
		return fmt.Errorf("write frame to ffmpeg stdin: %w (stderr: %s)", err, tailString(p.stderr.String(), 600))
	}
	return nil
}

// Finish closes FFmpeg stdin and waits for the encode to complete.
func (p *FFmpegPipe) Finish() error {
	_ = p.stdin.Close()
	if err := p.cmd.Wait(); err != nil {
		return fmt.Errorf("ffmpeg failed: %w\n%s", err, tailString(p.stderr.String(), 1200))
	}
	return nil
}

// Abort closes stdin and kills FFmpeg if an error occurs mid-stream.
func (p *FFmpegPipe) Abort() {
	_ = p.stdin.Close()
	if p.cmd.Process != nil {
		_ = p.cmd.Process.Kill()
	}
	_ = p.cmd.Wait()
}

func tailString(s string, maxChars int) string {
	if len(s) <= maxChars {
		return s
	}
	return s[len(s)-maxChars:]
}
