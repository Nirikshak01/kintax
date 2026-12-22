package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	embedassets "github.com/Nirikshak01/kintax/internal/embed"
	"github.com/Nirikshak01/kintax/internal/mcp"
	"github.com/Nirikshak01/kintax/internal/render"
	"github.com/Nirikshak01/kintax/internal/tts"
	"github.com/Nirikshak01/kintax/internal/voice"
)

const version = "3.4.8"

type silentExitError struct {
	code int
}

func (e silentExitError) Error() string {
	return ""
}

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
	case "still":
		err = runStill(args)
	case "inspect":
		err = runInspect(args)
	case "lint":
		err = runLint(args)
	case "render":
		err = runRender(args)
	case "clip":
		err = runClip(args)
	case "audio":
		err = runAudio(args)
	case "tts":
		err = runTTS(args)
	case "subtitles":
		err = runSubtitles(args)
	case "doctor":
		err = runDoctor(args)
	case "schema":
		err = runSchema(args)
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
		if errors.Is(err, flag.ErrHelp) {
			os.Exit(0)
		}
		var silent silentExitError
		if errors.As(err, &silent) {
			code := silent.code
			if code == 0 {
				code = 1
			}
			os.Exit(code)
		}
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
  clip        Convert a raw MP4 into an edited .oui project (trim silence, captions, auto-zoom)
  still       Capture exact-timestamp PNG frames in one headless Chrome session
  inspect     Capture a 4x2 contact sheet JPEG or --json DOM layout bboxes
  lint        Run deterministic layout, asset, and targetId checks across scenes
  validate    Compile & validate an .oui script
  audio       Audio tools: meter <media-file> --json (duration + EBU R128 LUFS)
  tts         Synthesize Edge-TTS or ElevenLabs voiceover + words.json timings
  subtitles   Build SubtitleTrack cues from a words.json file
  doctor      Check Chrome, FFmpeg filters, Monid key presence, and .kintax/ access
  schema      Output OpenUI Lang v2 system prompt or --json component catalog
  mcp         Start stdio MCP server
  assets      Search or resolve catalog SFX, BGM, icons, vectors, and textures
  voiceover   Generate Edge-TTS narration + word-level timestamps
  transcribe  Transcribe audio/video with Whisper word-level timestamps
  cache       Inspect or clean ~/.kintax/cache (status | clean)
  setup       Verify environment, register kintax MCP, or run 'setup monid'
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
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")
	pos, err := parseFlexibleFlags(fs, args, map[string]bool{"asset-dir": true, "min-version": true})
	if err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, *minVersion); err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax validate <script.oui> [--asset-dir <dir>] [--min-version <v>] [--json]")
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
		if *asJSON {
			return silentExitError{code: 1}
		}
		return fmt.Errorf("validation failed with %d error(s)", len(res.Errors))
	}
	return nil
}

type stillCLIOptions struct {
	File       string
	Timestamps []float64
	OutDir     string
	Aspect     string
	AssetDir   string
	Sidecar    bool
	Annotate   bool
	AsJSON     bool
	MinVersion string
}

func parseStillArgs(args []string) (*stillCLIOptions, error) {
	fs := flag.NewFlagSet("still", flag.ContinueOnError)
	atSpec := fs.String("at", "", "comma-separated timestamps in seconds (e.g. 0.5,3.2,36.0)")
	outDir := fs.String("o", ".", "output directory or .png file path (single timestamp)")
	aspect := fs.String("aspect", "", "aspect override (16:9 | 9:16 | 1:1)")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	sidecar := fs.Bool("sidecar", false, "write <prefix>_stills.json sidecar in output directory")
	annotate := fs.Bool("annotate", false, "overlay bounding boxes and id/id:part labels on captured stills")
	asJSON := fs.Bool("json", false, "output JSON")
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"at": true, "o": true, "aspect": true, "asset-dir": true, "min-version": true,
	})
	if err != nil {
		return nil, err
	}
	if len(pos) < 1 || strings.TrimSpace(*atSpec) == "" {
		return nil, fmt.Errorf("usage: kintax still <file.oui> --at <t1,t2,...> -o <outDir|frame.png> [--aspect 16:9|9:16|1:1] [--asset-dir <dir>] [--annotate] [--sidecar] [--json]")
	}
	timestamps, err := render.ParseTimestamps(*atSpec)
	if err != nil {
		return nil, err
	}
	return &stillCLIOptions{
		File:       pos[0],
		Timestamps: timestamps,
		OutDir:     *outDir,
		Aspect:     *aspect,
		AssetDir:   *assetDir,
		Sidecar:    *sidecar,
		Annotate:   *annotate,
		AsJSON:     *asJSON,
		MinVersion: *minVersion,
	}, nil
}

