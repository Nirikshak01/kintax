package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// Config stores optional local API credentials for Kintax integrations.
// Environment variables (MONID_API_KEY, ELEVENLABS_API_KEY) always take precedence.
type Config struct {
	MonidAPIKey      string `json:"monid_api_key,omitempty"`
	ElevenLabsAPIKey string `json:"elevenlabs_api_key,omitempty"`
}

// ConfigPath returns the platform-specific path to Kintax's config.json:
//   - Linux/macOS: $XDG_CONFIG_HOME/kintax/config.json (fallback ~/.config/kintax/config.json)
//   - Windows:     %APPDATA%\kintax\config.json
func ConfigPath() (string, error) {
	return configPathFor(runtime.GOOS, os.Getenv, os.UserHomeDir)
}

func configPathFor(goos string, getenv func(string) string, userHomeDir func() (string, error)) (string, error) {
	if goos == "windows" {
		if appData := strings.TrimSpace(getenv("APPDATA")); appData != "" {
			return filepath.Join(appData, "kintax", "config.json"), nil
		}
		home, err := userHomeDir()
		if err != nil {
			return "", fmt.Errorf("resolve home directory for Windows config: %w", err)
		}
		return filepath.Join(home, "AppData", "Roaming", "kintax", "config.json"), nil
	}

	if xdg := strings.TrimSpace(getenv("XDG_CONFIG_HOME")); xdg != "" {
		return filepath.Join(xdg, "kintax", "config.json"), nil
	}
	home, err := userHomeDir()
	if err != nil {
		return "", fmt.Errorf("resolve home directory for config: %w", err)
	}
	return filepath.Join(home, ".config", "kintax", "config.json"), nil
}

// Load reads config.json from the default platform config path.
// If the file does not exist, an empty Config and nil error are returned.
func Load() (*Config, error) {
	p, err := ConfigPath()
	if err != nil {
		return nil, err
	}
	return LoadFromPath(p)
}

// LoadFromPath reads a Config JSON file from path.
func LoadFromPath(path string) (*Config, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return &Config{}, nil
		}
		return nil, fmt.Errorf("read config %q: %w", path, err)
	}
	if strings.TrimSpace(string(b)) == "" {
		return &Config{}, nil
	}
	var cfg Config
	if err := json.Unmarshal(b, &cfg); err != nil {
		return nil, fmt.Errorf("parse config %q: %w", path, err)
	}
	cfg.MonidAPIKey = strings.TrimSpace(cfg.MonidAPIKey)
	cfg.ElevenLabsAPIKey = strings.TrimSpace(cfg.ElevenLabsAPIKey)
	return &cfg, nil
}

// Save writes cfg to the default platform config path with 0600 file permissions.
func Save(cfg *Config) error {
	p, err := ConfigPath()
	if err != nil {
		return err
	}
	return SaveToPath(p, cfg)
}

// SaveToPath writes cfg to path with 0700 parent directory and 0600 file permissions.
func SaveToPath(path string, cfg *Config) error {
	if cfg == nil {
		cfg = &Config{}
	}
	clean := Config{
		MonidAPIKey:      strings.TrimSpace(cfg.MonidAPIKey),
		ElevenLabsAPIKey: strings.TrimSpace(cfg.ElevenLabsAPIKey),
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create config directory %q: %w", dir, err)
	}
	out, err := json.MarshalIndent(&clean, "", "  ")
	if err != nil {
		return fmt.Errorf("encode config: %w", err)
	}
	if err := os.WriteFile(path, append(out, '\n'), 0o600); err != nil {
		return fmt.Errorf("write config %q: %w", path, err)
	}
	if runtime.GOOS != "windows" {
		if err := os.Chmod(path, 0o600); err != nil {
			return fmt.Errorf("chmod 0600 %q: %w", path, err)
		}
	}
	return nil
}

// SetMonidAPIKey loads the existing config (if any), updates monid_api_key, and saves with 0600 perms.
func SetMonidAPIKey(key string) (string, error) {
	p, err := ConfigPath()
	if err != nil {
		return "", err
	}
	return SetMonidAPIKeyAtPath(p, key)
}

// SetMonidAPIKeyAtPath updates monid_api_key in the specified config file path.
func SetMonidAPIKeyAtPath(path, key string) (string, error) {
	trimmed := strings.TrimSpace(key)
	if trimmed == "" {
		return "", errors.New("monid API key cannot be empty")
	}
	cfg, err := LoadFromPath(path)
	if err != nil {
		return "", err
	}
	cfg.MonidAPIKey = trimmed
	if err := SaveToPath(path, cfg); err != nil {
		return "", err
	}
	return path, nil
}

// SetElevenLabsAPIKey loads the existing config, updates elevenlabs_api_key, and saves with 0600 perms.
func SetElevenLabsAPIKey(key string) (string, error) {
	p, err := ConfigPath()
	if err != nil {
		return "", err
	}
	trimmed := strings.TrimSpace(key)
	if trimmed == "" {
		return "", errors.New("elevenlabs API key cannot be empty")
	}
	cfg, err := LoadFromPath(p)
	if err != nil {
		return "", err
	}
	cfg.ElevenLabsAPIKey = trimmed
	if err := SaveToPath(p, cfg); err != nil {
		return "", err
	}
	return p, nil
}

// ResolveMonidAPIKey returns the active Monid API key and its source ("env", "config", or "none").
// MONID_API_KEY always overrides config.json.
func ResolveMonidAPIKey() (string, string) {
	if k := strings.TrimSpace(os.Getenv("MONID_API_KEY")); k != "" {
		return k, "env"
	}
	if cfg, err := Load(); err == nil && cfg.MonidAPIKey != "" {
		return cfg.MonidAPIKey, "config"
	}
	return "", "none"
}

// ResolveElevenLabsAPIKey returns the active ElevenLabs API key and its source ("env", "config", or "none").
// ELEVENLABS_API_KEY always overrides config.json.
func ResolveElevenLabsAPIKey() (string, string) {
	if k := strings.TrimSpace(os.Getenv("ELEVENLABS_API_KEY")); k != "" {
		return k, "env"
	}
	if cfg, err := Load(); err == nil && cfg.ElevenLabsAPIKey != "" {
		return cfg.ElevenLabsAPIKey, "config"
	}
	return "", "none"
}
