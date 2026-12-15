package cli

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/agent"
	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/audio"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/render"
)

// cmdSetup runs the minimal interactive onboarding wizard:
// coding-agent detection + SKILL.md/MCP install (with backups), TTS choice
// (with a live edge-tts probe), Whisper transcription choice, starter pack pull,
// and a final `kintax doctor` check.
func cmdSetup(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax setup [--yes] [--no-pull] [--no-agents] [--home DIR]")
		fmt.Fprintln(stdout, "  TTS flags:     --tts edge-tts|openai-compat|elevenlabs|none [--tts-key K] [--tts-base-url URL] [--tts-model M] [--tts-voice V]")
		fmt.Fprintln(stdout, "  Whisper flags: --whisper groq|openai|skip [--whisper-key K]")
		return 0
	}

	yes, args := extractBoolFlag(args, "--yes")
	nonInteractive, args := extractBoolFlag(args, "--non-interactive")
	noPull, args := extractBoolFlag(args, "--no-pull")
	noAgents, args := extractBoolFlag(args, "--no-agents")
	homeOverride, args := extractValueFlag(args, "--home", "")
	ttsFlag, args := extractValueFlag(args, "--tts", "")
	ttsKey, args := extractValueFlag(args, "--tts-key", "")
	ttsBaseURL, args := extractValueFlag(args, "--tts-base-url", "")
	ttsModel, args := extractValueFlag(args, "--tts-model", "")
	ttsVoice, args := extractValueFlag(args, "--tts-voice", "")
	whisperFlag, args := extractValueFlag(args, "--whisper", "")
	whisperKey, args := extractValueFlag(args, "--whisper-key", "")

	interactive := !yes && !nonInteractive && !jsonMode
	reader := bufio.NewReader(os.Stdin)
	ask := func(prompt, def string) string {
		if !interactive {
			return def
		}
		fmt.Fprint(stdout, prompt)
		line, err := reader.ReadString('\n')
		if err != nil {
			return def
		}
		line = strings.TrimSpace(line)
		if line == "" {
			return def
		}
		return line
	}

	cfg, err := config.Load()
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax setup", err, 1)
	}

	if !jsonMode {
		fmt.Fprintf(stdout, "KINTAX v%s setup\n\n", Version)
	}

	// 1. Coding agents: SKILL.md + MCP config, with backups.
	agentsReport := map[string]any{"detected": []string{}, "skills": []any{}, "mcp": []any{}, "errors": []string{}}
	if !noAgents {
		targets := agent.DetectAgents(homeOverride)
		var detected []agent.AgentTarget
		for _, t := range targets {
			if t.Detected {
				detected = append(detected, t)
			}
		}
		detectedIDs := make([]string, 0, len(detected))
		for _, t := range detected {
			detectedIDs = append(detectedIDs, t.ID)
		}
		agentsReport["detected"] = detectedIDs
		if !jsonMode {
			if len(detected) == 0 {
				fmt.Fprintln(stdout, "Coding agents: none detected (checked claude, opencode, codex, antigravity, cursor, hermes)")
			} else {
				fmt.Fprintf(stdout, "Coding agents detected: %s\n", strings.Join(detectedIDs, ", "))
			}
		}
		installAgents := true
		if interactive && len(detected) > 0 {
			ans := strings.ToLower(ask("Install SKILL.md + MCP config for detected agents (existing files backed up)? [Y/n]: ", "y"))
			installAgents = ans != "n" && ans != "no"
		}
		if installAgents {
			var skillResults []any
			var mcpResults []any
			var agentErrs []string
			for _, t := range detected {
				res, err := agent.InstallSkill(t)
				if err != nil {
					agentErrs = append(agentErrs, fmt.Sprintf("%s skill: %v", t.ID, err))
					if !jsonMode {
						fmt.Fprintf(stderr, "WARN: %s skill install failed: %v\n", t.Name, err)
					}
				} else {
					skillResults = append(skillResults, res)
					if !jsonMode {
						if res.BackupPath != "" {
							fmt.Fprintf(stdout, "  %s: backed up SKILL.md -> %s\n", t.Name, res.BackupPath)
						}
						fmt.Fprintf(stdout, "  %s: installed SKILL.md -> %s\n", t.Name, res.SkillPath)
					}
				}
				mcpRes, mcpErr := agent.InstallMCP(t, "kintax")
				if mcpErr != nil {
					agentErrs = append(agentErrs, fmt.Sprintf("%s mcp: %v", t.ID, mcpErr))
					if !jsonMode {
						fmt.Fprintf(stderr, "WARN: %s MCP config failed: %v\n", t.Name, mcpErr)
					}
				} else {
					mcpResults = append(mcpResults, mcpRes)
					if !jsonMode {
						if mcpRes.BackupPath != "" {
							fmt.Fprintf(stdout, "  %s: backed up MCP config -> %s\n", t.Name, mcpRes.BackupPath)
						}
						if mcpRes.Unchanged {
							fmt.Fprintf(stdout, "  %s: MCP entry already present -> %s\n", t.Name, mcpRes.MCPPath)
						} else {
							fmt.Fprintf(stdout, "  %s: registered kintax MCP -> %s\n", t.Name, mcpRes.MCPPath)
						}
					}
				}
			}
			agentsReport["skills"] = skillResults
			agentsReport["mcp"] = mcpResults
			agentsReport["errors"] = agentErrs
		}
	}

	// 2. TTS provider selection.
	ttsChoice := strings.ToLower(strings.TrimSpace(ttsFlag))
	if ttsChoice == "" {
		if interactive {
			fmt.Fprintln(stdout, "\nChoose narration TTS:")
			fmt.Fprintln(stdout, "  1) edge-tts (free neural Microsoft Edge TTS, tested live) [default]")
			fmt.Fprintln(stdout, "  2) OpenAI-compatible endpoint (OpenAI / Kokoro-FastAPI / DeepInfra / Groq)")
			fmt.Fprintln(stdout, "  3) ElevenLabs")
			fmt.Fprintln(stdout, "  4) None (no narration)")
			switch ask("Select [1-4]: ", "1") {
			case "2":
				ttsChoice = "openai-compat"
			case "3":
				ttsChoice = "elevenlabs"
			case "4":
				ttsChoice = "none"
			default:
				ttsChoice = "edge-tts"
			}
		} else {
			ttsChoice = "edge-tts"
		}
	}
	ttsReport := map[string]any{"provider": ttsChoice}
	switch ttsChoice {
	case "edge-tts", "edge":
		cfg.TTSProvider = "edge-tts"
		if cfg.TTSVoice == "" {
			cfg.TTSVoice = "en-US-AndrewNeural"
		}
		if strings.TrimSpace(ttsVoice) != "" {
			cfg.TTSVoice = strings.TrimSpace(ttsVoice)
		}
		// Live probe (strict: no espeak fallback masking a dead network).
		probeCfg := *cfg
		probeCfg.TTSProvider = "edge-tts"
		probeCfg.StrictTTS = true
		if !jsonMode {
			fmt.Fprintf(stdout, "\nTesting edge-tts live (voice %s)...\n", cfg.TTSVoice)
		}
		t0 := time.Now()
		probeRes, probeErr := audio.SynthesizeTTS("KINTAX setup check.", cfg.TTSVoice, 1.0, &probeCfg, render.DefaultCacheDir())
		ttsReport["liveTest"] = probeErr == nil
		if probeErr == nil && probeRes != nil {
			ttsReport["liveTestSeconds"] = probeRes.DurationSec
			if !jsonMode {
				fmt.Fprintf(stdout, "  edge-tts live test: PASS (%.1fs audio in %s)\n", probeRes.DurationSec, time.Since(t0).Round(time.Millisecond))
			}
		} else {
			ttsReport["liveError"] = fmt.Sprint(probeErr)
			if !jsonMode {
				fmt.Fprintf(stderr, "WARN: edge-tts live test failed: %v\n", probeErr)
				fmt.Fprintln(stderr, "  Keeping tts_provider=none so renders never silently mix robotic fallback voice.")
			}
			if interactive {
				if strings.ToLower(ask("Use another TTS now? (openai-compat / elevenlabs / none) [none]: ", "none")) != "none" {
					// Re-run setup with the user's alternative by recursion-free fallback below.
					alt := strings.ToLower(ask("Provider (openai-compat|elevenlabs): ", "openai-compat"))
					return finishSetupWithTTS(alt, cfg, interactive, ask, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey, noPull, homeOverride, agentsReport, ttsReport, jsonMode, stdout, stderr)
				}
			}
			cfg.TTSProvider = "none"
			ttsChoice = "none"
			ttsReport["provider"] = "none"
		}
	case "openai-compat", "openai":
		return finishSetupWithTTS("openai-compat", cfg, interactive, ask, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey, noPull, homeOverride, agentsReport, ttsReport, jsonMode, stdout, stderr)
	case "elevenlabs":
		return finishSetupWithTTS("elevenlabs", cfg, interactive, ask, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey, noPull, homeOverride, agentsReport, ttsReport, jsonMode, stdout, stderr)
	case "none", "":
		cfg.TTSProvider = "none"
		ttsReport["provider"] = "none"
		if !jsonMode {
			fmt.Fprintln(stdout, "\nTTS: none")
		}
	default:
		return emitErr(jsonMode, stdout, stderr, "kintax setup", fmt.Errorf("unknown --tts provider %q", ttsChoice), 2)
	}

	return finishSetupProviderChoices(cfg, interactive, ask, ttsChoice, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey, noPull, homeOverride, agentsReport, ttsReport, jsonMode, stdout, stderr)
}

