package voice

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/wujunwei928/edge-tts-go/edge_tts"
)

const DefaultVoice = "en-US-AndrewMultilingualNeural"

// SubtitleCue mirrors SubtitleTrack cue objects in OpenUI Lang v2.
type SubtitleCue struct {
	Text      string  `json:"text"`
	Start     float64 `json:"start"`
	End       float64 `json:"end"`
	Highlight string  `json:"highlight,omitempty"`
}

// WordTimestamp represents a single word timing.
type WordTimestamp struct {
	Word  string  `json:"word"`
	Start float64 `json:"start"`
	End   float64 `json:"end"`
}

// VoiceoverResult is returned by Synthesize and Transcribe.
type VoiceoverResult struct {
	AudioPath    string        `json:"audio_path"`
	Duration     float64       `json:"duration"`
	Voice        string        `json:"voice,omitempty"`
	SubtitleCues []SubtitleCue `json:"subtitle_cues"`
}

// Synthesize generates Edge-TTS narration MP3 and word-timed SubtitleCues.
func Synthesize(text, voiceName, outPath string) (*VoiceoverResult, error) {
	resolvedPath, wordTimings, dur, err := SynthesizeEdgeWithWords(text, voiceName, outPath)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(voiceName) == "" {
		voiceName = DefaultVoice
	}
	cues := GroupWordsIntoCues(wordTimings, 4)

	return &VoiceoverResult{
		AudioPath:    resolvedPath,
		Duration:     math.Round(dur*1000) / 1000,
		Voice:        voiceName,
		SubtitleCues: cues,
	}, nil
}

// SynthesizeEdgeWithWords generates an Edge-TTS MP3 and exact word-level timestamps.
func SynthesizeEdgeWithWords(text, voiceName, outPath string) (string, []WordTimestamp, float64, error) {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return "", nil, 0, errors.New("voiceover text cannot be empty")
	}
	if strings.TrimSpace(voiceName) == "" {
		voiceName = DefaultVoice
	}

	if strings.TrimSpace(outPath) == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			outPath = filepath.Join(os.TempDir(), "kintax_vo.mp3")
		} else {
			sum := sha256.Sum256([]byte(voiceName + "\n" + trimmed))
			outPath = filepath.Join(home, ".kintax", "cache", "voiceover", "vo_"+hex.EncodeToString(sum[:8])+".mp3")
		}
	}
	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return "", nil, 0, fmt.Errorf("create voiceover dir: %w", err)
	}

	audioBytes, wordTimings, err := synthesizeEdgeTTSNative(trimmed, voiceName)
	if err != nil {
		audioBytes, err = synthesizeWithEdgeTTSGo(trimmed, voiceName)
	}
	if err != nil {
		// Fallback to edge-tts CLI if available and working
		if cliErr := synthesizeWithEdgeCLI(trimmed, voiceName, outPath); cliErr != nil {
			return "", nil, 0, fmt.Errorf("edge-tts synthesis failed: %w (cli fallback: %v)", err, cliErr)
		}
	} else {
		if err := os.WriteFile(outPath, audioBytes, 0o644); err != nil {
			return "", nil, 0, fmt.Errorf("write voiceover mp3: %w", err)
		}
	}

	dur, err := ProbeDuration(outPath)
	if err != nil || dur <= 0 {
		words := strings.Fields(trimmed)
		dur = math.Max(1.0, float64(len(words))/2.6)
	}

	if len(wordTimings) == 0 {
		wordTimings = EstimateWordTimings(trimmed, dur)
	}
	return outPath, wordTimings, math.Round(dur*1000) / 1000, nil
}

func synthesizeWithEdgeTTSGo(text, voiceName string) ([]byte, error) {
	comm, err := edge_tts.NewCommunicate(text, edge_tts.SetVoice(voiceName))
	if err != nil {
		return nil, err
	}
	return comm.Stream()
}

func synthesizeWithEdgeCLI(text, voiceName, outPath string) error {
	bin, err := exec.LookPath("edge-tts")
	if err != nil {
		return err
	}
	cmd := exec.Command(bin, "--voice", voiceName, "--text", text, "--write-media", outPath)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("%w: %s", err, strings.TrimSpace(string(out)))
	}
	return nil
}

