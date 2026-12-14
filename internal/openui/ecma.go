package openui

import (
	"math"
	"strconv"
	"strings"
)

// ComponentValue represents an evaluated component instance in the runtime tree.
type ComponentValue struct {
	ID    string         `json:"-"`
	Type  string
	Props map[string]any
}

// BindingValue represents a two-way state binding `{ "$binding": "$name" }`.
type BindingValue struct {
	Binding string `json:"$binding"`
}

// ActionItem represents one single action call inside an ActionValue.
type ActionItem struct {
	Action string `json:"action"`
	Args   []any  `json:"args"`
}

// ActionValue represents `{ "actions": [...] }`.
type ActionValue struct {
	Actions []ActionItem `json:"actions"`
}

// ecmaToNumberRaw converts a value per ECMA-262 ToNumber, returning (val, ok).
// ok == false corresponds to NaN.
func ecmaToNumberRaw(v any) (float64, bool) {
	switch x := v.(type) {
	case nil:
		return 0, true
	case bool:
		if x {
			return 1, true
		}
		return 0, true
	case int:
		return float64(x), true
	case int64:
		return float64(x), true
	case float64:
		if math.IsNaN(x) {
			return 0, false
		}
		if x == 0 {
			return 0, true
		}
		return x, true
	case string:
		s := strings.TrimSpace(x)
		if s == "" {
			return 0, true
		}
		if s == "Infinity" || s == "+Infinity" {
			return math.Inf(1), true
		}
		if s == "-Infinity" {
			return math.Inf(-1), true
		}
		// Reject Go-specific underscores in numeric strings.
		if strings.ContainsRune(s, '_') {
			return 0, false
		}
		f, err := strconv.ParseFloat(s, 64)
		if err != nil || math.IsNaN(f) {
			return 0, false
		}
		if f == 0 {
			return 0, true
		}
		return f, true
	default:
		// Objects, arrays, component instances -> NaN in strict ECMA ToNumber, 0 in OpenUI toNumber.
		return 0, false
	}
}

// ToNumber converts any value to a float64 without NaN per language.md section 3.1.
func ToNumber(v any) float64 {
	f, ok := ecmaToNumberRaw(v)
	if !ok {
		return 0
	}
	if f == 0 {
		return 0
	}
	return f
}

// ToBoolean implements JS ToBoolean per language.md section 3.1.
func ToBoolean(v any) bool {
	switch x := v.(type) {
	case nil:
		return false
	case bool:
		return x
	case int:
		return x != 0
	case int64:
		return x != 0
	case float64:
		return x != 0 && !math.IsNaN(x)
	case string:
		return x != ""
	default:
		// Arrays, objects, component instances, actions, bindings are truthy.
		return true
	}
}

// ToString converts a value to string per language.md 3.1 / 3.2 (null -> "").
func ToString(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return x
	case bool:
		if x {
			return "true"
		}
		return "false"
	case int:
		return strconv.Itoa(x)
	case int64:
		return strconv.FormatInt(x, 10)
	case float64:
		if math.IsNaN(x) {
			return "NaN"
		}
		if math.IsInf(x, 1) {
			return "Infinity"
		}
		if math.IsInf(x, -1) {
			return "-Infinity"
		}
		if x == 0 {
			return "0"
		}
		return strconv.FormatFloat(x, 'g', -1, 64)
	default:
		return ""
	}
}

// IsLooselyEqual implements ECMA-262 IsLooselyEqual per language.md section 3.1.
func IsLooselyEqual(a, b any) bool {
	// Normalize ints to float64
	if ai, ok := a.(int); ok {
		a = float64(ai)
	}
	if bi, ok := b.(int); ok {
		b = float64(bi)
	}

	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}

	switch av := a.(type) {
	case bool:
		return IsLooselyEqual(ToNumber(av), b)
	case float64:
		switch bv := b.(type) {
		case float64:
			if math.IsNaN(av) || math.IsNaN(bv) {
				return false
			}
			return av == bv
		case string:
			bf, ok := ecmaToNumberRaw(bv)
			if !ok {
				return false
			}
			return av == bf
		case bool:
			return IsLooselyEqual(av, ToNumber(bv))
		default:
			return false
		}
	case string:
		switch bv := b.(type) {
		case string:
			return av == bv
		case float64:
			af, ok := ecmaToNumberRaw(av)
			if !ok {
				return false
			}
			return af == bv
		case bool:
			return IsLooselyEqual(av, ToNumber(bv))
		default:
			return false
		}
	default:
		return false
	}
}

// NormalizeJSONNumber ensures integer-valued floats encode cleanly if needed, keeping float64 uniform.
func NormalizeNumber(f float64) float64 {
	if f == 0 {
		return 0
	}
	return f
}
