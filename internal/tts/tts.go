package tts

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode"

	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/voice"
)

const (
	ProviderEdge       = "edge"
	ProviderElevenLabs = "elevenlabs"

	DefaultElevenLabsBaseURL = "https://api.elevenlabs.io"
	DefaultElevenLabsVoice   = "JBFqnCBsd6RMkjVDRZzb"
)

// Request configures built-in TTS synthesis with word-level timestamps.
type Request struct {
	Provider     string `json:"provider"`
	Voice        string `json:"voice"`
	Text         string `json:"text"`
	OutPath      string `json:"outPath"`
	WordsOutPath string `json:"wordsOutPath,omitempty"`
}

// Result holds generated audio path, words.json path, duration, word timings, and SubtitleCues.
type Result struct {
	Provider     string                `json:"provider"`
	Voice        string                `json:"voice"`
	AudioPath    string                `json:"audioPath"`
	WordsPath    string                `json:"wordsPath"`
	Duration     float64               `json:"duration"`
	Words        []voice.WordTimestamp `json:"words"`
	SubtitleCues []voice.SubtitleCue   `json:"subtitleCues"`
}

// SubtitlesResult is returned by SubtitlesFromWordsFile.
type SubtitlesResult struct {
	WordsCount   int                 `json:"wordsCount"`
	MaxWords     int                 `json:"maxWords"`
	SubtitleCues []voice.SubtitleCue `json:"subtitleCues"`
	OpenUICode   string              `json:"openuiCode"`
}

// ResolveElevenLabsAPIKey reads ELEVENLABS_API_KEY, platform config.json, or legacy ~/.kintax/elevenlabs.json (never logs secret).
func ResolveElevenLabsAPIKey() string {
	if k, _ := config.ResolveElevenLabsAPIKey(); k != "" {
		return k
	}
	if home, err := os.UserHomeDir(); err == nil {
		p := filepath.Join(home, ".kintax", "elevenlabs.json")
		if b, err := os.ReadFile(p); err == nil {
			var cfg struct {
				APIKey string `json:"apiKey"`
			}
			if json.Unmarshal(b, &cfg) == nil && strings.TrimSpace(cfg.APIKey) != "" {
				return strings.TrimSpace(cfg.APIKey)
			}
		}
	}
	return ""
}

// Synthesize generates voiceover MP3 + words.json using Edge-TTS or ElevenLabs.
func Synthesize(req Request) (*Result, error) {
	provider := strings.ToLower(strings.TrimSpace(req.Provider))
	if provider == "" {
		provider = ProviderEdge
	}
	text := strings.TrimSpace(req.Text)
	if text == "" {
		return nil, errors.New("tts text cannot be empty")
	}

	outPath := strings.TrimSpace(req.OutPath)
	if outPath == "" {
		outPath = "vo.mp3"
	}
	wordsOut := strings.TrimSpace(req.WordsOutPath)
	if wordsOut == "" {
		ext := filepath.Ext(outPath)
		if ext != "" {
			wordsOut = strings.TrimSuffix(outPath, ext) + ".words.json"
		} else {
			wordsOut = outPath + ".words.json"
		}
	}

	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return nil, fmt.Errorf("create audio output dir: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(wordsOut), 0o755); err != nil {
		return nil, fmt.Errorf("create words output dir: %w", err)
	}

	var voiceName string
	var words []voice.WordTimestamp
	var dur float64

	switch provider {
	case ProviderEdge:
		voiceName = strings.TrimSpace(req.Voice)
		if voiceName == "" {
			voiceName = voice.DefaultVoice
		}
		resolvedAudio, w, d, err := voice.SynthesizeEdgeWithWords(text, voiceName, outPath)
		if err != nil {
			return nil, fmt.Errorf("%w (hint: check network access or install edge-tts CLI)", err)
		}
		outPath = resolvedAudio
		words = w
		dur = d

	case ProviderElevenLabs:
		voiceName = strings.TrimSpace(req.Voice)
		if voiceName == "" {
			voiceName = DefaultElevenLabsVoice
		}
		apiKey := ResolveElevenLabsAPIKey()
		if apiKey == "" {
			return nil, errors.New("ElevenLabs API key not configured: set ELEVENLABS_API_KEY or ~/.kintax/elevenlabs.json")
		}
		var err error
		words, dur, err = synthesizeElevenLabs(context.Background(), DefaultElevenLabsBaseURL, apiKey, voiceName, text, outPath)
		if err != nil {
			return nil, err
		}

	default:
		return nil, fmt.Errorf("unsupported tts provider %q (expected edge or elevenlabs)", req.Provider)
	}

	if len(words) == 0 && dur > 0 {
		words = voice.EstimateWordTimings(text, dur)
	}

	wordsBytes, err := json.MarshalIndent(words, "", "  ")
	if err != nil {
		return nil, fmt.Errorf("marshal words.json: %w", err)
	}
	if err := os.WriteFile(wordsOut, append(wordsBytes, '\n'), 0o644); err != nil {
		return nil, fmt.Errorf("write %q: %w", wordsOut, err)
	}

	cues := voice.GroupWordsIntoCuesMax(words, 4)

	return &Result{
		Provider:     provider,
		Voice:        voiceName,
		AudioPath:    outPath,
		WordsPath:    wordsOut,
		Duration:     math.Round(dur*1000) / 1000,
		Words:        words,
		SubtitleCues: cues,
	}, nil
}

