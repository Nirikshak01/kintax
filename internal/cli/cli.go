package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/Nirikshak01/ugoku/internal/library"
	"github.com/Nirikshak01/ugoku/internal/openui"
)

const Version = "0.0.1"

const Logo = `
 _   _  ____  ___  _  ___   _ 
| | | |/ ___|/ _ \| |/ / | | |
| | | | |  _| | | | ' /| | | |
| |_| | |_| | |_| | . \| |_| |
 \___/ \____|\___/|_|\_\\___/ 
`

// Run executes the CLI with args (excluding program name) and returns an exit code.
func Run(args []string, stdout, stderr io.Writer) int {
	jsonMode, cleanArgs := extractBoolFlag(args, "--json")

	if len(cleanArgs) == 0 || cleanArgs[0] == "--help" || cleanArgs[0] == "-h" || cleanArgs[0] == "help" {
		if jsonMode {
			writeJSON(stdout, map[string]any{
				"name":     "ugoku",
				"version":  Version,
				"commands": []string{"validate", "prompt", "version"},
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
			fmt.Fprintf(stdout, "ugoku v%s (OpenUI Lang 1.0)\n", Version)
		}
		return 0

	case "prompt":
		return cmdPrompt(rest, jsonMode, stdout, stderr)

	case "validate":
		return cmdValidate(rest, jsonMode, stdout, stderr)

	default:
		if jsonMode {
			writeJSON(stdout, map[string]any{
				"error":   fmt.Sprintf("unknown command %q", cmd),
				"command": cmd,
			})
		} else {
			fmt.Fprintf(stderr, "ugoku: unknown command %q\nRun 'ugoku --help' for usage.\n", cmd)
		}
		return 2
	}
}

func cmdPrompt(args []string, jsonMode bool, stdout, stderr io.Writer) int {
	opts := library.DefaultPromptOptions()
	editMode, args := extractBoolFlag(args, "--edit")
	inlineMode, args := extractBoolFlag(args, "--inline")
	noBuiltins, args := extractBoolFlag(args, "--no-builtins")
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, "Usage: ugoku prompt [--edit] [--inline] [--no-builtins] [--json]")
		return 0
	}
	if len(args) > 0 {
		fmt.Fprintf(stderr, "ugoku prompt: unexpected argument %q\n", args[0])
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
			fmt.Fprintln(stderr, "Usage: ugoku validate <file.oui | -> [--json]")
			return 2
		}
		fmt.Fprintln(stdout, "Usage: ugoku validate <file.oui | -> [--json]")
		return 0
	}
	path := args[0]
	var data []byte
	var err error
	if path == "-" {
		data, err = io.ReadAll(os.Stdin)
	} else {
		data, err = os.ReadFile(path)
	}
	if err != nil {
		if jsonMode {
			writeJSON(stdout, map[string]any{"valid": false, "error": err.Error(), "file": path})
		} else {
			fmt.Fprintf(stderr, "ugoku validate: %v\n", err)
		}
		return 2
	}

	lib := library.Compile()
	res := openui.ParseAndEvaluate(string(data), lib, openui.EvalOptions{})

	hasError := false
	for _, d := range res.Errors {
		if d.Severity != "warning" {
			hasError = true
			break
		}
	}
	valid := res.Root != nil && !hasError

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
		for _, d := range res.Errors {
			sev := "error"
			if d.Severity != "" {
				sev = d.Severity
			}
			stmt := d.StatementID
			if stmt == "" {
				stmt = "-"
			}
			fmt.Fprintf(stdout, "  [%s] %s (statement=%s): %s\n", sev, d.Code, stmt, d.Message)
			if d.Hint != "" {
				fmt.Fprintf(stdout, "    hint: %s\n", d.Hint)
			}
		}
		if len(res.Unresolved) > 0 {
			fmt.Fprintf(stdout, "  unresolved: %s\n", strings.Join(res.Unresolved, ", "))
		}
		if len(res.Orphans) > 0 {
			fmt.Fprintf(stdout, "  orphans: %s\n", strings.Join(res.Orphans, ", "))
		}
	}

	if !valid {
		return 1
	}
	return 0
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

func writeJSON(w io.Writer, v any) {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	_ = enc.Encode(v)
}

func printHelp(w io.Writer) {
	fmt.Fprint(w, strings.TrimLeft(Logo, "\n"))
	fmt.Fprintf(w, "ugoku v%s — OpenUI Lang 1.0 motion-graphics video engine\n\n", Version)
	fmt.Fprintln(w, "Usage:")
	fmt.Fprintln(w, "  ugoku <command> [flags]")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Commands:")
	fmt.Fprintln(w, "  validate <file.oui>   Parse and validate an OpenUI Lang video program")
	fmt.Fprintln(w, "  prompt                Print the OpenUI 1.0 system prompt for UGOKU")
	fmt.Fprintln(w, "  version               Print version information")
	fmt.Fprintln(w, "")
	fmt.Fprintln(w, "Global Flags:")
	fmt.Fprintln(w, "  --json                Output machine-readable JSON")
	fmt.Fprintln(w, "  --help, -h            Show this help")
}
