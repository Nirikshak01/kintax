package tts

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/voice"
)

func TestAlignmentToWordsAndSubtitleChunker(t *testing.T) {
	chars := []string{"H", "i", " ", "K", "i", "n", "t", "a", "x", " ", "v", "2"}
	starts := []float64{0.0, 0.1, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7}
	ends := []float64{0.1, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7, 0.85}

	words := AlignmentToWords(chars, starts, ends)
	if len(words) != 3 {
		t.Fatalf("expected 3 words, got %d: %+v", len(words), words)
	}
	if words[0].Word != "Hi" || words[0].Start != 0.0 || words[0].End != 0.2 {
		t.Fatalf("unexpected word[0]: %+v", words[0])
	}
	if words[1].Word != "Kintax" || words[1].Start != 0.25 || words[1].End != 0.55 {
		t.Fatalf("unexpected word[1]: %+v", words[1])
	}
	if words[2].Word != "v2" || words[2].Start != 0.6 || words[2].End != 0.85 {
		t.Fatalf("unexpected word[2]: %+v", words[2])
	}

	tmpDir := t.TempDir()
	wordsFile := filepath.Join(tmpDir, "words.json")
	manyWords := []voice.WordTimestamp{
		{Word: "Build", Start: 0.0, End: 0.3},
		{Word: "deterministic", Start: 0.3, End: 0.8},
		{Word: "motion", Start: 0.8, End: 1.1},
		{Word: "videos", Start: 1.1, End: 1.5},
		{Word: "with", Start: 1.5, End: 1.7},
		{Word: "zero", Start: 1.7, End: 2.0},
		{Word: "manual", Start: 2.0, End: 2.3},
		{Word: "ffmpeg", Start: 2.3, End: 2.7},
	}
	raw, _ := json.Marshal(manyWords)
	if err := os.WriteFile(wordsFile, raw, 0o644); err != nil {
		t.Fatalf("write words.json: %v", err)
	}

	subsRes, err := SubtitlesFromWordsFile(wordsFile, 4)
	if err != nil {
		t.Fatalf("SubtitlesFromWordsFile: %v", err)
	}
	if subsRes.WordsCount != 8 || len(subsRes.SubtitleCues) != 2 {
		t.Fatalf("expected 8 words -> 2 cues, got %+v", subsRes)
	}
	if subsRes.SubtitleCues[0].Text != "Build deterministic motion videos" || subsRes.SubtitleCues[0].Start != 0.0 || subsRes.SubtitleCues[0].End != 1.5 {
		t.Fatalf("unexpected cue[0]: %+v", subsRes.SubtitleCues[0])
	}
	if !strings.Contains(subsRes.OpenUICode, "subs = SubtitleTrack([") || !strings.Contains(subsRes.OpenUICode, `"karaoke"`) {
		t.Fatalf("unexpected OpenUICode:\n%s", subsRes.OpenUICode)
	}
}

func TestSynthesizeElevenLabsMock(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("xi-api-key") != "test_key_123" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if !strings.HasSuffix(r.URL.Path, "/with-timestamps") {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		resp := map[string]any{
			"audio_base64": base64.StdEncoding.EncodeToString([]byte("ID3MOCKMP3")),
			"alignment": map[string]any{
				"characters":                  []string{"H", "e", "l", "l", "o", " ", "w", "o", "r", "l", "d"},
				"character_start_times_seconds": []float64{0.0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.45, 0.55, 0.65, 0.75, 0.85},
				"character_end_times_seconds":   []float64{0.08, 0.16, 0.24, 0.32, 0.4, 0.45, 0.55, 0.65, 0.75, 0.85, 1.0},
			},
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(resp)
	}))
	defer srv.Close()

	outMP3 := filepath.Join(t.TempDir(), "vo.mp3")
	words, dur, err := synthesizeElevenLabs(context.Background(), srv.URL, "test_key_123", "voice1", "Hello world", outMP3)
	if err != nil {
		t.Fatalf("synthesizeElevenLabs: %v", err)
	}
	if len(words) != 2 || words[0].Word != "Hello" || words[1].Word != "world" || dur != 1.0 {
		t.Fatalf("unexpected ElevenLabs words/dur: words=%+v dur=%v", words, dur)
	}
	b, err := os.ReadFile(outMP3)
	if err != nil || string(b) != "ID3MOCKMP3" {
		t.Fatalf("unexpected written mp3: %q err=%v", string(b), err)
	}
}
