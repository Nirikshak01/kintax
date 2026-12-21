package mcp

import (
	"bytes"
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestMCPStdioInitializeToolsSchemaAndAssets(t *testing.T) {
	srv, err := NewServer()
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	defer srv.Close()

	input := strings.Join([]string{
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05"}}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`,
		`{"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"kintax://skill"}}`,
		`{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"kintax_schema","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"kintax_assets","arguments":{"kind":"sfx","query":"whoosh","limit":3}}}`,
	}, "\n") + "\n"

	var out bytes.Buffer
	if err := srv.ServeStdio(strings.NewReader(input), &out); err != nil {
		t.Fatalf("ServeStdio: %v", err)
	}

	lines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(lines) != 5 {
		t.Fatalf("expected 5 JSON-RPC responses (notification skipped), got %d:\n%s", len(lines), out.String())
	}

	// Verify tools/list has all 16 tools
	var toolsResp struct {
		Result struct {
			Tools []struct {
				Name string `json:"name"`
			} `json:"tools"`
		} `json:"result"`
	}
	if err := json.Unmarshal([]byte(lines[1]), &toolsResp); err != nil {
		t.Fatalf("unmarshal tools/list: %v", err)
	}
	if len(toolsResp.Result.Tools) != 16 {
		t.Fatalf("expected 16 MCP tools, got %d", len(toolsResp.Result.Tools))
	}
	toolSet := make(map[string]bool, len(toolsResp.Result.Tools))
	for _, tl := range toolsResp.Result.Tools {
		toolSet[tl.Name] = true
	}
	for _, required := range []string{
		"kintax_clip",
		"kintax_still_at",
		"kintax_inspect_layout",
		"kintax_lint_layout",
		"kintax_doctor",
		"kintax_audio_meter",
		"kintax_tts",
	} {
		if !toolSet[required] {
			t.Fatalf("expected MCP tool %q to be registered", required)
		}
	}

	// Verify kintax://skill contains Kintax v3.4 content
	var resRead struct {
		Result struct {
			Contents []struct {
				Text string `json:"text"`
			} `json:"contents"`
		} `json:"result"`
	}
	if err := json.Unmarshal([]byte(lines[2]), &resRead); err != nil {
		t.Fatalf("unmarshal resources/read: %v", err)
	}
	if len(resRead.Result.Contents) == 0 || !strings.Contains(resRead.Result.Contents[0].Text, "OpenUI Lang") {
		t.Fatalf("expected updated SKILL.md content in resources/read")
	}

	// Verify kintax_schema output serves embedded system-prompt.txt
	if !strings.Contains(lines[3], "Kintax Motion Director") {
		t.Fatalf("expected embedded system-prompt.txt in kintax_schema output")
	}

	// Verify kintax_assets output
	if !strings.Contains(lines[4], "whoosh_") {
		t.Fatalf("expected whoosh SFX results in kintax_assets output: %s", lines[4])
	}
}

func TestMCPAssetsAddAndList(t *testing.T) {
	srv, err := NewServer()
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	defer srv.Close()

	dir := t.TempDir()
	srcFile := dir + "/sample.txt"
	if err := os.WriteFile(srcFile, []byte("hello-asset"), 0o644); err != nil {
		t.Fatalf("write sample: %v", err)
	}

	addReq, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      1,
		"method":  "tools/call",
		"params": map[string]any{
			"name": "kintax_assets_add",
			"arguments": map[string]any{
				"source":   srcFile,
				"id":       "sample-doc",
				"assetDir": dir,
			},
		},
	})
	listReq, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      2,
		"method":  "tools/call",
		"params": map[string]any{
			"name": "kintax_assets_list",
			"arguments": map[string]any{
				"assetDir": dir,
			},
		},
	})

	input := string(addReq) + "\n" + string(listReq) + "\n"
	var out bytes.Buffer
	if err := srv.ServeStdio(strings.NewReader(input), &out); err != nil {
		t.Fatalf("ServeStdio: %v", err)
	}
	if !strings.Contains(out.String(), "sample-doc") || !strings.Contains(out.String(), ".kintax/assets/sample-doc.txt") {
		t.Fatalf("unexpected MCP assets add/list output: %s", out.String())
	}
}

func TestMCPDoctorAndSchemaVersionCheck(t *testing.T) {
	srv, err := NewServer()
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	defer srv.Close()

	secret := "monid_secret_not_printed"
	t.Setenv("MONID_API_KEY", secret)

	docReq, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      1,
		"method":  "tools/call",
		"params":  map[string]any{"name": "kintax_doctor", "arguments": map[string]any{}},
	})
	schemaJSONReq, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      2,
		"method":  "tools/call",
		"params":  map[string]any{"name": "kintax_schema", "arguments": map[string]any{"format": "json"}},
	})
	staleReq, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      3,
		"method":  "tools/call",
		"params":  map[string]any{"name": "kintax_schema", "arguments": map[string]any{"kintax_version": "99.0.0"}},
	})

	input := string(docReq) + "\n" + string(schemaJSONReq) + "\n" + string(staleReq) + "\n"
	var out bytes.Buffer
	if err := srv.ServeStdio(strings.NewReader(input), &out); err != nil {
		t.Fatalf("ServeStdio: %v", err)
	}
	lines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(lines) != 3 {
		t.Fatalf("expected 3 responses, got %d:\n%s", len(lines), out.String())
	}
	if strings.Contains(lines[0], secret) || !strings.Contains(lines[0], "ffmpeg") {
		t.Fatalf("unexpected kintax_doctor output: %s", lines[0])
	}
	var schemaResp struct {
		Result toolCallResult `json:"result"`
	}
	if err := json.Unmarshal([]byte(lines[1]), &schemaResp); err != nil {
		t.Fatalf("unmarshal schema json response: %v", err)
	}
	if len(schemaResp.Result.Content) == 0 || !strings.Contains(schemaResp.Result.Content[0].Text, `"componentCount": 73`) {
		t.Fatalf("expected 73-component JSON catalog in kintax_schema: %s", lines[1])
	}
	if !strings.Contains(lines[2], `"isError":true`) || !strings.Contains(lines[2], "upgrade") {
		t.Fatalf("expected stale kintax_version error: %s", lines[2])
	}
}

func TestMCPAudioMeterTool(t *testing.T) {
	srv, err := NewServer()
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	defer srv.Close()

	req, _ := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      1,
		"method":  "tools/call",
		"params": map[string]any{
			"name":      "kintax_audio_meter",
			"arguments": map[string]any{"file": "/nonexistent/file.mp4"},
		},
	})
	var out bytes.Buffer
	if err := srv.ServeStdio(strings.NewReader(string(req)+"\n"), &out); err != nil {
		t.Fatalf("ServeStdio: %v", err)
	}
	if !strings.Contains(out.String(), `"isError":true`) {
		t.Fatalf("expected error response for nonexistent media file: %s", out.String())
	}
}
