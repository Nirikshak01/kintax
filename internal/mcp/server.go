package mcp

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/editor"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
	"github.com/Nirikshak01/kintax/internal/render"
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

// ServeStdio runs a lightweight JSON-RPC 2.0 MCP server over stdin/stdout.
func ServeStdio(in io.Reader, out io.Writer, version string) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 0, 64*1024), 8*1024*1024)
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
		if len(req.ID) == 0 || string(req.ID) == "null" {
			continue
		}
		res, rpcErr := handleMethod(req.Method, req.Params, version)
		_ = enc.Encode(rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result:  res,
			Error:   rpcErr,
		})
	}
	return scanner.Err()
}

func handleMethod(method string, params json.RawMessage, version string) (any, *rpcError) {
	switch method {
	case "initialize":
		return map[string]any{
			"protocolVersion": "2024-11-05",
			"capabilities":    map[string]any{"tools": map[string]any{}},
			"serverInfo":      map[string]any{"name": "kintax", "version": version},
		}, nil

	case "ping":
		return map[string]any{}, nil

	case "tools/list":
		return map[string]any{
			"tools": []map[string]any{
				toolDef("kintax_search_assets", "Fast indexed search across manifest SFX, BGM, fonts, icons, emojis, vectors/mockups, textures, and themes.", map[string]any{
					"type": "object",
					"properties": map[string]any{
						"query":    map[string]any{"type": "string"},
						"type":     map[string]any{"type": "string", "description": "sfx|bgm|font|icon|emoji|vector|texture|theme"},
						"mood":     map[string]any{"type": "string"},
						"category": map[string]any{"type": "string"},
						"limit":    map[string]any{"type": "integer"},
					},
				}),
				toolDef("kintax_pull_assets", "Download and cache starter pack, BGM tracks, fonts, or packs into ~/.kintax/cache.", map[string]any{
					"type": "object",
					"properties": map[string]any{
						"starter":       map[string]any{"type": "boolean"},
						"pack":          map[string]any{"type": "string"},
						"bgm":           map[string]any{"type": "string"},
						"font":          map[string]any{"type": "string"},
						"all_media":     map[string]any{"type": "boolean"},
						"with_local_ai": map[string]any{"type": "boolean"},
					},
				}),
				toolDef("kintax_probe_media", "Inspect resolution, fps, duration, and audio/video streams of a local media file via ffprobe.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"file": map[string]any{"type": "string"}},
					"required":   []string{"file"},
				}),
				toolDef("kintax_schema", "Get KINTAX OpenUI 1.0 component signatures, schema, and LLM system prompt.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"edit_mode": map[string]any{"type": "boolean"}},
				}),
				toolDef("kintax_validate", "Validate an OpenUI Lang .oui program string or file path.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"code": map[string]any{"type": "string"}, "file": map[string]any{"type": "string"}},
				}),
				toolDef("kintax_patch", "Merge OpenUI patch statements into a .oui file without an LLM.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"file": map[string]any{"type": "string"}, "patch": map[string]any{"type": "string"}},
					"required":   []string{"file", "patch"},
				}),
				toolDef("kintax_cut", "Trim, split, speed-ramp, remove, or reorder scenes and VideoClips without an LLM.", map[string]any{
					"type": "object",
					"properties": map[string]any{
						"file":      map[string]any{"type": "string"},
						"remove":    map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"reorder":   map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"trim":      map[string]any{"type": "object"},
						"split":     map[string]any{"type": "object"},
						"speed":     map[string]any{"type": "object"},
						"clip_trim": map[string]any{"type": "object"},
					},
					"required": []string{"file"},
				}),
				toolDef("kintax_hook", "Attach SFX, BGM, transitions, ZoomLens, Annotate, or Captions onto a scene without an LLM.", map[string]any{
					"type": "object",
					"properties": map[string]any{
						"file":            map[string]any{"type": "string"},
						"scene":           map[string]any{"type": "string"},
						"sfx":             map[string]any{"type": "string"},
						"sfx_at":          map[string]any{"type": "number"},
						"bgm":             map[string]any{"type": "string"},
						"bgm_vol":         map[string]any{"type": "number"},
						"transition":      map[string]any{"type": "string"},
						"zoom_target":     map[string]any{"type": "string"},
						"zoom_at":         map[string]any{"type": "number"},
						"annotate_kind":   map[string]any{"type": "string"},
						"annotate_target": map[string]any{"type": "string"},
						"annotate_at":     map[string]any{"type": "number"},
						"captions_style":  map[string]any{"type": "string"},
					},
					"required": []string{"file"},
				}),
				toolDef("kintax_preview_sheet", "Render a multi-frame contact sheet PNG from a .oui file for visual QA.", map[string]any{
					"type": "object",
					"properties": map[string]any{
						"file":   map[string]any{"type": "string"},
						"output": map[string]any{"type": "string"},
						"cols":   map[string]any{"type": "integer"},
						"frames": map[string]any{"type": "integer"},
						"aspect": map[string]any{"type": "string"},
					},
					"required": []string{"file", "output"},
				}),
				toolDef("kintax_render", "Render a .oui file to MP4 with mastered 48kHz audio (-14 LUFS) and CREDITS.txt.", map[string]any{
					"type": "object",
					"properties": map[string]any{
						"file":    map[string]any{"type": "string"},
						"output":  map[string]any{"type": "string"},
						"preset":  map[string]any{"type": "string"},
						"theme":   map[string]any{"type": "string"},
						"aspect":  map[string]any{"type": "string"},
						"full_hd": map[string]any{"type": "boolean"},
						"srt":     map[string]any{"type": "boolean"},
						"preview": map[string]any{"type": "boolean"},
						"offline": map[string]any{"type": "boolean"},
					},
					"required": []string{"file", "output"},
				}),
			},
		}, nil

	case "tools/call":
		var call struct {
			Name      string         `json:"name"`
			Arguments map[string]any `json:"arguments"`
		}
		if err := json.Unmarshal(params, &call); err != nil {
			return nil, &rpcError{Code: -32602, Message: "invalid params"}
		}
		txt, isErr := dispatchTool(call.Name, call.Arguments)
		return map[string]any{
			"content": []map[string]any{{"type": "text", "text": txt}},
			"isError": isErr,
		}, nil

	default:
		return nil, &rpcError{Code: -32601, Message: "method not found: " + method}
	}
}

