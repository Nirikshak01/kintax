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

	// Verify tools/list has all 6 tools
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
	if len(toolsResp.Result.Tools) != 9 {
		t.Fatalf("expected 9 MCP tools, got %d", len(toolsResp.Result.Tools))
	}

	// Verify kintax://skill contains Kintax v2.5.1 content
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
