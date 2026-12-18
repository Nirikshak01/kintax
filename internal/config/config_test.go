package config

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestConfigPathForAllPlatforms(t *testing.T) {
	fakeHome := func() (string, error) { return "/home/tester", nil }

	// Linux with XDG_CONFIG_HOME
	p, err := configPathFor("linux", func(k string) string {
		if k == "XDG_CONFIG_HOME" {
			return "/tmp/xdg-cfg"
		}
		return ""
	}, fakeHome)
	if err != nil {
		t.Fatalf("linux xdg failed: %v", err)
	}
	if p != filepath.Join("/tmp/xdg-cfg", "kintax", "config.json") {
		t.Fatalf("unexpected linux xdg path: %q", p)
	}

	// macOS fallback without XDG_CONFIG_HOME
	p, err = configPathFor("darwin", func(string) string { return "" }, fakeHome)
	if err != nil {
		t.Fatalf("darwin fallback failed: %v", err)
	}
	if p != filepath.Join("/home/tester", ".config", "kintax", "config.json") {
		t.Fatalf("unexpected darwin path: %q", p)
	}

	// Windows with APPDATA
	p, err = configPathFor("windows", func(k string) string {
		if k == "APPDATA" {
			return `C:\Users\tester\AppData\Roaming`
		}
		return ""
	}, fakeHome)
	if err != nil {
		t.Fatalf("windows APPDATA failed: %v", err)
	}
	normWin := strings.ReplaceAll(p, "/", `\`)
	if normWin != `C:\Users\tester\AppData\Roaming\kintax\config.json` {
		t.Fatalf("unexpected windows APPDATA path: %q", p)
	}

	// Windows fallback without APPDATA
	p, err = configPathFor("windows", func(string) string { return "" }, func() (string, error) {
		return `C:\Users\tester`, nil
	})
	if err != nil {
		t.Fatalf("windows fallback failed: %v", err)
	}
	normFallback := strings.ReplaceAll(p, "/", `\`)
	if normFallback != `C:\Users\tester\AppData\Roaming\kintax\config.json` {
		t.Fatalf("unexpected windows fallback path: %q", p)
	}

	// Error propagation when home fails and env unset
	if _, err := configPathFor("linux", func(string) string { return "" }, func() (string, error) {
		return "", errors.New("no home")
	}); err == nil {
		t.Fatal("expected error when home lookup fails")
	}
}

func TestLoadSavePermissionsAndEnvOverrides(t *testing.T) {
	xdgDir := t.TempDir()
	t.Setenv("XDG_CONFIG_HOME", xdgDir)
	t.Setenv("APPDATA", xdgDir)
	t.Setenv("MONID_API_KEY", "")
	t.Setenv("ELEVENLABS_API_KEY", "")

	// Missing file loads cleanly as empty
	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load missing: %v", err)
	}
	if cfg.MonidAPIKey != "" || cfg.ElevenLabsAPIKey != "" {
		t.Fatalf("expected empty config, got %+v", cfg)
	}

	// Save Monid key and verify permissions
	savedPath, err := SetMonidAPIKey("monid_cfg_key_123")
	if err != nil {
		t.Fatalf("SetMonidAPIKey: %v", err)
	}
	if runtime.GOOS != "windows" {
		info, err := os.Stat(savedPath)
		if err != nil {
			t.Fatalf("stat config: %v", err)
		}
		if mode := info.Mode().Perm(); mode != 0o600 {
			t.Fatalf("expected 0600 permissions on config.json, got %#o", mode)
		}
	}

	// Save ElevenLabs key while preserving Monid key
	if _, err := SetElevenLabsAPIKey("el_cfg_key_456"); err != nil {
		t.Fatalf("SetElevenLabsAPIKey: %v", err)
	}

	loaded, err := Load()
	if err != nil {
		t.Fatalf("Load after save: %v", err)
	}
	if loaded.MonidAPIKey != "monid_cfg_key_123" || loaded.ElevenLabsAPIKey != "el_cfg_key_456" {
		t.Fatalf("unexpected loaded config: %+v", loaded)
	}

	// Resolve from config.json when env vars unset
	mKey, mSrc := ResolveMonidAPIKey()
	if mKey != "monid_cfg_key_123" || mSrc != "config" {
		t.Fatalf("expected config monid key, got (%q, %q)", mKey, mSrc)
	}
	eKey, eSrc := ResolveElevenLabsAPIKey()
	if eKey != "el_cfg_key_456" || eSrc != "config" {
		t.Fatalf("expected config elevenlabs key, got (%q, %q)", eKey, eSrc)
	}

	// Env vars always override config.json
	t.Setenv("MONID_API_KEY", "monid_env_override")
	t.Setenv("ELEVENLABS_API_KEY", "el_env_override")

	mKey, mSrc = ResolveMonidAPIKey()
	if mKey != "monid_env_override" || mSrc != "env" {
		t.Fatalf("expected env monid override, got (%q, %q)", mKey, mSrc)
	}
	eKey, eSrc = ResolveElevenLabsAPIKey()
	if eKey != "el_env_override" || eSrc != "env" {
		t.Fatalf("expected env elevenlabs override, got (%q, %q)", eKey, eSrc)
	}
}
