package agent

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

//go:embed SKILL.md
var SkillMarkdown string

// AgentTarget describes a supported AI coding agent and its skill installation path.
type AgentTarget struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Detected   bool   `json:"detected"`
	DetectPath string `json:"detectPath"`
	SkillPath  string `json:"skillPath"`
	MCPPath    string `json:"mcpPath"`
	MCPFormat  string `json:"mcpFormat"`
}

// DetectAgents checks standard config directories and binaries for supported coding agents.
func DetectAgents(homeDir string) []AgentTarget {
	if homeDir == "" {
		homeDir, _ = os.UserHomeDir()
	}

	targets := []AgentTarget{
		{
			ID:         "claude",
			Name:       "Claude Code",
			DetectPath: filepath.Join(homeDir, ".claude"),
			SkillPath:  filepath.Join(homeDir, ".claude", "skills", "kintax", "SKILL.md"),
			MCPPath:    filepath.Join(homeDir, ".claude.json"),
			MCPFormat:  "mcpServers-json",
		},
		{
			ID:         "antigravity",
			Name:       "Antigravity",
			DetectPath: filepath.Join(homeDir, ".gemini", "config"),
			SkillPath:  filepath.Join(homeDir, ".gemini", "config", "skills", "kintax", "SKILL.md"),
			MCPPath:    filepath.Join(homeDir, ".gemini", "config", "mcp_config.json"),
			MCPFormat:  "mcpServers-json",
		},
		{
			ID:         "codex",
			Name:       "Codex",
			DetectPath: filepath.Join(homeDir, ".codex"),
			SkillPath:  filepath.Join(homeDir, ".codex", "skills", "kintax", "SKILL.md"),
			MCPPath:    filepath.Join(homeDir, ".codex", "config.toml"),
			MCPFormat:  "codex-toml",
		},
		{
			ID:         "opencode",
			Name:       "OpenCode",
			DetectPath: filepath.Join(homeDir, ".config", "opencode"),
			SkillPath:  filepath.Join(homeDir, ".config", "opencode", "skills", "kintax", "SKILL.md"),
			MCPPath:    filepath.Join(homeDir, ".config", "opencode", "opencode.json"),
			MCPFormat:  "opencode-json",
		},
		{
			ID:         "cursor",
			Name:       "Cursor",
			DetectPath: filepath.Join(homeDir, ".cursor"),
			SkillPath:  filepath.Join(homeDir, ".cursor", "skills", "kintax", "SKILL.md"),
			MCPPath:    filepath.Join(homeDir, ".cursor", "mcp.json"),
			MCPFormat:  "mcpServers-json",
		},
		{
			ID:         "hermes",
			Name:       "Hermes Agent",
			DetectPath: filepath.Join(homeDir, ".hermes"),
			SkillPath:  filepath.Join(homeDir, ".hermes", "skills", "kintax", "SKILL.md"),
			MCPPath:    filepath.Join(homeDir, ".hermes", "config.yaml"),
			MCPFormat:  "hermes-yaml",
		},
	}

	for i := range targets {
		t := &targets[i]
		if dirExists(t.DetectPath) {
			t.Detected = true
			continue
		}
		if t.ID == "antigravity" && dirExists(filepath.Join(homeDir, ".gemini", "antigravity-cli")) {
			t.Detected = true
			continue
		}
		if _, err := exec.LookPath(t.ID); err == nil {
			t.Detected = true
		}
	}
	return targets
}

// InstallResult records the outcome of installing SKILL.md for one agent target.
type InstallResult struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	SkillPath  string `json:"skillPath"`
	BackupPath string `json:"backupPath,omitempty"`
}

// InstallSkill writes the embedded SKILL.md to target.SkillPath, backing up any existing file first.
func InstallSkill(target AgentTarget) (*InstallResult, error) {
	if err := os.MkdirAll(filepath.Dir(target.SkillPath), 0755); err != nil {
		return nil, err
	}
	res := &InstallResult{
		ID:        target.ID,
		Name:      target.Name,
		SkillPath: target.SkillPath,
	}

	if existing, err := os.ReadFile(target.SkillPath); err == nil {
		bakPath := fmt.Sprintf("%s.bak.%d", target.SkillPath, time.Now().UnixNano())
		if err := os.WriteFile(bakPath, existing, 0644); err != nil {
			return nil, fmt.Errorf("backup existing skill: %w", err)
		}
		res.BackupPath = bakPath
	}

	if err := os.WriteFile(target.SkillPath, []byte(SkillMarkdown), 0644); err != nil {
		return nil, err
	}
	return res, nil
}

// FindTarget looks up an agent target by id (case-insensitive).
func FindTarget(targets []AgentTarget, id string) (AgentTarget, bool) {
	id = strings.ToLower(strings.TrimSpace(id))
	for _, t := range targets {
		if t.ID == id {
			return t, true
		}
	}
	return AgentTarget{}, false
}

// MCPInstallResult records the outcome of installing the kintax MCP server entry for one agent.
type MCPInstallResult struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	MCPPath    string `json:"mcpPath"`
	Format     string `json:"format"`
	BackupPath string `json:"backupPath,omitempty"`
	Installed  bool   `json:"installed"`
	Unchanged  bool   `json:"unchanged,omitempty"`
}

