package openui

import (
	"math"
	"sort"
	"strconv"
	"strings"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"
)

var builtinNames = map[string]bool{
	"Count":  true,
	"First":  true,
	"Last":   true,
	"Sum":    true,
	"Avg":    true,
	"Min":    true,
	"Max":    true,
	"Filter": true,
	"Sort":   true,
	"Round":  true,
	"Abs":    true,
	"Floor":  true,
	"Ceil":   true,
	"Each":   true,
}

var builtinActionNames = map[string]bool{
	"Set":         true,
	"Reset":       true,
	"Run":         true,
	"ToAssistant": true,
	"OpenUrl":     true,
}

var localeCollator = collate.New(language.English)

// IsBuiltinFunction reports whether name is one of the 14 reserved built-in functions.
func IsBuiltinFunction(name string) bool {
	return builtinNames[name]
}

// IsBuiltinAction reports whether name is one of the 5 reserved built-in actions.
func IsBuiltinAction(name string) bool {
	return builtinActionNames[name]
}

func readDotPath(item any, field string) any {
	if field == "" {
		return item
	}
	cur := item
	for _, seg := range strings.Split(field, ".") {
		if cur == nil {
			return nil
		}
		switch m := cur.(type) {
		case map[string]any:
			cur = m[seg]
		case []any:
			if seg == "length" {
				cur = float64(len(m))
			} else {
				plucked := make([]any, len(m))
				for i, el := range m {
					plucked[i] = readDotPath(el, seg)
				}
				cur = plucked
			}
		default:
			return nil
		}
	}
	return cur
}

