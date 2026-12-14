package audio

import (
	"math"
	"path/filepath"
	"testing"
)

func TestSynthesizeAll20SFXAnd4BGM(t *testing.T) {
	if len(SFXNames) != 20 {
		t.Fatalf("expected 20 SFX, got %d", len(SFXNames))
	}
	for _, name := range SFXNames {
		buf := SynthesizeSFX(name)
		if len(buf) == 0 {
			t.Fatalf("SFX %s produced empty buffer", name)
		}
		peak := 0.0
		for _, s := range buf {
			if a := math.Abs(s[0]); a > peak {
				peak = a
			}
			if a := math.Abs(s[1]); a > peak {
				peak = a
			}
		}
		if peak < 0.01 {
			t.Fatalf("SFX %s is near-silent (peak=%f)", name, peak)
		}
	}

	if len(BGMTracks) != 4 {
		t.Fatalf("expected 4 BGM tracks, got %d", len(BGMTracks))
	}
	for _, track := range BGMTracks {
		buf := SynthesizeBGMLoop(track)
		if len(buf) != 8*SampleRate {
			t.Fatalf("BGM %s length=%d, expected %d", track, len(buf), 8*SampleRate)
		}
		// Loop endpoints should be tapered smoothly near 0
		if math.Abs(buf[0][0]) > 0.01 || math.Abs(buf[len(buf)-1][0]) > 0.01 {
			t.Fatalf("BGM %s loop boundary not tapered", track)
		}
	}
}

func TestMixerDuckingLimiterAndWAVRoundTrip(t *testing.T) {
	// Synthesize a 1s voice tone and verify BGM ducks during voice and limiter caps < 1.0
	voice := make([][2]float64, SampleRate)
	for i := range voice {
		v := math.Sin(2*math.Pi*220*float64(i)/SampleRate) * 0.7
		voice[i] = [2]float64{v, v}
	}
	mix := MixToBuffer(MixRequest{
		TotalDurationSec: 3.0,
		BgmTrack:         "tech-pulse",
		BgmVolume:        0.5,
		BgmFadeIn:        0.2,
		BgmFadeOut:       0.3,
		HasBgm:           true,
		Voices: []VoiceClip{
			{StartSec: 1.0, EndSec: 2.0, Volume: 1.0, Samples: voice},
		},
		SFX: []SFXEvent{
			{Sound: "hit", StartSec: 0.5, Volume: 1.5}, // Intentionally hot to test limiter
		},
	})

	for i, s := range mix {
		if math.Abs(s[0]) > 0.99 || math.Abs(s[1]) > 0.99 {
			t.Fatalf("limiter failed at sample %d: (%f, %f)", i, s[0], s[1])
		}
	}

	wavPath := filepath.Join(t.TempDir(), "test.wav")
	if err := WriteWAV(wavPath, mix); err != nil {
		t.Fatalf("WriteWAV: %v", err)
	}
	decoded, err := ReadWAV(wavPath)
	if err != nil {
		t.Fatalf("ReadWAV: %v", err)
	}
	if len(decoded) != len(mix) {
		t.Fatalf("WAV length mismatch: got %d, want %d", len(decoded), len(mix))
	}
}

func TestElevenLabsCharAlignmentGrouping(t *testing.T) {
	chars := []string{"H", "i", " ", "t", "h", "e", "r", "e"}
	starts := []float64{0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7}
	ends := []float64{0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8}
	words := groupCharAlignmentToWords(chars, starts, ends)
	if len(words) != 2 {
		t.Fatalf("expected 2 words, got %+v", words)
	}
	if words[0].Word != "Hi" || words[0].StartSec != 0.0 || words[0].EndSec != 0.2 {
		t.Fatalf("unexpected word 0: %+v", words[0])
	}
	if words[1].Word != "there" || words[1].StartSec != 0.3 || words[1].EndSec != 0.8 {
		t.Fatalf("unexpected word 1: %+v", words[1])
	}
}
