package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	embedassets "github.com/Nirikshak01/kintax/internal/embed"
	"github.com/Nirikshak01/kintax/internal/render"
)

type agentTarget struct {
	Name       string
	ConfigPath string
	DetectDir  string
	Format     string // "json_mcpServers", "json_opencode", "toml_codex", "yaml_hermes"
}

func runSetup(args []string) error {
	fs := flag.NewFlagSet("setup", flag.ContinueOnError)
	autoYes := fs.Bool("yes", false, "accept all prompts without interaction")
	fs.BoolVar(autoYes, "y", false, "accept all prompts without interaction")
	if err := fs.Parse(args); err != nil {
		return err
	}

	home, err := os.UserHomeDir()
	if err != nil {
		return fmt.Errorf("resolve home directory: %w", err)
	}

	fmt.Println("=== Kintax v" + version + " Setup ===")
	fmt.Println("")

	// 1. Environment checks
	fmt.Println("1. Checking runtime environment:")
	if p, err := exec.LookPath("ffmpeg"); err == nil {
		fmt.Printf("   [OK] ffmpeg: %s\n", p)
	} else {
		fmt.Println("   [MISSING] ffmpeg (install via brew install ffmpeg / apt install ffmpeg)")
	}
	if b, err := render.FindBrowser(); err == nil {
		fmt.Printf("   [OK] browser: %s\n", b)
	} else {
		fmt.Println("   [MISSING] Chromium/Chrome/Brave (install chromium or set KINTAX_CHROME_PATH)")
	}
	if mgr, err := assets.NewManager("", nil); err == nil {
		if stats, err := mgr.CacheStatus(); err == nil {
			fmt.Printf("   [OK] cache: %s (%d files, %.2f MB)\n", stats.CacheDir, stats.FileCount, stats.TotalMB)
		}
	}

	// 2. Install ~/.kintax/SKILL.md
	kintaxDir := filepath.Join(home, ".kintax")
	skillPath := filepath.Join(kintaxDir, "SKILL.md")
	if err := os.MkdirAll(kintaxDir, 0o755); err == nil {
		if err := os.WriteFile(skillPath, embedassets.SkillMarkdown, 0o644); err == nil {
			fmt.Printf("\n2. Installed Motion Director skill -> %s\n", skillPath)
		}
	}

	// 3. Auto-detect AI agents and offer 1-click MCP registration
	targets := []agentTarget{
		{
			Name:       "Antigravity (AGY)",
			DetectDir:  filepath.Join(home, ".gemini", "antigravity"),
			ConfigPath: filepath.Join(home, ".gemini", "antigravity", "mcp_config.json"),
			Format:     "json_mcpServers",
		},
		{
			Name:       "Claude Code",
			DetectDir:  filepath.Join(home, ".claude"),
			ConfigPath: filepath.Join(home, ".claude.json"),
			Format:     "json_mcpServers",
		},
		{
			Name:       "Codex",
			DetectDir:  filepath.Join(home, ".codex"),
			ConfigPath: filepath.Join(home, ".codex", "config.toml"),
			Format:     "toml_codex",
		},
		{
			Name:       "OpenCode",
			DetectDir:  filepath.Join(home, ".config", "opencode"),
			ConfigPath: filepath.Join(home, ".config", "opencode", "opencode.json"),
			Format:     "json_opencode",
		},
		{
			Name:       "Hermes",
			DetectDir:  filepath.Join(home, ".hermes"),
			ConfigPath: filepath.Join(home, ".hermes", "config.yaml"),
			Format:     "yaml_hermes",
		},
	}

	fmt.Println("\n3. Detecting AI agents for MCP registration:")
	var detected []agentTarget
	for _, t := range targets {
		if info, err := os.Stat(t.DetectDir); err == nil && info.IsDir() {
			detected = append(detected, t)
			fmt.Printf("   • Found %s (%s)\n", t.Name, t.ConfigPath)
		}
	}

	if len(detected) == 0 {
		fmt.Println("   No existing agent config directories detected.")
	} else {
		confirm := *autoYes
		if !confirm && isInteractiveStdin() {
			fmt.Print("\nRegister `kintax mcp` into detected agent config(s)? [Y/n]: ")
			reader := bufio.NewReader(os.Stdin)
			line, _ := reader.ReadString('\n')
			ans := strings.ToLower(strings.TrimSpace(line))
			confirm = ans == "" || ans == "y" || ans == "yes"
		}
		if confirm {
			for _, t := range detected {
				if err := registerAgentMCP(t); err != nil {
					fmt.Printf("   [WARN] %s: %v\n", t.Name, err)
				} else {
					fmt.Printf("   [OK] Registered kintax MCP in %s\n", t.ConfigPath)
				}
			}
		}
	}

	fmt.Println("\n4. Next steps:")
	fmt.Println("   • Validate & render: kintax render examples/editorial-cutout.oui -o out.mp4")
	fmt.Println("   • Start MCP server:  kintax mcp")
	return nil
}

