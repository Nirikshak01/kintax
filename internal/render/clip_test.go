package render

import (
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/voice"
)

func TestClipSilenceDetectionAndSegmentInversion(t *testing.T) {
	log := `
[silencedetect @ 0x1] silence_start: 1.500
[silencedetect @ 0x1] silence_end: 3.000 | silence_duration: 1.500
[silencedetect @ 0x1] silence_start: 6.200
[silencedetect @ 0x1] silence_end: 7.400 | silence_duration: 1.200
`
	silences := ParseSilenceDetect(log, 10.0)
	if len(silences) != 2 {
		t.Fatalf("expected 2 silence intervals, got %v", silences)
	}
	if silences[0][0] != 1.5 || silences[0][1] != 3.0 {
		t.Fatalf("unexpected first silence interval: %v", silences[0])
	}

	segs := InvertSilenceIntervals(silences, 10.0, 0.35, 0.05)
	if len(segs) != 3 {
		t.Fatalf("expected 3 active segments, got %+v", segs)
	}
	if segs[0].Start != 0 || segs[0].End != 1.55 {
		t.Fatalf("unexpected seg[0]: %+v", segs[0])
	}
	if segs[1].Start != 2.95 || segs[1].End != 6.25 {
		t.Fatalf("unexpected seg[1]: %+v", segs[1])
	}
	if segs[2].Start != 7.35 || segs[2].End != 10.0 {
		t.Fatalf("unexpected seg[2]: %+v", segs[2])
	}
}

func TestClipWordRemappingAutoZoomAndOUIGeneration(t *testing.T) {
	probeJSON := []byte(`{
		"format": { "duration": "8.000" },
		"streams": [
			{ "codec_type": "video", "width": 1920, "height": 1080, "duration": "8.000" },
			{ "codec_type": "audio", "duration": "8.000" }
		]
	}`)
	probe, err := ParseFFprobeMediaInfo(probeJSON)
	if err != nil {
		t.Fatalf("ParseFFprobeMediaInfo: %v", err)
	}
	if !probe.HasVideo || !probe.HasAudio || probe.Width != 1920 || probe.Height != 1080 || probe.DurationSec != 8.0 {
		t.Fatalf("unexpected probe: %+v", probe)
	}

	segs := []ClipSegment{
		{Start: 0.0, End: 3.0, Duration: 3.0},
		{Start: 4.5, End: 8.0, Duration: 3.5},
	}
	cues := []voice.SubtitleCue{
		{Text: "Ship faster today.", Start: 0.2, End: 2.2, Highlight: "faster"},
		{Text: "Cut dead air.", Start: 5.0, End: 7.2, Highlight: "dead"},
	}

	words := RemapWordTimingsToSegments(cues, segs)
	if len(words) != 6 {
		t.Fatalf("expected 6 remapped words, got %d (%+v)", len(words), words)
	}
	if words[3].Start < 3.0 || words[3].Start > 4.0 {
		t.Fatalf("expected second segment word shifted into [3.0, 4.0], got %+v", words[3])
	}

	kfs := BuildAutoZoomKeyframes(6.5, words)
	if len(kfs) < 4 {
		t.Fatalf("expected auto-zoom keyframes, got %+v", kfs)
	}

	opts := ClipOptions{
		InputPath:    "/tmp/talking_head.mp4",
		Aspect:       "9:16",
		Theme:        "midnight-saas",
		CaptionStyle: "hormozi",
		TrimSilence:  true,
		AutoZoom:     true,
	}
	oui := GenerateClipOUI(opts, probe, segs, words)
	for _, want := range []string{
		`Video("9:16", "midnight-saas"`,
		`VideoClip("/tmp/talking_head.mp4"`,
		`trimStart: 0.000, trimEnd: 3.000`,
		`trimStart: 4.500, trimEnd: 8.000`,
		`muted: false, volume: 1.0`,
		`WordHighlightCaptions(`,
		`"hormozi"`,
		`Camera("static", 0.2, { keyframes: [`,
		`autoSfx: true`,
	} {
		if !strings.Contains(oui, want) {
			t.Fatalf("expected %q in generated .oui:\n%s", want, oui)
		}
	}
}
