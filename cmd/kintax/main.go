package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/mcp"
	"github.com/Nirikshak01/kintax/internal/render"
	"github.com/Nirikshak01/kintax/internal/voice"
)

const version = "2.5.1"

func main() {
	if len(os.Args) < 2 {
		printUsage()
		os.Exit(1)
	}

	subcmd := os.Args[1]
	args := os.Args[2:]

	var err error
	switch subcmd {
	case "version", "--version", "-v":
		fmt.Printf("kintax v%s\n", version)
	case "help", "--help", "-h":
		printUsage()
	case "validate":
		err = runValidate(args)
	case "inspect":
		err = runInspect(args)
	case "render":
		err = runRender(args)
	case "cache":
		err = runCache(args)
	case "assets":
		err = runAssets(args)
	case "voiceover":
		err = runVoiceover(args)
	case "transcribe":
		err = runTranscribe(args)
	case "mcp":
		err = runMCP()
	case "setup":
		err = runSetup(args)
	default:
		printUsage()
		err = fmt.Errorf("unknown subcommand %q", subcmd)
	}

	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}

func printUsage() {
	fmt.Println(`kintax — Deterministic OpenUI Lang v2 Motion Graphics CLI & MCP Server

Usage:
  kintax <command> [options]

Commands:
  render      Render an .oui script to MP4 via headless Chromium CDP -> FFmpeg
  inspect     Capture a 4x2 labeled QA contact sheet JPEG
  validate    Compile & validate an .oui script
  mcp         Start stdio MCP server
  assets      Search or resolve catalog SFX, BGM, icons, vectors, and textures
  voiceover   Generate Edge-TTS narration + word-level timestamps
  transcribe  Transcribe audio/video with Whisper word-level timestamps
  cache       Inspect or clean ~/.kintax/cache (status | clean)
  setup       Verify environment & register kintax MCP with AI agents
  version     Print kintax version`)
}

// splitFlagsAndPositional allows positional arguments (like <script.oui>) to appear
// either before or after flags (e.g., `kintax render script.oui -o out.mp4`).
func parseFlexibleFlags(fs *flag.FlagSet, args []string, valueFlags map[string]bool) ([]string, error) {
	var flagArgs []string
	var posArgs []string
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == "--" {
			posArgs = append(posArgs, args[i+1:]...)
			break
		}
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			flagArgs = append(flagArgs, a)
			name := strings.TrimLeft(a, "-")
			if eqIdx := strings.IndexByte(name, '='); eqIdx >= 0 {
				continue
			}
			if valueFlags[name] && i+1 < len(args) {
				i++
				flagArgs = append(flagArgs, args[i])
			}
			continue
		}
		posArgs = append(posArgs, a)
	}
	if err := fs.Parse(flagArgs); err != nil {
		return nil, err
	}
	posArgs = append(posArgs, fs.Args()...)
	return posArgs, nil
}

func runValidate(args []string) error {
	fs := flag.NewFlagSet("validate", flag.ContinueOnError)
	asJSON := fs.Bool("json", false, "output JSON")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	pos, err := parseFlexibleFlags(fs, args, map[string]bool{"asset-dir": true})
	if err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax validate <script.oui> [--asset-dir <dir>] [--json]")
	}

	sourceBytes, err := os.ReadFile(pos[0])
	if err != nil {
		return fmt.Errorf("read %q: %w", pos[0], err)
	}

	eng, err := render.NewEngine()
	if err != nil {
		return err
	}
	defer eng.Close()

	res, err := eng.ValidateWithAssetDir(string(sourceBytes), *assetDir)
	if err != nil {
		return err
	}

	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		if err := enc.Encode(res); err != nil {
			return err
		}
	} else {
		fmt.Printf("Valid: %v | Aspect: %s (%dx%d) | Theme: %s | FPS: %d | Duration: %.2fs | Scenes: %d\n",
			res.Valid, res.Aspect, res.Width, res.Height, res.Theme, res.FPS, res.Duration, res.SceneCount)
		fmt.Printf("Audio cues: %d | Image assets: %d | Warnings: %d | Errors: %d\n",
			len(res.AudioCues), len(res.ImageAssets), len(res.Warnings), len(res.Errors))
		for _, w := range res.Warnings {
			fmt.Printf("  [WARN %s] line %d: %s\n", w.Code, w.Line, w.Message)
		}
		for _, e := range res.Errors {
			fmt.Printf("  [ERR  %s] line %d: %s\n", e.Code, e.Line, e.Message)
		}
	}

	if !res.Valid {
		return fmt.Errorf("validation failed with %d error(s)", len(res.Errors))
	}
	return nil
}

