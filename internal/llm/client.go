package llm

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/config"
)

// Client calls an LLM provider to generate or edit .oui programs.
type Client struct {
	Provider string
	BaseURL  string
	Model    string
	APIKey   string
	HTTP     *http.Client
}

// NewClientFromConfig resolves provider, base URL, model, and API key (env vars first).
func NewClientFromConfig(cfg *config.Config, modelOverride string) (*Client, error) {
	provider := ""
	baseURL := ""
	model := ""
	cfgKey := ""
	if cfg != nil {
		provider = strings.ToLower(strings.TrimSpace(cfg.LLMProvider))
		baseURL = strings.TrimSpace(cfg.LLMBaseURL)
		model = strings.TrimSpace(cfg.LLMModel)
		cfgKey = cfg.LLMAPIKey
	}
	if envP := strings.TrimSpace(os.Getenv("KINTAX_LLM_PROVIDER")); envP != "" {
		provider = strings.ToLower(envP)
	}
	if envURL := strings.TrimSpace(os.Getenv("KINTAX_LLM_BASE_URL")); envURL != "" {
		baseURL = envURL
	}
	if envM := strings.TrimSpace(os.Getenv("KINTAX_LLM_MODEL")); envM != "" {
		model = envM
	}
	if modelOverride != "" {
		model = modelOverride
	}

	// Auto-detect provider from env vars if not explicitly configured.
	if provider == "" {
		switch {
		case baseURL != "":
			provider = "custom"
		case os.Getenv("OPENAI_API_KEY") != "":
			provider = "openai"
		case os.Getenv("OPENROUTER_API_KEY") != "":
			provider = "openrouter"
		case os.Getenv("ANTHROPIC_API_KEY") != "":
			provider = "anthropic"
		case os.Getenv("GEMINI_API_KEY") != "" || os.Getenv("GOOGLE_API_KEY") != "":
			provider = "gemini"
		case os.Getenv("DEEPSEEK_API_KEY") != "":
			provider = "deepseek"
		case os.Getenv("NVIDIA_API_KEY") != "":
			provider = "nvidia"
		default:
			return nil, fmt.Errorf("no LLM provider configured; set OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY or run 'kintax config set llm_provider <name>'")
		}
	}

	var apiKey string
	switch provider {
	case "openai":
		if baseURL == "" {
			baseURL = "https://api.openai.com/v1"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "OPENAI_API_KEY")
	case "openrouter":
		if baseURL == "" {
			baseURL = "https://openrouter.ai/api/v1"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "OPENROUTER_API_KEY")
	case "nvidia":
		if baseURL == "" {
			baseURL = "https://integrate.api.nvidia.com/v1"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "NVIDIA_API_KEY")
	case "deepseek":
		if baseURL == "" {
			baseURL = "https://api.deepseek.com/v1"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "DEEPSEEK_API_KEY")
	case "ollama":
		if baseURL == "" {
			baseURL = "http://localhost:11434/v1"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY")
	case "anthropic":
		if baseURL == "" {
			baseURL = "https://api.anthropic.com/v1"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "ANTHROPIC_API_KEY")
	case "gemini":
		if baseURL == "" {
			baseURL = "https://generativelanguage.googleapis.com/v1beta"
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY")
	default: // "openui", "custom", or OpenAI-compatible URL
		if baseURL == "" {
			return nil, fmt.Errorf("llm_base_url is required for provider %q", provider)
		}
		apiKey = config.ResolveKey(cfgKey, "KINTAX_LLM_API_KEY", "OPENAI_API_KEY")
	}

	if provider != "ollama" && apiKey == "" {
		return nil, fmt.Errorf("missing API key for LLM provider %q (set via env var or 'kintax config set llm_api_key ...')", provider)
	}
	if model == "" {
		return nil, fmt.Errorf("no LLM model configured; set KINTAX_LLM_MODEL or run 'kintax config set llm_model <model>'")
	}

	return &Client{
		Provider: provider,
		BaseURL:  strings.TrimRight(baseURL, "/"),
		Model:    model,
		APIKey:   apiKey,
		HTTP:     &http.Client{Timeout: 90 * time.Second},
	}, nil
}

// Complete sends systemPrompt + userPrompt to the configured LLM and returns the text response.
func (c *Client) Complete(systemPrompt, userPrompt string) (string, error) {
	switch c.Provider {
	case "anthropic":
		return c.completeAnthropic(systemPrompt, userPrompt)
	case "gemini":
		return c.completeGemini(systemPrompt, userPrompt)
	default:
		return c.completeOpenAICompat(systemPrompt, userPrompt)
	}
}

func (c *Client) completeOpenAICompat(systemPrompt, userPrompt string) (string, error) {
	payload, _ := json.Marshal(map[string]any{
		"model": c.Model,
		"messages": []map[string]string{
			{"role": "system", "content": systemPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": 0.2,
	})
	req, err := http.NewRequest(http.MethodPost, c.BaseURL+"/chat/completions", bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.APIKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.APIKey)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("llm (%s) HTTP %d: %s", c.Provider, resp.StatusCode, strings.TrimSpace(string(body)))
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", err
	}
	if len(out.Choices) == 0 {
		return "", fmt.Errorf("llm (%s) returned empty choices", c.Provider)
	}
	return out.Choices[0].Message.Content, nil
}

func (c *Client) completeAnthropic(systemPrompt, userPrompt string) (string, error) {
	payload, _ := json.Marshal(map[string]any{
		"model":      c.Model,
		"max_tokens": 4096,
		"system":     systemPrompt,
		"messages": []map[string]string{
			{"role": "user", "content": userPrompt},
		},
	})
	req, err := http.NewRequest(http.MethodPost, c.BaseURL+"/messages", bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-api-key", c.APIKey)
	req.Header.Set("anthropic-version", "2023-06-01")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("anthropic HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	var out struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", err
	}
	var sb strings.Builder
	for _, blk := range out.Content {
		if blk.Type == "text" {
			sb.WriteString(blk.Text)
		}
	}
	return sb.String(), nil
}

func (c *Client) completeGemini(systemPrompt, userPrompt string) (string, error) {
	endpoint := fmt.Sprintf("%s/models/%s:generateContent?key=%s", c.BaseURL, c.Model, c.APIKey)
	payload, _ := json.Marshal(map[string]any{
		"systemInstruction": map[string]any{
			"parts": []map[string]string{{"text": systemPrompt}},
		},
		"contents": []map[string]any{
			{
				"role":  "user",
				"parts": []map[string]string{{"text": userPrompt}},
			},
		},
	})
	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("gemini HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	var out struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", err
	}
	if len(out.Candidates) == 0 || len(out.Candidates[0].Content.Parts) == 0 {
		return "", fmt.Errorf("gemini returned empty candidates")
	}
	return out.Candidates[0].Content.Parts[0].Text, nil
}
