package audio

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/config"
)

// WordTimestamp aligns one spoken word to seconds within the clip.
type WordTimestamp struct {
	Word     string  `json:"word"`
	StartSec float64 `json:"startSec"`
	EndSec   float64 `json:"endSec"`
}

// TTSResult holds synthesized 48kHz stereo samples, actual duration, and optional word timestamps.
type TTSResult struct {
	Samples     [][2]float64
	DurationSec float64
	Words       []WordTimestamp
	Provider    string
}

var ttsHTTP = &http.Client{Timeout: 45 * time.Second}

// SynthesizeTTS generates speech for text using provider
// ("edge-tts", "openai-compat", "elevenlabs", "openai", "espeak-ng", "none").
// Results are cached in cacheDir/tts/.
func SynthesizeTTS(text, voice string, speed float64, cfg *config.Config, cacheDir string) (*TTSResult, error) {
	if strings.TrimSpace(text) == "" {
		return &TTSResult{Provider: "none"}, nil
	}
	provider := "edge-tts"
	if cfg != nil && cfg.TTSProvider != "" {
		provider = strings.ToLower(strings.TrimSpace(cfg.TTSProvider))
	}
	if voice == "" && cfg != nil && cfg.TTSVoice != "" {
		voice = cfg.TTSVoice
	}
	if speed <= 0 {
		speed = 1.0
	}

	if provider == "none" || provider == "" {
		return &TTSResult{Provider: "none"}, nil
	}

	modelHint := ""
	baseHint := ""
	if cfg != nil {
		modelHint = cfg.TTSModel
		baseHint = cfg.TTSBaseURL
	}

	// Check cache first
	sum := sha256.Sum256([]byte(fmt.Sprintf("%s|%s|%s|%s|%.2f|%s", provider, baseHint, modelHint, voice, speed, text)))
	key := hex.EncodeToString(sum[:16])
	ttsDir := filepath.Join(cacheDir, "tts")
	wavPath := filepath.Join(ttsDir, key+".wav")
	metaPath := filepath.Join(ttsDir, key+".json")

	if samples, err := ReadWAV(wavPath); err == nil && len(samples) > 0 {
		res := &TTSResult{
			Samples:     samples,
			DurationSec: float64(len(samples)) / SampleRate,
			Provider:    provider,
		}
		if mb, err := os.ReadFile(metaPath); err == nil {
			_ = json.Unmarshal(mb, &res.Words)
		}
		return res, nil
	}

	_ = os.MkdirAll(ttsDir, 0755)

	switch provider {
	case "edge-tts", "edge":
		res, err := synthEdgeTTS(text, voice, speed, wavPath, metaPath)
		if err == nil {
			return res, nil
		}
		fmt.Fprintf(os.Stderr, "WARN: edge-tts failed after 3 retries: %v\n", err)
		if cfg != nil && cfg.StrictTTS {
			return nil, fmt.Errorf("strict-tts: edge-tts failed after 3 retries: %w", err)
		}
		if _, lpErr := exec.LookPath("espeak-ng"); lpErr == nil {
			fmt.Fprintf(os.Stderr, "WARN: falling back to robotic espeak-ng TTS for %q (pass --strict-tts to fail fast)\n", text)
			fallbackWav := filepath.Join(ttsDir, key+".espeak.wav")
			if eRes, eErr := synthEspeak(text, "", speed, fallbackWav); eErr == nil {
				return eRes, nil
			}
		}
		return &TTSResult{Provider: "none"}, nil

	case "openai-compat", "openai_compat", "kokoro":
		baseURL := strings.TrimSpace(cfg.TTSBaseURL)
		if baseURL == "" {
			baseURL = strings.TrimSpace(os.Getenv("KINTAX_TTS_BASE_URL"))
		}
		if baseURL == "" {
			baseURL = "https://api.openai.com/v1"
		}
		apiKey := config.ResolveKey(cfg.TTSAPIKey, "KINTAX_TTS_API_KEY", "OPENAI_API_KEY", "DEEPINFRA_API_KEY", "GROQ_API_KEY")
		model := strings.TrimSpace(cfg.TTSModel)
		if model == "" {
			model = "tts-1"
		}
		return synthOpenAICompatTTS(text, voice, speed, baseURL, model, apiKey, wavPath)

	case "elevenlabs":
		apiKey := config.ResolveKey(cfg.ElevenAPIKey, "ELEVENLABS_API_KEY")
		if apiKey == "" {
			return nil, fmt.Errorf("elevenlabs TTS selected but ELEVENLABS_API_KEY is not set")
		}
		return synthElevenLabs(text, voice, apiKey, wavPath, metaPath)

	case "openai":
		apiKey := config.ResolveKey(cfg.OpenAIAPIKey, "OPENAI_API_KEY", "KINTAX_LLM_API_KEY")
		if apiKey == "" {
			return nil, fmt.Errorf("openai TTS selected but OPENAI_API_KEY is not set")
		}
		return synthOpenAICompatTTS(text, voice, speed, "https://api.openai.com/v1", "tts-1", apiKey, wavPath)

	case "espeak-ng":
		if _, err := exec.LookPath("espeak-ng"); err != nil {
			return nil, fmt.Errorf("espeak-ng TTS selected but espeak-ng binary is not installed")
		}
		return synthEspeak(text, voice, speed, wavPath)

	default:
		return nil, fmt.Errorf("unknown tts_provider %q", provider)
	}
}