// Transcribe extracts word-timed SubtitleCues from an existing audio/video file
// using Groq whisper-large-v3-turbo (when GROQ_API_KEY is set) or local whisper-cli.
func Transcribe(mediaPath string) (*VoiceoverResult, error) {
	if _, err := os.Stat(mediaPath); err != nil {
		return nil, fmt.Errorf("media file %q: %w", mediaPath, err)
	}

	dur, _ := ProbeDuration(mediaPath)

	if apiKey := strings.TrimSpace(os.Getenv("GROQ_API_KEY")); apiKey != "" {
		words, detectedDur, err := transcribeWithGroq(mediaPath, apiKey)
		if err != nil {
			return nil, err
		}
		if detectedDur > 0 {
			dur = detectedDur
		}
		return &VoiceoverResult{
			AudioPath:    mediaPath,
			Duration:     math.Round(dur*1000) / 1000,
			SubtitleCues: GroupWordsIntoCues(words, 4),
		}, nil
	}

	for _, binName := range []string{"whisper-cli", "whisper-cpp"} {
		if binPath, err := exec.LookPath(binName); err == nil {
			cues, err := transcribeWithWhisperCLI(binPath, mediaPath)
			if err != nil {
				return nil, err
			}
			return &VoiceoverResult{
				AudioPath:    mediaPath,
				Duration:     math.Round(dur*1000) / 1000,
				SubtitleCues: cues,
			}, nil
		}
	}

	return nil, errors.New("transcription requires GROQ_API_KEY (Groq whisper-large-v3-turbo) or local whisper-cli/whisper-cpp on PATH")
}

func transcribeWithGroq(mediaPath, apiKey string) ([]WordTimestamp, float64, error) {
	f, err := os.Open(mediaPath)
	if err != nil {
		return nil, 0, err
	}
	defer f.Close()

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	part, err := writer.CreateFormFile("file", filepath.Base(mediaPath))
	if err != nil {
		return nil, 0, err
	}
	if _, err := io.Copy(part, f); err != nil {
		return nil, 0, err
	}
	_ = writer.WriteField("model", "whisper-large-v3-turbo")
	_ = writer.WriteField("response_format", "verbose_json")
	_ = writer.WriteField("timestamp_granularities[]", "word")
	if err := writer.Close(); err != nil {
		return nil, 0, err
	}

	req, err := http.NewRequest(http.MethodPost, "https://api.groq.com/openai/v1/audio/transcriptions", &body)
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", writer.FormDataContentType())

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, 0, fmt.Errorf("groq whisper request failed: %w", err)
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, 0, fmt.Errorf("groq whisper http %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
	}

	var parsed struct {
		Duration float64         `json:"duration"`
		Words    []WordTimestamp `json:"words"`
		Text     string          `json:"text"`
	}
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return nil, 0, fmt.Errorf("parse groq whisper response: %w", err)
	}
	if len(parsed.Words) == 0 && strings.TrimSpace(parsed.Text) != "" {
		return EstimateWordTimings(parsed.Text, parsed.Duration), parsed.Duration, nil
	}
	return parsed.Words, parsed.Duration, nil
}

func transcribeWithWhisperCLI(binPath, mediaPath string) ([]SubtitleCue, error) {
	tmpDir, err := os.MkdirTemp("", "kintax-whisper-*")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(tmpDir)

	outPrefix := filepath.Join(tmpDir, "out")
	cmd := exec.Command(binPath, "-f", mediaPath, "-oj", "-of", outPrefix)
	if out, err := cmd.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("whisper-cli failed: %w (%s)", err, strings.TrimSpace(string(out)))
	}

	jsonBytes, err := os.ReadFile(outPrefix + ".json")
	if err != nil {
		return nil, fmt.Errorf("read whisper-cli json: %w", err)
	}

	var parsed struct {
		Transcription []struct {
			Offsets struct {
				From int64 `json:"from"`
				To   int64 `json:"to"`
			} `json:"offsets"`
			Text string `json:"text"`
		} `json:"transcription"`
	}
	if err := json.Unmarshal(jsonBytes, &parsed); err != nil {
		return nil, fmt.Errorf("parse whisper-cli json: %w", err)
	}

	var cues []SubtitleCue
	for _, seg := range parsed.Transcription {
		txt := strings.TrimSpace(seg.Text)
		if txt == "" {
			continue
		}
		start := float64(seg.Offsets.From) / 1000.0
		end := float64(seg.Offsets.To) / 1000.0
		cues = append(cues, SubtitleCue{
			Text:      txt,
			Start:     math.Round(start*1000) / 1000,
			End:       math.Round(end*1000) / 1000,
			Highlight: pickHighlightWord(strings.Fields(txt)),
		})
	}
	return cues, nil
}

