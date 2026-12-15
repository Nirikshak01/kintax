package cli

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/agent"
	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/editor"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/llm"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/Nirikshak01/kintax/internal/render"
)

func cmdInit(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax init [file.oui] [--template launch|explainer|social] [--force] [--yes|--non-interactive] [--pull-starter] [--json]")
		return 0
	}
	force, args := extractBoolFlag(args, "--force")
	yesFlag, args := extractBoolFlag(args, "--yes")
	nonInteractive, args := extractBoolFlag(args, "--non-interactive")
	pullStarter, args := extractBoolFlag(args, "--pull-starter")
	tmpl, args := extractValueFlag(args, "--template", "-t")
	if tmpl == "" {
		tmpl = "launch"
	}
	target := "video.oui"
	if len(args) > 0 {
		target = args[0]
	}

	if _, err := os.Stat(target); err == nil && !force {
		return emitErr(jsonMode, stdout, stderr, "kintax init", fmt.Errorf("%s already exists (pass --force to overwrite)", target), 2)
	}
	content := editor.Template(tmpl)
	if err := os.WriteFile(target, []byte(content), 0644); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax init", err, 2)
	}

	cfgPath := config.DefaultConfigPath()
	if _, err := os.Stat(cfgPath); os.IsNotExist(err) {
		cfg, _ := config.Load()
		_ = config.Save(cfg)
	}

	shouldPull := pullStarter
	if !shouldPull && !nonInteractive && !jsonMode {
		if yesFlag {
			shouldPull = true
		} else {
			fmt.Fprint(stdout, "Download Starter Pro Asset Pack (~35 MB: 337 CC0 SFX, 4 BGM, mockups, grain)? [y/N]: ")
			reader := bufio.NewReader(os.Stdin)
			ans, _ := reader.ReadString('\n')
			ans = strings.ToLower(strings.TrimSpace(ans))
			shouldPull = (ans == "y" || ans == "yes")
		}
	}

	var pulled *assets.PullSummary
	if shouldPull {
		var progFn func(int, int, string)
		if !jsonMode {
			progFn = func(_ int, _ int, msg string) { fmt.Fprintln(stdout, "  "+msg) }
		}
		pulled, _ = assets.PullAssets(assets.PullOptions{Starter: true, CacheDir: render.DefaultCacheDir()}, progFn)
	}

	if jsonMode {
		writeJSON(stdout, map[string]any{
			"ok":       true,
			"file":     target,
			"template": tmpl,
			"config":   cfgPath,
			"pulled":   pulled,
		})
	} else {
		fmt.Fprintf(stdout, "Initialized %s (template=%s)\nNext: kintax validate %s && kintax render %s\n", target, tmpl, target, target)
	}
	return 0
}

