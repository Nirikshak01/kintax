package openui

import (
	"fmt"
	"sort"
	"strings"
)

// PromptOptions configures deterministic system prompt generation (prompt.md section 4.2).
type PromptOptions struct {
	BuiltinFunctions bool
	EditMode         bool
	InlineMode       bool
	Preamble         string
	Examples         []string
	AdditionalRules  []string
}

// GenerateSystemPrompt deterministically generates an OpenUI 1.0 system prompt
// from a LibrarySpec and options (prompt.md section 4).
func GenerateSystemPrompt(spec *LibrarySpec, opts PromptOptions) string {
	if spec == nil {
		return ""
	}
	var sb strings.Builder

	if strings.TrimSpace(opts.Preamble) != "" {
		sb.WriteString(strings.TrimSpace(opts.Preamble))
		sb.WriteString("\n\n")
	}

	// 1. Syntax rules (prompt.md 4.3 & 4.4)
	sb.WriteString("## Syntax\n\n")
	sb.WriteString("Write OpenUI Lang: one statement per line in the form `name = Expression`.\n")
	sb.WriteString("- Start with `root = ...` as the entry statement.\n")
	sb.WriteString("- Pass arguments positionally in the exact order shown in each component signature.\n")
	sb.WriteString("- Omit optional arguments from the end, or pass `null` to skip an optional argument in the middle.\n")
	sb.WriteString("- A name may be referenced before it is defined (hoisting).\n\n")

	// 2. Component list (prompt.md 4.4 & 5)
	sb.WriteString("## Components\n\n")
	grouped := make(map[string]bool)
	for _, grp := range spec.ComponentGroups {
		sb.WriteString("### ")
		sb.WriteString(grp.Name)
		sb.WriteString("\n")
		if strings.TrimSpace(grp.Notes) != "" {
			sb.WriteString(strings.TrimSpace(grp.Notes))
			sb.WriteString("\n")
		}
		for _, compName := range grp.Components {
			if spec.Components != nil {
				if ce, ok := spec.Components.Get(compName); ok {
					writeComponentLine(&sb, compName, ce, spec)
					grouped[compName] = true
				}
			}
		}
		sb.WriteString("\n")
	}

	if spec.Components != nil {
		var ungrouped []string
		for _, entry := range spec.Components.Entries {
			if !grouped[entry.Key] {
				ungrouped = append(ungrouped, entry.Key)
			}
		}
		if len(ungrouped) > 0 {
			if len(spec.ComponentGroups) > 0 {
				sb.WriteString("### Other\n")
			}
			for _, compName := range ungrouped {
				ce, _ := spec.Components.Get(compName)
				writeComponentLine(&sb, compName, ce, spec)
			}
			sb.WriteString("\n")
		}
	}

	// 3. Built-in functions and custom functions
	hasCustomFuncs := spec.Functions != nil && spec.Functions.Len() > 0
	if opts.BuiltinFunctions || hasCustomFuncs {
		sb.WriteString("## Functions\n\n")
		if opts.BuiltinFunctions {
			sb.WriteString("Built-in functions (call with `@`):\n")
			sb.WriteString("- `@Count(array)` — element count\n")
			sb.WriteString("- `@First(array)`, `@Last(array)` — first or last element\n")
			sb.WriteString("- `@Sum(array)`, `@Avg(array)`, `@Min(array)`, `@Max(array)` — numeric aggregation\n")
			sb.WriteString("- `@Filter(array, field, op, value)` — filter elements\n")
			sb.WriteString("- `@Sort(array, field, direction?)` — stable sort\n")
			sb.WriteString("- `@Round(n, decimals?)`, `@Abs(n)`, `@Floor(n)`, `@Ceil(n)` — math\n")
			sb.WriteString("- `@Each(array, varName, template)` — map elements to components\n\n")
		}
		if hasCustomFuncs {
			sb.WriteString("Custom functions:\n")
			for _, fn := range spec.Functions.Entries {
				sig := fn.Value.Signature
				if sig == "" {
					sig = fn.Key + "()"
				}
				if fn.Value.Description != "" {
					sb.WriteString(fmt.Sprintf("- `@%s` — %s\n", sig, fn.Value.Description))
				} else {
					sb.WriteString(fmt.Sprintf("- `@%s`\n", sig))
				}
			}
			sb.WriteString("\n")
		}
	}

	// 4. Hoisting and streaming guidance
	sb.WriteString("## Structure & Streaming\n\n")
	sb.WriteString("Write `root` first to establish the top-level layout, then define referenced scenes and components on subsequent lines.\n\n")

	// 5. Edit mode / inline mode
	if opts.EditMode {
		sb.WriteString("## Edit Mode\n\n")
		sb.WriteString("Output only the statements that changed or were added. Set `name = null` to delete a statement.\n\n")
	}
	if opts.InlineMode {
		sb.WriteString("## Formatting\n\n")
		sb.WriteString("Put OpenUI Lang inside a ```openui code fence.\n\n")
	}

	if len(opts.Examples) > 0 {
		sb.WriteString("## Examples\n\n")
		for _, ex := range opts.Examples {
			sb.WriteString("```openui\n")
			sb.WriteString(strings.TrimSpace(ex))
			sb.WriteString("\n```\n\n")
		}
	}

	if len(opts.AdditionalRules) > 0 {
		sb.WriteString("## Additional Rules\n\n")
		for _, rule := range opts.AdditionalRules {
			sb.WriteString("- ")
			sb.WriteString(rule)
			sb.WriteString("\n")
		}
	}

	return strings.TrimRight(sb.String(), "\n") + "\n"
}