// ProbeDuration reads media duration in seconds via ffprobe.
func ProbeDuration(mediaPath string) (float64, error) {
	ffprobePath, err := exec.LookPath("ffprobe")
	if err != nil {
		return 0, err
	}
	cmd := exec.Command(ffprobePath,
		"-v", "error",
		"-show_entries", "format=duration",
		"-of", "default=nw=1:nk=1",
		mediaPath,
	)
	out, err := cmd.Output()
	if err != nil {
		return 0, err
	}
	return strconv.ParseFloat(strings.TrimSpace(string(out)), 64)
}

// EstimateWordTimings distributes words proportionally across totalDuration seconds
// based on character weight.
func EstimateWordTimings(text string, totalDuration float64) []WordTimestamp {
	words := strings.Fields(text)
	if len(words) == 0 || totalDuration <= 0 {
		return nil
	}
	totalWeight := 0.0
	weights := make([]float64, len(words))
	for i, w := range words {
		wt := float64(len([]rune(w))) + 1.5
		weights[i] = wt
		totalWeight += wt
	}

	out := make([]WordTimestamp, 0, len(words))
	cursor := 0.0
	for i, w := range words {
		dur := (weights[i] / totalWeight) * totalDuration
		end := cursor + dur
		if i == len(words)-1 {
			end = totalDuration
		}
		out = append(out, WordTimestamp{
			Word:  w,
			Start: math.Round(cursor*1000) / 1000,
			End:   math.Round(end*1000) / 1000,
		})
		cursor = end
	}
	return out
}

// GroupWordsIntoCues groups word timestamps into natural 3-5 word karaoke SubtitleCues.
func GroupWordsIntoCues(words []WordTimestamp, targetChunkSize int) []SubtitleCue {
	if targetChunkSize < 3 {
		targetChunkSize = 4
	} else if targetChunkSize > 5 {
		targetChunkSize = 5
	}
	return GroupWordsIntoCuesMax(words, targetChunkSize)
}

// GroupWordsIntoCuesMax groups word timestamps into chunks of up to maxWords (default 4).
func GroupWordsIntoCuesMax(words []WordTimestamp, maxWords int) []SubtitleCue {
	if len(words) == 0 {
		return nil
	}
	if maxWords <= 0 {
		maxWords = 4
	}

	var cues []SubtitleCue
	for i := 0; i < len(words); {
		endIdx := i + maxWords
		if endIdx > len(words) {
			endIdx = len(words)
		} else if maxWords >= 3 && len(words)-endIdx == 1 {
			// Avoid leaving a 1-word orphan chunk at the end
			endIdx = len(words)
		}

		chunk := words[i:endIdx]
		rawWords := make([]string, len(chunk))
		for j, w := range chunk {
			rawWords[j] = strings.TrimSpace(w.Word)
		}
		cues = append(cues, SubtitleCue{
			Text:      strings.Join(rawWords, " "),
			Start:     chunk[0].Start,
			End:       chunk[len(chunk)-1].End,
			Highlight: pickHighlightWord(rawWords),
		})
		i = endIdx
	}
	return cues
}

func pickHighlightWord(words []string) string {
	best := ""
	bestLen := 0
	for _, w := range words {
		clean := strings.Trim(w, ".,!?;:\"'()[]{}")
		if len([]rune(clean)) > bestLen {
			best = clean
			bestLen = len([]rune(clean))
		}
	}
	return best
}
