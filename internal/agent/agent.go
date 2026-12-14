package agent

import (
	_ "embed"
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
		},
		{
			ID:         "antigravity",
			Name:       "Antigravity",
			DetectPath: filepath.Join(homeDir, ".gemini", "config"),
			SkillPath:  filepath.Join(homeDir, ".gemini", "config", "skills", "kintax", "SKILL.md"),
		},
		{
			ID:         "codex",
			Name:       "Codex",
			DetectPath: filepath.Join(homeDir, ".codex"),
			SkillPath:  filepath.Join(homeDir, ".codex", "skills", "kintax", "SKILL.md"),
		},
		{
			ID:         "opencode",
			Name:       "OpenCode",
			DetectPath: filepath.Join(homeDir, ".config", "opencode"),
			SkillPath:  filepath.Join(homeDir, ".config", "opencode", "skills", "kintax", "SKILL.md"),
		},
		{
			ID:         "cursor",
			Name:       "Cursor",
			DetectPath: filepath.Join(homeDir, ".cursor"),
			SkillPath:  filepath.Join(homeDir, ".cursor", "skills", "kintax", "SKILL.md"),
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
		bakPath := fmt.Sprintf("%s.bak.%d", target.SkillPath, time.Now().Unix())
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

func dirExists(path string) bool {
	st, err := os.Stat(path)
	return err == nil && st.IsDir()
}