func runStill(args []string) error {
	opts, err := parseStillArgs(args)
	if err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, opts.MinVersion); err != nil {
		return err
	}

	sourceBytes, err := os.ReadFile(opts.File)
	if err != nil {
		return fmt.Errorf("read %q: %w", opts.File, err)
	}

	prefix := strings.TrimSuffix(filepath.Base(opts.File), filepath.Ext(opts.File))
	eng, err := render.NewEngine()
	if err != nil {
		return err
	}
	defer eng.Close()

	res, err := eng.CaptureStills(render.StillOptions{
		OuiSource:    string(sourceBytes),
		FilePrefix:   prefix,
		OutDir:       opts.OutDir,
		Timestamps:   opts.Timestamps,
		Aspect:       opts.Aspect,
		AssetDir:     opts.AssetDir,
		WriteSidecar: opts.Sidecar,
		Annotate:     opts.Annotate,
	})
	if err != nil {
		return err
	}

	if opts.AsJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}

	for _, st := range res.Stills {
		fmt.Printf("Wrote %s (scene=%s #%d, local=%.2fs, global=%.2fs, frame=%d)\n",
			st.File, st.SceneID, st.SceneIndex, st.LocalTime, st.GlobalTime, st.Frame)
	}
	if res.SidecarPath != "" {
		fmt.Printf("Sidecar: %s\n", res.SidecarPath)
	}
	return nil
}

func runInspect(args []string) error {
	fs := flag.NewFlagSet("inspect", flag.ContinueOnError)
	outPath := fs.String("o", "inspect.jpg", "output contact sheet JPEG path")
	frames := fs.Int("frames", 8, "number of frames to sample")
	atSpec := fs.String("at", "", "comma-separated timestamps in seconds (e.g. 1.0,4.5)")
	aspect := fs.String("aspect", "", "aspect override (16:9 | 9:16 | 1:1)")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	asJSON := fs.Bool("json", false, "output structured __KINTAX_INSPECT__() JSON instead of JPEG contact sheet")
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")
	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"o": true, "frames": true, "at": true, "aspect": true, "asset-dir": true, "min-version": true,
	})
	if err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, *minVersion); err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax inspect <script.oui> [--at <t1,t2,...>] [--json] [-o inspect.jpg] [--frames 8] [--aspect 16:9|9:16|1:1] [--asset-dir <dir>]")
	}

	var timestamps []float64
	if strings.TrimSpace(*atSpec) != "" {
		timestamps, err = render.ParseTimestamps(*atSpec)
		if err != nil {
			return err
		}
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

	if *asJSON {
		bundle, err := eng.InspectLayout(render.InspectLayoutOptions{
			OuiSource:  string(sourceBytes),
			File:       pos[0],
			Timestamps: timestamps,
			Aspect:     *aspect,
			AssetDir:   *assetDir,
		})
		if err != nil {
			return err
		}
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(bundle)
	}

	res, err := eng.Inspect(render.InspectOptions{
		OuiSource:  string(sourceBytes),
		Aspect:     *aspect,
		Frames:     *frames,
		Timestamps: timestamps,
		AssetDir:   *assetDir,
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

func runLint(args []string) error {
	fs := flag.NewFlagSet("lint", flag.ContinueOnError)
	layout := fs.Bool("layout", true, "run deterministic layout checks across all scenes")
	strict := fs.Bool("strict", false, "exit non-zero if any layout/asset/target errors are found")
	aspect := fs.String("aspect", "", "aspect override (16:9 | 9:16 | 1:1)")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	asJSON := fs.Bool("json", false, "output JSON")
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"aspect": true, "asset-dir": true, "min-version": true,
	})
	if err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, *minVersion); err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax lint <file.oui> --layout [--strict] [--aspect 16:9|9:16|1:1] [--asset-dir <dir>] [--json]")
	}
	_ = *layout

	sourceBytes, err := os.ReadFile(pos[0])
	if err != nil {
		return fmt.Errorf("read %q: %w", pos[0], err)
	}

	eng, err := render.NewEngine()
	if err != nil {
		return err
	}
	defer eng.Close()

	res, err := eng.LintLayout(render.LintOptions{
		OuiSource: string(sourceBytes),
		File:      pos[0],
		Strict:    *strict,
		Aspect:    *aspect,
		AssetDir:  *assetDir,
	})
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
		status := "PASS"
		if !res.Passed {
			status = "FAIL"
		}
		fmt.Printf("Lint %s: %s (%d scenes, %d frames, %dx%d, %d error(s), %d warning(s))\n",
			res.File, status, res.ScenesChecked, res.FramesChecked, res.Width, res.Height,
			len(res.Errors), len(res.Warnings))
		for _, e := range res.Errors {
			fmt.Printf("  [ERR  %s] scene=%s t=%.2fs %v: %s\n", e.Code, e.SceneID, e.Time, e.IDs, e.Message)
		}
		for _, w := range res.Warnings {
			fmt.Printf("  [WARN %s] scene=%s t=%.2fs %v: %s\n", w.Code, w.SceneID, w.Time, w.IDs, w.Message)
		}
	}

	if *strict && !res.Passed {
		if *asJSON {
			return silentExitError{code: 1}
		}
		return fmt.Errorf("layout lint failed with %d error(s)", len(res.Errors))
	}
	return nil
}