func toolDef(name, desc string, schema map[string]any) map[string]any {
	return map[string]any{
		"name":        name,
		"description": desc,
		"inputSchema": schema,
	}
}

func dispatchTool(name string, args map[string]any) (string, bool) {
	switch name {
	case "kintax_search_assets":
		limit := int(numArg(args, "limit", 15))
		res, err := assets.SearchAssets(strArg(args, "query"), assets.SearchOptions{
			Type:     strArg(args, "type"),
			Mood:     strArg(args, "mood"),
			Category: strArg(args, "category"),
			Limit:    limit,
			CacheDir: render.DefaultCacheDir(),
		})
		if err != nil {
			return err.Error(), true
		}
		b, _ := json.MarshalIndent(res, "", "  ")
		return string(b), false

	case "kintax_pull_assets":
		opts := assets.PullOptions{
			Starter:     boolArg(args, "starter", true),
			PackID:      strArg(args, "pack"),
			BGM:         strArg(args, "bgm"),
			FontID:      strArg(args, "font"),
			AllMedia:    boolArg(args, "all_media", false),
			WithLocalAI: boolArg(args, "with_local_ai", false),
			CacheDir:    render.DefaultCacheDir(),
		}
		if opts.PackID != "" || opts.BGM != "" || opts.FontID != "" || opts.AllMedia {
			if _, has := args["starter"]; !has {
				opts.Starter = false
			}
		}
		sum, err := assets.PullAssets(opts, nil)
		if err != nil {
			return err.Error(), true
		}
		b, _ := json.MarshalIndent(sum, "", "  ")
		return string(b), false

	case "kintax_probe_media":
		info, err := render.ProbeMedia(strArg(args, "file"))
		if err != nil {
			return err.Error(), true
		}
		b, _ := json.MarshalIndent(info, "", "  ")
		return string(b), false

	case "kintax_schema", "kintax_prompt":
		opts := library.DefaultPromptOptions()
		opts.EditMode = boolArg(args, "edit_mode", false)
		return openui.GenerateSystemPrompt(library.BuildSpec(), opts), false

	case "kintax_validate":
		code := strArg(args, "code")
		if code == "" {
			b, err := os.ReadFile(strArg(args, "file"))
			if err != nil {
				return err.Error(), true
			}
			code = string(b)
		}
		res := openui.ParseAndEvaluate(code, library.Compile(), openui.EvalOptions{})
		b, _ := json.MarshalIndent(res, "", "  ")
		return string(b), res.Root == nil

	case "kintax_patch":
		file := strArg(args, "file")
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		merged, _, err := editor.Patch(string(b), strArg(args, "patch"))
		if err != nil {
			return err.Error(), true
		}
		if err := os.WriteFile(file, []byte(merged), 0644); err != nil {
			return err.Error(), true
		}
		return "Patched " + file, false

	case "kintax_cut":
		file := strArg(args, "file")
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		opts := editor.CutOptions{
			Remove:   strSliceArg(args, "remove"),
			Reorder:  strSliceArg(args, "reorder"),
			Trim:     numMapArg(args, "trim"),
			Split:    numMapArg(args, "split"),
			Speed:    numMapArg(args, "speed"),
			ClipTrim: rangeMapArg(args, "clip_trim"),
		}
		merged, _, err := editor.Cut(string(b), opts)
		if err != nil {
			return err.Error(), true
		}
		if err := os.WriteFile(file, []byte(merged), 0644); err != nil {
			return err.Error(), true
		}
		return "Cut applied to " + file, false

	case "kintax_hook":
		file := strArg(args, "file")
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		merged, _, err := editor.Hook(string(b), editor.HookOptions{
			SceneName:      strArg(args, "scene"),
			SFX:            strArg(args, "sfx"),
			SFXAt:          numArg(args, "sfx_at", 0),
			BGM:            strArg(args, "bgm"),
			BGMVol:         numArg(args, "bgm_vol", 0.2),
			Transition:     strArg(args, "transition"),
			ZoomTarget:     strArg(args, "zoom_target"),
			ZoomAt:         numArg(args, "zoom_at", 0),
			AnnotateKind:   strArg(args, "annotate_kind"),
			AnnotateTarget: strArg(args, "annotate_target"),
			AnnotateAt:     numArg(args, "annotate_at", 0),
			CaptionsStyle:  strArg(args, "captions_style"),
		})
		if err != nil {
			return err.Error(), true
		}
		if err := os.WriteFile(file, []byte(merged), 0644); err != nil {
			return err.Error(), true
		}
		return "Hooked updates in " + file, false

	case "kintax_preview_sheet":
		file := strArg(args, "file")
		out := strArg(args, "output")
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		res := openui.ParseAndEvaluate(string(b), library.Compile(), openui.EvalOptions{})
		plan, err := render.BuildPlan(res, render.PlanOptions{Aspect: strArg(args, "aspect"), Source: string(b)})
		if err != nil {
			return err.Error(), true
		}
		cols := int(numArg(args, "cols", 4))
		frames := int(numArg(args, "frames", 8))
		if err := render.RenderContactSheetPNG(plan, cols, frames, out); err != nil {
			return err.Error(), true
		}
		return fmt.Sprintf("Wrote contact sheet (%dx%d grid) to %s", cols, frames, out), false

	case "kintax_render":
		file := strArg(args, "file")
		out := strArg(args, "output")
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		preset := strArg(args, "preset")
		aspect := strArg(args, "aspect")
		if aspect == "" && preset == "reels" {
			aspect = "9:16"
		}
		res := openui.ParseAndEvaluate(string(b), library.Compile(), openui.EvalOptions{})
		plan, err := render.BuildPlan(res, render.PlanOptions{
			FullHD:  boolArg(args, "full_hd", false),
			Aspect:  aspect,
			Theme:   strArg(args, "theme"),
			Offline: boolArg(args, "offline", false),
			Source:  string(b),
		})
		if err != nil {
			return err.Error(), true
		}
		cfg, _ := config.Load()
		wavPath, credits, cleanup, err := render.PrepareAudioAndCredits(plan, cfg, render.DefaultCacheDir())
		if err != nil {
			return err.Error(), true
		}
		defer cleanup()
		stats, err := render.RenderMP4(plan, render.RenderOptions{
			OutputPath: out,
			AudioPath:  wavPath,
			Preview:    boolArg(args, "preview", false),
			Preset:     preset,
		})
		if err != nil {
			return err.Error(), true
		}
		_ = assets.WriteCreditsFile(out, credits)
		if boolArg(args, "srt", false) {
			_ = render.ExportSRT(plan, strings.TrimSuffix(out, ".mp4")+".srt")
		}
		sb, _ := json.MarshalIndent(stats, "", "  ")
		return string(sb), false

	default:
		return "unknown tool: " + name, true
	}
}