func synthElevenLabs(text, voiceID, apiKey, wavPath, metaPath string) (*TTSResult, error) {
	if voiceID == "" {
		voiceID = "21m00Tcm4TlvDq8ikWAM" // Rachel default
	}
	endpoint := fmt.Sprintf("https://api.elevenlabs.io/v1/text-to-speech/%s/with-timestamps", voiceID)
	payload, _ := json.Marshal(map[string]any{
		"text":     text,
		"model_id": "eleven_multilingual_v2",
	})
	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("xi-api-key", apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := ttsHTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 16*1024*1024))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("elevenlabs HTTP %d: %s", resp.StatusCode, string(body))
	}

	var out struct {
		AudioBase64 string `json:"audio_base64"`
		Alignment   struct {
			Characters                 []string  `json:"characters"`
			CharacterStartTimesSeconds []float64 `json:"character_start_times_seconds"`
			CharacterEndTimesSeconds   []float64 `json:"character_end_times_seconds"`
		} `json:"alignment"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, err
	}
	rawAudio, err := base64.StdEncoding.DecodeString(out.AudioBase64)
	if err != nil {
		return nil, err
	}
	if err := decodeTo48kStereoWAV(rawAudio, "mp3", wavPath); err != nil {
		return nil, err
	}
	samples, err := ReadWAV(wavPath)
	if err != nil {
		return nil, err
	}
	words := groupCharAlignmentToWords(
		out.Alignment.Characters,
		out.Alignment.CharacterStartTimesSeconds,
		out.Alignment.CharacterEndTimesSeconds,
	)
	if mb, err := json.Marshal(words); err == nil {
		_ = os.WriteFile(metaPath, mb, 0644)
	}
	return &TTSResult{
		Samples:     samples,
		DurationSec: float64(len(samples)) / SampleRate,
		Words:       words,
		Provider:    "elevenlabs",
	}, nil
}

func groupCharAlignmentToWords(chars []string, starts, ends []float64) []WordTimestamp {
	var words []WordTimestamp
	var cur strings.Builder
	wStart := 0.0
	wEnd := 0.0
	inWord := false

	for i, ch := range chars {
		st := 0.0
		en := 0.0
		if i < len(starts) {
			st = starts[i]
		}
		if i < len(ends) {
			en = ends[i]
		}
		if strings.TrimSpace(ch) == "" {
			if inWord {
				words = append(words, WordTimestamp{Word: cur.String(), StartSec: wStart, EndSec: wEnd})
				cur.Reset()
				inWord = false
			}
			continue
		}
		if !inWord {
			wStart = st
			inWord = true
		}
		wEnd = en
		cur.WriteString(ch)
	}
	if inWord {
		words = append(words, WordTimestamp{Word: cur.String(), StartSec: wStart, EndSec: wEnd})
	}
	return words
}

func synthOpenAICompatTTS(text, voice string, speed float64, baseURL, model, apiKey, wavPath string) (*TTSResult, error) {
	if voice == "" {
		voice = "alloy"
	}
	if model == "" {
		model = "tts-1"
	}
	endpoint := strings.TrimRight(baseURL, "/")
	if !strings.HasSuffix(endpoint, "/audio/speech") {
		endpoint += "/audio/speech"
	}
	payload, _ := json.Marshal(map[string]any{
		"model":           model,
		"input":           text,
		"voice":           voice,
		"speed":           speed,
		"response_format": "mp3",
	})
	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := ttsHTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	rawAudio, err := io.ReadAll(io.LimitReader(resp.Body, 16*1024*1024))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("tts HTTP %d: %s", resp.StatusCode, string(rawAudio))
	}
	// Detect wav/mp3 automatically via empty format hint (ffmpeg probes header)
	if err := decodeTo48kStereoWAV(rawAudio, "", wavPath); err != nil {
		return nil, err
	}
	samples, err := ReadWAV(wavPath)
	if err != nil {
		return nil, err
	}
	provName := "openai-compat"
	if strings.Contains(endpoint, "api.openai.com") {
		provName = "openai"
	}
	return &TTSResult{
		Samples:     samples,
		DurationSec: float64(len(samples)) / SampleRate,
		Provider:    provName,
	}, nil
}

func synthEspeak(text, voice string, speed float64, wavPath string) (*TTSResult, error) {
	tmpRaw := wavPath + ".raw.wav"
	defer os.Remove(tmpRaw)
	wpm := int(165 * speed)
	if wpm < 80 {
		wpm = 80
	}
	args := []string{"-s", fmt.Sprintf("%d", wpm), "-w", tmpRaw}
	if voice != "" {
		args = append(args, "-v", voice)
	}
	args = append(args, "--", text)
	if out, err := exec.Command("espeak-ng", args...).CombinedOutput(); err != nil {
		return nil, fmt.Errorf("espeak-ng: %w (%s)", err, string(out))
	}
	rawBytes, err := os.ReadFile(tmpRaw)
	if err != nil {
		return nil, err
	}
	if err := decodeTo48kStereoWAV(rawBytes, "wav", wavPath); err != nil {
		return nil, err
	}
	samples, err := ReadWAV(wavPath)
	if err != nil {
		return nil, err
	}
	return &TTSResult{
		Samples:     samples,
		DurationSec: float64(len(samples)) / SampleRate,
		Provider:    "espeak-ng",
	}, nil
}

func decodeTo48kStereoWAV(input []byte, inFmt, outPath string) error {
	args := []string{"-y"}
	if inFmt != "" {
		args = append(args, "-f", inFmt)
	}
	args = append(args, "-i", "pipe:0", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", outPath)
	cmd := exec.Command("ffmpeg", args...)
	cmd.Stdin = bytes.NewReader(input)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("ffmpeg audio decode: %w (%s)", err, string(out))
	}
	return nil
}
