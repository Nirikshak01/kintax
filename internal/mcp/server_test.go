package mcp

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMCPStdioServer(t *testing.T) {
	tmpFile := filepath.Join(t.TempDir(), "test.oui")
	if err := os.WriteFile(tmpFile, []byte("root = Video([s])\ns = Scene([t], 2)\nt = KineticText(\"Hi\")\n"), 0644); err != nil {
		t.Fatal(err)
	}

	input := strings.Join([]string{
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"kintax_validate","arguments":{"code":"root = Video([s])\ns = Scene([t], 2)\nt = KineticText(\"Hi\")"}}}`,
		`{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"kintax_search_assets","arguments":{"query":"whoosh","type":"sfx","limit":5}}}`,
		`{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"kintax_schema","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"kintax_hook","arguments":{"file":"` + tmpFile + `","sfx":"dsp_bubble_pop","sfx_at":0.2}}}`,
	}, "\n") + "\n"

	var out bytes.Buffer
	if err := ServeStdio(strings.NewReader(input), &out, "0.0.2"); err != nil {
		t.Fatalf("ServeStdio: %v", err)
	}

	lines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(lines) != 6 {
		t.Fatalf("expected 6 responses, got %d:\n%s", len(lines), out.String())
	}
	for _, want := range []string{"kintax_search_assets", "kintax_pull_assets", "kintax_probe_media", "kintax_schema", "kintax_cut", "kintax_hook"} {
		if !strings.Contains(lines[1], want) {
			t.Fatalf("tools/list missing %q", want)
		}
	}
	for i := 2; i < 6; i++ {
		var resp rpcResponse
		if err := json.Unmarshal([]byte(lines[i]), &resp); err != nil {
			t.Fatal(err)
		}
		if resp.Error != nil || !strings.Contains(lines[i], `"isError":false`) {
			t.Fatalf("tool call %d failed: %s", i, lines[i])
		}
	}
}
