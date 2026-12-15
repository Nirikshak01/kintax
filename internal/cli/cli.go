package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/audio"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/mcp"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/Nirikshak01/kintax/internal/render"
)

// Version is overridden at release build time via:
// -ldflags "-X github.com/Nirikshak01/kintax/internal/cli.Version=<tag>"
var Version = "0.2.0"

const Logo = `
 _  _____ _   _ _____  _    __  __
| |/ /_ _| \ | |_   _|/ \   \ \/ /
| ' / | ||  \| | | | / _ \   \  / 
| . \ | || |\  | | |/ ___ \  /  \ 
|_|\_\___|_| \_| |_/_/   \_\/_/\_\
`

// Run executes the CLI with args (excluding program name) and returns an exit code.
func Run(args []string, stdout, stderr io.Writer) int {
	jsonMode, cleanArgs := extractBoolFlag(args, "--json")

	// Support top-level shorthand: kintax -e "<prompt>" -f file.oui
	if hasFlag(cleanArgs, "-e") && (len(cleanArgs) == 0 || strings.HasPrefix(cleanArgs[0], "-")) {
		return cmdEdit(cleanArgs, jsonMode, stdout, stderr)
	}

	if len(cleanArgs) == 0 || cleanArgs[0] == "--help" || cleanArgs[0] == "-h" || cleanArgs[0] == "help" {
		if jsonMode {
			writeJSON(stdout, map[string]any{
				"name":    "kintax",
				"version": Version,
				"commands": []string{
					"init", "doctor", "new", "gen", "edit", "patch", "cut", "hook",
					"setup", "validate", "render", "frame", "preview-sheet", "assets", "config", "prompt", "agent", "version",
				},
			})
			return 0
		}
		printHelp(stdout)
		return 0
	}

	cmd := cleanArgs[0]
	rest := cleanArgs[1:]

	switch cmd {
	case "version":
		if jsonMode {
			writeJSON(stdout, map[string]any{
				"version": Version,
				"spec":    "openui-1.0",
			})
		} else {
			fmt.Fprintf(stdout, "kintax v%s (OpenUI Lang 1.0)\n", Version)
		}
		return 0

	case "init":
		return cmdInit(rest, jsonMode, stdout, stderr)

	case "doctor":
		return cmdDoctor(rest, jsonMode, stdout, stderr)

	case "setup":
		return cmdSetup(rest, jsonMode, stdout, stderr)

	case "new":
		return cmdNew(rest, jsonMode, stdout, stderr)

	case "gen":
		return cmdGen(rest, jsonMode, stdout, stderr)

	case "edit":
		return cmdEdit(rest, jsonMode, stdout, stderr)

	case "patch":
		return cmdPatch(rest, jsonMode, stdout, stderr)

	case "cut":
		return cmdCut(rest, jsonMode, stdout, stderr)

	case "hook":
		return cmdHook(rest, jsonMode, stdout, stderr)

	case "prompt":
		return cmdPrompt(rest, jsonMode, stdout, stderr)

	case "validate":
		return cmdValidate(rest, jsonMode, stdout, stderr)

	case "render":
		return cmdRender(rest, jsonMode, stdout, stderr)

	case "frame":
		return cmdFrame(rest, jsonMode, stdout, stderr)

	case "thumb":
		return cmdThumb(rest, jsonMode, stdout, stderr)

	case "probe":
		return cmdProbe(rest, jsonMode, stdout, stderr)

	case "stats":
		return cmdStats(rest, jsonMode, stdout, stderr)

	case "preview-sheet":
		return cmdPreviewSheet(rest, jsonMode, stdout, stderr)

	case "assets":
		return cmdAssets(rest, jsonMode, stdout, stderr)

	case "config":
		return cmdConfig(rest, jsonMode, stdout, stderr)

	case "agent":
		return cmdAgent(rest, jsonMode, stdout, stderr)

	case "mcp":
		if err := mcp.ServeStdio(os.Stdin, stdout, Version); err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax mcp", err, 1)
		}
		return 0

	default:
		if jsonMode {
			writeJSON(stdout, map[string]any{
				"error":   fmt.Sprintf("unknown command %q", cmd),
				"command": cmd,
			})
		} else {
			fmt.Fprintf(stderr, "kintax: unknown command %q\nRun 'kintax --help' for usage.\n", cmd)
		}
		return 2
	}
}