func runDoctor(args []string) error {
	fs := flag.NewFlagSet("doctor", flag.ContinueOnError)
	asJSON := fs.Bool("json", false, "output JSON")
	if _, err := parseFlexibleFlags(fs, args, map[string]bool{}); err != nil {
		return err
	}

	report := render.RunDoctor(version)
	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		if err := enc.Encode(report); err != nil {
			return err
		}
	} else {
		fmt.Printf("Kintax Doctor v%s (%s/%s, %s)\n", report.Version, report.OS, report.Arch, report.GoVersion)
		if report.Browser.OK {
			fmt.Printf("  [OK]      Browser: %s (%s)\n", report.Browser.Path, report.Browser.Version)
		} else {
			fmt.Printf("  [MISSING] Browser: %s\n", report.Browser.Error)
		}
		if report.FFmpeg.OK {
			fmt.Printf("  [OK]      FFmpeg:  %s (sidechaincompress=%v, loudnorm=%v)\n",
				report.FFmpeg.Path, report.FFmpeg.Filters.SidechainCompress, report.FFmpeg.Filters.Loudnorm)
		} else {
			fmt.Printf("  [MISSING] FFmpeg:  %s\n", report.FFmpeg.Error)
		}
		if report.Monid.Configured {
			fmt.Printf("  [OK]      Monid:   configured (source=%s)\n", report.Monid.Source)
		} else {
			fmt.Printf("  [INFO]    Monid:   not configured (optional)\n")
		}
		if report.KintaxDir.Writable {
			fmt.Printf("  [OK]      Storage: %s writable (exists=%v)\n", report.KintaxDir.Path, report.KintaxDir.Exists)
		} else {
			fmt.Printf("  [ERROR]   Storage: %s not writable (%s)\n", report.KintaxDir.Path, report.KintaxDir.Error)
		}
	}

	if !report.OK {
		if *asJSON {
			return silentExitError{code: 1}
		}
		return fmt.Errorf("doctor checks failed")
	}
	return nil
}

