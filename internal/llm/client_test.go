package llm

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestOpenAICompatAnthropicAndGeminiAdapters(t *testing.T) {
	// OpenAI-compatible mock server
	oaiSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/chat/completions" {
			t.Fatalf("unexpected path %s", r.URL.Path)
		}
		if r.Header.Get("Authorization") != "Bearer test-oai-key" {
			t.Fatalf("missing auth header")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `root = Video([s])`}},
			},
		})
	}))
	defer oaiSrv.Close()

	c := &Client{Provider: "openai", BaseURL: oaiSrv.URL, Model: "gpt-test", APIKey: "test-oai-key", HTTP: oaiSrv.Client()}
	got, err := c.Complete("sys", "user")
	if err != nil || got != "root = Video([s])" {
		t.Fatalf("openai compat failed: got=%q err=%v", got, err)
	}

	// Anthropic mock server
	antSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/messages" || r.Header.Get("x-api-key") != "ant-key" {
			t.Fatalf("bad anthropic request")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"content": []map[string]string{{"type": "text", "text": "title = KineticText(\"Hi\")"}},
		})
	}))
	defer antSrv.Close()

	cAnt := &Client{Provider: "anthropic", BaseURL: antSrv.URL, Model: "claude-test", APIKey: "ant-key", HTTP: antSrv.Client()}
	got, err = cAnt.Complete("sys", "user")
	if err != nil || got != `title = KineticText("Hi")` {
		t.Fatalf("anthropic failed: got=%q err=%v", got, err)
	}

	// Gemini mock server
	gemSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("key") != "gem-key" {
			t.Fatalf("missing gemini key")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"candidates": []map[string]any{
				{"content": map[string]any{"parts": []map[string]string{{"text": "proof = Scene([s])"}}}},
			},
		})
	}))
	defer gemSrv.Close()

	cGem := &Client{Provider: "gemini", BaseURL: gemSrv.URL, Model: "gemini-test", APIKey: "gem-key", HTTP: gemSrv.Client()}
	got, err = cGem.Complete("sys", "user")
	if err != nil || got != "proof = Scene([s])" {
		t.Fatalf("gemini failed: got=%q err=%v", got, err)
	}
}