func writeComponentLine(sb *strings.Builder, name string, ce ComponentEntry, spec *LibrarySpec) {
	sig := ce.Signature
	if sig == "" {
		sig = DeriveSignature(name, spec)
	}
	desc := strings.ReplaceAll(strings.TrimSpace(ce.Description), "\n", " ")
	if desc != "" {
		sb.WriteString(fmt.Sprintf("- `%s` — %s\n", sig, desc))
	} else {
		sb.WriteString(fmt.Sprintf("- `%s`\n", sig))
	}
}

// DeriveSignature formats a component signature from its LibrarySpec schema (prompt.md section 5.1).
func DeriveSignature(name string, spec *LibrarySpec) string {
	if spec == nil || spec.Schema == nil || spec.Schema.Defs == nil {
		return name + "()"
	}
	def, ok := spec.Schema.Defs.Get(name)
	if !ok || def.Properties == nil {
		return name + "()"
	}
	req := make(map[string]bool, len(def.Required))
	for _, r := range def.Required {
		req[r] = true
	}
	parts := make([]string, 0, def.Properties.Len())
	for _, entry := range def.Properties.Entries {
		optMark := ""
		if !req[entry.Key] {
			optMark = "?"
		}
		parts = append(parts, fmt.Sprintf("%s%s: %s", entry.Key, optMark, formatSchemaType(entry.Value)))
	}
	return fmt.Sprintf("%s(%s)", name, strings.Join(parts, ", "))
}

func formatSchemaType(s *SchemaNode) string {
	if s == nil {
		return "any"
	}
	if s.Ref != "" {
		return strings.TrimPrefix(s.Ref, "#/$defs/")
	}
	if len(s.AnyOf) > 0 {
		parts := make([]string, len(s.AnyOf))
		for i, sub := range s.AnyOf {
			parts[i] = formatSchemaType(sub)
		}
		return strings.Join(parts, " | ")
	}
	if len(s.Enum) > 0 {
		parts := make([]string, len(s.Enum))
		for i, v := range s.Enum {
			if str, ok := v.(string); ok {
				parts[i] = fmt.Sprintf("%q", str)
			} else {
				parts[i] = fmt.Sprint(v)
			}
		}
		return strings.Join(parts, " | ")
	}
	switch s.Type {
	case "array":
		if s.Items != nil {
			return formatSchemaType(s.Items) + "[]"
		}
		return "any[]"
	case "object":
		if s.Properties != nil && s.Properties.Len() > 0 {
			keys := s.Properties.Keys()
			sort.Strings(keys)
			parts := make([]string, len(keys))
			for i, k := range keys {
				v, _ := s.Properties.Get(k)
				parts[i] = fmt.Sprintf("%s: %s", k, formatSchemaType(v))
			}
			return "{" + strings.Join(parts, ", ") + "}"
		}
		return "{}"
	case "string", "number", "boolean":
		return s.Type
	case "integer":
		return "number"
	default:
		return "any"
	}
}