func runSchema(args []string) error {
	fs := flag.NewFlagSet("schema", flag.ContinueOnError)
	asJSON := fs.Bool("json", false, "output JSON component catalog + minimum version")
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")
	if _, err := parseFlexibleFlags(fs, args, map[string]bool{"min-version": true}); err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, *minVersion); err != nil {
		return err
	}

	if !*asJSON {
		fmt.Println(mcp.BuildSchemaPrompt(nil))
		return nil
	}

	var catalog map[string]any
	if len(embedassets.SchemaCatalogJSON) > 0 {
		if err := json.Unmarshal(embedassets.SchemaCatalogJSON, &catalog); err != nil {
			return fmt.Errorf("parse embedded schema catalog: %w", err)
		}
	}
	if catalog == nil {
		catalog = map[string]any{}
	}
	catalog["binaryVersion"] = version
	if minV, ok := catalog["minVersion"].(string); ok && minV != "" {
		if err := render.CheckMinVersion(version, minV); err != nil {
			return err
		}
	}

	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(catalog)
}

func runRender(args []string) error {
	fs := flag.NewFlagSet("render", flag.ContinueOnError)
	outPath := fs.String("o", "out.mp4", "output MP4 path")
	aspect := fs.String("aspect", "", "aspect override (16:9 | 9:16 | 1:1)")
	fps := fs.Int("fps", 0, "FPS override")
	voiceover := fs.String("voiceover", "", "voiceover audio file path")
	fitPolicy := fs.String("fit-policy", "pad-audio", "duration mismatch policy (pad-audio | pad-video | trim | strict)")
	sceneID := fs.String("scene", "", "render only the specified scene ID")
	rangeSpec := fs.String("range", "", "render only the time slice startSec:endSec")
	draft := fs.Bool("draft", false, "draft mode (scale=0.5, fps=15 unless overridden)")
	scale := fs.Float64("scale", 0, "resolution scale multiplier (e.g. 0.5 for 540p draft)")
	motionBlur := fs.Int("motion-blur", 0, "streaming sub-frame motion blur samples (0=off, 2-8; bare --motion-blur defaults to 4)")
	cacheDir := fs.String("cache", "", "directory for per-scene MP4 chunk cache")
	chunked := fs.Bool("chunked", false, "render each scene into a cached MP4 chunk and concatenate via FFmpeg (auto-enabled > 45s)")
	resume := fs.Bool("resume", false, "reuse unchanged cached scene MP4 chunks")
	progress := fs.Bool("progress", false, "emit newline-delimited JSON progress events when combined with --json")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	cleanCache := fs.Bool("clean-cache", false, "clean ~/.kintax/cache after render completes")
	asJSON := fs.Bool("json", false, "output JSON summary")
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")

	normArgs := make([]string, 0, len(args))
	for i := 0; i < len(args); i++ {
		if args[i] == "--motion-blur" && (i+1 >= len(args) || strings.HasPrefix(args[i+1], "-") || strings.HasSuffix(args[i+1], ".oui")) {
			normArgs = append(normArgs, "--motion-blur=4")
			continue
		}
		normArgs = append(normArgs, args[i])
	}

	pos, err := parseFlexibleFlags(fs, normArgs, map[string]bool{
		"o": true, "aspect": true, "fps": true, "voiceover": true,
		"fit-policy": true, "scene": true, "range": true, "scale": true, "motion-blur": true, "cache": true,
		"asset-dir": true, "min-version": true,
	})
	if err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, *minVersion); err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax render <script.oui> -o <out.mp4> [--aspect ...] [--fps ...] [--voiceover <audio>] [--fit-policy pad-audio|pad-video|trim|strict] [--scene <id>] [--range <start:end>] [--draft] [--scale <f>] [--motion-blur [4]] [--cache <dir>] [--chunked] [--resume] [--progress] [--json]")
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
	var progressEvtCb func(ev render.RenderProgressEvent)
	if *progress && *asJSON {
		ndEnc := json.NewEncoder(os.Stdout)
		progressEvtCb = func(ev render.RenderProgressEvent) {
			_ = ndEnc.Encode(ev)
		}
	} else if !*asJSON {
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
		FitPolicy:     *fitPolicy,
		Scene:         *sceneID,
		Range:         *rangeSpec,
		Draft:         *draft,
		Scale:         *scale,
		MotionBlur:    *motionBlur,
		CacheDir:      *cacheDir,
		Chunked:       *chunked,
		Resume:        *resume,
		Progress:      *progress,
		AssetDir:      *assetDir,
		CleanCache:    *cleanCache,
		OnProgress:    progressCb,
		OnProgressEvt: progressEvtCb,
	})
	if err != nil {
		return err
	}

	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		if !*progress {
			enc.SetIndent("", "  ")
		}
		return enc.Encode(res)
	}

	fmt.Printf("Rendered %s (%dx%d @ %dfps, %d frames, %.2fs, %d audio cues, %.2f MB) in %.2fs\n",
		res.OutputPath, res.Width, res.Height, res.FPS, res.TotalFrames, res.Duration,
		res.AudioCuesMixed, float64(res.OutputBytes)/(1024.0*1024.0), float64(res.RenderTimeMs)/1000.0)
	return nil
}

