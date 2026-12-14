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
			// Notification — no response required.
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
				toolDef("kintax_prompt", "Get the OpenUI 1.0 system prompt and component signatures for KINTAX.", map[string]any{"type": "object", "properties": map[string]any{}}),
				toolDef("kintax_validate", "Validate an OpenUI Lang .oui program or file.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"code": map[string]any{"type": "string"}, "file": map[string]any{"type": "string"}},
				}),
				toolDef("kintax_preview_sheet", "Render a contact sheet PNG from a .oui file.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"file": map[string]any{"type": "string"}, "output": map[string]any{"type": "string"}},
					"required":   []string{"file", "output"},
				}),
				toolDef("kintax_render", "Render a .oui file to MP4 with mixed 48kHz audio.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"file": map[string]any{"type": "string"}, "output": map[string]any{"type": "string"}},
					"required":   []string{"file", "output"},
				}),
				toolDef("kintax_patch", "Merge OpenUI patch statements into a .oui file without an LLM.", map[string]any{
					"type":       "object",
					"properties": map[string]any{"file": map[string]any{"type": "string"}, "patch": map[string]any{"type": "string"}},
					"required":   []string{"file", "patch"},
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
	case "kintax_prompt":
		return openui.GenerateSystemPrompt(library.BuildSpec(), library.DefaultPromptOptions()), false

	case "kintax_validate":
		code, _ := args["code"].(string)
		if code == "" {
			file, _ := args["file"].(string)
			b, err := os.ReadFile(file)
			if err != nil {
				return err.Error(), true
			}
			code = string(b)
		}
		res := openui.ParseAndEvaluate(code, library.Compile(), openui.EvalOptions{})
		b, _ := json.MarshalIndent(res, "", "  ")
		return string(b), res.Root == nil

	case "kintax_preview_sheet":
		file, _ := args["file"].(string)
		out, _ := args["output"].(string)
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		res := openui.ParseAndEvaluate(string(b), library.Compile(), openui.EvalOptions{})
		plan, err := render.BuildPlan(res, render.PlanOptions{})
		if err != nil {
			return err.Error(), true
		}
		if err := render.RenderContactSheetPNG(plan, 4, 8, out); err != nil {
			return err.Error(), true
		}
		return fmt.Sprintf("Wrote contact sheet to %s", out), false

	case "kintax_render":
		file, _ := args["file"].(string)
		out, _ := args["output"].(string)
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		res := openui.ParseAndEvaluate(string(b), library.Compile(), openui.EvalOptions{})
		plan, err := render.BuildPlan(res, render.PlanOptions{})
		if err != nil {
			return err.Error(), true
		}
		cfg, _ := config.Load()
		wavPath, credits, cleanup, err := render.PrepareAudioAndCredits(plan, cfg, render.DefaultCacheDir())
		if err != nil {
			return err.Error(), true
		}
		defer cleanup()
		stats, err := render.RenderMP4(plan, render.RenderOptions{OutputPath: out, AudioPath: wavPath})
		if err != nil {
			return err.Error(), true
		}
		_ = assets.WriteCreditsFile(out, credits)
		sb, _ := json.MarshalIndent(stats, "", "  ")
		return string(sb), false

	case "kintax_patch":
		file, _ := args["file"].(string)
		patch, _ := args["patch"].(string)
		b, err := os.ReadFile(file)
		if err != nil {
			return err.Error(), true
		}
		merged, _, err := editor.Patch(string(b), patch)
		if err != nil {
			return err.Error(), true
		}
		if err := os.WriteFile(file, []byte(merged), 0644); err != nil {
			return err.Error(), true
		}
		return "Patched " + file, false

	default:
		return "unknown tool: " + name, true
	}
}