func hasFlag(args []string, flag string) bool {
	for _, a := range args {
		if a == flag || strings.HasPrefix(a, flag+"=") {
			return true
		}
	}
	return false
}

func cmdPrompt(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	opts := library.DefaultPromptOptions()
	editMode, args := extractBoolFlag(args, "--edit")
	inlineMode, args := extractBoolFlag(args, "--inline")
	noBuiltins, args := extractBoolFlag(args, "--no-builtins")
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: kintax prompt [--edit] [--inline] [--no-builtins] [--json]")
		return 0
	}
	if len(args) > 0 {
		fmt.Fprintf(stderr, "kintax prompt: unexpected argument %q\n", args[0])
		return 2
	}
	opts.EditMode = editMode
	opts.InlineMode = inlineMode
	if noBuiltins {
		opts.BuiltinFunctions = false
	}
	spec := library.BuildSpec()
	promptText := openui.GenerateSystemPrompt(spec, opts)

	if jsonMode {
		writeJSON(stdout, map[string]any{
			"library": spec.ID,
			"version": spec.Version,
			"prompt":  promptText,
		})
		return 0
	}
	fmt.Fprint(stdout, promptText)
	return 0
}

func cmdValidate(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		if len(args) == 0 {
			fmt.Fprintln(stderr, "Usage: kintax validate <file.oui | -> [--json]")
			return 2
		}
		fmt.Fprintln(stdout, "Usage: kintax validate <file.oui | -> [--json]")
		return 0
	}
	path := args[0]
	data, err := readInputFile(path)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax validate", err, 2)
	}

	lib := library.Compile()
	res := openui.ParseAndEvaluate(string(data), lib, openui.EvalOptions{})
	valid := !hasFatalErrors(res)

	if jsonMode {
		writeJSON(stdout, map[string]any{
			"valid":      valid,
			"file":       path,
			"root":       res.Root,
			"errors":     res.Errors,
			"unresolved": res.Unresolved,
			"orphans":    res.Orphans,
			"incomplete": res.Incomplete,
		})
	} else {
		if valid {
			fmt.Fprintf(stdout, "OK %s (entry=%s, warnings=%d, unresolved=%d, orphans=%d)\n",
				path, res.EntryID, len(res.Errors), len(res.Unresolved), len(res.Orphans))
		} else {
			fmt.Fprintf(stdout, "INVALID %s (%d error(s))\n", path, len(res.Errors))
		}
		printDiagnostics(stdout, res)
	}

	if !valid {
		return 1
	}
	return 0
}

func cmdRender(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax render <file.oui> [-o out.mp4] [--1080p] [--fps N] [--aspect 16:9|9:16|1:1] [--allow-silent] [--no-cache] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}

	fullHD, args := extractBoolFlag(args, "--1080p")
	noCache, args := extractBoolFlag(args, "--no-cache")
	preview, args := extractBoolFlag(args, "--preview")
	offline, args := extractBoolFlag(args, "--offline")
	strictTTS, args := extractBoolFlag(args, "--strict-tts")
	allowSilent, args := extractBoolFlag(args, "--allow-silent")
	exportSRT, args := extractBoolFlag(args, "--srt")
	themeOverride, args := extractValueFlag(args, "--theme", "")
	outPath, args := extractValueFlag(args, "-o", "--output")
	fpsStr, args := extractValueFlag(args, "--fps", "")
	aspect, args := extractValueFlag(args, "--aspect", "")
	preset, args := extractValueFlag(args, "--preset", "")
	if aspect == "" && preset == "reels" {
		aspect = "9:16"
	}

	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax render", fmt.Errorf("missing input .oui file"), 2)
	}
	inPath := args[0]

	fps := 0
	if fpsStr != "" {
		v, err := strconv.Atoi(fpsStr)
		if err != nil || v <= 0 {
			return emitErr(jsonMode, stdout, stderr, "kintax render", fmt.Errorf("invalid --fps %q", fpsStr), 2)
		}
		fps = v
	}
	if outPath == "" {
		base := strings.TrimSuffix(filepath.Base(inPath), filepath.Ext(inPath))
		if base == "" || base == "-" {
			base = "out"
		}
		outPath = base + ".mp4"
	}

	plan, res, code := loadAndPlan(inPath, render.PlanOptions{FullHD: fullHD, FPS: fps, Aspect: aspect, Theme: themeOverride, Offline: offline}, jsonMode, stdout, stderr, "kintax render")
	if code != 0 {
		return code
	}

	cfg, _ := config.Load()
	if cfg != nil {
		cfg.AllowSilent = allowSilent
		if strictTTS || !allowSilent {
			cfg.StrictTTS = true
		}
	}
	wavPath, credits, cleanupAudio, err := render.PrepareAudioAndCredits(plan, cfg, render.DefaultCacheDir())
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax render", err, 1)
	}
	defer cleanupAudio()

	stats, err := render.RenderMP4(plan, render.RenderOptions{
		OutputPath: outPath,
		AudioPath:  wavPath,
		NoCache:    noCache,
		Preview:    preview,
		Preset:     preset,
	})
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax render", err, 1)
	}
	_ = assets.WriteCreditsFile(outPath, credits)
	if exportSRT {
		srtPath := strings.TrimSuffix(outPath, filepath.Ext(outPath)) + ".srt"
		_ = render.ExportSRT(plan, srtPath)
	}

	if jsonMode {
		writeJSON(stdout, map[string]any{
			"ok":     true,
			"file":   inPath,
			"stats":  stats,
			"errors": res.Errors,
		})
	} else {
		printDiagnostics(stderr, res)
		fmt.Fprintf(stdout, "Rendered %s (%dx%d @ %dfps, %d frames, %.2fs) in %s (cache hits=%d misses=%d)\n",
			stats.OutputPath, stats.Width, stats.Height, stats.FPS, stats.Frames, stats.DurationSec,
			stats.Elapsed.Round(time.Millisecond), stats.CacheHits, stats.CacheMisses)
	}
	return 0
}