func runClip(args []string) error {
	fs := flag.NewFlagSet("clip", flag.ContinueOnError)
	outPath := fs.String("o", "", "output .oui project path")
	renderOut := fs.String("render", "", "immediately render generated .oui to MP4 path")
	aspect := fs.String("aspect", "9:16", "target aspect ratio (9:16 | 16:9 | 1:1)")
	theme := fs.String("theme", "midnight-saas", "theme name for generated .oui project")
	captionStyle := fs.String("caption-style", "hormozi", "WordHighlightCaptions style (hormozi | clean-pill | neon-pop | karaoke-bar | editorial)")
	trimSilence := fs.Bool("trim-silence", false, "detect silence intervals and emit trimmed VideoClip segments")
	autoZoom := fs.Bool("auto-zoom", false, "emit Camera keyframes (1.0 -> 1.12 -> 1.0) and autoSfx cues")
	assetDir := fs.String("asset-dir", "", "project directory containing assets.lock.json")
	asJSON := fs.Bool("json", false, "output JSON summary")
	minVersion := fs.String("min-version", "", "minimum required kintax binary version")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"o": true, "render": true, "aspect": true, "theme": true,
		"caption-style": true, "asset-dir": true, "min-version": true,
	})
	if err != nil {
		return err
	}
	if err := render.CheckMinVersion(version, *minVersion); err != nil {
		return err
	}
	if len(pos) < 1 {
		return fmt.Errorf("usage: kintax clip <input.mp4> -o <out.oui> [--render <out.mp4>] [--aspect 9:16|16:9|1:1] [--caption-style hormozi|clean-pill|neon-pop] [--trim-silence] [--auto-zoom] [--theme <name>] [--json]")
	}

	res, err := render.BuildClipProject(render.ClipOptions{
		InputPath:     pos[0],
		OutputOUIPath: *outPath,
		RenderOutPath: *renderOut,
		Aspect:        *aspect,
		Theme:         *theme,
		CaptionStyle:  *captionStyle,
		TrimSilence:   *trimSilence,
		AutoZoom:      *autoZoom,
		AssetDir:      *assetDir,
	})
	if err != nil {
		return err
	}

	for _, w := range res.Warnings {
		fmt.Fprintf(os.Stderr, "warning: %s\n", w)
	}

	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}

	fmt.Printf("Wrote %s (%s, %.2fs -> %.2fs, %d segment(s), %d word cue(s), style=%s)\n",
		res.OutputOUIPath, res.Aspect, res.SourceDuration, res.OutputDuration,
		res.SegmentCount, res.WordCount, res.CaptionStyle)
	if res.RenderOutPath != "" {
		fmt.Printf("Rendered %s (%.2f MB) in %.2fs\n",
			res.RenderOutPath, float64(res.RenderedBytes)/(1024.0*1024.0), float64(res.RenderDurationMs)/1000.0)
	}
	return nil
}

