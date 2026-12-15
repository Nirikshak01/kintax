package audio

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/config"
)

var transcribeHTTP = &http.Client{Timeout: 60 * time.Second}

// TranscribeWords returns word-level timestamps using the configured transcription provider
// ("groq", "openai", "whisper.cpp", or "estimated"). Falls back cleanly to nil so callers use estimated cues.
func TranscribeWords(wavPath string, cfg *config.Config) ([]WordTimestamp, error) {
	if cfg == nil || wavPath == "" {
		return nil, nil
	}
	provider := strings.ToLower(strings.TrimSpace(cfg.TranscribeProvider))
	switch provider {
	case "", "estimated":
		return nil, nil
	case "groq":
		key := config.ResolveKey(cfg.GroqAPIKey, "GROQ_API_KEY")
		if key == "" {
			return nil, nil
		}
		return transcribeOpenAICompat("https://api.groq.com/openai/v1/audio/transcriptions", "whisper-large-v3-turbo", key, wavPath)
	case "openai":
		key := config.ResolveKey(cfg.OpenAIAPIKey, "OPENAI_API_KEY", "KINTAX_LLM_API_KEY")
		if key == "" {
			return nil, fmt.Errorf("openai transcription requires OPENAI_API_KEY")
		}
		endpoint := strings.TrimSpace(cfg.WhisperURL)
		if endpoint == "" {
			endpoint = strings.TrimSpace(os.Getenv("KINTAX_WHISPER_URL"))
		}
		if endpoint == "" {
			endpoint = "https://api.openai.com/v1/audio/transcriptions"
		}
		return transcribeOpenAICompat(endpoint, "whisper-1", key, wavPath)
	case "openai-compat", "whisper":
		endpoint := strings.TrimSpace(cfg.WhisperURL)
		if endpoint == "" {
			endpoint = strings.TrimSpace(os.Getenv("KINTAX_WHISPER_URL"))
		}
		if endpoint == "" {
			return nil, fmt.Errorf("openai-compat transcription requires whisper_url or KINTAX_WHISPER_URL")
		}
		key := config.ResolveKey(cfg.OpenAIAPIKey, "OPENAI_API_KEY", "GROQ_API_KEY", "KINTAX_LLM_API_KEY")
		return transcribeOpenAICompat(endpoint, "whisper-1", key, wavPath)
	case "whisper.cpp":
		if cfg.WhisperBin == "" || cfg.WhisperModel == "" {
			return nil, nil
		}
		return transcribeWhisperCpp(cfg.WhisperBin, cfg.WhisperModel, wavPath)
	default:
		return nil, nil
	}
}

func transcribeOpenAICompat(endpoint, model, apiKey, wavPath string) ([]WordTimestamp, error) {
	audioBytes, err := os.ReadFile(wavPath)
	if err != nil {
		return nil, err
	}
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	_ = mw.WriteField("model", model)
	_ = mw.WriteField("response_format", "verbose_json")
	_ = mw.WriteField("timestamp_granularities[]", "word")
	part, err := mw.CreateFormFile("file", filepath.Base(wavPath))
	if err != nil {
		return nil, err
	}
	_, _ = part.Write(audioBytes)
	_ = mw.Close()

	req, err := http.NewRequest(http.MethodPost, endpoint, &body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", mw.FormDataContentType())

	resp, err := transcribeHTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("transcription HTTP %d: %s", resp.StatusCode, string(respBytes))
	}

	var parsed struct {
		Words []struct {
			Word  string  `json:"word"`
			Start float64 `json:"start"`
			End   float64 `json:"end"`
		} `json:"words"`
	}
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return nil, err
	}
	out := make([]WordTimestamp, 0, len(parsed.Words))
	for _, w := range parsed.Words {
		if t := strings.TrimSpace(w.Word); t != "" {
			out = append(out, WordTimestamp{Word: t, StartSec: w.Start, EndSec: w.End})
		}
	}
	return out, nil
}

func transcribeWhisperCpp(binPath, modelPath, wavPath string) ([]WordTimestamp, error) {
	outPrefix := wavPath + ".wcpp"
	defer os.Remove(outPrefix + ".json")
	cmd := exec.Command(binPath, "-m", modelPath, "-f", wavPath, "-ojf", "-of", outPrefix)
	if out, err := cmd.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("whisper.cpp: %w (%s)", err, string(out))
	}
	b, err := os.ReadFile(outPrefix + ".json")
	if err != nil {
		return nil, err
	}
	var parsed struct {
		Transcription []struct {
			Offsets struct {
				From int `json:"from"`
				To   int `json:"to"`
			} `json:"offsets"`
			Text string `json:"text"`
		} `json:"transcription"`
	}
	if err := json.Unmarshal(b, &parsed); err != nil {
		return nil, err
	}
	var words []WordTimestamp
	for _, seg := range parsed.Transcription {
		fields := strings.Fields(seg.Text)
		if len(fields) == 0 {
			continue
		}
		start := float64(seg.Offsets.From) / 1000.0
		end := float64(seg.Offsets.To) / 1000.0
		dur := (end - start) / float64(len(fields))
		for i, w := range fields {
			words = append(words, WordTimestamp{
				Word:     w,
				StartSec: start + float64(i)*dur,
				EndSec:   start + float64(i+1)*dur,
			})
		}
	}
	return words, nil
}