func cmdDoctor(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	_ = stderr
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax doctor [--json]")
		return 0
	}

	ffmpegPath, ffErr := exec.LookPath("ffmpeg")
	ffprobePath, fpErr := exec.LookPath("ffprobe")
	espeakPath, esErr := exec.LookPath("espeak-ng")

	cacheDir := render.DefaultCacheDir()
	cacheErr := os.MkdirAll(cacheDir, 0755)
	fc, fontErr := assets.NewFontCache()
	if fc != nil {
		fc.Close()
	}

	cfgPath := config.DefaultConfigPath()
	cfgPerms := "not created"
	if st, err := os.Stat(cfgPath); err == nil {
		cfgPerms = fmt.Sprintf("%04o", st.Mode().Perm())
	}

	envSet := map[string]bool{
		"OPENAI_API_KEY":     os.Getenv("OPENAI_API_KEY") != "",
		"OPENROUTER_API_KEY": os.Getenv("OPENROUTER_API_KEY") != "",
		"ANTHROPIC_API_KEY":  os.Getenv("ANTHROPIC_API_KEY") != "",
		"GEMINI_API_KEY":     os.Getenv("GEMINI_API_KEY") != "" || os.Getenv("GOOGLE_API_KEY") != "",
		"ELEVENLABS_API_KEY": os.Getenv("ELEVENLABS_API_KEY") != "",
		"GROQ_API_KEY":       os.Getenv("GROQ_API_KEY") != "",
	}

	cfg, _ := config.Load()
	ttsProv := "edge-tts"
	transcribeProv := "estimated"
	llmProv := "unconfigured"
	if cfg != nil {
		if cfg.TTSProvider != "" {
			ttsProv = cfg.TTSProvider
		}
		if cfg.TranscribeProvider != "" {
			transcribeProv = cfg.TranscribeProvider
		}
		if cfg.LLMProvider != "" {
			llmProv = cfg.LLMProvider
		}
	}
	embeddedFonts := assets.EmbeddedFontSummary()
	ttsProviders := []string{"edge-tts", "openai", "openai-compat", "elevenlabs", "espeak-ng", "none"}
	transcribeProviders := []string{"groq", "openai", "openai-compat", "whisper.cpp", "estimated"}
	llmProviders := []string{"openai", "openrouter", "nvidia", "deepseek", "ollama", "anthropic", "gemini", "openui", "custom"}

	healthy := ffErr == nil && cacheErr == nil && fontErr == nil

	if jsonMode {
		writeJSON(stdout, map[string]any{
			"ok":                  healthy,
			"version":             Version,
			"ffmpeg":              ffmpegPath,
			"ffprobe":             ffprobePath,
			"espeak_ng":           espeakPath,
			"cacheDir":            cacheDir,
			"cacheOk":             cacheErr == nil,
			"fontsOk":             fontErr == nil,
			"embeddedFonts":       embeddedFonts,
			"ttsProvider":         ttsProv,
			"ttsProviders":        ttsProviders,
			"transcribe":          transcribeProv,
			"transcribeProviders": transcribeProviders,
			"llmProvider":         llmProv,
			"llmProviders":        llmProviders,
			"configPath":          cfgPath,
			"configMode":          cfgPerms,
			"envKeysSet":          envSet,
		})
	} else {
		fmt.Fprintf(stdout, "kintax v%s diagnostics:\n", Version)
		fmt.Fprintf(stdout, "  ffmpeg:     %s\n", statusPath(ffmpegPath, ffErr, true))
		fmt.Fprintf(stdout, "  ffprobe:    %s\n", statusPath(ffprobePath, fpErr, false))
		fmt.Fprintf(stdout, "  espeak-ng:  %s\n", statusPath(espeakPath, esErr, false))
		fmt.Fprintf(stdout, "  fonts:      %s\n", okErr(fontErr, "embedded offline: "+strings.Join(embeddedFonts, ", ")))
		fmt.Fprintf(stdout, "  tts:        %s (supported: %s)\n", ttsProv, strings.Join(ttsProviders, ", "))
		fmt.Fprintf(stdout, "  transcribe: %s (supported: %s)\n", transcribeProv, strings.Join(transcribeProviders, ", "))
		fmt.Fprintf(stdout, "  llm:        %s (supported: %s)\n", llmProv, strings.Join(llmProviders, ", "))
		fmt.Fprintf(stdout, "  cache:      %s (%s)\n", cacheDir, okErr(cacheErr, "writable"))
		fmt.Fprintf(stdout, "  config:     %s (mode %s)\n", cfgPath, cfgPerms)
	}

	if !healthy {
		return 1
	}
	return 0
}

func statusPath(p string, err error, required bool) string {
	if err == nil {
		return "OK (" + p + ")"
	}
	if required {
		return "MISSING (required)"
	}
	return "not installed (optional)"
}

func okErr(err error, msg string) string {
	if err != nil {
		return "ERROR: " + err.Error()
	}
	return "OK (" + msg + ")"
}

func cmdNew(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax new [file.oui] [--template launch|explainer|social|hook|video-title|photo-story|stat-reveal|comparison|quote|code-demo|outro] [--force] [--json]")
		return 0
	}
	force, args := extractBoolFlag(args, "--force")
	tmpl, args := extractValueFlag(args, "--template", "-t")
	if tmpl == "" {
		tmpl = "launch"
	}
	outPath := "video.oui"
	if len(args) > 0 {
		outPath = args[0]
	}
	if _, err := os.Stat(outPath); err == nil && !force {
		return emitErr(jsonMode, stdout, stderr, "kintax new", fmt.Errorf("%s already exists (use --force to overwrite)", outPath), 2)
	}
	content := editor.Template(tmpl)
	if err := os.WriteFile(outPath, []byte(content), 0644); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax new", err, 2)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "file": outPath, "template": tmpl})
	} else {
		fmt.Fprintf(stdout, "Created %s (template=%s)\n", outPath, tmpl)
	}
	return 0
}