type elevenLabsResponse struct {
	AudioBase64 string `json:"audio_base64"`
	Alignment   *struct {
		Characters                 []string  `json:"characters"`
		CharacterStartTimesSeconds []float64 `json:"character_start_times_seconds"`
		CharacterEndTimesSeconds   []float64 `json:"character_end_times_seconds"`
	} `json:"alignment"`
	NormalizedAlignment *struct {
		Characters                 []string  `json:"characters"`
		CharacterStartTimesSeconds []float64 `json:"character_start_times_seconds"`
		CharacterEndTimesSeconds   []float64 `json:"character_end_times_seconds"`
	} `json:"normalized_alignment"`
}

func synthesizeElevenLabs(ctx context.Context, baseURL, apiKey, voiceID, text, outPath string) ([]voice.WordTimestamp, float64, error) {
	reqCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	endpoint := fmt.Sprintf("%s/v1/text-to-speech/%s/with-timestamps", strings.TrimRight(baseURL, "/"), url.PathEscape(voiceID))
	payload, _ := json.Marshal(map[string]any{
		"text":     text,
		"model_id": "eleven_multilingual_v2",
	})

	httpReq, err := http.NewRequestWithContext(reqCtx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, 0, err
	}
	httpReq.Header.Set("xi-api-key", apiKey)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")

	resp, err := (&http.Client{Timeout: 60 * time.Second}).Do(httpReq)
	if err != nil {
		return nil, 0, fmt.Errorf("elevenlabs request failed: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, 0, fmt.Errorf("read elevenlabs response: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, 0, fmt.Errorf("elevenlabs http %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var parsed elevenLabsResponse
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, 0, fmt.Errorf("parse elevenlabs response: %w", err)
	}
	if strings.TrimSpace(parsed.AudioBase64) == "" {
		return nil, 0, errors.New("elevenlabs response contained empty audio_base64")
	}

	audioBytes, err := base64.StdEncoding.DecodeString(parsed.AudioBase64)
	if err != nil {
		return nil, 0, fmt.Errorf("decode elevenlabs audio_base64: %w", err)
	}
	if err := os.WriteFile(outPath, audioBytes, 0o644); err != nil {
		return nil, 0, fmt.Errorf("write %q: %w", outPath, err)
	}

	var words []voice.WordTimestamp
	align := parsed.Alignment
	if align == nil || len(align.Characters) == 0 {
		align = parsed.NormalizedAlignment
	}
	if align != nil {
		words = AlignmentToWords(align.Characters, align.CharacterStartTimesSeconds, align.CharacterEndTimesSeconds)
	}

	dur, err := voice.ProbeDuration(outPath)
	if err != nil || dur <= 0 {
		if len(words) > 0 {
			dur = words[len(words)-1].End
		} else {
			dur = math.Max(1.0, float64(len(strings.Fields(text)))/2.6)
		}
	}
	return words, dur, nil
}

// AlignmentToWords converts ElevenLabs character-level alignment arrays into word-level timestamps.
func AlignmentToWords(chars []string, starts, ends []float64) []voice.WordTimestamp {
	n := len(chars)
	if len(starts) < n {
		n = len(starts)
	}
	if len(ends) < n {
		n = len(ends)
	}
	if n == 0 {
		return nil
	}

	var out []voice.WordTimestamp
	var wordBuf strings.Builder
	wordStart := -1.0
	wordEnd := 0.0

	flush := func() {
		w := strings.TrimSpace(wordBuf.String())
		if w != "" && wordStart >= 0 {
			if wordEnd < wordStart {
				wordEnd = wordStart
			}
			out = append(out, voice.WordTimestamp{
				Word:  w,
				Start: math.Round(wordStart*1000) / 1000,
				End:   math.Round(wordEnd*1000) / 1000,
			})
		}
		wordBuf.Reset()
		wordStart = -1.0
		wordEnd = 0.0
	}

	for i := 0; i < n; i++ {
		ch := chars[i]
		if ch == "" || isAllSpace(ch) {
			flush()
			continue
		}
		if wordStart < 0 {
			wordStart = starts[i]
		}
		wordBuf.WriteString(ch)
		if ends[i] > wordEnd {
			wordEnd = ends[i]
		}
	}
	flush()
	return out
}

func isAllSpace(s string) bool {
	for _, r := range s {
		if !unicode.IsSpace(r) {
			return false
		}
	}
	return true
}

// SubtitlesFromWordsFile loads words.json and produces SubtitleTrack cues + ready-to-paste OpenUI Lang snippet.
func SubtitlesFromWordsFile(wordsPath string, maxWords int) (*SubtitlesResult, error) {
	raw, err := os.ReadFile(wordsPath)
	if err != nil {
		return nil, fmt.Errorf("read words file %q: %w", wordsPath, err)
	}
	words, err := ParseWordsJSON(raw)
	if err != nil {
		return nil, err
	}
	if maxWords <= 0 {
		maxWords = 4
	}
	cues := voice.GroupWordsIntoCuesMax(words, maxWords)
	return &SubtitlesResult{
		WordsCount:   len(words),
		MaxWords:     maxWords,
		SubtitleCues: cues,
		OpenUICode:   FormatSubtitleTrackOui(cues),
	}, nil
}

// ParseWordsJSON parses either a raw []WordTimestamp array or an object with a "words" field.
func ParseWordsJSON(raw []byte) ([]voice.WordTimestamp, error) {
	var arr []voice.WordTimestamp
	if err := json.Unmarshal(raw, &arr); err == nil && arr != nil {
		return arr, nil
	}
	var wrapped struct {
		Words []voice.WordTimestamp `json:"words"`
	}
	if err := json.Unmarshal(raw, &wrapped); err == nil && wrapped.Words != nil {
		return wrapped.Words, nil
	}
	return nil, errors.New("invalid words.json: expected JSON array of {word, start, end}")
}

// FormatSubtitleTrackOui formats SubtitleCues as a ready-to-paste OpenUI Lang SubtitleTrack statement.
func FormatSubtitleTrackOui(cues []voice.SubtitleCue) string {
	var b strings.Builder
	b.WriteString("subs = SubtitleTrack([\n")
	for i, c := range cues {
		textJSON, _ := json.Marshal(c.Text)
		b.WriteString(fmt.Sprintf("  { text: %s, start: %.3f, end: %.3f", string(textJSON), c.Start, c.End))
		if strings.TrimSpace(c.Highlight) != "" {
			hlJSON, _ := json.Marshal(c.Highlight)
			b.WriteString(fmt.Sprintf(", highlight: %s", string(hlJSON)))
		}
		b.WriteString(" }")
		if i < len(cues)-1 {
			b.WriteString(",")
		}
		b.WriteString("\n")
	}
	b.WriteString("], \"karaoke\", { position: \"bottom\" })")
	return b.String()
}
