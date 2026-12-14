package openui

import (
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// MarshalJSON formats ComponentValue in the canonical Appendix B shape: {"type": ..., "props": ...}.
func (c *ComponentValue) MarshalJSON() ([]byte, error) {
	if c == nil {
		return []byte("null"), nil
	}
	type out struct {
		Type  string         `json:"type"`
		Props map[string]any `json:"props"`
	}
	props := c.Props
	if props == nil {
		props = map[string]any{}
	}
	return json.Marshal(out{Type: c.Type, Props: props})
}

// ParseAndEvaluate preprocesses, parses, and evaluates an OpenUI Lang program.
func ParseAndEvaluate(raw string, lib *CompiledLibrary, opts EvalOptions) *EvalResult {
	prep := PreprocessText(raw, opts.Streaming)
	stmts, incomplete := ParseStatements(prep)
	if len(stmts) == 0 && strings.TrimSpace(prep) != "" && !opts.Streaming {
		return &EvalResult{
			Errors: []Diagnostic{{
				Source:  "parser",
				Code:    "parse-failed",
				Message: "Input text yielded no valid OpenUI statements",
			}},
			Unresolved: []string{},
			Orphans:    []string{},
			Incomplete: incomplete,
			State:      opts.InitialState,
		}
	}
	return Evaluate(stmts, incomplete, lib, opts)
}

// SerializeTree serializes an evaluated tree back to OpenUI Lang source per language.md section 9.2.
func SerializeTree(res *EvalResult, lib *CompiledLibrary) string {
	if res == nil || res.Root == nil {
		return ""
	}
	var lines []string
	counter := 0
	var compStmts []string

	// Reserve "root" for entry; children become c1, c2, ...
	var emitComp func(c *ComponentValue, isRoot bool) string
	emitComp = func(c *ComponentValue, isRoot bool) string {
		args := serializeProps(c, lib, func(child *ComponentValue) string {
			return emitComp(child, false)
		})
		call := fmt.Sprintf("%s(%s)", c.Type, strings.Join(args, ", "))
		if isRoot {
			return call
		}
		counter++
		name := fmt.Sprintf("c%d", counter)
		compStmts = append(compStmts, fmt.Sprintf("%s = %s", name, call))
		return name
	}

	rootExpr := emitComp(res.Root, true)
	lines = append(lines, "root = "+rootExpr)
	lines = append(lines, compStmts...)

	if len(res.State) > 0 {
		keys := make([]string, 0, len(res.State))
		for k := range res.State {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			lines = append(lines, fmt.Sprintf("%s = %s", k, serializeValue(res.State[k])))
		}
	}
	return strings.Join(lines, "\n")
}

func serializeProps(c *ComponentValue, lib *CompiledLibrary, emitChild func(*ComponentValue) string) []string {
	if lib == nil {
		return nil
	}
	cs, ok := lib.Components[c.Type]
	if !ok {
		return nil
	}
	rawArgs := make([]string, len(cs.Props))
	lastNonNull := -1
	for i, p := range cs.Props {
		val, exists := c.Props[p.Name]
		if !exists || val == nil {
			rawArgs[i] = "null"
			continue
		}
		lastNonNull = i
		rawArgs[i] = serializePropVal(val, emitChild)
	}
	if lastNonNull < 0 {
		return nil
	}
	return rawArgs[:lastNonNull+1]
}

func serializePropVal(v any, emitChild func(*ComponentValue) string) string {
	switch x := v.(type) {
	case *ComponentValue:
		return emitChild(x)
	case *BindingValue:
		return x.Binding
	case *ActionValue:
		if len(x.Actions) == 1 {
			return serializeActionItem(x.Actions[0])
		}
		parts := make([]string, len(x.Actions))
		for i, a := range x.Actions {
			parts[i] = serializeActionItem(a)
		}
		return "Action([" + strings.Join(parts, ", ") + "])"
	case []any:
		parts := make([]string, len(x))
		for i, el := range x {
			parts[i] = serializePropVal(el, emitChild)
		}
		return "[" + strings.Join(parts, ", ") + "]"
	default:
		return serializeValue(v)
	}
}

func serializeActionItem(a ActionItem) string {
	if a.Action == "Set" && len(a.Args) >= 2 {
		return fmt.Sprintf("@Set(%v, %s)", a.Args[0], serializeValue(a.Args[1]))
	}
	if a.Action == "Reset" || a.Action == "Run" {
		parts := make([]string, len(a.Args))
		for i, arg := range a.Args {
			parts[i] = fmt.Sprint(arg)
		}
		return fmt.Sprintf("@%s(%s)", a.Action, strings.Join(parts, ", "))
	}
	parts := make([]string, len(a.Args))
	for i, arg := range a.Args {
		parts[i] = serializeValue(arg)
	}
	return fmt.Sprintf("@%s(%s)", a.Action, strings.Join(parts, ", "))
}

func serializeValue(v any) string {
	switch x := v.(type) {
	case nil:
		return "null"
	case string:
		b, _ := json.Marshal(x)
		return string(b)
	case bool:
		if x {
			return "true"
		}
		return "false"
	case float64:
		return strconv.FormatFloat(x, 'g', -1, 64)
	case int:
		return strconv.Itoa(x)
	case int64:
		return strconv.FormatInt(x, 10)
	case []any:
		parts := make([]string, len(x))
		for i, el := range x {
			parts[i] = serializeValue(el)
		}
		return "[" + strings.Join(parts, ", ") + "]"
	case map[string]any:
		keys := make([]string, 0, len(x))
		for k := range x {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		parts := make([]string, len(keys))
		for i, k := range keys {
			parts[i] = fmt.Sprintf("%s: %s", k, serializeValue(x[k]))
		}
		return "{" + strings.Join(parts, ", ") + "}"
	default:
		b, _ := json.Marshal(x)
		return string(b)
	}
}
