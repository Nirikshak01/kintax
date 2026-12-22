package mcp

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	embedassets "github.com/Nirikshak01/kintax/internal/embed"
	"github.com/Nirikshak01/kintax/internal/render"
	"github.com/Nirikshak01/kintax/internal/tts"
	"github.com/Nirikshak01/kintax/internal/voice"
)

const (
	protocolVersion = "2024-11-05"
	skillURI        = "kintax://skill"
	serverVersion   = "3.4.8"
)

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type contentBlock struct {
	Type     string `json:"type"`
	Text     string `json:"text,omitempty"`
	Data     string `json:"data,omitempty"`
	MimeType string `json:"mimeType,omitempty"`
}

type toolCallResult struct {
	Content []contentBlock `json:"content"`
	IsError bool           `json:"isError,omitempty"`
}

// Server implements a JSON-RPC 2.0 stdio MCP server exposing all 16 Kintax tools
// and the kintax://skill resource. All diagnostics log strictly to stderr.
type Server struct {
	engine *render.Engine
	assets *assets.Manager
}

// NewServer initializes the MCP server with a warm asset manager and lazy render engine.
func NewServer() (*Server, error) {
	mgr, err := assets.NewManager("", nil)
	if err != nil {
		return nil, err
	}
	return &Server{
		assets: mgr,
	}, nil
}

// Close cleans up any open headless browser / HTTP server.
func (s *Server) Close() {
	if s.engine != nil {
		s.engine.Close()
		s.engine = nil
	}
}

func (s *Server) ensureEngine() (*render.Engine, error) {
	if s.engine != nil {
		return s.engine, nil
	}
	eng, err := render.NewEngine()
	if err != nil {
		return nil, err
	}
	s.engine = eng
	return eng, nil
}

// ServeStdio reads JSON-RPC 2.0 requests from in and writes responses to out.
func (s *Server) ServeStdio(in io.Reader, out io.Writer) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 64*1024), 16*1024*1024)
	enc := json.NewEncoder(out)

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}

		var req rpcRequest
		if err := json.Unmarshal([]byte(line), &req); err != nil {
			_ = enc.Encode(rpcResponse{
				JSONRPC: "2.0",
				Error:   &rpcError{Code: -32700, Message: "parse error: " + err.Error()},
			})
			continue
		}

		// Notifications have no id and expect no response.
		if len(req.ID) == 0 || string(req.ID) == "null" {
			continue
		}

		resp := s.handleRequest(req)
		if err := enc.Encode(resp); err != nil {
			fmt.Fprintf(os.Stderr, "kintax mcp write error: %v\n", err)
			return err
		}
	}

	if err := scanner.Err(); err != nil {
		return fmt.Errorf("stdin read error: %w", err)
	}
	return nil
}

func (s *Server) handleRequest(req rpcRequest) rpcResponse {
	switch req.Method {
	case "initialize":
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"protocolVersion": protocolVersion,
				"capabilities": map[string]any{
					"tools":     map[string]any{},
					"resources": map[string]any{},
				},
				"serverInfo": map[string]any{
					"name":       "kintax",
					"title":      "Kintax",
					"version":    serverVersion,
					"websiteUrl": "https://kintax.pages.dev",
					"icons": []map[string]any{
						{
							"src":      "https://kintax-mcp.kintax-mcp.workers.dev/icon.svg",
							"mimeType": "image/svg+xml",
							"sizes":    []string{"any"},
						},
					},
				},
			},
		}

	case "ping":
		return rpcResponse{JSONRPC: "2.0", ID: req.ID, Result: map[string]any{}}

	case "resources/list":
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"resources": []map[string]any{
					{
						"uri":         skillURI,
						"name":        "Kintax Motion Director Skill (SKILL.md)",
						"description": "Motion choreography, pacing, layout cadence, and self-QA rules for Kintax v2.",
						"mimeType":    "text/markdown",
					},
				},
			},
		}

	case "resources/read":
		var params struct {
			URI string `json:"uri"`
		}
		_ = json.Unmarshal(req.Params, &params)
		if params.URI != skillURI {
			return rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &rpcError{Code: -32602, Message: fmt.Sprintf("unknown resource URI %q", params.URI)},
			}
		}
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"contents": []map[string]any{
					{
						"uri":      skillURI,
						"mimeType": "text/markdown",
						"text":     string(embedassets.SkillMarkdown),
					},
				},
			},
		}

	case "tools/list":
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"tools": toolDefinitions(),
			},
		}

	case "tools/call":
		var params struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if err := json.Unmarshal(req.Params, &params); err != nil {
			return rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &rpcError{Code: -32602, Message: "invalid tools/call params"},
			}
		}
		res := s.callTool(params.Name, params.Arguments)
		return rpcResponse{JSONRPC: "2.0", ID: req.ID, Result: res}

	default:
		return rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   &rpcError{Code: -32601, Message: fmt.Sprintf("method %q not found", req.Method)},
		}
	}
}

