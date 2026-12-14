package cli

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestM5EditingConfigAgentAndDoctor(t *testing.T) {
	tmpDir := t.TempDir()
	cfgPath := filepath.Join(tmpDir, "config.json")
	t.Setenv("KINTAX_CONFIG", cfgPath)
	t.Setenv("KINTAX_CACHE_DIR", filepath.Join(tmpDir, "cache"))

	var out, errBuf bytes.Buffer
	videoFile := filepath.Join(tmpDir, "demo.oui")

	// init / new
	if code := Run([]string{"new", videoFile, "--template", "launch", "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("new failed: code=%d err=%s", code, errBuf.String())
	}

	// patch
	out.Reset()
	errBuf.Reset()
	if code := Run([]string{"patch", videoFile, "--set", `title = KineticText("Patched Title", "center", "xl", "spring-pop")`, "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("patch failed: code=%d err=%s", code, errBuf.String())
	}
	b, _ := os.ReadFile(videoFile)
	if !strings.Contains(string(b), "Patched Title") {
		t.Fatalf("expected Patched Title in %s", string(b))
	}

	// hook
	out.Reset()
	if code := Run([]string{"hook", videoFile, "--scene", "proof", "--sfx", "ding@0.5", "--bgm", "minimal-arp@0.15", "--transition", "wipe-left", "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("hook failed: code=%d err=%s", code, errBuf.String())
	}
	b, _ = os.ReadFile(videoFile)
	if !strings.Contains(string(b), "minimal-arp") || !strings.Contains(string(b), "ding") || !strings.Contains(string(b), "wipe-left") {
		t.Fatalf("hook missing updates:\n%s", string(b))
	}

	// cut (reorder + trim + remove)
	out.Reset()
	if code := Run([]string{"cut", videoFile, "--reorder", "proof,intro", "--trim", "proof=2.5", "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("cut failed: code=%d err=%s", code, errBuf.String())
	}
	b, _ = os.ReadFile(videoFile)
	if !strings.Contains(string(b), "[proof, intro]") || !strings.Contains(string(b), "2.5") {
		t.Fatalf("cut missing updates:\n%s", string(b))
	}

	// config set & show (mode 0600, never print key)
	out.Reset()
	if code := Run([]string{"config", "set", "llm_api_key", "sk-super-secret-value-1234", "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("config set failed: %d", code)
	}
	if strings.Contains(out.String(), "sk-super-secret-value-1234") {
		t.Fatal("config set leaked raw API key in output")
	}
	st, err := os.Stat(cfgPath)
	if err != nil {
		t.Fatal(err)
	}
	if st.Mode().Perm() != 0600 {
		t.Fatalf("expected config mode 0600, got %04o", st.Mode().Perm())
	}
	out.Reset()
	if code := Run([]string{"config", "show"}, &out, &errBuf); code != 0 {
		t.Fatalf("config show failed: %d", code)
	}
	if strings.Contains(out.String(), "sk-super-secret-value-1234") {
		t.Fatal("config show leaked raw API key")
	}

	// agent detection + install with backup
	fakeHome := filepath.Join(tmpDir, "home")
	claudeSkill := filepath.Join(fakeHome, ".claude", "skills", "kintax", "SKILL.md")
	_ = os.MkdirAll(filepath.Dir(claudeSkill), 0755)
	_ = os.WriteFile(claudeSkill, []byte("OLD SKILL"), 0644)

	out.Reset()
	if code := Run([]string{"agent", "--install", "--yes", "--target", "claude", "--home", fakeHome, "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("agent install failed: %d err=%s", code, errBuf.String())
	}
	var agRes struct {
		OK        bool `json:"ok"`
		Installed []struct {
			BackupPath string `json:"backupPath"`
			SkillPath  string `json:"skillPath"`
		} `json:"installed"`
	}
	if err := json.Unmarshal(out.Bytes(), &agRes); err != nil {
		t.Fatal(err)
	}
	if !agRes.OK || len(agRes.Installed) != 1 || agRes.Installed[0].BackupPath == "" {
		t.Fatalf("expected backup on agent install, got %+v", agRes)
	}
	bakData, _ := os.ReadFile(agRes.Installed[0].BackupPath)
	if string(bakData) != "OLD SKILL" {
		t.Fatalf("backup mismatch: %q", string(bakData))
	}

	// doctor
	out.Reset()
	if code := Run([]string{"doctor", "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("doctor failed: code=%d out=%s", code, out.String())
	}

	// gen and -e -f against mock OpenAI-compatible server
	llmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Messages []struct {
				Content string `json:"content"`
			} `json:"messages"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		reply := "```openui\nroot = Video([intro])\nintro = Scene([t], 2)\nt = KineticText(\"AI Generated\")\n```"
		if len(req.Messages) > 1 && strings.Contains(req.Messages[1].Content, "Edit request:") {
			reply = `t = KineticText("AI Edited")`
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": reply}}},
		})
	}))
	defer llmSrv.Close()

	t.Setenv("KINTAX_LLM_PROVIDER", "custom")
	t.Setenv("KINTAX_LLM_BASE_URL", llmSrv.URL)
	t.Setenv("KINTAX_LLM_MODEL", "test-model")
	t.Setenv("KINTAX_LLM_API_KEY", "test-key")

	genFile := filepath.Join(tmpDir, "gen.oui")
	out.Reset()
	if code := Run([]string{"gen", "make a video", "-o", genFile, "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("gen failed: code=%d out=%s err=%s", code, out.String(), errBuf.String())
	}
	out.Reset()
	if code := Run([]string{"-e", "change title", "-f", genFile, "--json"}, &out, &errBuf); code != 0 {
		t.Fatalf("-e edit failed: code=%d out=%s err=%s", code, out.String(), errBuf.String())
	}
	gb, _ := os.ReadFile(genFile)
	if !strings.Contains(string(gb), "AI Edited") {
		t.Fatalf("expected AI Edited in %s", string(gb))
	}
}