func cmdFrame(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax frame <file.oui> --at 2.5s [-o frame.png] [--1080p] [--aspect 16:9|9:16|1:1] [--json]")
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
		return emitErr(jsonMode, stdout, stderr, "kintax frame", fmt.Errorf("missing input .oui file"), 2)
	}
	inPath := args[0]

	tSec := 0.0
	if atStr != "" {
		v, err := parseTimestampSec(atStr)
		if err != nil {
			return emitErr(jsonMode, stdout, stderr, "kintax frame", err, 2)
		}
		tSec = v
	}
	if outPath == "" {
		outPath = "frame.png"
	}

	plan, res, code := loadAndPlan(inPath, render.PlanOptions{FullHD: fullHD, Aspect: aspect}, jsonMode, stdout, stderr, "kintax frame")
	if code != 0 {
		return code
	}

	if err := render.RenderSingleFramePNG(plan, tSec, outPath); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax frame", err, 1)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{
			"ok":     true,
			"output": outPath,
			"at":     tSec,
			"width":  plan.Width,
			"height": plan.Height,
			"errors": res.Errors,
		})
	} else {
		fmt.Fprintf(stdout, "Wrote frame at %.2fs -> %s (%dx%d)\n", tSec, outPath, plan.Width, plan.Height)
	}
	return 0
}

func cmdPreviewSheet(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" {
		fmt.Fprintln(stdout, "Usage: kintax preview-sheet <file.oui> [-o sheet.png] [--cols 4] [--frames 8] [--aspect 16:9|9:16|1:1] [--json]")
		if len(args) == 0 {
			return 2
		}
		return 0
	}
	outPath, args := extractValueFlag(args, "-o", "--output")
	colsStr, args := extractValueFlag(args, "--cols", "")
	framesStr, args := extractValueFlag(args, "--frames", "")
	aspect, args := extractValueFlag(args, "--aspect", "")

	if len(args) == 0 {
		return emitErr(jsonMode, stdout, stderr, "kintax preview-sheet", fmt.Errorf("missing input .oui file"), 2)
	}
	inPath := args[0]
	cols := 4
	if colsStr != "" {
		if v, err := strconv.Atoi(colsStr); err == nil && v > 0 {
			cols = v
		}
	}
	count := 8
	if framesStr != "" {
		if v, err := strconv.Atoi(framesStr); err == nil && v > 0 {
			count = v
		}
	}
	if outPath == "" {
		outPath = "preview-sheet.png"
	}

	plan, res, code := loadAndPlan(inPath, render.PlanOptions{Aspect: aspect}, jsonMode, stdout, stderr, "kintax preview-sheet")
	if code != 0 {
		return code
	}

	if err := render.RenderContactSheetPNG(plan, cols, count, outPath); err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax preview-sheet", err, 1)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{
			"ok":       true,
			"output":   outPath,
			"cols":     cols,
			"frames":   count,
			"duration": plan.TotalDuration,
			"errors":   res.Errors,
		})
	} else {
		fmt.Fprintf(stdout, "Wrote contact sheet (%d frames, %d cols) -> %s\n", count, cols, outPath)
	}
	return 0
}

