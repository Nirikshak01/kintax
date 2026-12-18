package assets

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/config"
)

const DefaultMonidBaseURL = "https://api.monid.ai"

// MonidClient calls Monid's REST API (/v1/discover, /v1/run, /v1/runs/:runId).
type MonidClient struct {
	BaseURL    string
	APIKey     string
	HTTPClient *http.Client
}

// MonidFetchRequest describes an asset fetch request via Monid.
type MonidFetchRequest struct {
	ID      string `json:"id"`
	Query   string `json:"query"`
	Type    string `json:"type"` // image | logo | icon | audio | brand
	Replace bool   `json:"replace,omitempty"`
}

// MonidSetupInstructions returns actionable setup instructions when no Monid API key is configured.
func MonidSetupInstructions() string {
	return strings.TrimSpace(`Monid API key is not configured.
To set up Monid:
  1. Sign up at https://app.monid.ai/?aid=RJPNVMUC ($1 free signup credit; fallback promo code: MONID-SIGNUP)
  2. Generate an API key at https://app.monid.ai/access/api-keys
  3. Run: kintax setup monid
     (or export MONID_API_KEY="monid_live_...")`)
}

// ResolveMonidAPIKey checks MONID_API_KEY, platform config.json, and legacy ~/.kintax/monid.json.
func ResolveMonidAPIKey() string {
	if k, _ := config.ResolveMonidAPIKey(); k != "" {
		return k
	}
	if home, err := os.UserHomeDir(); err == nil {
		p := filepath.Join(home, ".kintax", "monid.json")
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

// NewMonidClient creates a MonidClient using the provided API key or ResolveMonidAPIKey().
func NewMonidClient(apiKey string) (*MonidClient, error) {
	key := strings.TrimSpace(apiKey)
	if key == "" {
		key = ResolveMonidAPIKey()
	}
	if key == "" {
		return nil, errors.New(MonidSetupInstructions())
	}
	return &MonidClient{
		BaseURL: DefaultMonidBaseURL,
		APIKey:  key,
		HTTPClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}, nil
}

type monidDiscoverResult struct {
	Provider string `json:"provider"`
	Endpoint string `json:"endpoint"`
	Metrics  *struct {
		Status string `json:"status"`
	} `json:"metrics,omitempty"`
}

type monidRunResponse struct {
	RunID  string          `json:"runId"`
	ID     string          `json:"id"`
	Status string          `json:"status"`
	Output json.RawMessage `json:"output"`
	Result json.RawMessage `json:"result"`
	Data   json.RawMessage `json:"data"`
	Error  string          `json:"error,omitempty"`
}

// FetchAsset discovers a suitable Monid endpoint for req.Type, runs it with req.Query,
// downloads the resulting media file into reg (.kintax/assets/), and updates assets.lock.json.
func (c *MonidClient) FetchAsset(ctx context.Context, reg *Registry, req MonidFetchRequest) (*AssetEntry, error) {
	if reg == nil {
		return nil, errors.New("asset registry is required")
	}
	if strings.TrimSpace(req.ID) == "" {
		return nil, errors.New("asset id (--id) is required")
	}
	if strings.TrimSpace(req.Query) == "" {
		return nil, errors.New("query (--query) is required")
	}

	discoverQuery := monidDiscoverQueryForType(req.Type, req.Query)
	endpoints, err := c.discover(ctx, discoverQuery)
	if err != nil {
		return nil, fmt.Errorf("monid discover: %w", err)
	}
	if len(endpoints) == 0 {
		return nil, fmt.Errorf("no Monid endpoints found for type=%q query=%q", req.Type, req.Query)
	}

	var chosen *monidDiscoverResult
	for i := range endpoints {
		st := ""
		if endpoints[i].Metrics != nil {
			st = strings.ToLower(endpoints[i].Metrics.Status)
		}
		if st != "outage" {
			chosen = &endpoints[i]
			break
		}
	}
	if chosen == nil {
		chosen = &endpoints[0]
	}

	runInput := map[string]any{
		"query": req.Query,
	}
	if strings.EqualFold(req.Type, "brand") || strings.EqualFold(req.Type, "logo") {
		if strings.Contains(req.Query, ".") && !strings.Contains(req.Query, " ") {
			runInput["domain"] = req.Query
			runInput["url"] = "https://" + strings.TrimPrefix(strings.TrimPrefix(req.Query, "https://"), "http://")
		}
	}

	runRes, err := c.runEndpoint(ctx, chosen.Provider, chosen.Endpoint, runInput)
	if err != nil {
		return nil, fmt.Errorf("monid run (%s %s): %w", chosen.Provider, chosen.Endpoint, err)
	}

	rawOutput := firstNonEmptyJSON(runRes.Output, runRes.Result, runRes.Data)
	mediaURL := extractMediaURL(rawOutput, req.Type)
	if mediaURL == "" {
		return nil, fmt.Errorf("monid endpoint %s %s completed without a downloadable media URL", chosen.Provider, chosen.Endpoint)
	}

	return reg.Add(req.ID, mediaURL, AddOptions{
		Replace:     req.Replace,
		Attribution: fmt.Sprintf("monid:%s%s", chosen.Provider, chosen.Endpoint),
		SourceURL:   mediaURL,
	})
}

func monidDiscoverQueryForType(assetType, userQuery string) string {
	switch strings.ToLower(strings.TrimSpace(assetType)) {
	case "logo", "brand":
		return "company logo brand enrichment " + userQuery
	case "icon":
		return "vector icon search " + userQuery
	case "audio":
		return "sound effects audio generation " + userQuery
	case "image", "":
		return "image search " + userQuery
	default:
		return assetType + " " + userQuery
	}
}

func (c *MonidClient) discover(ctx context.Context, query string) ([]monidDiscoverResult, error) {
	body, _ := json.Marshal(map[string]any{
		"query": query,
		"limit": 5,
	})
	respBytes, err := c.doJSON(ctx, http.MethodPost, "/v1/discover", body)
	if err != nil {
		return nil, err
	}

	var wrapped struct {
		Results   []monidDiscoverResult `json:"results"`
		Endpoints []monidDiscoverResult `json:"endpoints"`
		Data      []monidDiscoverResult `json:"data"`
	}
	if err := json.Unmarshal(respBytes, &wrapped); err == nil {
		if len(wrapped.Results) > 0 {
			return wrapped.Results, nil
		}
		if len(wrapped.Endpoints) > 0 {
			return wrapped.Endpoints, nil
		}
		if len(wrapped.Data) > 0 {
			return wrapped.Data, nil
		}
	}

	var direct []monidDiscoverResult
	if err := json.Unmarshal(respBytes, &direct); err == nil {
		return direct, nil
	}
	return nil, nil
}

func (c *MonidClient) runEndpoint(ctx context.Context, provider, endpoint string, input map[string]any) (*monidRunResponse, error) {
	body, _ := json.Marshal(map[string]any{
		"provider": provider,
		"endpoint": endpoint,
		"input":    input,
	})
	respBytes, err := c.doJSON(ctx, http.MethodPost, "/v1/run", body)
	if err != nil {
		return nil, err
	}
	var runRes monidRunResponse
	if err := json.Unmarshal(respBytes, &runRes); err != nil {
		return nil, fmt.Errorf("decode run response: %w", err)
	}

	runID := runRes.RunID
	if runID == "" {
		runID = runRes.ID
	}

	for isPendingStatus(runRes.Status) && runID != "" {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(1 * time.Second):
		}
		pollBytes, err := c.doJSON(ctx, http.MethodGet, "/v1/runs/"+runID, nil)
		if err != nil {
			return nil, err
		}
		if err := json.Unmarshal(pollBytes, &runRes); err != nil {
			return nil, fmt.Errorf("decode poll response: %w", err)
		}
	}

	if strings.EqualFold(runRes.Status, "FAILED") || strings.EqualFold(runRes.Status, "ERROR") {
		if runRes.Error != "" {
			return nil, errors.New(runRes.Error)
		}
		return nil, fmt.Errorf("run %s failed with status %s", runID, runRes.Status)
	}
	return &runRes, nil
}

func (c *MonidClient) doJSON(ctx context.Context, method, path string, body []byte) ([]byte, error) {
	base := strings.TrimRight(c.BaseURL, "/")
	var bodyReader io.Reader
	if body != nil {
		bodyReader = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, base+path, bodyReader)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.APIKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "Kintax/2.5 (https://github.com/Nirikshak01/kintax)")

	client := c.HTTPClient
	if client == nil {
		client = http.DefaultClient
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("http %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
	}
	return respBytes, nil
}

func isPendingStatus(s string) bool {
	switch strings.ToUpper(strings.TrimSpace(s)) {
	case "QUEUED", "PENDING", "RUNNING", "IN_PROGRESS":
		return true
	default:
		return false
	}
}

func firstNonEmptyJSON(candidates ...json.RawMessage) json.RawMessage {
	for _, c := range candidates {
		trimmed := strings.TrimSpace(string(c))
		if trimmed != "" && trimmed != "null" {
			return c
		}
	}
	return nil
}

func extractMediaURL(raw json.RawMessage, assetType string) string {
	if len(raw) == 0 {
		return ""
	}
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		return ""
	}
	preferredKeys := []string{"imageUrl", "image_url", "logo", "logoUrl", "icon", "audioUrl", "audio_url", "url", "src", "href"}
	if strings.EqualFold(assetType, "audio") {
		preferredKeys = []string{"audioUrl", "audio_url", "soundUrl", "url", "src"}
	} else if strings.EqualFold(assetType, "logo") || strings.EqualFold(assetType, "brand") {
		preferredKeys = []string{"logo", "logoUrl", "logo_url", "icon", "imageUrl", "url"}
	}
	return findURLInValue(v, preferredKeys)
}

func findURLInValue(v any, preferredKeys []string) string {
	switch val := v.(type) {
	case map[string]any:
		for _, k := range preferredKeys {
			if raw, ok := val[k]; ok {
				if s, ok := raw.(string); ok && isHTTPURL(s) {
					return s
				}
			}
		}
		for _, child := range val {
			if found := findURLInValue(child, preferredKeys); found != "" {
				return found
			}
		}
	case []any:
		for _, item := range val {
			if found := findURLInValue(item, preferredKeys); found != "" {
				return found
			}
		}
	case string:
		if isHTTPURL(val) {
			return val
		}
	}
	return ""
}

func isHTTPURL(s string) bool {
	return strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://")
}