func runAudio(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("usage: kintax audio meter <media-file> [--json]")
	}
	switch args[0] {
	case "help", "--help", "-h":
		fmt.Println("usage: kintax audio meter <media-file> [--json]")
		return nil
	case "meter":
		fs := flag.NewFlagSet("audio meter", flag.ContinueOnError)
		asJSON := fs.Bool("json", false, "output JSON")
		pos, err := parseFlexibleFlags(fs, args[1:], map[string]bool{})
		if err != nil {
			return err
		}
		if len(pos) < 1 {
			return fmt.Errorf("usage: kintax audio meter <media-file> [--json]")
		}
		res, err := render.MeterMediaFile(pos[0])
		if err != nil {
			return err
		}
		if *asJSON {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			return enc.Encode(res)
		}
		fmt.Printf("Meter %s: dur=%.2fs (video=%.2fs audio=%.2fs) | LUFS=%.2f | TP=%.2f dBFS | LRA=%.2f LU | broadcastPass=%v\n",
			res.File, res.DurationSec, res.VideoDurationSec, res.AudioDurationSec,
			res.IntegratedLufs, res.TruePeakDbfs, res.LraLu, res.PassBroadcastTarget)
		return nil

	default:
		return fmt.Errorf("unknown audio subcommand %q (expected meter)", args[0])
	}
}

func runTTS(args []string) error {
	fs := flag.NewFlagSet("tts", flag.ContinueOnError)
	provider := fs.String("provider", tts.ProviderEdge, "TTS provider (edge | elevenlabs)")
	voiceName := fs.String("voice", "", "voice ID/name")
	text := fs.String("text", "", "narration text")
	scriptFile := fs.String("script", "", "path to narration text file")
	outPath := fs.String("out", "vo.mp3", "output MP3 path")
	wordsOut := fs.String("words-out", "", "output words.json path")
	asJSON := fs.Bool("json", false, "output JSON")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"provider": true, "voice": true, "text": true, "script": true, "out": true, "words-out": true,
	})
	if err != nil {
		return err
	}

	inputText := strings.TrimSpace(*text)
	if inputText == "" && strings.TrimSpace(*scriptFile) != "" {
		b, readErr := os.ReadFile(*scriptFile)
		if readErr != nil {
			return fmt.Errorf("read script %q: %w", *scriptFile, readErr)
		}
		inputText = strings.TrimSpace(string(b))
	}
	if inputText == "" && len(pos) > 0 {
		inputText = strings.TrimSpace(strings.Join(pos, " "))
	}
	if inputText == "" {
		return fmt.Errorf("usage: kintax tts --provider <edge|elevenlabs> --voice <voice> (--text \"...\" | --script <file>) --out <vo.mp3> [--words-out <words.json>] [--json]")
	}

	res, err := tts.Synthesize(tts.Request{
		Provider:     *provider,
		Voice:        *voiceName,
		Text:         inputText,
		OutPath:      *outPath,
		WordsOutPath: *wordsOut,
	})
	if err != nil {
		return err
	}

	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}
	fmt.Printf("TTS (%s, %s) -> %s + %s (%.2fs, %d words, %d subtitle cues)\n",
		res.Provider, res.Voice, res.AudioPath, res.WordsPath, res.Duration, len(res.Words), len(res.SubtitleCues))
	return nil
}

func runSubtitles(args []string) error {
	fs := flag.NewFlagSet("subtitles", flag.ContinueOnError)
	fromWords := fs.String("from-words", "", "path to words.json")
	maxWords := fs.Int("max-words", 4, "maximum words per subtitle cue")
	asJSON := fs.Bool("json", false, "output JSON")

	pos, err := parseFlexibleFlags(fs, args, map[string]bool{
		"from-words": true, "max-words": true,
	})
	if err != nil {
		return err
	}
	wordsPath := strings.TrimSpace(*fromWords)
	if wordsPath == "" && len(pos) > 0 {
		wordsPath = pos[0]
	}
	if wordsPath == "" {
		return fmt.Errorf("usage: kintax subtitles --from-words <words.json> [--max-words 4] [--json]")
	}

	res, err := tts.SubtitlesFromWordsFile(wordsPath, *maxWords)
	if err != nil {
		return err
	}
	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(res)
	}
	fmt.Println(res.OpenUICode)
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
	case "help", "--help", "-h":
		fmt.Println("usage: kintax cache <status|clean> [--json]")
		return nil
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
	case "help", "--help", "-h":
		fmt.Println("usage: kintax assets <search|add|replace|list|fetch> [options]")
		return nil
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