func cmdAssets(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage:")
		fmt.Fprintln(stdout, "  kintax assets search <query> [--type sfx|bgm|font|icon|emoji|vector|texture|theme] [--mood ...] [--category ...] [--limit 15] [--json]")
		fmt.Fprintln(stdout, "  kintax assets pull [--starter|--all-media|--pack id|--bgm id|mood|--font id|--with-local-ai] [--json]")
		fmt.Fprintln(stdout, "  kintax assets [--json]")
		return 0
	}
	if len(args) > 0 && args[0] == "search" {
		return cmdAssetsSearch(args[1:], jsonMode, stdout, stderr)
	}
	if len(args) > 0 && args[0] == "pull" {
		return cmdAssetsPull(args[1:], jsonMode, stdout, stderr)
	}

	cacheDir := render.DefaultCacheDir()
	m, _ := assets.LoadManifest()
	if jsonMode {
		writeJSON(stdout, map[string]any{
			"cacheDir": cacheDir,
			"sfx":      audio.SFXNames,
			"bgm":      audio.BGMTracks,
			"manifest": map[string]any{
				"sfxPacks":   len(m.SFX.Packs),
				"directSFX":  len(m.SFX.DirectFiles),
				"dspRecipes": len(m.SFX.DSPRecipes),
				"bgmTracks":  len(m.BGM),
				"fonts":      len(m.Fonts),
				"iconSets":   len(m.Icons.Sets),
				"emojiSets":  len(m.Emojis),
				"textures":   len(m.Textures),
				"themes":     len(m.Themes),
			},
			"packs": audio.OptionalPacks,
		})
		return 0
	}
	fmt.Fprintf(stdout, "Cache directory: %s\n\n", cacheDir)
	fmt.Fprintf(stdout, "Manifest catalog: %d SFX packs, %d direct SFX, %d DSP recipes, %d BGM tracks, %d fonts, %d themes\n",
		len(m.SFX.Packs), len(m.SFX.DirectFiles), len(m.SFX.DSPRecipes), len(m.BGM), len(m.Fonts), len(m.Themes))
	fmt.Fprintf(stdout, "Offline Synth SFX (%d): %s\n", len(audio.SFXNames), strings.Join(audio.SFXNames, ", "))
	fmt.Fprintf(stdout, "Offline Synth BGM (%d): %s\n\n", len(audio.BGMTracks), strings.Join(audio.BGMTracks, ", "))
	fmt.Fprintln(stdout, "Commands:")
	fmt.Fprintln(stdout, "  kintax assets search <query>   Search manifest + cached packs")
	fmt.Fprintln(stdout, "  kintax assets pull --starter   Pull Starter Pro Pack (~35 MB)")
	return 0
}

func cmdAssetsSearch(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	typeFilter, args := extractValueFlag(args, "--type", "-t")
	moodFilter, args := extractValueFlag(args, "--mood", "")
	catFilter, args := extractValueFlag(args, "--category", "-c")
	limitStr, args := extractValueFlag(args, "--limit", "-n")
	limit := 15
	if limitStr != "" {
		if v, err := strconv.Atoi(limitStr); err == nil && v > 0 {
			limit = v
		}
	}
	query := strings.Join(args, " ")
	results, err := assets.SearchAssets(query, assets.SearchOptions{
		Type:     typeFilter,
		Mood:     moodFilter,
		Category: catFilter,
		Limit:    limit,
		CacheDir: render.DefaultCacheDir(),
	})
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax assets search", err, 1)
	}
	if jsonMode {
		writeJSON(stdout, map[string]any{
			"query":   query,
			"count":   len(results),
			"results": results,
		})
		return 0
	}
	if len(results) == 0 {
		fmt.Fprintln(stdout, "No matching assets found.")
		return 0
	}
	for _, r := range results {
		cachedMark := "remote"
		if r.Cached {
			cachedMark = "cached"
		}
		fmt.Fprintf(stdout, "%-28s %-8s %-18s %-14s %-7s [%s]  %s\n",
			r.ID, r.Type, r.Category, r.Meta, cachedMark, r.License, r.Snippet)
	}
	return 0
}

