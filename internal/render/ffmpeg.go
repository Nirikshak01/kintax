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

// ResolvedAudioCue represents a resolved local SFX file scheduled at Time seconds.
type ResolvedAudioCue struct {
	Time     float64
	FilePath string
	Volume   float64
}

// AudioMixSpec describes all audio tracks to mix in the single-pass FFmpeg encode.
type AudioMixSpec struct {
	DurationSec     float64
	BGMPath         string
	BGMVolume       float64
	VoiceoverPath   string
	VoiceoverVolume float64
	Cues            []ResolvedAudioCue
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

	if hasVO {
		voIdx := nextIdx
		nextIdx++
		inputs = append(inputs, "-i", spec.VoiceoverPath)
		voVol := spec.VoiceoverVolume
		if voVol <= 0 {
			voVol = 1.0
		}
		if hasBGM {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,volume=%.2f,apad=whole_dur=%.3f,asplit=2[vo_mix][vo_sc]",
				voIdx, voVol, dur,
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

		if hasVO {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:%.3f,asetpts=PTS-STARTPTS,volume=%.4f,afade=t=out:st=%.3f:d=%.3f[bgm_raw]",
				bgmIdx, dur, bgmVol, fadeOutStart, fadeDur,
			))
			filterChains = append(filterChains,
				"[bgm_raw][vo_sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[bgm]",
			)
		} else {
			filterChains = append(filterChains, fmt.Sprintf(
				"[%d:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:%.3f,asetpts=PTS-STARTPTS,volume=%.4f,afade=t=out:st=%.3f:d=%.3f[bgm]",
				bgmIdx, dur, bgmVol, fadeOutStart, fadeDur,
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
		filterChains = append(filterChains, fmt.Sprintf(
			"[%d:a]aresample=44100,aformat=channel_layouts=stereo,adelay=%d|%d,volume=%.2f%s",
			sfxIdx, delayMs, delayMs, vol, label,
		))
		mixLabels = append(mixLabels, label)
	}

	if len(mixLabels) == 0 {
		return []string{"-an"}
	}

	finalChain := fmt.Sprintf(
		"apad=whole_dur=%.3f,atrim=0:%.3f,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[aout]",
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

// BuildFFmpegArgs constructs the full single-pass FFmpeg command line.
func BuildFFmpegArgs(fps int, outputPath string, audio AudioMixSpec) []string {
	if fps <= 0 {
		fps = 30
	}
	args := []string{
		"-y",
		"-f", "image2pipe",
		"-vcodec", "mjpeg",
		"-framerate", fmt.Sprintf("%d", fps),
		"-i", "pipe:0",
	}
	args = append(args, BuildAudioFilterArgs(audio)...)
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