func evalBuiltinFunc(name string, args []any) (any, bool) {
	switch name {
	case "Count":
		if len(args) == 0 {
			return float64(0), true
		}
		if arr, ok := args[0].([]any); ok {
			return float64(len(arr)), true
		}
		return float64(0), true

	case "First":
		if len(args) == 0 {
			return nil, true
		}
		if arr, ok := args[0].([]any); ok && len(arr) > 0 {
			return arr[0], true
		}
		return nil, true

	case "Last":
		if len(args) == 0 {
			return nil, true
		}
		if arr, ok := args[0].([]any); ok && len(arr) > 0 {
			return arr[len(arr)-1], true
		}
		return nil, true

	case "Sum":
		if len(args) == 0 {
			return float64(0), true
		}
		arr, ok := args[0].([]any)
		if !ok {
			return float64(0), true
		}
		var sum float64
		for _, el := range arr {
			sum += ToNumber(el)
		}
		return NormalizeNumber(sum), true

	case "Avg":
		if len(args) == 0 {
			return float64(0), true
		}
		arr, ok := args[0].([]any)
		if !ok || len(arr) == 0 {
			return float64(0), true
		}
		var sum float64
		for _, el := range arr {
			sum += ToNumber(el)
		}
		return NormalizeNumber(sum / float64(len(arr))), true

	case "Min":
		if len(args) == 0 {
			return float64(0), true
		}
		arr, ok := args[0].([]any)
		if !ok || len(arr) == 0 {
			return float64(0), true
		}
		best := ToNumber(arr[0])
		for _, el := range arr[1:] {
			v := ToNumber(el)
			if v < best {
				best = v
			}
		}
		return NormalizeNumber(best), true

	case "Max":
		if len(args) == 0 {
			return float64(0), true
		}
		arr, ok := args[0].([]any)
		if !ok || len(arr) == 0 {
			return float64(0), true
		}
		best := ToNumber(arr[0])
		for _, el := range arr[1:] {
			v := ToNumber(el)
			if v > best {
				best = v
			}
		}
		return NormalizeNumber(best), true

	case "Filter":
		if len(args) == 0 {
			return []any{}, true
		}
		arr, ok := args[0].([]any)
		if !ok {
			return []any{}, true
		}
		field := ""
		if len(args) >= 2 && args[1] != nil {
			field = ToString(args[1])
		}
		op := "=="
		if len(args) >= 3 && args[2] != nil && ToString(args[2]) != "" {
			op = ToString(args[2])
		}
		var target any
		if len(args) >= 4 {
			target = args[3]
		}
		out := make([]any, 0)
		for _, el := range arr {
			val := readDotPath(el, field)
			match := false
			switch op {
			case "==":
				match = IsLooselyEqual(val, target)
			case "!=":
				match = !IsLooselyEqual(val, target)
			case ">":
				match = ToNumber(val) > ToNumber(target)
			case "<":
				match = ToNumber(val) < ToNumber(target)
			case ">=":
				match = ToNumber(val) >= ToNumber(target)
			case "<=":
				match = ToNumber(val) <= ToNumber(target)
			case "contains":
				if val != nil && target != nil {
					match = strings.Contains(ToString(val), ToString(target))
				}
			default:
				match = false
			}
			if match {
				out = append(out, el)
			}
		}
		return out, true

	case "Sort":
		if len(args) == 0 {
			return nil, true
		}
		arr, ok := args[0].([]any)
		if !ok {
			return args[0], true
		}
		field := ""
		if len(args) >= 2 && args[1] != nil {
			field = ToString(args[1])
		}
		desc := false
		if len(args) >= 3 && ToString(args[2]) == "desc" {
			desc = true
		}
		out := make([]any, len(arr))
		copy(out, arr)
		sort.SliceStable(out, func(i, j int) bool {
			va := readDotPath(out[i], field)
			vb := readDotPath(out[j], field)
			cmp := compareSortValues(va, vb)
			if desc {
				return cmp > 0
			}
			return cmp < 0
		})
		return out, true

	case "Round":
		if len(args) == 0 {
			return float64(0), true
		}
		decimals := 0
		if len(args) >= 2 && args[1] != nil {
			decimals = int(ToNumber(args[1]))
		}
		return applyNumberFuncRecursive(args[0], func(v float64) float64 {
			if decimals == 0 {
				return NormalizeNumber(math.Floor(v + 0.5))
			}
			factor := math.Pow(10, float64(decimals))
			return NormalizeNumber(math.Floor(v*factor+0.5) / factor)
		}), true

	case "Abs":
		if len(args) == 0 {
			return float64(0), true
		}
		return applyNumberFuncRecursive(args[0], func(v float64) float64 {
			return NormalizeNumber(math.Abs(v))
		}), true

	case "Floor":
		if len(args) == 0 {
			return float64(0), true
		}
		return applyNumberFuncRecursive(args[0], func(v float64) float64 {
			return NormalizeNumber(math.Floor(v))
		}), true

	case "Ceil":
		if len(args) == 0 {
			return float64(0), true
		}
		return applyNumberFuncRecursive(args[0], func(v float64) float64 {
			return NormalizeNumber(math.Ceil(v))
		}), true

	default:
		return nil, false
	}
}

func applyNumberFuncRecursive(v any, fn func(float64) float64) any {
	if arr, ok := v.([]any); ok {
		out := make([]any, len(arr))
		for i, el := range arr {
			out[i] = applyNumberFuncRecursive(el, fn)
		}
		return out
	}
	return fn(ToNumber(v))
}

func asSortNumeric(v any) (float64, bool) {
	switch x := v.(type) {
	case float64:
		return x, !math.IsNaN(x)
	case int:
		return float64(x), true
	case int64:
		return float64(x), true
	case string:
		s := strings.TrimSpace(x)
		if s == "" {
			return 0, false
		}
		f, err := strconv.ParseFloat(s, 64)
		if err != nil || math.IsNaN(f) {
			return 0, false
		}
		return f, true
	default:
		return 0, false
	}
}

func compareSortValues(a, b any) int {
	na, aNum := asSortNumeric(a)
	nb, bNum := asSortNumeric(b)
	if aNum && bNum {
		if na < nb {
			return -1
		}
		if na > nb {
			return 1
		}
		return 0
	}
	sa := ToString(a)
	sb := ToString(b)
	return localeCollator.CompareString(sa, sb)
}