func cmdAssetsPull(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	starter, args := extractBoolFlag(args, "--starter")
	allMedia, args := extractBoolFlag(args, "--all-media")
	withAI, args := extractBoolFlag(args, "--with-local-ai")
	packID, args := extractValueFlag(args, "--pack", "")
	bgmID, args := extractValueFlag(args, "--bgm", "")
	fontID, _ := extractValueFlag(args, "--font", "")

	opts := assets.PullOptions{
		Starter:     starter,
		AllMedia:    allMedia,
		WithLocalAI: withAI,
		PackID:      packID,
		BGM:         bgmID,
		FontID:      fontID,
		CacheDir:    render.DefaultCacheDir(),
	}
	var progressFn func(int, int, string)
	if !jsonMode {
		progressFn = func(_ int, _ int, msg string) {
			fmt.Fprintln(stdout, msg)
		}
	}
	summary, err := assets.PullAssets(opts, progressFn)
	if err != nil {
		return emitErr(jsonMode, stdout, stderr, "kintax assets pull", err, 1)
	}
	if jsonMode {
		writeJSON(stdout, summary)
		return 0
	}
	fmt.Fprintf(stdout, "\nCached %d items (%.1f MB) in %s\n",
		len(summary.Items), float64(summary.TotalBytes)/(1024*1024), summary.CacheDir)
	if len(summary.Licenses) > 0 {
		fmt.Fprintf(stdout, "Licenses: %s\n", strings.Join(summary.Licenses, ", "))
	}
	return 0
}

func loadAndPlan(inPath string, opts render.PlanOptions, jsonMode bool, stdout, stderr io.Writer, cmdName string) (*render.VideoPlan, *openui.EvalResult, int) {
	data, err := readInputFile(inPath)
	if err != nil {
		return nil, nil, emitErr(jsonMode, stdout, stderr, cmdName, err, 2)
	}
	lib := library.Compile()
	res := openui.ParseAndEvaluate(string(data), lib, openui.EvalOptions{})
	if res.Root == nil {
		if jsonMode {
			writeJSON(stdout, map[string]any{"ok": false, "errors": res.Errors})
		} else {
			printDiagnostics(stderr, res)
		}
		return nil, res, 1
	}
	if opts.Source == "" {
		opts.Source = string(data)
	}
	plan, err := render.BuildPlan(res, opts)
	if err != nil {
		return nil, res, emitErr(jsonMode, stdout, stderr, cmdName, err, 1)
	}
	return plan, res, 0
}

func parseTimestampSec(s string) (float64, error) {
	s = strings.TrimSpace(strings.ToLower(s))
	if strings.HasSuffix(s, "ms") {
		v, err := strconv.ParseFloat(strings.TrimSuffix(s, "ms"), 64)
		if err != nil || v < 0 {
			return 0, fmt.Errorf("invalid timestamp %q", s)
		}
		return v / 1000.0, nil
	}
	s = strings.TrimSuffix(s, "s")
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || v < 0 {
		return 0, fmt.Errorf("invalid timestamp %q", s)
	}
	return v, nil
}

func readInputFile(path string) ([]byte, error) {
	if path == "-" {
		return io.ReadAll(os.Stdin)
	}
	return os.ReadFile(path)
}

func hasFatalErrors(res *openui.EvalResult) bool {
	if res == nil || res.Root == nil {
		return true
	}
	for _, d := range res.Errors {
		if d.Severity != "warning" {
			return true
		}
	}
	return false
}

func printDiagnostics(w io.Writer, res *openui.EvalResult) {
	if res == nil {
		return
	}
	for _, d := range res.Errors {
		sev := "error"
		if d.Severity != "" {
			sev = d.Severity
		}
		stmt := d.StatementID
		if stmt == "" {
			stmt = "-"
		}
		fmt.Fprintf(w, "  [%s] %s (statement=%s): %s\n", sev, d.Code, stmt, d.Message)
		if d.Hint != "" {
			fmt.Fprintf(w, "    hint: %s\n", d.Hint)
		}
	}
	if len(res.Unresolved) > 0 {
		fmt.Fprintf(w, "  unresolved: %s\n", strings.Join(res.Unresolved, ", "))
	}
	if len(res.Orphans) > 0 {
		fmt.Fprintf(w, "  orphans: %s\n", strings.Join(res.Orphans, ", "))
	}
}

func emitErr(jsonMode bool, stdout, stderr io.Writer, prefix string, err error, code int) int {
	if jsonMode {
		writeJSON(stdout, map[string]any{"ok": false, "error": err.Error()})
	} else {
		fmt.Fprintf(stderr, "%s: %v\n", prefix, err)
	}
	return code
}

