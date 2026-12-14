package openui

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
)

// OrderedEntry represents a key-value pair in an ordered JSON object.
type OrderedEntry[T any] struct {
	Key   string
	Value T
}

// OrderedMap preserves JSON object key insertion order.
type OrderedMap[T any] struct {
	Entries []OrderedEntry[T]
	byKey   map[string]int
}

// NewOrderedMap creates an empty OrderedMap.
func NewOrderedMap[T any]() *OrderedMap[T] {
	return &OrderedMap[T]{byKey: make(map[string]int)}
}

// Set inserts or updates a key while preserving first-seen order.
func (m *OrderedMap[T]) Set(key string, val T) {
	if m.byKey == nil {
		m.byKey = make(map[string]int)
	}
	if idx, ok := m.byKey[key]; ok {
		m.Entries[idx].Value = val
		return
	}
	m.byKey[key] = len(m.Entries)
	m.Entries = append(m.Entries, OrderedEntry[T]{Key: key, Value: val})
}

// Get retrieves a value by key.
func (m *OrderedMap[T]) Get(key string) (T, bool) {
	var zero T
	if m == nil || m.byKey == nil {
		return zero, false
	}
	idx, ok := m.byKey[key]
	if !ok {
		return zero, false
	}
	return m.Entries[idx].Value, true
}

// Keys returns the keys in order.
func (m *OrderedMap[T]) Keys() []string {
	if m == nil {
		return nil
	}
	out := make([]string, len(m.Entries))
	for i, e := range m.Entries {
		out[i] = e.Key
	}
	return out
}

// Len returns the number of entries.
func (m *OrderedMap[T]) Len() int {
	if m == nil {
		return 0
	}
	return len(m.Entries)
}

// UnmarshalJSON decodes a JSON object preserving key order.
func (m *OrderedMap[T]) UnmarshalJSON(data []byte) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	tok, err := dec.Token()
	if err != nil {
		return err
	}
	if tok == nil {
		return nil
	}
	delim, ok := tok.(json.Delim)
	if !ok || delim != '{' {
		return fmt.Errorf("expected JSON object, got %v", tok)
	}
	m.Entries = nil
	m.byKey = make(map[string]int)
	for dec.More() {
		kTok, err := dec.Token()
		if err != nil {
			return err
		}
		key, ok := kTok.(string)
		if !ok {
			return fmt.Errorf("expected string key, got %v", kTok)
		}
		var raw json.RawMessage
		if err := dec.Decode(&raw); err != nil {
			return err
		}
		var val T
		if err := json.Unmarshal(raw, &val); err != nil {
			return err
		}
		m.Set(key, val)
	}
	if _, err := dec.Token(); err != nil {
		return err
	}
	return nil
}

// MarshalJSON encodes an OrderedMap preserving key order.
func (m *OrderedMap[T]) MarshalJSON() ([]byte, error) {
	if m == nil {
		return []byte("null"), nil
	}
	var buf bytes.Buffer
	buf.WriteByte('{')
	for i, e := range m.Entries {
		if i > 0 {
			buf.WriteByte(',')
		}
		kBytes, err := json.Marshal(e.Key)
		if err != nil {
			return nil, err
		}
		vBytes, err := json.Marshal(e.Value)
		if err != nil {
			return nil, err
		}
		buf.Write(kBytes)
		buf.WriteByte(':')
		buf.Write(vBytes)
	}
	buf.WriteByte('}')
	return buf.Bytes(), nil
}

// SchemaNode represents a JSON Schema subset used by OpenUI 1.0 LibrarySpec.
type SchemaNode struct {
	Type        string                  `json:"type,omitempty"`
	Description string                  `json:"description,omitempty"`
	Ref         string                  `json:"$ref,omitempty"`
	Properties  *OrderedMap[*SchemaNode] `json:"properties,omitempty"`
	Required    []string                `json:"required,omitempty"`
	Items       *SchemaNode             `json:"items,omitempty"`
	Enum        []any                   `json:"enum,omitempty"`
	Const       any                     `json:"const,omitempty"`
	AnyOf       []*SchemaNode           `json:"anyOf,omitempty"`
	Default     any                     `json:"default,omitempty"`
	HasDefault  bool                    `json:"-"`
}

// UnmarshalJSON tracks whether Default was explicitly provided.
func (s *SchemaNode) UnmarshalJSON(data []byte) error {
	type alias SchemaNode
	var a alias
	if err := json.Unmarshal(data, &a); err != nil {
		return err
	}
	*s = SchemaNode(a)
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err == nil {
		if _, ok := raw["default"]; ok {
			s.HasDefault = true
		}
	}
	return nil
}

