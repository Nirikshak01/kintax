package editor

import (
	"strings"
	"testing"
)

const sampleProgram = `root = Video([s1, s2], null, "16:9", 30)
s1 = Scene([clip1, badge1], 6.0, "fade")
clip1 = VideoClip("demo.mp4", 0.0, 6.0, 1.0, 1.0)
badge1 = Badge("Live", "accent", "top-right")
s2 = Scene([txt2], 3.0, "cut")
txt2 = KineticText("Done", "center", "xl")
`

func TestCutSplitSpeedClipTrimAndHook(t *testing.T) {
	splitSrc, res, err := Cut(sampleProgram, CutOptions{
		Split:    map[string]float64{"s1": 2.5},
		Speed:    map[string]float64{"s2": 1.5},
		ClipTrim: map[string][2]float64{"clip1": {0.5, 5.0}},
	})
	if err != nil {
		t.Fatalf("Cut: %v", err)
	}
	if len(res.Errors) != 0 {
		t.Fatalf("Cut produced validation errors: %+v", res.Errors)
	}
	if !strings.Contains(splitSrc, "s1_part2 = Scene(") || !strings.Contains(splitSrc, "clip1_part2 = VideoClip(") {
		t.Fatalf("expected split scene & clip_part2 in:\n%s", splitSrc)
	}
	if !strings.Contains(splitSrc, "[s1, s1_part2, s2]") {
		t.Fatalf("expected s1_part2 in root scenes list:\n%s", splitSrc)
	}

	hooked, res2, err := Hook(splitSrc, HookOptions{
		SceneName:      "s1",
		SFX:            "whoosh-fast",
		SFXAt:          0.2,
		BGM:            "digital_lemonade",
		BGMVol:         0.18,
		Transition:     "slide-up",
		ZoomTarget:     "clip1",
		ZoomAt:         0.5,
		AnnotateKind:   "circle",
		AnnotateTarget: "clip1",
		AnnotateAt:     0.8,
		CaptionsStyle:  "karaoke",
	})
	if err != nil {
		t.Fatalf("Hook: %v", err)
	}
	if len(res2.Errors) != 0 {
		t.Fatalf("Hook produced validation errors: %+v", res2.Errors)
	}
	for _, want := range []string{"digital_lemonade", "ZoomLens(", "Annotate(", "Captions("} {
		if !strings.Contains(hooked, want) {
			t.Fatalf("hooked program missing %q:\n%s", want, hooked)
		}
	}
}