func finishSetupWithTTS(choice string, cfg *config.Config, interactive bool, ask func(string, string) string, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey string, noPull bool, homeOverride string, agentsReport, ttsReport map[string]any, jsonMode bool, stdout, stderr io.Writer) int {
	ttsReport["provider"] = choice
	switch choice {
	case "openai-compat", "openai":
		if ttsBaseURL == "" {
			ttsBaseURL = ask("OpenAI-compatible base URL [https://api.openai.com/v1]: ", "https://api.openai.com/v1")
		}
		if ttsModel == "" {
			ttsModel = ask("TTS model [tts-1]: ", "tts-1")
		}
		if ttsVoice == "" {
			ttsVoice = ask("Voice [alloy]: ", "alloy")
		}
		if ttsKey == "" {
			ttsKey = ask("API key (stored in ~/.kintax/config.json mode 0600): ", "")
		}
		cfg.TTSProvider = "openai-compat"
		cfg.TTSBaseURL = strings.TrimSpace(ttsBaseURL)
		cfg.TTSModel = strings.TrimSpace(ttsModel)
		cfg.TTSVoice = strings.TrimSpace(ttsVoice)
		if strings.TrimSpace(ttsKey) != "" {
			cfg.TTSAPIKey = strings.TrimSpace(ttsKey)
		}
		if !jsonMode {
			fmt.Fprintf(stdout, "\nTTS: openai-compat (%s, model %s, voice %s)\n", cfg.TTSBaseURL, cfg.TTSModel, cfg.TTSVoice)
		}
	case "elevenlabs":
		if ttsKey == "" {
			ttsKey = ask("ElevenLabs API key (stored mode 0600): ", "")
		}
		if ttsVoice == "" {
			ttsVoice = ask("Voice ID [optional]: ", "")
		}
		cfg.TTSProvider = "elevenlabs"
		if strings.TrimSpace(ttsKey) != "" {
			cfg.ElevenAPIKey = strings.TrimSpace(ttsKey)
		}
		if strings.TrimSpace(ttsVoice) != "" {
			cfg.TTSVoice = strings.TrimSpace(ttsVoice)
		}
		if !jsonMode {
			fmt.Fprintln(stdout, "\nTTS: elevenlabs")
		}
	default:
		cfg.TTSProvider = "none"
		if !jsonMode {
			fmt.Fprintln(stdout, "\nTTS: none")
		}
	}
	return finishSetupProviderChoices(cfg, interactive, ask, choice, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey, noPull, homeOverride, agentsReport, ttsReport, jsonMode, stdout, stderr)
}