// FunctionSchema defines a custom @Function's params and return type.
type FunctionSchema struct {
	Description string      `json:"description,omitempty"`
	Params      *SchemaNode `json:"params,omitempty"`
	Returns     *SchemaNode `json:"returns,omitempty"`
}

// ActionSchema defines a custom @Action's params.
type ActionSchema struct {
	Description string      `json:"description,omitempty"`
	Params      *SchemaNode `json:"params,omitempty"`
}

// RootSchema is the LibrarySpec.schema object.
type RootSchema struct {
	Properties *OrderedMap[*SchemaNode]     `json:"properties,omitempty"`
	Defs       *OrderedMap[*SchemaNode]     `json:"$defs,omitempty"`
	Functions  *OrderedMap[*FunctionSchema] `json:"functions,omitempty"`
	Actions    *OrderedMap[*ActionSchema]   `json:"actions,omitempty"`
}

// ComponentEntry holds signature and description for prompt generation.
type ComponentEntry struct {
	Signature   string `json:"signature"`
	Description string `json:"description"`
}

// ComponentGroup groups components in generated prompts.
type ComponentGroup struct {
	Name       string   `json:"name"`
	Components []string `json:"components"`
	Notes      string   `json:"notes,omitempty"`
}

// FunctionEntry holds signature and description for a custom function.
type FunctionEntry struct {
	Signature   string `json:"signature"`
	Description string `json:"description"`
}

// ActionEntry holds signature and description for a custom action.
type ActionEntry struct {
	Signature   string `json:"signature"`
	Description string `json:"description"`
}

// LibrarySpec represents an OpenUI 1.0 LibrarySpec document.
type LibrarySpec struct {
	ID              string                      `json:"id,omitempty"`
	Version         string                      `json:"version,omitempty"`
	Root            string                      `json:"root,omitempty"`
	Schema          *RootSchema                 `json:"schema"`
	Components      *OrderedMap[ComponentEntry] `json:"components"`
	ComponentGroups []ComponentGroup            `json:"componentGroups,omitempty"`
	Functions       *OrderedMap[FunctionEntry]  `json:"functions,omitempty"`
	Actions         *OrderedMap[ActionEntry]    `json:"actions,omitempty"`
}

// PropSpec describes a single positional prop derived from the schema.
type PropSpec struct {
	Name       string
	Schema     *SchemaNode
	Required   bool
	Bindable   bool
	Default    any
	HasDefault bool
}

// ComponentSpec is the compiled schema info for a component.
type ComponentSpec struct {
	Name        string
	Description string
	Props       []PropSpec
	Hint        string
}

// CompiledLibrary holds fast lookup structures derived from LibrarySpec.
type CompiledLibrary struct {
	Spec           *LibrarySpec
	Components     map[string]*ComponentSpec
	ComponentOrder []string
	CustomFuncs    map[string]*CompiledFunction
	CustomActions  map[string]*CompiledAction
	KnownActions   map[string]bool
	CustomImpls    map[string]CustomFuncImpl
}

// CompiledFunction holds compiled param specs for a custom @Function.
type CompiledFunction struct {
	Name        string
	Description string
	Params      []PropSpec
	Returns     *SchemaNode
	Hint        string
}

// CompiledAction holds compiled param specs for a custom @Action.
type CompiledAction struct {
	Name        string
	Description string
	Params      []PropSpec
	Hint        string
}

// CustomFuncImpl implements a pure synchronous custom @Function.
type CustomFuncImpl func(args map[string]any) (any, error)

// ParseLibrarySpec decodes a LibrarySpec JSON document while preserving property order.
func ParseLibrarySpec(data []byte) (*LibrarySpec, error) {
	var spec LibrarySpec
	if err := json.Unmarshal(data, &spec); err != nil {
		return nil, err
	}
	return &spec, nil
}