func runInspect(args []string) error {
	fs := flag.NewFlagSet("inspect", flag.ContinueOnError)
	outPath := fs.String("o", "inspect.jpg", "output contact sheet JPEG path")
	frames := fs.Int("frames", 8, "number of frames to sample")
	aspect := fs.String("aspect", "", "aspect override (16:9 | 9:16 | 1:1)")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	pos, err := parseFlexibleFlags(fs, args, map[string]bool{"o": true, "frames": true, "aspect": true, "asset-dir": true})
	if err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax inspect <script.oui> [-o inspect.jpg] [--frames 8] [--aspect 16:9|9:16|1:1] [--asset-dir <dir>]")
	}

	sourceBytes, err := os.ReadFile(pos[0])
	if err != nil {
		return fmt.Errorf("read %q: %w", pos[0], err)
	}

	eng, err := render.NewEngine()
	if err != nil {
		return err
	}
	defer eng.Close()

	res, err := eng.Inspect(render.InspectOptions{
		OuiSource: string(sourceBytes),
		Aspect:    *aspect,
		Frames:    *frames,
		AssetDir:  *assetDir,
	})
	if err != nil {
		return err
	}

	if err := os.WriteFile(*outPath, res.SheetJPEG, 0o644); err != nil {
		return fmt.Errorf("write %q: %w", *outPath, err)
	}

	fmt.Printf("Wrote %s (%d frames, %dx%d, %.2fs, aspect=%s, theme=%s)\n",
		*outPath, len(res.Timestamps), res.Width, res.Height, res.Duration, res.Aspect, res.Theme)
	for _, a := range res.Audits {
		if len(a.Issues) == 0 {
			fmt.Printf("  audit [%s]: OK (0 issues)\n", a.SceneID)
		} else {
			fmt.Printf("  audit [%s]: %d issue(s)\n", a.SceneID, len(a.Issues))
			for _, iss := range a.Issues {
				fmt.Printf("    - %s (%v): %s\n", iss.Type, iss.IDs, iss.Detail)
			}
		}
	}
	return nil
}

func runRender(args []string) error {
	fs := flag.NewFlagSet("render", flag.ContinueOnError)
	outPath := fs.String("o", "out.mp4", "output MP4 path")
	aspect := fs.String("aspect", "", "aspect override (16:9 | 9:16 | 1:1)")
	fps := fs.Int("fps", 0, "FPS override")
	voiceover := fs.String("voiceover", "", "voiceover audio file path")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	cleanCache := fs.Bool("clean-cache", false, "clean ~/.kintax/cache after render completes")
	asJSON := fs.Bool("json", false, "output JSON summary")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"o": true, "aspect": true, "fps": true, "voiceover": true, "asset-dir": true,
	})
	if err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax render <script.oui> -o <out.mp4> [--aspect ...] [--fps ...] [--voiceover <audio>] [--clean-cache]")
	}

	sourceBytes, err := os.ReadFile(pos[0])
	if err != nil {
		return fmt.Errorf("read %q: %w", pos[0], err)
	}

	eng, err := render.NewEngine()
	if err != nil {
		return err
	}
	defer eng.Close()

	var progressCb func(frame, total int)
	if !*asJSON {
		progressCb = func(frame, total int) {
			if frame == 1 || frame == total || frame%15 == 0 {
				fmt.Fprintf(os.Stderr, "\rRendering frame %d/%d (%.0f%%)", frame, total, float64(frame)*100.0/float64(total))
			}
			if frame == total {
				fmt.Fprintln(os.Stderr)
			}
		}
	}

	res, err := eng.Render(render.RenderOptions{
		OuiSource:     string(sourceBytes),
		OutputPath:    *outPath,
		Aspect:        *aspect,
		FPS:           *fps,
		VoiceoverPath: *voiceover,
		AssetDir:      *assetDir,
		CleanCache:    *cleanCache,
		OnProgress:    progressCb,
	})
	if err != nil {
		return err
	}

	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}

	fmt.Printf("Rendered %s (%dx%d @ %dfps, %d frames, %.2fs, %d audio cues, %.2f MB) in %.2fs\n",
		res.OutputPath, res.Width, res.Height, res.FPS, res.TotalFrames, res.Duration,
		res.AudioCuesMixed, float64(res.OutputBytes)/(1024.0*1024.0), float64(res.RenderTimeMs)/1000.0)
	return nil
}

