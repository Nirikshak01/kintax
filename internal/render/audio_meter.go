package render

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// AudioMeterResult holds broadcast duration and loudness measurements for a media file.
type AudioMeterResult struct {
	File                string  `json:"file"`
	DurationSec         float64 `json:"durationSec"`
	VideoDurationSec    float64 `json:"videoDurationSec"`
	AudioDurationSec    float64 `json:"audioDurationSec"`
	HasVideo            bool    `json:"hasVideo"`
	HasAudio            bool    `json:"hasAudio"`
	IntegratedLufs      float64 `json:"integratedLufs"`
	TruePeakDbfs        float64 `json:"truePeakDbfs"`
	LraLu               float64 `json:"lraLu"`
	PassBroadcastTarget bool    `json:"passBroadcastTarget"`
}

// ParseFFprobeDurations parses JSON output from ffprobe (-show_entries format=duration -show_entries stream=codec_type,duration -of json).
func ParseFFprobeDurations(rawJSON []byte) (durationSec, videoDur, audioDur float64, hasVideo, hasAudio bool, err error) {
	var parsed struct {
		Format struct {
			Duration string `json:"duration"`
		} `json:"format"`
		Streams []struct {
			CodecType string `json:"codec_type"`
			Duration  string `json:"duration"`
		} `json:"streams"`
	}
	if err := json.Unmarshal(rawJSON, &parsed); err != nil {
		return 0, 0, 0, false, false, fmt.Errorf("parse ffprobe json: %w", err)
	}
	if d, parseErr := strconv.ParseFloat(strings.TrimSpace(parsed.Format.Duration), 64); parseErr == nil && d > 0 {
		durationSec = round3(d)
	}
	for _, st := range parsed.Streams {
		d, parseErr := strconv.ParseFloat(strings.TrimSpace(st.Duration), 64)
		if parseErr != nil || d < 0 {
			d = 0
		}
		switch st.CodecType {
		case "video":
			hasVideo = true
			if d == 0 && durationSec > 0 {
				d = durationSec
			}
			if d > videoDur {
				videoDur = round3(d)
			}
		case "audio":
			hasAudio = true
			if d == 0 && durationSec > 0 {
				d = durationSec
			}
			if d > audioDur {
				audioDur = round3(d)
			}
		}
	}
	if durationSec == 0 {
		durationSec = math.Max(videoDur, audioDur)
	}
	return durationSec, videoDur, audioDur, hasVideo, hasAudio, nil
}

var (
	reEburSummary = regexp.MustCompile(`(?s)Summary:(.*)$`)
	reEburLUFS    = regexp.MustCompile(`I:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*LUFS`)
	reEburLRA     = regexp.MustCompile(`LRA:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*LU`)
	reEburPeak    = regexp.MustCompile(`Peak:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*dBFS`)
)

// ParseEbur128Summary extracts Integrated LUFS, True Peak dBFS, and LRA LU from ffmpeg ebur128=peak=true output.
func ParseEbur128Summary(ffmpegOutput string) (lufs, truePeak, lra float64, err error) {
	summary := ffmpegOutput
	if m := reEburSummary.FindStringSubmatch(ffmpegOutput); len(m) >= 2 {
		summary = m[1]
	}

	mI := reEburLUFS.FindStringSubmatch(summary)
	if len(mI) < 2 {
		return 0, 0, 0, fmt.Errorf("could not parse integrated loudness (LUFS) from ebur128 output")
	}
	lufs, err = strconv.ParseFloat(mI[1], 64)
	if err != nil {
		return 0, 0, 0, fmt.Errorf("parse LUFS %q: %w", mI[1], err)
	}

	if mL := reEburLRA.FindStringSubmatch(summary); len(mL) >= 2 {
		if v, parseErr := strconv.ParseFloat(mL[1], 64); parseErr == nil {
			lra = v
		}
	}
	if mP := reEburPeak.FindStringSubmatch(summary); len(mP) >= 2 {
		if v, parseErr := strconv.ParseFloat(mP[1], 64); parseErr == nil {
			truePeak = v
		}
	}

	return round2(lufs), round2(truePeak), round2(lra), nil
}

// EvaluateBroadcastTarget checks Kintax's -14 LUFS (±1.5 LU) and <= -1.0 dBFS true peak target.
func EvaluateBroadcastTarget(hasAudio bool, lufs, truePeak float64) bool {
	if !hasAudio {
		return false
	}
	return lufs >= -15.5 && lufs <= -12.5 && truePeak <= -1.0
}

// MeterMediaFile measures durations via ffprobe and loudness via ffmpeg ebur128=peak=true.
func MeterMediaFile(mediaPath string) (*AudioMeterResult, error) {
	if _, err := os.Stat(mediaPath); err != nil {
		return nil, fmt.Errorf("media file %q: %w", mediaPath, err)
	}
	ffprobePath, err := exec.LookPath("ffprobe")
	if err != nil {
		return nil, fmt.Errorf("ffprobe not found in PATH: %w", err)
	}
	ffmpegPath, err := exec.LookPath("ffmpeg")
	if err != nil {
		return nil, fmt.Errorf("ffmpeg not found in PATH: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	probeOut, err := exec.CommandContext(ctx, ffprobePath,
		"-v", "error",
		"-show_entries", "format=duration",
		"-show_entries", "stream=codec_type,duration",
		"-of", "json",
		mediaPath,
	).CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("ffprobe %q failed: %w\n%s", mediaPath, err, strings.TrimSpace(string(probeOut)))
	}

	dur, vidDur, audDur, hasVid, hasAud, err := ParseFFprobeDurations(probeOut)
	if err != nil {
		return nil, err
	}

	res := &AudioMeterResult{
		File:             mediaPath,
		DurationSec:      dur,
		VideoDurationSec: vidDur,
		AudioDurationSec: audDur,
		HasVideo:         hasVid,
		HasAudio:         hasAud,
	}

	if !hasAud {
		return res, nil
	}

	eburOut, err := exec.CommandContext(ctx, ffmpegPath,
		"-i", mediaPath,
		"-af", "ebur128=peak=true",
		"-f", "null", "-",
	).CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("ffmpeg ebur128 %q failed: %w\n%s", mediaPath, err, strings.TrimSpace(string(eburOut)))
	}

	lufs, truePeak, lra, err := ParseEbur128Summary(string(eburOut))
	if err != nil {
		return nil, err
	}
	res.IntegratedLufs = lufs
	res.TruePeakDbfs = truePeak
	res.LraLu = lra
	res.PassBroadcastTarget = EvaluateBroadcastTarget(hasAud, lufs, truePeak)
	return res, nil
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func round3(v float64) float64 {
	return math.Round(v*1000) / 1000
}
