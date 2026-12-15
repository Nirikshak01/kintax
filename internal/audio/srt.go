package audio

import (
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"
)

var srtTagRe = regexp.MustCompile(`<[^>]+>`)

// ParseSRT reads an .srt subtitle file and expands cues into word-level timestamps.
func ParseSRT(path string) ([]WordTimestamp, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return ParseSRTString(string(b))
}

// ParseSRTString parses SRT subtitle text into word-level timestamps.
func ParseSRTString(raw string) ([]WordTimestamp, error) {
	norm := strings.ReplaceAll(strings.TrimPrefix(raw, "\xef\xbb\xbf"), "\r\n", "\n")
	blocks := strings.Split(norm, "\n\n")
	var words []WordTimestamp

	for _, blk := range blocks {
		lines := strings.Split(strings.TrimSpace(blk), "\n")
		if len(lines) < 2 {
			continue
		}
		timeLineIdx := 0
		if !strings.Contains(lines[0], "-->") {
			if len(lines) < 3 || !strings.Contains(lines[1], "-->") {
				continue
			}
			timeLineIdx = 1
		}
		parts := strings.SplitN(lines[timeLineIdx], "-->", 2)
		if len(parts) != 2 {
			continue
		}
		startSec, err1 := parseSRTTimestamp(parts[0])
		endSec, err2 := parseSRTTimestamp(parts[1])
		if err1 != nil || err2 != nil || endSec <= startSec {
			continue
		}

		textBody := strings.Join(lines[timeLineIdx+1:], " ")
		textBody = srtTagRe.ReplaceAllString(textBody, "")
		toks := strings.Fields(textBody)
		if len(toks) == 0 {
			continue
		}

		totalWeight := 0.0
		weights := make([]float64, len(toks))
		for i, w := range toks {
			wt := float64(len([]rune(w))) + 1.5
			weights[i] = wt
			totalWeight += wt
		}
		dur := endSec - startSec
		cursor := startSec
		for i, w := range toks {
			wd := dur * (weights[i] / totalWeight)
			words = append(words, WordTimestamp{
				Word:     w,
				StartSec: cursor,
				EndSec:   cursor + wd,
			})
			cursor += wd
		}
	}
	return words, nil
}

func parseSRTTimestamp(s string) (float64, error) {
	s = strings.TrimSpace(s)
	// Strip optional position metadata after timecode
	if sp := strings.IndexAny(s, " \t"); sp > 0 {
		s = s[:sp]
	}
	s = strings.ReplaceAll(s, ",", ".")
	parts := strings.Split(s, ":")
	if len(parts) != 3 {
		return 0, fmt.Errorf("invalid SRT timecode %q", s)
	}
	hh, err1 := strconv.Atoi(parts[0])
	mm, err2 := strconv.Atoi(parts[1])
	ss, err3 := strconv.ParseFloat(parts[2], 64)
	if err1 != nil || err2 != nil || err3 != nil {
		return 0, fmt.Errorf("invalid SRT timecode %q", s)
	}
	return float64(hh)*3600 + float64(mm)*60 + ss, nil
}