func extractBoolFlag(args []string, flag string) (bool, []string) {
	found := false
	out := make([]string, 0, len(args))
	for _, a := range args {
		if a == flag {
			found = true
			continue
		}
		out = append(out, a)
	}
	return found, out
}

func extractValueFlag(args []string, shortFlag, longFlag string) (string, []string) {
	val := ""
	out := make([]string, 0, len(args))
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == shortFlag || (longFlag != "" && a == longFlag) {
			if i+1 < len(args) {
				val = args[i+1]
				i++
				continue
			}
		}
		if strings.HasPrefix(a, shortFlag+"=") {
			val = strings.TrimPrefix(a, shortFlag+"=")
			continue
		}
		if longFlag != "" && strings.HasPrefix(a, longFlag+"=") {
			val = strings.TrimPrefix(a, longFlag+"=")
			continue
		}
		out = append(out, a)
	}
	return val, out
}

func extractMultiValueFlag(args []string, flag string) ([]string, []string) {
	var vals []string
	out := make([]string, 0, len(args))
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == flag && i+1 < len(args) {
			vals = append(vals, args[i+1])
			i++
			continue
		}
		if strings.HasPrefix(a, flag+"=") {
			vals = append(vals, strings.TrimPrefix(a, flag+"="))
			continue
		}
		out = append(out, a)
	}
	return vals, out
}

func writeJSON(w io.Writer, v any) {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	_ = enc.Encode(v)
}

func printHelp(w io.Writer) {
	fmt.Fprint(w, strings.TrimLeft(Logo, "\n"))
	fmt.Fprintf(w, "kintax v%s — OpenUI Lang 1.0 motion-graphics video engine\n\n", Version)
	fmt.Fprintln(w, "Usage:")
	fmt.Fprintln(w, "  kintax <command> [flags]")
	fmt.Fprintln(w, "  kintax -e \"<prompt>\" -f <file.oui>")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Commands:")
	fmt.Fprintln(w, "  init                      Initialize starter video.oui and config")
	fmt.Fprintln(w, "  doctor                    Check ffmpeg, fonts, cache, config, and keys")
	fmt.Fprintln(w, "  setup                     Interactive onboarding: agents, TTS, Whisper, starter pack, doctor")
	fmt.Fprintln(w, "  new [file.oui]            Create a new .oui file from a template")
	fmt.Fprintln(w, "  gen \"<prompt>\"            Generate an .oui program with an LLM")
	fmt.Fprintln(w, "  edit -f <file> -e <text>  Edit an .oui program with an LLM patch")
	fmt.Fprintln(w, "  patch <file.oui>          Merge statements without an LLM")
	fmt.Fprintln(w, "  cut <file.oui>            Trim, remove, or reorder scenes without an LLM")
	fmt.Fprintln(w, "  hook <file.oui>           Attach SFX, BGM, or transitions without an LLM")
	fmt.Fprintln(w, "  validate <file.oui>       Parse and validate an OpenUI Lang video program")
	fmt.Fprintln(w, "  render <file.oui>         Render an .oui program to MP4 with audio")
	fmt.Fprintln(w, "  probe <media_file>        Inspect user video/image/audio resolution, fps, streams")
	fmt.Fprintln(w, "  thumb <file.oui>          Export high-contrast PNG thumbnail")
	fmt.Fprintln(w, "  stats <file.oui>          Show component counts and .oui vs TSX token efficiency")
	fmt.Fprintln(w, "  frame <file.oui>          Render a single PNG frame (--at 2.5s)")
	fmt.Fprintln(w, "  preview-sheet <file.oui>  Render a contact sheet PNG of key frames")
	fmt.Fprintln(w, "  assets                    List built-in SFX, BGM tracks, and optional packs")
	fmt.Fprintln(w, "  config                    Inspect or update ~/.kintax/config.json (0600)")
	fmt.Fprintln(w, "  prompt                    Print the OpenUI 1.0 system prompt for KINTAX")
	fmt.Fprintln(w, "  agent                     Detect coding agents and install SKILL.md")
	fmt.Fprintln(w, "  mcp                       Run stdio MCP server")
	fmt.Fprintln(w, "  version                   Print version information")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Global Flags:")
	fmt.Fprintln(w, "  --json                    Output machine-readable JSON")
	fmt.Fprintln(w, "  --help, -h                Show this help")
}