func cmdGen(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax gen \"<prompt>\" [-o out.oui] [--model <name>] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	outPath, args := extractValueFlag(args, "-o", "--output")
	model, args := extractValueFlag(args, "--model", "-m")
	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax gen", fmt.Errorf("missing prompt"), 2)
	}
	userPrompt := strings.Join(args, " ")

	cfg, _ := config.Load()
	client, err := llm.NewClientFromConfig(cfg, model)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax gen", err, 1)
	}

	sysPrompt := openui.GenerateSystemPrompt(library.BuildSpec(), library.DefaultPromptOptions())
	rawReply, err := client.Complete(sysPrompt, userPrompt)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax gen", err, 1)
	}

	cleanCode := openui.PreprocessText(rawReply, false)
	lib := library.Compile()
	res := openui.ParseAndEvaluate(cleanCode, lib, openui.EvalOptions{})

	if outPath != "" {
		if err := os.WriteFile(outPath, []byte(cleanCode+"\n"), 0644); err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax gen", err, 2)
		}
	}

	if jsonMode {
		writeJSON(stdout, map[string]any{
			"ok":     res.Root != nil,
			"file":   outPath,
			"code":   cleanCode,
			"errors": res.Errors,
		})
	} else {
		if outPath != "" {
			fmt.Fprintf(stdout, "Generated %s (%d errors)\n", outPath, len(res.Errors))
		} else {
			fmt.Fprintln(stdout, cleanCode)
		}
		printDiagnostics(stderr, res)
	}
	if res.Root == nil {
		return 1
	}
	return 0
}

func cmdEdit(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax -e \"<prompt>\" -f <file.oui> [--model <name>] [--json]")
		fmt.Fprintln(stdout, "       kintax edit <file.oui> \"<prompt>\" [--model <name>] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	promptFlag, args := extractValueFlag(args, "-e", "--prompt")
	fileFlag, args := extractValueFlag(args, "-f", "--file")
	model, args := extractValueFlag(args, "--model", "-m")

	if fileFlag == "" && len(args) >= 1 {
		fileFlag = args[0]
		args = args[1:]
	}
	if promptFlag == "" && len(args) >= 1 {
		promptFlag = strings.Join(args, " ")
	}
	if fileFlag == "" || promptFlag == "" {
		return emitErr(jsonMode, stdout, stderr, "kintax edit", fmt.Errorf("both -f <file.oui> and -e \"<prompt>\" are required"), 2)
	}

	srcBytes, err := os.ReadFile(fileFlag)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax edit", err, 2)
	}

	cfg, _ := config.Load()
	client, err := llm.NewClientFromConfig(cfg, model)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax edit", err, 1)
	}

	opts := library.DefaultPromptOptions()
	opts.EditMode = true
	sysPrompt := openui.GenerateSystemPrompt(library.BuildSpec(), opts)
	userMsg := fmt.Sprintf("Current program:\n```openui\n%s\n```\n\nEdit request: %s", strings.TrimSpace(string(srcBytes)), promptFlag)

	patchReply, err := client.Complete(sysPrompt, userMsg)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax edit", err, 1)
	}

	merged, res, err := editor.Patch(string(srcBytes), patchReply)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax edit", err, 1)
	}
	if err := os.WriteFile(fileFlag, []byte(merged), 0644); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax edit", err, 2)
	}

	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "file": fileFlag, "errors": res.Errors})
	} else {
		fmt.Fprintf(stdout, "Edited %s\n", fileFlag)
		printDiagnostics(stderr, res)
	}
	return 0
}