// Compile compiles a LibrarySpec into fast lookup tables for validation and evaluation.
func (spec *LibrarySpec) Compile() *CompiledLibrary {
	cl := &CompiledLibrary{
		Spec:          spec,
		Components:    make(map[string]*ComponentSpec),
		CustomFuncs:   make(map[string]*CompiledFunction),
		CustomActions: make(map[string]*CompiledAction),
		KnownActions: map[string]bool{
			"ActionExpression": true,
			"OpenUrl":          true,
			"ToAssistant":      true,
		},
		CustomImpls: make(map[string]CustomFuncImpl),
	}
	if spec == nil || spec.Schema == nil {
		return cl
	}
	if spec.Schema.Actions != nil {
		for _, e := range spec.Schema.Actions.Entries {
			cl.KnownActions[e.Key] = true
			ca := &CompiledAction{
				Name:        e.Key,
				Description: e.Value.Description,
				Params:      extractPropSpecs(e.Value.Params, ""),
			}
			ca.Hint = formatHint(e.Key, ca.Params)
			cl.CustomActions[e.Key] = ca
		}
	}
	if spec.Schema.Functions != nil {
		for _, e := range spec.Schema.Functions.Entries {
			cf := &CompiledFunction{
				Name:        e.Key,
				Description: e.Value.Description,
				Params:      extractPropSpecs(e.Value.Params, ""),
				Returns:     e.Value.Returns,
			}
			cf.Hint = formatHint(e.Key, cf.Params)
			cl.CustomFuncs[e.Key] = cf
		}
	}
	if spec.Schema.Properties != nil {
		for _, prop := range spec.Schema.Properties.Entries {
			name := prop.Key
			def := cl.resolveDef(prop.Value)
			if def == nil && spec.Schema.Defs != nil {
				def, _ = spec.Schema.Defs.Get(name)
			}
			sig := ""
			desc := ""
			if spec.Components != nil {
				if ce, ok := spec.Components.Get(name); ok {
					sig = ce.Signature
					desc = ce.Description
				}
			}
			if desc == "" && def != nil {
				desc = def.Description
			}
			props := extractPropSpecs(def, sig)
			cs := &ComponentSpec{
				Name:        name,
				Description: desc,
				Props:       props,
				Hint:        formatHint(name, props),
			}
			cl.Components[name] = cs
			cl.ComponentOrder = append(cl.ComponentOrder, name)
		}
	}
	return cl
}

// RegisterFunction binds a Go implementation to a custom @Function name.
func (cl *CompiledLibrary) RegisterFunction(name string, fn CustomFuncImpl) {
	if cl.CustomImpls == nil {
		cl.CustomImpls = make(map[string]CustomFuncImpl)
	}
	cl.CustomImpls[name] = fn
}

func (cl *CompiledLibrary) resolveDef(node *SchemaNode) *SchemaNode {
	if node == nil {
		return nil
	}
	if node.Ref != "" && cl.Spec.Schema != nil && cl.Spec.Schema.Defs != nil {
		refName := strings.TrimPrefix(node.Ref, "#/$defs/")
		if target, ok := cl.Spec.Schema.Defs.Get(refName); ok {
			return target
		}
	}
	return node
}

func extractPropSpecs(obj *SchemaNode, signature string) []PropSpec {
	if obj == nil || obj.Properties == nil {
		return nil
	}
	reqSet := make(map[string]bool, len(obj.Required))
	for _, r := range obj.Required {
		reqSet[r] = true
	}
	bindables := parseBindablePropsFromSignature(signature)
	out := make([]PropSpec, 0, obj.Properties.Len())
	for _, entry := range obj.Properties.Entries {
		out = append(out, PropSpec{
			Name:       entry.Key,
			Schema:     entry.Value,
			Required:   reqSet[entry.Key],
			Bindable:   bindables[entry.Key],
			Default:    entry.Value.Default,
			HasDefault: entry.Value.HasDefault,
		})
	}
	return out
}

func parseBindablePropsFromSignature(sig string) map[string]bool {
	res := make(map[string]bool)
	if sig == "" {
		return res
	}
	open := strings.IndexByte(sig, '(')
	close := strings.LastIndexByte(sig, ')')
	if open < 0 || close <= open {
		return res
	}
	inner := sig[open+1 : close]
	for _, part := range splitTopLevel(inner, ',') {
		if strings.Contains(part, "$binding<") {
			colon := strings.IndexByte(part, ':')
			if colon > 0 {
				name := strings.TrimSpace(part[:colon])
				name = strings.TrimSuffix(name, "?")
				res[name] = true
			}
		}
	}
	return res
}

func splitTopLevel(s string, sep byte) []string {
	var out []string
	depth := 0
	inQuote := byte(0)
	start := 0
	for i := 0; i < len(s); i++ {
		c := s[i]
		if inQuote != 0 {
			if c == '\\' {
				i++
				continue
			}
			if c == inQuote {
				inQuote = 0
			}
			continue
		}
		switch c {
		case '"', '\'':
			inQuote = c
		case '(', '[', '{', '<':
			depth++
		case ')', ']', '}', '>':
			if depth > 0 {
				depth--
			}
		case sep:
			if depth == 0 {
				out = append(out, s[start:i])
				start = i + 1
			}
		}
	}
	if start <= len(s) {
		out = append(out, s[start:])
	}
	return out
}

func formatHint(name string, props []PropSpec) string {
	parts := make([]string, len(props))
	for i, p := range props {
		if p.Required {
			parts[i] = p.Name + "*"
		} else {
			parts[i] = p.Name
		}
	}
	return fmt.Sprintf("Signature: %s(%s). * marks required", name, strings.Join(parts, ", "))
}