func strArg(m map[string]any, k string) string {
	s, _ := m[k].(string)
	return s
}

func numArg(m map[string]any, k string, def float64) float64 {
	if v, ok := m[k].(float64); ok {
		return v
	}
	return def
}

func boolArg(m map[string]any, k string, def bool) bool {
	if v, ok := m[k].(bool); ok {
		return v
	}
	return def
}

func strSliceArg(m map[string]any, k string) []string {
	arr, ok := m[k].([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(arr))
	for _, el := range arr {
		if s, ok := el.(string); ok && s != "" {
			out = append(out, s)
		}
	}
	return out
}

func numMapArg(m map[string]any, k string) map[string]float64 {
	raw, ok := m[k].(map[string]any)
	if !ok {
		return nil
	}
	out := make(map[string]float64, len(raw))
	for key, val := range raw {
		if f, ok := val.(float64); ok {
			out[key] = f
		}
	}
	return out
}

func rangeMapArg(m map[string]any, k string) map[string][2]float64 {
	raw, ok := m[k].(map[string]any)
	if !ok {
		return nil
	}
	out := make(map[string][2]float64, len(raw))
	for key, val := range raw {
		if arr, ok := val.([]any); ok && len(arr) >= 2 {
			a, _ := arr[0].(float64)
			b, _ := arr[1].(float64)
			out[key] = [2]float64{a, b}
		}
	}
	return out
}