func cmdPatch(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax patch <file.oui> --set name=Expr [--set ...] [--patch patch.oui] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	sets, args := extractMultiValueFlag(args, "--set")
	patchFile, args := extractValueFlag(args, "--patch", "-p")
	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax patch", fmt.Errorf("missing target .oui file"), 2)
	}
	target := args[0]
	srcBytes, err := os.ReadFile(target)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax patch", err, 2)
	}

	var patchParts []string
	if patchFile != "" {
		pb, err := readInputFile(patchFile)
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax patch", err, 2)
		}
		patchParts = append(patchParts, string(pb))
	}
	patchParts = append(patchParts, sets...)
	if len(patchParts) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax patch", fmt.Errorf("provide --set name=Expr or --patch file.oui"), 2)
	}

	merged, res, err := editor.Patch(string(srcBytes), strings.Join(patchParts, "\n"))
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax patch", err, 1)
	}
	if err := os.WriteFile(target, []byte(merged), 0644); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax patch", err, 2)
	}

	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "file": target, "errors": res.Errors})
	} else {
		fmt.Fprintf(stdout, "Patched %s\n", target)
		printDiagnostics(stderr, res)
	}
	return 0
}

func cmdCut(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax cut <file.oui> [--remove scene] [--reorder s1,s2] [--trim scene=sec] [--split scene=sec] [--speed scene=mult] [--clip-trim clip=start:end] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	removes, args := extractMultiValueFlag(args, "--remove")
	reorderStr, args := extractValueFlag(args, "--reorder", "")
	trims, args := extractMultiValueFlag(args, "--trim")
	splits, args := extractMultiValueFlag(args, "--split")
	speeds, args := extractMultiValueFlag(args, "--speed")
	clipTrims, args := extractMultiValueFlag(args, "--clip-trim")
	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax cut", fmt.Errorf("missing target .oui file"), 2)
	}
	target := args[0]
	srcBytes, err := os.ReadFile(target)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 2)
	}

	trimMap := make(map[string]float64)
	for _, tr := range trims {
		parts := strings.SplitN(tr, "=", 2)
		if len(parts) != 2 {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", fmt.Errorf("invalid --trim %q (expected scene=seconds)", tr), 2)
		}
		sec, err := parseTimestampSec(parts[1])
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 2)
		}
		trimMap[strings.TrimSpace(parts[0])] = sec
	}

	splitMap := make(map[string]float64)
	for _, sp := range splits {
		parts := strings.SplitN(sp, "=", 2)
		if len(parts) != 2 {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", fmt.Errorf("invalid --split %q (expected scene=seconds)", sp), 2)
		}
		sec, err := parseTimestampSec(parts[1])
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 2)
		}
		splitMap[strings.TrimSpace(parts[0])] = sec
	}

	speedMap := make(map[string]float64)
	for _, sp := range speeds {
		parts := strings.SplitN(sp, "=", 2)
		if len(parts) != 2 {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", fmt.Errorf("invalid --speed %q (expected scene=mult)", sp), 2)
		}
		v, err := strconv.ParseFloat(strings.TrimSuffix(strings.TrimSpace(parts[1]), "x"), 64)
		if err != nil || v <= 0 {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", fmt.Errorf("invalid speed multiplier %q", parts[1]), 2)
		}
		speedMap[strings.TrimSpace(parts[0])] = v
	}

	clipTrimMap := make(map[string][2]float64)
	for _, ct := range clipTrims {
		parts := strings.SplitN(ct, "=", 2)
		if len(parts) != 2 {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", fmt.Errorf("invalid --clip-trim %q (expected clip=start:end)", ct), 2)
		}
		se := strings.SplitN(parts[1], ":", 2)
		s0, err := parseTimestampSec(se[0])
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 2)
		}
		s1 := 0.0
		if len(se) == 2 && se[1] != "" {
			s1, err = parseTimestampSec(se[1])
			if err != nil {
				return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 2)
			}
		}
		clipTrimMap[strings.TrimSpace(parts[0])] = [2]float64{s0, s1}
	}

	var reorder []string
	if reorderStr != "" {
		reorder = strings.Split(reorderStr, ",")
	}

	merged, res, err := editor.Cut(string(srcBytes), editor.CutOptions{
		Remove:   removes,
		Reorder:  reorder,
		Trim:     trimMap,
		Split:    splitMap,
		Speed:    speedMap,
		ClipTrim: clipTrimMap,
	})
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 1)
	}
	if err := os.WriteFile(target, []byte(merged), 0644); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax cut", err, 2)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "file": target, "errors": res.Errors})
	} else {
		fmt.Fprintf(stdout, "Updated scenes in %s\n", target)
	}
	return 0
}