// InstallMCP registers `kintax mcp` in the target agent's MCP config, merging with
// existing settings and creating a timestamped backup before writing.
func InstallMCP(target AgentTarget, command string) (*MCPInstallResult, error) {
	if target.MCPPath == "" {
		return nil, fmt.Errorf("agent %s has no known MCP config path", target.ID)
	}
	if command == "" {
		command = "kintax"
	}
	res := &MCPInstallResult{
		ID:      target.ID,
		Name:    target.Name,
		MCPPath: target.MCPPath,
		Format:  target.MCPFormat,
	}
	if err := os.MkdirAll(filepath.Dir(target.MCPPath), 0755); err != nil {
		return nil, err
	}

	existing, readErr := os.ReadFile(target.MCPPath)
	existed := readErr == nil
	if existed {
		bakPath := fmt.Sprintf("%s.bak.%d", target.MCPPath, time.Now().UnixNano())
		if err := os.WriteFile(bakPath, existing, 0600); err != nil {
			return nil, fmt.Errorf("backup existing MCP config: %w", err)
		}
		res.BackupPath = bakPath
	}

	updated, changed, err := mergeMCPConfig(target.MCPFormat, existing, command)
	if err != nil {
		return nil, err
	}
	if !changed {
		res.Unchanged = true
		return res, nil
	}
	if err := os.WriteFile(target.MCPPath, updated, 0644); err != nil {
		return nil, err
	}
	res.Installed = true
	return res, nil
}

func mergeMCPConfig(format string, existing []byte, command string) ([]byte, bool, error) {
	switch format {
	case "codex-toml":
		text := string(existing)
		if strings.Contains(text, "[mcp_servers.kintax]") {
			return existing, false, nil
		}
		if strings.TrimSpace(text) != "" && !strings.HasSuffix(text, "\n") {
			text += "\n"
		}
		text += fmt.Sprintf("\n[mcp_servers.kintax]\ncommand = %q\nargs = [\"mcp\"]\n", command)
		return []byte(text), true, nil
	case "hermes-yaml":
		text := string(existing)
		lines := strings.Split(text, "\n")
		mcpIdx := -1
		for i, line := range lines {
			if strings.HasPrefix(line, "mcp_servers:") {
				mcpIdx = i
				break
			}
		}
		if mcpIdx >= 0 {
			// Scan the block until the next top-level key; leave unchanged if
			// kintax is already registered as a child of mcp_servers.
			for i := mcpIdx + 1; i < len(lines); i++ {
				line := lines[i]
				trimmed := strings.TrimSpace(line)
				if trimmed != "" && !strings.HasPrefix(trimmed, "#") && !strings.HasPrefix(line, " ") && !strings.HasPrefix(line, "\t") {
					break
				}
				indent := len(line) - len(strings.TrimLeft(line, " \t"))
				if indent > 0 && strings.HasPrefix(trimmed, "kintax:") {
					return existing, false, nil
				}
			}
			block := []string{
				"  kintax:",
				fmt.Sprintf("    command: %q", command),
				"    args:",
				"      - \"mcp\"",
			}
			outLines := make([]string, 0, len(lines)+len(block))
			outLines = append(outLines, lines[:mcpIdx+1]...)
			outLines = append(outLines, block...)
			outLines = append(outLines, lines[mcpIdx+1:]...)
			return []byte(strings.Join(outLines, "\n")), true, nil
		}
		if strings.TrimSpace(text) != "" && !strings.HasSuffix(text, "\n") {
			text += "\n"
		}
		if strings.TrimSpace(text) != "" {
			text += "\n"
		}
		text += fmt.Sprintf("mcp_servers:\n  kintax:\n    command: %q\n    args:\n      - \"mcp\"\n", command)
		return []byte(text), true, nil
	case "opencode-json", "mcpServers-json":
		root := map[string]any{}
		if len(strings.TrimSpace(string(existing))) > 0 {
			if err := json.Unmarshal(existing, &root); err != nil {
				return nil, false, fmt.Errorf("existing config is not valid JSON (left untouched): %w", err)
			}
		}
		key := "mcpServers"
		entry := map[string]any{"command": command, "args": []string{"mcp"}}
		if format == "opencode-json" {
			key = "mcp"
			entry = map[string]any{"type": "local", "command": []string{command, "mcp"}, "enabled": true}
		}
		servers, _ := root[key].(map[string]any)
		if servers == nil {
			servers = map[string]any{}
		}
		if cur, ok := servers["kintax"]; ok {
			curJSON, _ := json.Marshal(cur)
			newJSON, _ := json.Marshal(entry)
			if string(curJSON) == string(newJSON) {
				return existing, false, nil
			}
		}
		servers["kintax"] = entry
		root[key] = servers
		out, err := json.MarshalIndent(root, "", "  ")
		if err != nil {
			return nil, false, err
		}
		out = append(out, '\n')
		return out, true, nil
	default:
		return nil, false, fmt.Errorf("unsupported MCP config format %q", format)
	}
}

func dirExists(path string) bool {
	st, err := os.Stat(path)
	return err == nil && st.IsDir()
}