func registerAgentMCP(t agentTarget) error {
	if err := os.MkdirAll(filepath.Dir(t.ConfigPath), 0o755); err != nil {
		return err
	}

	switch t.Format {
	case "json_mcpServers":
		root := map[string]any{}
		if b, err := os.ReadFile(t.ConfigPath); err == nil && len(strings.TrimSpace(string(b))) > 0 {
			if err := json.Unmarshal(b, &root); err != nil {
				return fmt.Errorf("parse existing JSON: %w", err)
			}
		}
		servers, ok := root["mcpServers"].(map[string]any)
		if !ok || servers == nil {
			servers = map[string]any{}
		}
		servers["kintax"] = map[string]any{
			"command": "kintax",
			"args":    []string{"mcp"},
		}
		root["mcpServers"] = servers
		out, err := json.MarshalIndent(root, "", "  ")
		if err != nil {
			return err
		}
		return os.WriteFile(t.ConfigPath, append(out, '\n'), 0o644)

	case "json_opencode":
		root := map[string]any{}
		if b, err := os.ReadFile(t.ConfigPath); err == nil && len(strings.TrimSpace(string(b))) > 0 {
			if err := json.Unmarshal(b, &root); err != nil {
				return fmt.Errorf("parse existing JSON: %w", err)
			}
		}
		mcpMap, ok := root["mcp"].(map[string]any)
		if !ok || mcpMap == nil {
			mcpMap = map[string]any{}
		}
		mcpMap["kintax"] = map[string]any{
			"type":    "local",
			"command": []string{"kintax", "mcp"},
			"enabled": true,
		}
		root["mcp"] = mcpMap
		out, err := json.MarshalIndent(root, "", "  ")
		if err != nil {
			return err
		}
		return os.WriteFile(t.ConfigPath, append(out, '\n'), 0o644)

	case "toml_codex":
		existing := ""
		if b, err := os.ReadFile(t.ConfigPath); err == nil {
			existing = string(b)
		}
		if strings.Contains(existing, "[mcp_servers.kintax]") {
			return nil
		}
		block := "\n[mcp_servers.kintax]\ncommand = \"kintax\"\nargs = [\"mcp\"]\n"
		return os.WriteFile(t.ConfigPath, []byte(existing+block), 0o644)

	case "yaml_hermes":
		existing := ""
		if b, err := os.ReadFile(t.ConfigPath); err == nil {
			existing = string(b)
		}
		if strings.Contains(existing, "kintax:") {
			return nil
		}
		block := "\nmcp_servers:\n  kintax:\n    command: kintax\n    args:\n      - mcp\n"
		if strings.Contains(existing, "mcp_servers:") {
			block = "\n  kintax:\n    command: kintax\n    args:\n      - mcp\n"
		}
		return os.WriteFile(t.ConfigPath, []byte(existing+block), 0o644)
	}

	return fmt.Errorf("unsupported config format %q", t.Format)
}

func isInteractiveStdin() bool {
	info, err := os.Stdin.Stat()
	if err != nil {
		return false
	}
	return (info.Mode() & os.ModeCharDevice) != 0
}