func (s *Server) callTool(name string, rawArgs json.RawMessage) toolCallResult {
	switch name {
	case "kintax_schema":
		var args struct {
			Format        string `json:"format"`
			KintaxVersion string `json:"kintax_version"`
		}
		if len(rawArgs) > 0 {
			_ = json.Unmarshal(rawArgs, &args)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		if strings.EqualFold(strings.TrimSpace(args.Format), "json") {
			var catalog map[string]any
			if len(embedassets.SchemaCatalogJSON) > 0 {
				if err := json.Unmarshal(embedassets.SchemaCatalogJSON, &catalog); err != nil {
					return errResult(err)
				}
			}
			if catalog == nil {
				catalog = map[string]any{}
			}
			catalog["binaryVersion"] = serverVersion
			b, _ := json.MarshalIndent(catalog, "", "  ")
			return toolCallResult{
				Content: []contentBlock{{Type: "text", Text: string(b)}},
			}
		}
		return toolCallResult{
			Content: []contentBlock{{
				Type: "text",
				Text: BuildSchemaPrompt(s.assets.Manifest),
			}},
		}

	case "kintax_assets":
		var args struct {
			Kind  string `json:"kind"`
			Query string `json:"query"`
			Limit int    `json:"limit"`
		}
		_ = json.Unmarshal(rawArgs, &args)
		results := s.assets.Search(args.Query, args.Kind)
		if args.Limit > 0 && args.Limit < len(results) {
			results = results[:args.Limit]
		}
		b, _ := json.MarshalIndent(results, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_assets_add":
		var args struct {
			Source   string `json:"source"`
			ID       string `json:"id"`
			AssetDir string `json:"assetDir"`
			Replace  bool   `json:"replace"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		reg := assets.NewRegistry(args.AssetDir)
		entry, err := reg.Add(args.ID, args.Source, assets.AddOptions{Replace: args.Replace})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(entry, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_assets_list":
		var args struct {
			AssetDir string `json:"assetDir"`
		}
		_ = json.Unmarshal(rawArgs, &args)
		reg := assets.NewRegistry(args.AssetDir)
		entries, err := reg.List()
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(entries, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_assets_fetch":
		var args struct {
			Provider string `json:"provider"`
			Query    string `json:"query"`
			Type     string `json:"type"`
			ID       string `json:"id"`
			AssetDir string `json:"assetDir"`
			Replace  bool   `json:"replace"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.Provider != "" && !strings.EqualFold(args.Provider, "monid") {
			return errResult(fmt.Errorf("unsupported provider %q (only \"monid\" is supported)", args.Provider))
		}
		client, err := assets.NewMonidClient("")
		if err != nil {
			return errResult(err)
		}
		reg := assets.NewRegistry(args.AssetDir)
		ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		defer cancel()
		entry, err := client.FetchAsset(ctx, reg, assets.MonidFetchRequest{
			ID:      args.ID,
			Query:   args.Query,
			Type:    args.Type,
			Replace: args.Replace,
		})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(entry, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_voiceover":
		var args struct {
			Text       string `json:"text"`
			Voice      string `json:"voice"`
			OutputPath string `json:"output_path"`
			MediaPath  string `json:"media_path"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		var res *voice.VoiceoverResult
		var err error
		if strings.TrimSpace(args.MediaPath) != "" {
			res, err = voice.Transcribe(args.MediaPath)
		} else {
			res, err = voice.Synthesize(args.Text, args.Voice, args.OutputPath)
		}
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_validate":
		var args struct {
			OuiSource string `json:"ouiSource"`
			FilePath  string `json:"filePath"`
			AssetDir  string `json:"assetDir"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		src, err := resolveOuiInput(args.OuiSource, args.FilePath)
		if err != nil {
			return errResult(err)
		}
		eng, err := s.ensureEngine()
		if err != nil {
			return errResult(err)
		}
		res, err := eng.ValidateWithAssetDir(src, args.AssetDir)
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
			IsError: !res.Valid,
		}

	case "kintax_inspect":
		var args struct {
			OuiSource  string            `json:"ouiSource"`
			FilePath   string            `json:"filePath"`
			Aspect     string            `json:"aspect"`
			Frames     int               `json:"frames"`
			OutputPath string            `json:"outputPath"`
			AssetDir   string            `json:"assetDir"`
			AssetMap   map[string]string `json:"assetMap"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		src, err := resolveOuiInput(args.OuiSource, args.FilePath)
		if err != nil {
			return errResult(err)
		}
		eng, err := s.ensureEngine()
		if err != nil {
			return errResult(err)
		}
		res, err := eng.Inspect(render.InspectOptions{
			OuiSource: src,
			Aspect:    args.Aspect,
			Frames:    args.Frames,
			AssetDir:  args.AssetDir,
			AssetMap:  args.AssetMap,
		})
		if err != nil {
			return errResult(err)
		}

		outPath := strings.TrimSpace(args.OutputPath)
		if outPath == "" {
			outPath = filepath.Join(s.assets.CacheDir, "inspect", fmt.Sprintf("sheet_%d.jpg", time.Now().UnixMilli()))
		}
		if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err == nil {
			_ = os.WriteFile(outPath, res.SheetJPEG, 0o644)
		}

		summary, _ := json.MarshalIndent(map[string]any{
			"outputPath": outPath,
			"timestamps": res.Timestamps,
			"width":      res.Width,
			"height":     res.Height,
			"duration":   res.Duration,
			"aspect":     res.Aspect,
			"theme":      res.Theme,
			"sceneCount": res.SceneCount,
			"warnings":   res.Warnings,
			"errors":     res.Errors,
		}, "", "  ")

		return toolCallResult{
			Content: []contentBlock{
				{Type: "text", Text: string(summary)},
				{
					Type:     "image",
					Data:     base64.StdEncoding.EncodeToString(res.SheetJPEG),
					MimeType: "image/jpeg",
				},
			},
		}

	case "kintax_render":
		var args struct {
			OuiSource     string            `json:"ouiSource"`
			FilePath      string            `json:"filePath"`
			OutputPath    string            `json:"outputPath"`
			Aspect        string            `json:"aspect"`
			FPS           int               `json:"fps"`
			VoiceoverPath string            `json:"voiceover_path"`
			FitPolicy     string            `json:"fitPolicy"`
			Scene         string            `json:"scene"`
			Range         string            `json:"range"`
			Draft         bool              `json:"draft"`
			Scale         float64           `json:"scale"`
			Cache         string            `json:"cache"`
			Resume        bool              `json:"resume"`
			CleanCache    bool              `json:"clean_cache"`
			AssetDir      string            `json:"assetDir"`
			AssetMap      map[string]string `json:"assetMap"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		src, err := resolveOuiInput(args.OuiSource, args.FilePath)
		if err != nil {
			return errResult(err)
		}
		outPath := strings.TrimSpace(args.OutputPath)
		if outPath == "" {
			outPath = "kintax_output.mp4"
		}
		eng, err := s.ensureEngine()
		if err != nil {
			return errResult(err)
		}
		res, err := eng.Render(render.RenderOptions{
			OuiSource:     src,
			OutputPath:    outPath,
			Aspect:        args.Aspect,
			FPS:           args.FPS,
			VoiceoverPath: args.VoiceoverPath,
			FitPolicy:     args.FitPolicy,
			Scene:         args.Scene,
			Range:         args.Range,
			Draft:         args.Draft,
			Scale:         args.Scale,
			CacheDir:      args.Cache,
			Resume:        args.Resume,
			AssetDir:      args.AssetDir,
			AssetMap:      args.AssetMap,
			CleanCache:    args.CleanCache,
		})
		if err != nil {
			return errResult(err)
		}
		summary, _ := json.MarshalIndent(map[string]any{
			"outputPath":      res.OutputPath,
			"sizeMB":          float64(res.OutputBytes) / (1024.0 * 1024.0),
			"duration":        res.Duration,
			"totalFrames":     res.TotalFrames,
			"width":           res.Width,
			"height":          res.Height,
			"fps":             res.FPS,
			"fitPolicy":       res.FitPolicy,
			"audioFitWarning": res.AudioFitWarning,
			"cachedScenes":    res.CachedScenes,
			"renderedScenes":  res.RenderedScenes,
			"audioCuesMixed":  res.AudioCuesMixed,
			"bgmResolved":     res.BGMResolved,
			"renderTimeMs":    res.RenderTimeMs,
		}, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(summary)}},
		}

	case "kintax_clip":
		var args struct {
			InputPath     string `json:"inputPath"`
			OutputOUIPath string `json:"outputOuiPath"`
			RenderOutPath string `json:"renderOutPath"`
			Aspect        string `json:"aspect"`
			Theme         string `json:"theme"`
			CaptionStyle  string `json:"captionStyle"`
			TrimSilence   bool   `json:"trimSilence"`
			AutoZoom      bool   `json:"autoZoom"`
			AssetDir      string `json:"assetDir"`
			KintaxVersion string `json:"kintax_version"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		res, err := render.BuildClipProject(render.ClipOptions{
			InputPath:     args.InputPath,
			OutputOUIPath: args.OutputOUIPath,
			RenderOutPath: args.RenderOutPath,
			Aspect:        args.Aspect,
			Theme:         args.Theme,
			CaptionStyle:  args.CaptionStyle,
			TrimSilence:   args.TrimSilence,
			AutoZoom:      args.AutoZoom,
			AssetDir:      args.AssetDir,
		})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_audio_meter":
		var args struct {
			File          string `json:"file"`
			FilePath      string `json:"filePath"`
			KintaxVersion string `json:"kintax_version"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		target := firstNonEmpty(args.File, args.FilePath)
		if target == "" {
			return errResult(fmt.Errorf("file or filePath is required"))
		}
		res, err := render.MeterMediaFile(target)
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_tts":
		var args struct {
			Provider      string `json:"provider"`
			Voice         string `json:"voice"`
			Text          string `json:"text"`
			ScriptPath    string `json:"scriptPath"`
			OutPath       string `json:"outPath"`
			WordsOutPath  string `json:"wordsOutPath"`
			KintaxVersion string `json:"kintax_version"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		txt := strings.TrimSpace(args.Text)
		if txt == "" && strings.TrimSpace(args.ScriptPath) != "" {
			b, err := os.ReadFile(args.ScriptPath)
			if err != nil {
				return errResult(fmt.Errorf("read script %q: %w", args.ScriptPath, err))
			}
			txt = string(b)
		}
		res, err := tts.Synthesize(tts.Request{
			Provider:     args.Provider,
			Voice:        args.Voice,
			Text:         txt,
			OutPath:      args.OutPath,
			WordsOutPath: args.WordsOutPath,
		})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_still_at":
		var args struct {
			File          string            `json:"file"`
			FilePath      string            `json:"filePath"`
			OuiSource     string            `json:"ouiSource"`
			Timestamps    []float64         `json:"timestamps"`
			OutDir        string            `json:"outDir"`
			Aspect        string            `json:"aspect"`
			AssetDir      string            `json:"assetDir"`
			AssetMap      map[string]string `json:"assetMap"`
			Sidecar       bool              `json:"sidecar"`
			KintaxVersion string            `json:"kintax_version"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		fileRef := firstNonEmpty(args.File, args.FilePath)
		src, err := resolveOuiInput(args.OuiSource, fileRef)
		if err != nil {
			return errResult(err)
		}
		if len(args.Timestamps) == 0 {
			return errResult(fmt.Errorf("timestamps array is required"))
		}
		prefix := "kintax"
		if strings.TrimSpace(fileRef) != "" {
			prefix = strings.TrimSuffix(filepath.Base(fileRef), filepath.Ext(fileRef))
		}
		eng, err := s.ensureEngine()
		if err != nil {
			return errResult(err)
		}
		res, err := eng.CaptureStills(render.StillOptions{
			OuiSource:    src,
			FilePrefix:   prefix,
			OutDir:       args.OutDir,
			Timestamps:   args.Timestamps,
			Aspect:       args.Aspect,
			AssetDir:     args.AssetDir,
			AssetMap:     args.AssetMap,
			WriteSidecar: args.Sidecar,
		})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_inspect_layout":
		var args struct {
			File          string            `json:"file"`
			FilePath      string            `json:"filePath"`
			OuiSource     string            `json:"ouiSource"`
			Timestamps    []float64         `json:"timestamps"`
			Aspect        string            `json:"aspect"`
			AssetDir      string            `json:"assetDir"`
			AssetMap      map[string]string `json:"assetMap"`
			KintaxVersion string            `json:"kintax_version"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		fileRef := firstNonEmpty(args.File, args.FilePath)
		src, err := resolveOuiInput(args.OuiSource, fileRef)
		if err != nil {
			return errResult(err)
		}
		eng, err := s.ensureEngine()
		if err != nil {
			return errResult(err)
		}
		res, err := eng.InspectLayout(render.InspectLayoutOptions{
			OuiSource:  src,
			File:       fileRef,
			Timestamps: args.Timestamps,
			Aspect:     args.Aspect,
			AssetDir:   args.AssetDir,
			AssetMap:   args.AssetMap,
		})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
		}

	case "kintax_lint_layout":
		var args struct {
			File          string            `json:"file"`
			FilePath      string            `json:"filePath"`
			OuiSource     string            `json:"ouiSource"`
			Strict        bool              `json:"strict"`
			Aspect        string            `json:"aspect"`
			AssetDir      string            `json:"assetDir"`
			AssetMap      map[string]string `json:"assetMap"`
			KintaxVersion string            `json:"kintax_version"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		fileRef := firstNonEmpty(args.File, args.FilePath)
		src, err := resolveOuiInput(args.OuiSource, fileRef)
		if err != nil {
			return errResult(err)
		}
		eng, err := s.ensureEngine()
		if err != nil {
			return errResult(err)
		}
		res, err := eng.LintLayout(render.LintOptions{
			OuiSource: src,
			File:      fileRef,
			Strict:    args.Strict,
			Aspect:    args.Aspect,
			AssetDir:  args.AssetDir,
			AssetMap:  args.AssetMap,
		})
		if err != nil {
			return errResult(err)
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
			IsError: args.Strict && !res.Passed,
		}

	case "kintax_doctor":
		var args struct {
			KintaxVersion string `json:"kintax_version"`
		}
		if len(rawArgs) > 0 {
			_ = json.Unmarshal(rawArgs, &args)
		}
		if err := render.CheckMinVersion(serverVersion, args.KintaxVersion); err != nil {
			return errResult(err)
		}
		report := render.RunDoctor(serverVersion)
		b, _ := json.MarshalIndent(report, "", "  ")
		return toolCallResult{
			Content: []contentBlock{{Type: "text", Text: string(b)}},
			IsError: !report.OK,
		}

	default:
		return errResult(fmt.Errorf("unknown tool %q", name))
	}
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func resolveOuiInput(ouiSource, filePath string) (string, error) {
	if strings.TrimSpace(ouiSource) != "" {
		return ouiSource, nil
	}
	if strings.TrimSpace(filePath) != "" {
		b, err := os.ReadFile(filePath)
		if err != nil {
			return "", fmt.Errorf("read %q: %w", filePath, err)
		}
		return string(b), nil
	}
	return "", fmt.Errorf("either ouiSource or filePath is required")
}

func errResult(err error) toolCallResult {
	return toolCallResult{
		Content: []contentBlock{{Type: "text", Text: err.Error()}},
		IsError: true,
	}
}

func toolDefinitions() []map[string]any {
	return []map[string]any{
		{
			"name":        "kintax_schema",
			"description": "Returns the OpenUI Lang v3.4.8 specification, 73-component cheat-sheet (23 effects, 32 transitions, 28 enters, Camera v2, morphId, VideoClip v2, autoSfx, unified parts), or JSON catalog + minimum version.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"format":         map[string]any{"type": "string", "enum": []string{"text", "json"}},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_assets",
			"description": "Searches Kintax's lazy-cached catalog (SFX, BGM, icons, vectors, textures, TTS voices) returning compact IDs and metadata.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"kind":  map[string]any{"type": "string", "enum": []string{"sfx", "bgm", "icons", "vectors", "textures", "voices"}},
					"query": map[string]any{"type": "string"},
					"limit": map[string]any{"type": "integer", "minimum": 1, "maximum": 10},
				},
			},
		},
		{
			"name":        "kintax_assets_add",
			"description": "Copies or downloads a local file or URL into .kintax/assets/, hashes with sha256, and registers it in assets.lock.json for asset://<id> use.",
			"inputSchema": map[string]any{
				"type":     "object",
				"required": []string{"source", "id"},
				"properties": map[string]any{
					"source":   map[string]any{"type": "string"},
					"id":       map[string]any{"type": "string"},
					"assetDir": map[string]any{"type": "string"},
					"replace":  map[string]any{"type": "boolean"},
				},
			},
		},
		{
			"name":        "kintax_assets_list",
			"description": "Lists all external assets locked in assets.lock.json.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"assetDir": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_assets_fetch",
			"description": "Fetches an external asset via Monid (image, logo, icon, audio, brand), saves it to .kintax/assets/, and registers it in assets.lock.json.",
			"inputSchema": map[string]any{
				"type":     "object",
				"required": []string{"query", "id"},
				"properties": map[string]any{
					"provider": map[string]any{"type": "string", "enum": []string{"monid"}},
					"query":    map[string]any{"type": "string"},
					"type":     map[string]any{"type": "string", "enum": []string{"image", "logo", "icon", "audio", "brand"}},
					"id":       map[string]any{"type": "string"},
					"assetDir": map[string]any{"type": "string"},
					"replace":  map[string]any{"type": "boolean"},
				},
			},
		},
		{
			"name":        "kintax_voiceover",
			"description": "Synthesizes Edge-TTS voiceover MP3 (or transcribes media_path via Whisper) and returns audio_path, duration, and word-timed subtitle_cues for SubtitleTrack.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"text":        map[string]any{"type": "string"},
					"voice":       map[string]any{"type": "string"},
					"output_path": map[string]any{"type": "string"},
					"media_path":  map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_validate",
			"description": "Compiles and validates an OpenUI Lang v2 script (.oui) in the headless stage, returning errors, warnings, duration, audioCues, and imageAssets.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"ouiSource": map[string]any{"type": "string"},
					"filePath":  map[string]any{"type": "string"},
					"assetDir":  map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_inspect",
			"description": "Renders an 8-frame 4x2 contact sheet JPEG in RAM and returns both the saved path and base64 image block for visual QA.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"ouiSource":  map[string]any{"type": "string"},
					"filePath":   map[string]any{"type": "string"},
					"aspect":     map[string]any{"type": "string", "enum": []string{"16:9", "9:16", "1:1"}},
					"frames":     map[string]any{"type": "integer", "minimum": 1, "maximum": 16},
					"outputPath": map[string]any{"type": "string"},
					"assetDir":   map[string]any{"type": "string"},
					"assetMap":   map[string]any{"type": "object"},
				},
			},
		},
		{
			"name":        "kintax_render",
			"description": "Renders an OpenUI Lang v2 script to MP4 via zero-disk Chromium CDP -> FFmpeg pipe with mixed SFX/AudioCues, BGM, voiceover fit policies, partial windows, draft mode, and scene chunk caching.",
			"inputSchema": map[string]any{
				"type":     "object",
				"required": []string{"outputPath"},
				"properties": map[string]any{
					"ouiSource":      map[string]any{"type": "string"},
					"filePath":       map[string]any{"type": "string"},
					"outputPath":     map[string]any{"type": "string"},
					"aspect":         map[string]any{"type": "string", "enum": []string{"16:9", "9:16", "1:1"}},
					"fps":            map[string]any{"type": "integer"},
					"voiceover_path": map[string]any{"type": "string"},
					"fitPolicy":      map[string]any{"type": "string", "enum": []string{"pad-audio", "pad-video", "trim", "strict"}},
					"scene":          map[string]any{"type": "string"},
					"range":          map[string]any{"type": "string"},
					"draft":          map[string]any{"type": "boolean"},
					"scale":          map[string]any{"type": "number"},
					"cache":          map[string]any{"type": "string"},
					"resume":         map[string]any{"type": "boolean"},
					"clean_cache":    map[string]any{"type": "boolean"},
					"assetDir":       map[string]any{"type": "string"},
					"assetMap":       map[string]any{"type": "object"},
				},
			},
		},
		{
			"name":        "kintax_clip",
			"description": "Converts an input MP4 into an editable OpenUI Lang (.oui) project with optional silencedetect trimming, word-level WordHighlightCaptions transcription, auto-zoom Camera keyframes, autoSfx, and immediate MP4 render.",
			"inputSchema": map[string]any{
				"type":     "object",
				"required": []string{"inputPath"},
				"properties": map[string]any{
					"inputPath":      map[string]any{"type": "string"},
					"outputOuiPath":  map[string]any{"type": "string"},
					"renderOutPath":  map[string]any{"type": "string"},
					"aspect":         map[string]any{"type": "string", "enum": []string{"9:16", "16:9", "1:1"}},
					"theme":          map[string]any{"type": "string"},
					"captionStyle":   map[string]any{"type": "string", "enum": []string{"hormozi", "clean-pill", "neon-pop", "karaoke-bar", "editorial"}},
					"trimSilence":    map[string]any{"type": "boolean"},
					"autoZoom":       map[string]any{"type": "boolean"},
					"assetDir":       map[string]any{"type": "string"},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_audio_meter",
			"description": "Measures media duration, video/audio stream durations, EBU R128 integrated LUFS, true peak dBFS, LRA LU, and broadcast target pass/fail via ffprobe + ffmpeg.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"file":           map[string]any{"type": "string"},
					"filePath":       map[string]any{"type": "string"},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_tts",
			"description": "Synthesizes Edge-TTS or ElevenLabs voiceover MP3 plus exact word-level words.json timestamps and SubtitleTrack cues.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"provider":       map[string]any{"type": "string", "enum": []string{"edge", "elevenlabs"}},
					"voice":          map[string]any{"type": "string"},
					"text":           map[string]any{"type": "string"},
					"scriptPath":     map[string]any{"type": "string"},
					"outPath":        map[string]any{"type": "string"},
					"wordsOutPath":   map[string]any{"type": "string"},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_still_at",
			"description": "Captures exact-timestamp PNG stills in one headless Chromium session with sceneId, localTime, globalTime, and frame metadata.",
			"inputSchema": map[string]any{
				"type":     "object",
				"required": []string{"timestamps"},
				"properties": map[string]any{
					"file":           map[string]any{"type": "string"},
					"filePath":       map[string]any{"type": "string"},
					"ouiSource":      map[string]any{"type": "string"},
					"timestamps":     map[string]any{"type": "array", "items": map[string]any{"type": "number", "minimum": 0}},
					"outDir":         map[string]any{"type": "string"},
					"aspect":         map[string]any{"type": "string", "enum": []string{"16:9", "9:16", "1:1"}},
					"assetDir":       map[string]any{"type": "string"},
					"assetMap":       map[string]any{"type": "object"},
					"sidecar":        map[string]any{"type": "boolean"},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_inspect_layout",
			"description": "Runs window.__KINTAX_INSPECT__() at exact timestamps (or mid/near-end of every scene) returning DOM bboxes, cursor hit-test, collisions, and audit issues.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"file":           map[string]any{"type": "string"},
					"filePath":       map[string]any{"type": "string"},
					"ouiSource":      map[string]any{"type": "string"},
					"timestamps":     map[string]any{"type": "array", "items": map[string]any{"type": "number", "minimum": 0}},
					"aspect":         map[string]any{"type": "string", "enum": []string{"16:9", "9:16", "1:1"}},
					"assetDir":       map[string]any{"type": "string"},
					"assetMap":       map[string]any{"type": "object"},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_lint_layout",
			"description": "Runs deterministic layout, asset://, and targetId checks across mid + near-end frames of every scene, returning pass/fail and structured issues.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"file":           map[string]any{"type": "string"},
					"filePath":       map[string]any{"type": "string"},
					"ouiSource":      map[string]any{"type": "string"},
					"strict":         map[string]any{"type": "boolean"},
					"aspect":         map[string]any{"type": "string", "enum": []string{"16:9", "9:16", "1:1"}},
					"assetDir":       map[string]any{"type": "string"},
					"assetMap":       map[string]any{"type": "object"},
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
		{
			"name":        "kintax_doctor",
			"description": "Checks Chrome/Chromium path & version, FFmpeg & sidechaincompress/loudnorm filters, Monid key presence (status only), and .kintax/ write access.",
			"inputSchema": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"kintax_version": map[string]any{"type": "string"},
				},
			},
		},
	}
}
