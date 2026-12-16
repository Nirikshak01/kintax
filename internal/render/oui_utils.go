package render

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// OuiDirectives holds metadata extracted from .oui source that is not returned
// directly by window.__KINTAX_LOAD__ (bgm, bgmVolume, and VideoClip src values).
type OuiDirectives struct {
	BGM          string
	BGMVolume    float64
	HasBGMVolume bool
	VideoClips   []string
}

var (
	reVideoCall   = regexp.MustCompile(`(?s)\bVideo\s*\((.*?)\)`)
	reBGMProp     = regexp.MustCompile(`\bbgm\s*=\s*["'\x60]([^"'\x60]+)["'\x60]`)
	reBGMVolProp  = regexp.MustCompile(`\bbgmVolume\s*=\s*([0-9]+(?:\.[0-9]+)?)`)
	reAspectProp  = regexp.MustCompile(`\baspect\s*=\s*["'\x60][^"'\x60]+["'\x60]`)
	reFPSProp     = regexp.MustCompile(`\bfps\s*=\s*[0-9]+`)
	reVideoClip   = regexp.MustCompile(`(?s)\bVideoClip\s*\(([^)]*)\)`)
	reNamedSrc    = regexp.MustCompile(`\bsrc\s*=\s*["'\x60]([^"'\x60]+)["'\x60]`)
	reFirstStrArg = regexp.MustCompile(`^\s*["'\x60]([^"'\x60]+)["'\x60]`)
)

// ExtractOuiDirectives scans .oui source for Video(bgm=..., bgmVolume=...)
// and VideoClip(...) source strings.
func ExtractOuiDirectives(source string) OuiDirectives {
	out := OuiDirectives{
		BGMVolume: 0.35,
	}

	if videoArgs := extractBalancedCallBody(source, "Video"); videoArgs != "" {
		if m := reBGMProp.FindStringSubmatch(videoArgs); len(m) == 2 {
			out.BGM = strings.TrimSpace(m[1])
		}
		if m := reBGMVolProp.FindStringSubmatch(videoArgs); len(m) == 2 {
			if v, err := strconv.ParseFloat(m[1], 64); err == nil {
				if v < 0 {
					v = 0
				} else if v > 1 {
					v = 1
				}
				out.BGMVolume = v
				out.HasBGMVolume = true
			}
		}
	}

	seen := make(map[string]struct{})
	for _, match := range reVideoClip.FindAllStringSubmatch(source, -1) {
		if len(match) < 2 {
			continue
		}
		args := match[1]
		var src string
		if m := reNamedSrc.FindStringSubmatch(args); len(m) == 2 {
			src = strings.TrimSpace(m[1])
		} else if m := reFirstStrArg.FindStringSubmatch(args); len(m) == 2 {
			src = strings.TrimSpace(m[1])
		}
		if src != "" {
			if _, ok := seen[src]; !ok {
				seen[src] = struct{}{}
				out.VideoClips = append(out.VideoClips, src)
			}
		}
	}

	return out
}

// ApplyOuiOverrides updates aspect and/or fps on the Video(...) call in .oui source
// so CLI --aspect and --fps flags take effect deterministically in the compiler.
func ApplyOuiOverrides(source, aspect string, fps int) string {
	if aspect == "" && fps <= 0 {
		return source
	}

	idx := findCallOpenParen(source, "Video")
	if idx < 0 {
		return source
	}
	closeIdx := findMatchingParen(source, idx)
	if closeIdx <= idx {
		return source
	}

	args := source[idx+1 : closeIdx]
	if aspect != "" {
		replacement := fmt.Sprintf(`aspect="%s"`, aspect)
		if reAspectProp.MatchString(args) {
			args = reAspectProp.ReplaceAllString(args, replacement)
		} else {
			args = replacement + ", " + strings.TrimSpace(args)
		}
	}
	if fps > 0 {
		replacement := fmt.Sprintf("fps=%d", fps)
		if reFPSProp.MatchString(args) {
			args = reFPSProp.ReplaceAllString(args, replacement)
		} else {
			args = replacement + ", " + strings.TrimSpace(args)
		}
	}

	return source[:idx+1] + args + source[closeIdx:]
}

func extractBalancedCallBody(source, fnName string) string {
	openIdx := findCallOpenParen(source, fnName)
	if openIdx < 0 {
		return ""
	}
	closeIdx := findMatchingParen(source, openIdx)
	if closeIdx <= openIdx {
		return ""
	}
	return source[openIdx+1 : closeIdx]
}

func findCallOpenParen(source, fnName string) int {
	re := regexp.MustCompile(`\b` + regexp.QuoteMeta(fnName) + `\s*\(`)
	loc := re.FindStringIndex(source)
	if loc == nil {
		return -1
	}
	return loc[1] - 1
}

func findMatchingParen(s string, openIdx int) int {
	depth := 0
	var quote byte
	escaped := false
	for i := openIdx; i < len(s); i++ {
		c := s[i]
		if quote != 0 {
			if escaped {
				escaped = false
				continue
			}
			if c == '\\' {
				escaped = true
				continue
			}
			if c == quote {
				quote = 0
			}
			continue
		}
		if c == '"' || c == '\'' || c == '`' {
			quote = c
			continue
		}
		if c == '(' {
			depth++
		} else if c == ')' {
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}