func cmdHook(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax hook <file.oui> [--scene name] [--sfx sound@sec] [--bgm track@vol] [--transition kind] [--zoom target@sec] [--annotate kind:target@sec] [--captions style] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	sceneName, args := extractValueFlag(args, "--scene", "-s")
	sfxSpec, args := extractValueFlag(args, "--sfx", "")
	bgmSpec, args := extractValueFlag(args, "--bgm", "")
	transition, args := extractValueFlag(args, "--transition", "-t")
	zoomSpec, args := extractValueFlag(args, "--zoom", "")
	annotateSpec, args := extractValueFlag(args, "--annotate", "")
	captionsStyle, args := extractValueFlag(args, "--captions", "")

	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax hook", fmt.Errorf("missing target .oui file"), 2)
	}
	target := args[0]
	srcBytes, err := os.ReadFile(target)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax hook", err, 2)
	}

	var sfxName string
	var sfxAt float64
	if sfxSpec != "" {
		parts := strings.SplitN(sfxSpec, "@", 2)
		sfxName = parts[0]
		if len(parts) == 2 {
			sfxAt, _ = parseTimestampSec(parts[1])
		}
	}
	var bgmTrack string
	var bgmVol float64 = 0.2
	if bgmSpec != "" {
		parts := strings.SplitN(bgmSpec, "@", 2)
		bgmTrack = parts[0]
		if len(parts) == 2 {
			if v, err := strconv.ParseFloat(parts[1], 64); err == nil {
				bgmVol = v
			}
		}
	}
	var zoomTarget string
	var zoomAt float64
	if zoomSpec != "" {
		parts := strings.SplitN(zoomSpec, "@", 2)
		zoomTarget = parts[0]
		if len(parts) == 2 {
			zoomAt, _ = parseTimestampSec(parts[1])
		}
	}
	var annKind, annTarget string
	var annAt float64
	if annotateSpec != "" {
		atParts := strings.SplitN(annotateSpec, "@", 2)
		if len(atParts) == 2 {
			annAt, _ = parseTimestampSec(atParts[1])
		}
		ktParts := strings.SplitN(atParts[0], ":", 2)
		annKind = ktParts[0]
		if len(ktParts) == 2 {
			annTarget = ktParts[1]
		}
	}

	merged, res, err := editor.Hook(string(srcBytes), editor.HookOptions{
		SceneName:      sceneName,
		SFX:            sfxName,
		SFXAt:          sfxAt,
		BGM:            bgmTrack,
		BGMVol:         bgmVol,
		Transition:     transition,
		ZoomTarget:     zoomTarget,
		ZoomAt:         zoomAt,
		AnnotateKind:   annKind,
		AnnotateTarget: annTarget,
		AnnotateAt:     annAt,
		CaptionsStyle:  captionsStyle,
	})
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax hook", err, 1)
	}
	if err := os.WriteFile(target, []byte(merged), 0644); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax hook", err, 2)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "file": target, "errors": res.Errors})
	} else {
		fmt.Fprintf(stdout, "Hooked audio/transition in %s\n", target)
	}
	return 0
}

