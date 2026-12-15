package cli

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSetupNonInteractiveAgentsMCPBackupAndConfig(t *testing.T) {
	tmp := t.TempDir()
	cfgPath := filepath.Join(tmp, "config.json")
	t.Setenv("KINTAX_CONFIG", cfgPath)
	t.Setenv("KINTAX_CACHE_DIR", filepath.Join(tmp, "cache"))

	home := filepath.Join(tmp, "home")
	for _, d := range []string{
		".claude", ".codex", ".config/opencode", ".cursor", ".gemini/config", ".hermes",
	} {
		if err := os.MkdirAll(filepath.Join(home, d), 0755); err != nil {
			t.Fatal(err)
		}
	}
	// Pre-existing skill + MCP config to verify backups and JSON merge.
	oldSkill := filepath.Join(home, ".claude", "skills", "kintax", "SKILL.md")
	if err := os.MkdirAll(filepath.Dir(oldSkill), 0755); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(oldSkill, []byte("OLD SKILL"), 0644)
	cursorMCP := filepath.Join(home, ".cursor", "mcp.json")
	_ = os.WriteFile(cursorMCP, []byte(`{"mcpServers":{"other":{"command":"other","args":[]}}}`), 0644)
	codexTOML := filepath.Join(home, ".codex", "config.toml")
	_ = os.WriteFile(codexTOML, []byte("model = \"gpt-5\"\n"), 0644)
	hermesYAML := filepath.Join(home, ".hermes", "config.yaml")
	_ = os.WriteFile(hermesYAML, []byte("model: hermes-4\nmcp_servers:\n  existing:\n    command: \"other\"\nterminal:\n  backend: local\n"), 0644)

	var out, errBuf bytes.Buffer
	code := Run([]string{"setup", "--yes", "--no-pull", "--tts", "none", "--whisper", "skip", "--home", home, "--json"}, &out, &errBuf)
	if code != 0 {
		t.Fatalf("setup failed code=%d err=%s out=%s", code, errBuf.String(), out.String())
	}
	var res struct {
		OK     bool `json:"ok"`
		Agents struct {
			Detected []string `json:"detected"`
			Skills   []struct {
				ID         string `json:"id"`
				SkillPath  string `json:"skillPath"`
				BackupPath string `json:"backupPath"`
			} `json:"skills"`
			MCP []struct {
				ID         string `json:"id"`
				MCPPath    string `json:"mcpPath"`
				BackupPath string `json:"backupPath"`
				Installed  bool   `json:"installed"`
			} `json:"mcp"`
			Errors []string `json:"errors"`
		} `json:"agents"`
		Doctor map[string]any `json:"doctor"`
	}
	if err := json.Unmarshal(out.Bytes(), &res); err != nil {
		t.Fatalf("unmarshal setup output: %v\n%s", err, out.String())
	}
	if !res.OK {
		t.Fatalf("expected setup ok=true, got false: %s", out.String())
	}
	if len(res.Agents.Detected) != 6 || len(res.Agents.Skills) != 6 || len(res.Agents.MCP) != 6 {
		t.Fatalf("expected all 6 agents installed, got detected=%v skills=%d mcp=%d errors=%v",
			res.Agents.Detected, len(res.Agents.Skills), len(res.Agents.MCP), res.Agents.Errors)
	}
	if len(res.Agents.Errors) != 0 {
		t.Fatalf("unexpected agent errors: %v", res.Agents.Errors)
	}

	// Claude skill backup preserved
	var claudeBackup string
	for _, s := range res.Agents.Skills {
		if s.ID == "claude" {
			claudeBackup = s.BackupPath
		}
	}
	if claudeBackup == "" {
		t.Fatal("expected claude skill backup path")
	}
	if b, _ := os.ReadFile(claudeBackup); string(b) != "OLD SKILL" {
		t.Fatalf("claude backup content mismatch: %q", string(b))
	}

	// Cursor MCP config merged (existing server kept) and backed up
	var cursorBackup string
	for _, m := range res.Agents.MCP {
		if m.ID == "cursor" {
			cursorBackup = m.BackupPath
		}
	}
	if cursorBackup == "" {
		t.Fatal("expected cursor MCP backup path")
	}
	if b, _ := os.ReadFile(cursorBackup); !strings.Contains(string(b), `"other"`) {
		t.Fatalf("cursor mcp backup missing original content: %s", string(b))
	}
	merged, _ := os.ReadFile(cursorMCP)
	if !strings.Contains(string(merged), `"other"`) || !strings.Contains(string(merged), `"kintax"`) {
		t.Fatalf("cursor mcp merge failed: %s", string(merged))
	}
	// OpenCode uses its own schema
	oc, _ := os.ReadFile(filepath.Join(home, ".config", "opencode", "opencode.json"))
	if !strings.Contains(string(oc), `"mcp"`) || !strings.Contains(string(oc), `"local"`) {
		t.Fatalf("opencode mcp schema wrong: %s", string(oc))
	}
	// Codex TOML preserves existing lines and appends MCP table
	ct, _ := os.ReadFile(codexTOML)
	if !strings.Contains(string(ct), `model = "gpt-5"`) || !strings.Contains(string(ct), `[mcp_servers.kintax]`) {
		t.Fatalf("codex toml merge wrong: %s", string(ct))
	}
	// Hermes skill + MCP installed
	if _, err := os.Stat(filepath.Join(home, ".hermes", "skills", "kintax", "SKILL.md")); err != nil {
		t.Fatalf("hermes skill missing: %v", err)
	}
	hg, _ := os.ReadFile(hermesYAML)
	hgStr := string(hg)
	if !strings.Contains(hgStr, "model: hermes-4") || !strings.Contains(hgStr, "existing:") || !strings.Contains(hgStr, "kintax:") || !strings.Contains(hgStr, "command: \"kintax\"") || !strings.Contains(hgStr, "terminal:") {
		t.Fatalf("hermes config.yaml merge wrong: %s", hgStr)
	}
	if strings.Count(hgStr, "mcp_servers:") != 1 {
		t.Fatalf("hermes config.yaml duplicated mcp_servers: %s", hgStr)
	}

	// Config mode 0600 and values saved
	st, err := os.Stat(cfgPath)
	if err != nil {
		t.Fatal(err)
	}
	if st.Mode().Perm() != 0600 {
		t.Fatalf("expected config mode 0600, got %04o", st.Mode().Perm())
	}
	cfgBytes, _ := os.ReadFile(cfgPath)
	if !strings.Contains(string(cfgBytes), `"tts_provider": "none"`) || !strings.Contains(string(cfgBytes), `"transcribe_provider": "estimated"`) {
		t.Fatalf("unexpected config: %s", string(cfgBytes))
	}

	// Idempotent re-run: MCP unchanged and no errors
	out.Reset()
	errBuf.Reset()
	if code := Run([]string{"setup", "--yes", "--no-pull", "--tts", "none", "--whisper", "skip", "--home", home, "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("setup re-run failed: %d %s", code, errBuf.String())
	}
}
