package main

import (
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/tts"
)

func captureStdout(t *testing.T, fn func() error) (string, error) {
	t.Helper()
	orig := os.Stdout
	r, w, err := os.Pipe()
	if err != nil {
		t.Fatalf("pipe: %v", err)
	}
	os.Stdout = w
	defer func() { os.Stdout = orig }()

	runErr := fn()
	_ = w.Close()
	var buf bytes.Buffer
	_, _ = io.Copy(&buf, r)
	_ = r.Close()
	return buf.String(), runErr
}

func TestRunSetupMonidKeySkipAndIntegration(t *testing.T) {
	cfgDir := t.TempDir()
	t.Setenv("XDG_CONFIG_HOME", cfgDir)
	t.Setenv("APPDATA", cfgDir)
	t.Setenv("HOME", t.TempDir())
	t.Setenv("MONID_API_KEY", "")
	t.Setenv("ELEVENLABS_API_KEY", "")

	// 1. --skip exits cleanly without writing config.json
	out, err := captureStdout(t, func() error {
		return runSetup([]string{"monid", "--skip", "--json"})
	})
	if err != nil {
		t.Fatalf("setup monid --skip failed: %v", err)
	}
	var skipRes setupMonidResult
	if err := json.Unmarshal([]byte(out), &skipRes); err != nil {
		t.Fatalf("unmarshal skip output: %v\n%s", err, out)
	}
	if !skipRes.Skipped || skipRes.Connected {
		t.Fatalf("unexpected skip result: %+v", skipRes)
	}

	// 2. --key saves to config.json, verifies via doctor, and never echoes secret
	secret := "monid_live_super_secret_test_key"
	out, err = captureStdout(t, func() error {
		return runSetup([]string{"monid", "--key", secret, "--json"})
	})
	if err != nil {
		t.Fatalf("setup monid --key failed: %v", err)
	}
	if strings.Contains(out, secret) {
		t.Fatalf("setup monid output leaked secret!")
	}
	var connRes setupMonidResult
	if err := json.Unmarshal([]byte(out), &connRes); err != nil {
		t.Fatalf("unmarshal connect output: %v\n%s", err, out)
	}
	if !connRes.Connected || !connRes.Monid.Configured || connRes.Monid.Source != "file" {
		t.Fatalf("unexpected connect result: %+v", connRes)
	}
	expectedPath := filepath.Join(cfgDir, "kintax", "config.json")
	if connRes.ConfigPath != expectedPath {
		t.Fatalf("expected configPath %q, got %q", expectedPath, connRes.ConfigPath)
	}

	// 3. assets.ResolveMonidAPIKey() reads from config.json
	if got := assets.ResolveMonidAPIKey(); got != secret {
		t.Fatalf("assets.ResolveMonidAPIKey() = %q, want %q", got, secret)
	}

	// 4. tts.ResolveElevenLabsAPIKey() reads from config.json and respects env override
	if _, err := config.SetElevenLabsAPIKey("el_cfg_secret"); err != nil {
		t.Fatalf("SetElevenLabsAPIKey: %v", err)
	}
	if got := tts.ResolveElevenLabsAPIKey(); got != "el_cfg_secret" {
		t.Fatalf("tts.ResolveElevenLabsAPIKey() = %q, want el_cfg_secret", got)
	}
	t.Setenv("ELEVENLABS_API_KEY", "el_env_secret")
	if got := tts.ResolveElevenLabsAPIKey(); got != "el_env_secret" {
		t.Fatalf("expected env override el_env_secret, got %q", got)
	}
}