func cmdConfig(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax config [show | path | set <key> <value>] [--json]")
		return 0
	}
	sub := "show"
	if len(args) > 0 {
		sub = args[0]
	}

	switch sub {
	case "path":
		p := config.DefaultConfigPath()
		if jsonMode {
			writeJSON(stdout, map[string]any{"path": p})
		} else {
			fmt.Fprintln(stdout, p)
		}
		return 0

	case "show":
		cfg, err := config.Load()
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax config", err, 2)
		}
		red := cfg.Redacted()
		if jsonMode {
			writeJSON(stdout, red)
		} else {
			fmt.Fprintf(stdout, "Config: %s\n", config.DefaultConfigPath())
			for k, v := range red {
				if v != "" {
					fmt.Fprintf(stdout, "  %s = %v\n", k, v)
				}
			}
		}
		return 0

	case "set":
		if len(args) < 3 {
			return emitErr(jsonMode, stdout, stderr, "kintax config set", fmt.Errorf("usage: kintax config set <key> <value>"), 2)
		}
		key, val := args[1], args[2]
		cfg, err := config.Load()
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax config", err, 2)
		}
		switch key {
		case "llm_provider":
			cfg.LLMProvider = val
		case "llm_base_url":
			cfg.LLMBaseURL = val
		case "llm_model":
			cfg.LLMModel = val
		case "llm_api_key":
			cfg.LLMAPIKey = val
		case "tts_provider":
			cfg.TTSProvider = val
		case "tts_voice":
			cfg.TTSVoice = val
		case "tts_base_url":
			cfg.TTSBaseURL = val
		case "tts_model":
			cfg.TTSModel = val
		case "tts_api_key":
			cfg.TTSAPIKey = val
		case "elevenlabs_api_key":
			cfg.ElevenAPIKey = val
		case "openai_api_key":
			cfg.OpenAIAPIKey = val
		case "transcribe_provider":
			cfg.TranscribeProvider = val
		case "groq_api_key":
			cfg.GroqAPIKey = val
		case "whisper_bin":
			cfg.WhisperBin = val
		case "whisper_model":
			cfg.WhisperModel = val
		case "whisper_url":
			cfg.WhisperURL = val
		default:
			return emitErr(jsonMode, stdout, stderr, "kintax config set", fmt.Errorf("unknown config key %q", key), 2)
		}
		if err := config.Save(cfg); err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax config", err, 2)
		}
		if jsonMode {
			writeJSON(stdout, map[string]any{"ok": true, "key": key, "config": cfg.Redacted()})
		} else {
			fmt.Fprintf(stdout, "Saved %s to %s (mode 0600)\n", key, config.DefaultConfigPath())
		}
		return 0

	default:
		return emitErr(jsonMode, stdout, stderr, "kintax config", fmt.Errorf("unknown subcommand %q", sub), 2)
	}
}

func cmdAgent(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax agent [--install] [--target id] [--yes] [--skill] [--json]")
		return 0
	}
	install, args := extractBoolFlag(args, "--install")
	yes, args := extractBoolFlag(args, "--yes")
	showSkill, args := extractBoolFlag(args, "--skill")
	targetID, args := extractValueFlag(args, "--target", "-t")
	homeOverride, _ := extractValueFlag(args, "--home", "")

	if showSkill {
		if jsonMode {
			writeJSON(stdout, map[string]any{"skill": agent.SkillMarkdown})
		} else {
			fmt.Fprint(stdout, agent.SkillMarkdown)
		}
		return 0
	}

	targets := agent.DetectAgents(homeOverride)
	var chosen []agent.AgentTarget
	if targetID != "" {
		t, ok := agent.FindTarget(targets, targetID)
		if !ok {
			return emitErr(jsonMode, stdout, stderr, "kintax agent", fmt.Errorf("unknown agent target %q", targetID), 2)
		}
		chosen = append(chosen, t)
	} else {
		for _, t := range targets {
			if t.Detected {
				chosen = append(chosen, t)
			}
		}
	}

	if !install {
		if jsonMode {
			writeJSON(stdout, map[string]any{"agents": targets})
		} else {
			fmt.Fprintln(stdout, "Detected coding agents:")
			for _, t := range targets {
				status := "not detected"
				if t.Detected {
					status = "detected"
				}
				fmt.Fprintf(stdout, "  %-12s %-12s -> %s\n", t.Name, status, filepath.Clean(t.SkillPath))
			}
			fmt.Fprintln(stdout, "\nRun 'kintax agent --install' to install SKILL.md (backs up existing files).")
		}
		return 0
	}

	if len(chosen) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax agent", fmt.Errorf("no coding agents detected; pass --target claude|antigravity|codex|opencode|cursor|hermes"), 1)
	}

	if !yes {
		fmt.Fprintln(stdout, "Ready to install KINTAX SKILL.md to:")
		for _, t := range chosen {
			fmt.Fprintf(stdout, "  - %s: %s\n", t.Name, t.SkillPath)
		}
		fmt.Fprint(stdout, "Proceed? [y/N]: ")
		reader := bufio.NewReader(os.Stdin)
		ans, _ := reader.ReadString('\n')
		ans = strings.ToLower(strings.TrimSpace(ans))
		if ans != "y" && ans != "yes" {
			fmt.Fprintln(stdout, "Aborted.")
			return 1
		}
	}

	var results []*agent.InstallResult
	for _, t := range chosen {
		res, err := agent.InstallSkill(t)
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax agent", err, 1)
		}
		results = append(results, res)
	}

	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "installed": results})
	} else {
		for _, r := range results {
			if r.BackupPath != "" {
				fmt.Fprintf(stdout, "Backed up %s -> %s\n", r.SkillPath, r.BackupPath)
			}
			fmt.Fprintf(stdout, "Installed %s skill -> %s\n", r.Name, r.SkillPath)
		}
	}
	return 0
}