func runCache(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("usage: kintax cache <status|clean>")
	}
	mgr, err := assets.NewManager("", nil)
	if err != nil {
		return err
	}

	switch args[0] {
	case "status":
		fs := flag.NewFlagSet("cache status", flag.ContinueOnError)
		asJSON := fs.Bool("json", false, "output JSON")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		stats, err := mgr.CacheStatus()
		if err != nil {
			return err
		}
		if *asJSON {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			return enc.Encode(stats)
		}
		fmt.Printf("Cache directory: %s\nFiles: %d\nSize: %.2f MB (%d bytes)\n",
			stats.CacheDir, stats.FileCount, stats.TotalMB, stats.TotalBytes)
		return nil

	case "clean":
		freedBytes, err := mgr.CacheClean()
		if err != nil {
			return err
		}
		freedMB := float64(freedBytes) / (1024.0 * 1024.0)
		fmt.Printf("Cleaned %s (freed %.2f MB)\n", mgr.CacheDir, freedMB)
		return nil

	default:
		return fmt.Errorf("unknown cache subcommand %q (expected status or clean)", args[0])
	}
}

func runAssets(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("usage: kintax assets <search|add|replace|list|fetch> [options]")
	}

	switch args[0] {
	case "search":
		fs := flag.NewFlagSet("assets search", flag.ContinueOnError)
		kind := fs.String("kind", "", "filter kind (sfx, bgm, icons, vectors, textures, voices)")
		asJSON := fs.Bool("json", false, "output JSON")
		pos, err := parseFlexibleFlags(fs, args[1:], map[string]bool{"kind": true})
		if err != nil {
			return err
		}
		query := ""
		if len(pos) > 0 {
			query = pos[0]
		}
		mgr, err := assets.NewManager("", nil)
		if err != nil {
			return err
		}
		results := mgr.Search(query, *kind)
		if *asJSON {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			return enc.Encode(results)
		}
		for _, r := range results {
			fmt.Printf("[%s] %s — %s (%s)\n", r.Kind, r.ID, r.Meta, r.License)
		}
		return nil

	case "add":
		fs := flag.NewFlagSet("assets add", flag.ContinueOnError)
		id := fs.String("id", "", "asset ID (referenced as asset://<id>)")
		assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
		asJSON := fs.Bool("json", false, "output JSON")
		pos, err := parseFlexibleFlags(fs, args[1:], map[string]bool{"id": true, "asset-dir": true})
		if err != nil {
			return err
		}
		if len(pos) < 1 || strings.TrimSpace(*id) == "" {
			return fmt.Errorf("usage: kintax assets add <file-or-url> --id <id> [--asset-dir <dir>] [--json]")
		}
		reg := assets.NewRegistry(*assetDir)
		entry, err := reg.Add(*id, pos[0], assets.AddOptions{})
		if err != nil {
			return err
		}
		return printAssetEntry(entry, *asJSON)

	case "replace":
		fs := flag.NewFlagSet("assets replace", flag.ContinueOnError)
		assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
		asJSON := fs.Bool("json", false, "output JSON")
		pos, err := parseFlexibleFlags(fs, args[1:], map[string]bool{"asset-dir": true})
		if err != nil {
			return err
		}
		if len(pos) < 2 {
			return fmt.Errorf("usage: kintax assets replace <id> <file-or-url> [--asset-dir <dir>] [--json]")
		}
		reg := assets.NewRegistry(*assetDir)
		entry, err := reg.Replace(pos[0], pos[1], assets.AddOptions{})
		if err != nil {
			return err
		}
		return printAssetEntry(entry, *asJSON)

	case "list":
		fs := flag.NewFlagSet("assets list", flag.ContinueOnError)
		assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
		asJSON := fs.Bool("json", false, "output JSON")
		if _, err := parseFlexibleFlags(fs, args[1:], map[string]bool{"asset-dir": true}); err != nil {
			return err
		}
		reg := assets.NewRegistry(*assetDir)
		entries, err := reg.List()
		if err != nil {
			return err
		}
		if *asJSON {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			return enc.Encode(entries)
		}
		if len(entries) == 0 {
			fmt.Println("No external assets locked in assets.lock.json")
			return nil
		}
		for _, e := range entries {
			fmt.Printf("asset://%s -> %s (%s, sha256:%s)\n", e.ID, e.LocalPath, e.MimeType, e.SHA256[:12])
		}
		return nil

	case "fetch":
		fs := flag.NewFlagSet("assets fetch", flag.ContinueOnError)
		provider := fs.String("provider", "monid", "asset provider (monid)")
		query := fs.String("query", "", "search query or domain")
		assetType := fs.String("type", "image", "asset type (image|logo|icon|audio|brand)")
		id := fs.String("id", "", "asset ID (referenced as asset://<id>)")
		assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
		replace := fs.Bool("replace", false, "overwrite existing asset if ID already exists")
		asJSON := fs.Bool("json", false, "output JSON")
		if _, err := parseFlexibleFlags(fs, args[1:], map[string]bool{
			"provider": true, "query": true, "type": true, "id": true, "asset-dir": true,
		}); err != nil {
			return err
		}
		if !strings.EqualFold(*provider, "monid") {
			return fmt.Errorf("unsupported provider %q (only \"monid\" is supported)", *provider)
		}
		if strings.TrimSpace(*query) == "" || strings.TrimSpace(*id) == "" {
			return fmt.Errorf("usage: kintax assets fetch --provider monid --query \"<q>\" --type <image|logo|icon|audio|brand> --id <id> [--asset-dir <dir>] [--json]")
		}
		client, err := assets.NewMonidClient("")
		if err != nil {
			return err
		}
		reg := assets.NewRegistry(*assetDir)
		ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		defer cancel()
		entry, err := client.FetchAsset(ctx, reg, assets.MonidFetchRequest{
			ID:      *id,
			Query:   *query,
			Type:    *assetType,
			Replace: *replace,
		})
		if err != nil {
			return err
		}
		return printAssetEntry(entry, *asJSON)

	default:
		return fmt.Errorf("unknown assets subcommand %q (expected search, add, replace, list, or fetch)", args[0])
	}
}

