package voice

import (
	"testing"
)

func TestEstimateAndGroupWordsIntoCues(t *testing.T) {
	text := "Compile OpenUI Lang scripts into deterministic motion graphics in seconds."
	words := EstimateWordTimings(text, 4.0)
	if len(words) != 10 {
		t.Fatalf("expected 10 words, got %d", len(words))
	}
	if words[0].Start != 0 || words[len(words)-1].End != 4.0 {
		t.Fatalf("expected 0..4.0 span, got %v..%v", words[0].Start, words[len(words)-1].End)
	}

	cues := GroupWordsIntoCues(words, 4)
	if len(cues) < 2 {
		t.Fatalf("expected >= 2 cues, got %d", len(cues))
	}
	for i, c := range cues {
		if c.Text == "" || c.Highlight == "" {
			t.Fatalf("cue %d missing text/highlight: %+v", i, c)
		}
		if c.End <= c.Start {
			t.Fatalf("cue %d invalid timing: %+v", i, c)
		}
	}
}