func cmdProbe(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax probe <media_file> [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	info, err := render.ProbeMedia(args[0])
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax probe", err, 1)
	}
	if jsonMode {
		writeJSON(stdout, info)
	} else {
		fmt.Fprintf(stdout, "%s: %dx%d @ %.2ffps, duration=%.2fs, video=%v (%s), audio=%v (%s)\n",
			info.Path, info.Width, info.Height, info.FPS, info.DurationSec,
			info.HasVideo, info.VideoCodec, info.HasAudio, info.AudioCodec)
	}
	return 0
}

func cmdThumb(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax thumb <file.oui> [-o thumb.png] [--at 1.5s] [--1080p] [--aspect 16:9|9:16|1:1] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	fullHD, args := extractBoolFlag(args, "--1080p")
	atStr, args := extractValueFlag(args, "--at", "")
	outPath, args := extractValueFlag(args, "-o", "--output")
	aspect, args := extractValueFlag(args, "--aspect", "")
	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax thumb", fmt.Errorf("missing input .oui file"), 2)
	}
	inPath := args[0]
	if outPath == "" {
		outPath = strings.TrimSuffix(filepath.Base(inPath), filepath.Ext(inPath)) + ".thumb.png"
	}
	plan, res, code := loadAndPlan(inPath, render.PlanOptions{FullHD: fullHD, Aspect: aspect}, jsonMode, stdout, stderr, "kintax thumb")
	if code != 0 {
		return code
	}
	tSec := plan.Scenes[0].DurationSec * 0.55
	if atStr != "" {
		v, err := parseTimestampSec(atStr)
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax thumb", err, 2)
		}
		tSec = v
	}
	if err := render.RenderSingleFramePNG(plan, tSec, outPath); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax thumb", err, 1)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": true, "output": outPath, "at": tSec, "width": plan.Width, "height": plan.Height, "errors": res.Errors})
	} else {
		fmt.Fprintf(stdout, "Exported thumbnail at %.2fs -> %s (%dx%d)\n", tSec, outPath, plan.Width, plan.Height)
	}
	return 0
}

func cmdStats(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax stats <file.oui> [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	inPath := args[0]
	raw, err := os.ReadFile(inPath)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax stats", err, 2)
	}
	plan, _, code := loadAndPlan(inPath, render.PlanOptions{Offline: true}, jsonMode, stdout, stderr, "kintax stats")
	if code != 0 {
		return code
	}
	visCount := 0
	for _, sc := range plan.Scenes {
		visCount += len(sc.Visuals)
	}
	text := string(raw)
	lines := strings.Count(text, "\n") + 1
	chars := len(text)
	// Conservative token estimate (~3.7 chars/token for OpenUI DSL) vs equivalent React/Remotion TSX boilerplate
	ouiTokens := (chars + 3) / 4
	estRemotionTokens := 260 + len(plan.Scenes)*185 + visCount*75
	savings := 0.0
	if estRemotionTokens > 0 {
		savings = 100.0 * float64(estRemotionTokens-ouiTokens) / float64(estRemotionTokens)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{
			"file":                    inPath,
			"theme":                   plan.ThemeName,
			"scenes":                  len(plan.Scenes),
			"visualComponents":        visCount,
			"durationSec":             plan.TotalDuration,
			"lines":                   lines,
			"chars":                   chars,
			"estimatedOuiTokens":      ouiTokens,
			"estimatedRemotionTokens": estRemotionTokens,
			"tokenReductionPct":       int(savings + 0.5),
		})
	} else {
		fmt.Fprintf(stdout, "%s: %d scenes, %d components, %.2fs, theme=%s\n", inPath, len(plan.Scenes), visCount, plan.TotalDuration, plan.ThemeName)
		fmt.Fprintf(stdout, "Size: %d lines, %d chars (~%d tokens vs ~%d Remotion JSX tokens; %.0f%% fewer tokens)\n",
			lines, chars, ouiTokens, estRemotionTokens, savings)
	}
	return 0
}