func finishSetupProviderChoices(cfg *config.Config, interactive bool, ask func(string, string) string, ttsChoice, ttsKey, ttsBaseURL, ttsModel, ttsVoice, whisperFlag, whisperKey string, noPull bool, homeOverride string, agentsReport, ttsReport map[string]any, jsonMode bool, stdout, stderr io.Writer) int {
	// 3. Whisper / transcription provider.
	whisperChoice := strings.ToLower(strings.TrimSpace(whisperFlag))
	if whisperChoice == "" {
		if interactive {
			fmt.Fprintln(stdout, "\nChoose Whisper captions provider for user video clips:")
			fmt.Fprintln(stdout, "  1) Groq (whisper-large-v3-turbo, fast, free tier)")
			fmt.Fprintln(stdout, "  2) OpenAI (whisper-1)")
			fmt.Fprintln(stdout, "  3) Skip (SRT import + estimated word cues only) [default]")
			switch ask("Select [1-3]: ", "3") {
			case "1":
				whisperChoice = "groq"
			case "2":
				whisperChoice = "openai"
			default:
				whisperChoice = "skip"
			}
		} else {
			whisperChoice = "skip"
		}
	}
	whisperReport := map[string]any{"provider": "skip"}
	switch whisperChoice {
	case "groq":
		if whisperKey == "" {
			whisperKey = ask("Groq API key (stored mode 0600): ", "")
		}
		cfg.TranscribeProvider = "groq"
		if strings.TrimSpace(whisperKey) != "" {
			cfg.GroqAPIKey = strings.TrimSpace(whisperKey)
		}
		whisperReport["provider"] = "groq"
		if !jsonMode {
			fmt.Fprintln(stdout, "Whisper: groq")
		}
	case "openai":
		if whisperKey == "" {
			whisperKey = ask("OpenAI API key (stored mode 0600): ", "")
		}
		cfg.TranscribeProvider = "openai"
		if strings.TrimSpace(whisperKey) != "" {
			cfg.OpenAIAPIKey = strings.TrimSpace(whisperKey)
		}
		whisperReport["provider"] = "openai"
		if !jsonMode {
			fmt.Fprintln(stdout, "Whisper: openai")
		}
	case "skip", "none", "":
		cfg.TranscribeProvider = "estimated"
		if !jsonMode {
			fmt.Fprintln(stdout, "Whisper: skipped (SRT import available)")
		}
	default:
		return emitErr(jsonMode, stdout, stderr, "kintax setup", fmt.Errorf("unknown --whisper provider %q", whisperChoice), 2)
	}

	if err := config.Save(cfg); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax setup", err, 1)
	}
	if !jsonMode {
		fmt.Fprintf(stdout, "Saved config -> %s (mode 0600)\n", config.DefaultConfigPath())
	}

	// 4. Pull the manifest-verified starter pack (CC0 SFX/mockups/vectors/textures + BGM tracks with built-in fallback).
	var pullSummary *assets.PullSummary
	var pullErr error
	if !noPull {
		if !jsonMode {
			fmt.Fprintln(stdout, "\nPulling verified starter asset pack...")
		}
		var prog func(int, int, string)
		if !jsonMode {
			prog = func(_ int, _ int, msg string) { fmt.Fprintln(stdout, "  "+msg) }
		}
		pullSummary, pullErr = assets.PullAssets(assets.PullOptions{Starter: true, CacheDir: render.DefaultCacheDir()}, prog)
		if pullErr != nil {
			if !jsonMode {
				fmt.Fprintf(stderr, "WARN: starter pack pull failed (run 'kintax assets pull --starter' to retry): %v\n", pullErr)
			}
		} else if !jsonMode && pullSummary != nil {
			cachedCount, fallbackCount := 0, 0
			for _, it := range pullSummary.Items {
				if it.Error == "" {
					cachedCount++
				} else {
					fallbackCount++
				}
			}
			fmt.Fprintf(stdout, "Starter pack ready: %d cached, %d fallback, %.1f MB\n", cachedCount, fallbackCount, float64(pullSummary.TotalBytes)/(1024*1024))
		}
	}

	// 5. Doctor report.
	var doctorReport map[string]any
	doctorCode := 0
	if jsonMode {
		var docBuf bytes.Buffer
		doctorCode = cmdDoctor([]string{"--json"}, true, &docBuf, stderr)
		_ = json.Unmarshal(docBuf.Bytes(), &doctorReport)
	} else {
		fmt.Fprintln(stdout, "")
		doctorCode = cmdDoctor(nil, false, stdout, stderr)
	}

	if jsonMode {
		out := map[string]any{
			"ok":         doctorCode == 0,
			"version":    Version,
			"configPath": config.DefaultConfigPath(),
			"agents":     agentsReport,
			"tts":        ttsReport,
			"whisper":    whisperReport,
			"starter":    pullSummary,
			"pullError":  errString(pullErr),
			"doctor":     doctorReport,
		}
		writeJSON(stdout, out)
		return 0
	}
	if pullErr != nil && pullSummary == nil {
		// Still return doctor's status; pull failure is non-fatal warning.
		return doctorCode
	}
	return doctorCode
}

func errString(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