func printAssetEntry(entry *assets.AssetEntry, asJSON bool) error {
	if asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(entry)
	}
	fmt.Printf("asset://%s -> %s (sha256:%s, mime=%s)\n", entry.ID, entry.LocalPath, entry.SHA256[:12], entry.MimeType)
	return nil
}

func runVoiceover(args []string) error {
	fs := flag.NewFlagSet("voiceover", flag.ContinueOnError)
	text := fs.String("text", "", "narration text to synthesize")
	voiceName := fs.String("voice", voice.DefaultVoice, "Edge-TTS voice ID")
	outPath := fs.String("o", "", "output MP3 path (defaults to ~/.kintax/cache/voiceover/...)")
	asJSON := fs.Bool("json", false, "output JSON")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"text": true, "voice": true, "o": true,
	})
	if err != nil {
		return err
	}
	if *text == "" && len(pos) > 0 {
		*text = strings.Join(pos, " ")
	}
	if strings.TrimSpace(*text) == "" {
		return fmt.Errorf("usage: kintax voiceover --text \"...\" [--voice %s] [-o voice.mp3] [--json]", voice.DefaultVoice)
	}

	res, err := voice.Synthesize(*text, *voiceName, *outPath)
	if err != nil {
		return err
	}
	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}
	fmt.Printf("Synthesized %s (%.2fs, voice=%s, %d subtitle cues)\n",
		res.AudioPath, res.Duration, res.Voice, len(res.SubtitleCues))
	return nil
}

func runTranscribe(args []string) error {
	fs := flag.NewFlagSet("transcribe", flag.ContinueOnError)
	asJSON := fs.Bool("json", false, "output JSON")
	pos, err := parseFlexibleFlags(fs, args, map[string]bool{})
	if err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax transcribe <media> [--json]")
	}

	res, err := voice.Transcribe(pos[0])
	if err != nil {
		return err
	}
	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}
	fmt.Printf("Transcribed %s (%.2fs, %d subtitle cues)\n",
		res.AudioPath, res.Duration, len(res.SubtitleCues))
	return nil
}

func runMCP() error {
	srv, err := mcp.NewServer()
	if err != nil {
		return err
	}
	defer srv.Close()
	return srv.ServeStdio(os.Stdin, os.Stdout)
}
