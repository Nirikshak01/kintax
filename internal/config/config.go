package config

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
)

// Config holds persistent KINTAX settings stored at ~/.kintax/config.json (mode 0600).
type Config struct {
	LLMProvider string `json:"llm_provider,omitempty"`
	LLMBaseURL  string `json:"llm_base_url,omitempty"`
	LLMModel    string `json:"llm_model,omitempty"`
	LLMAPIKey   string `json:"llm_api_key,omitempty"`

	TTSProvider  string `json:"tts_provider,omitempty"`  // edge-tts, openai-compat, elevenlabs, openai, espeak-ng, none
	TTSVoice     string `json:"tts_voice,omitempty"`
	TTSBaseURL   string `json:"tts_base_url,omitempty"`
	TTSAPIKey    string `json:"tts_api_key,omitempty"`
	TTSModel     string `json:"tts_model,omitempty"`
	StrictTTS    bool   `json:"-"`
	AllowSilent  bool   `json:"-"`
	ElevenAPIKey string `json:"elevenlabs_api_key,omitempty"`
	OpenAIAPIKey string `json:"openai_api_key,omitempty"`

	TranscribeProvider string `json:"transcribe_provider,omitempty"` // groq, openai, openai-compat, whisper.cpp, estimated
	GroqAPIKey         string `json:"groq_api_key,omitempty"`
	WhisperBin         string `json:"whisper_bin,omitempty"`
	WhisperModel       string `json:"whisper_model,omitempty"`
	WhisperURL         string `json:"whisper_url,omitempty"`
}

// DefaultConfigPath returns ~/.kintax/config.json (or $KINTAX_CONFIG).
func DefaultConfigPath() string {
	if p := os.Getenv("KINTAX_CONFIG"); p != "" {
		return p
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return filepath.Join(os.TempDir(), ".kintax", "config.json")
	}
	return filepath.Join(home, ".kintax", "config.json")
}

// Load reads config from disk (returning empty defaults if absent).
func Load() (*Config, error) {
	path := DefaultConfigPath()
	b, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return &Config{
				TTSProvider:        "edge-tts",
				TranscribeProvider: "estimated",
			}, nil
		}
		return nil, err
	}
	var cfg Config
	if err := json.Unmarshal(b, &cfg); err != nil {
		return nil, err
	}
	if cfg.TTSProvider == "" {
		cfg.TTSProvider = "edge-tts"
	}
	if cfg.TranscribeProvider == "" {
		cfg.TranscribeProvider = "estimated"
	}
	return &cfg, nil
}

// Save writes config atomically with mode 0600.
func Save(cfg *Config) error {
	path := DefaultConfigPath()
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	b = append(b, '\n')
	return os.WriteFile(path, b, 0600)
}

// ResolveKey checks environment variable names in order before falling back to config value.
func ResolveKey(cfgVal string, envNames ...string) string {
	for _, k := range envNames {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
	}
	return strings.TrimSpace(cfgVal)
}

// Redacted returns a safe copy with all API keys masked.
func (c *Config) Redacted() map[string]any {
	mask := func(s string) string {
		if s == "" {
			return ""
		}
		if len(s) <= 8 {
			return "***"
		}
		return s[:3] + "..." + s[len(s)-2:]
	}
	return map[string]any{
		"llm_provider":        c.LLMProvider,
		"llm_base_url":        c.LLMBaseURL,
		"llm_model":           c.LLMModel,
		"llm_api_key":         mask(ResolveKey(c.LLMAPIKey, "KINTAX_LLM_API_KEY", "OPENAI_API_KEY", "OPENROUTER_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY")),
		"tts_provider":        c.TTSProvider,
		"tts_voice":           c.TTSVoice,
		"tts_base_url":        c.TTSBaseURL,
		"tts_model":           c.TTSModel,
		"tts_api_key":         mask(ResolveKey(c.TTSAPIKey, "KINTAX_TTS_API_KEY")),
		"elevenlabs_api_key":  mask(ResolveKey(c.ElevenAPIKey, "ELEVENLABS_API_KEY")),
		"openai_api_key":      mask(ResolveKey(c.OpenAIAPIKey, "OPENAI_API_KEY")),
		"transcribe_provider": c.TranscribeProvider,
		"groq_api_key":        mask(ResolveKey(c.GroqAPIKey, "GROQ_API_KEY")),
		"whisper_bin":         c.WhisperBin,
		"whisper_model":       c.WhisperModel,
	}
}
