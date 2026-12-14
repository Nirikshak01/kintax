package openui

import (
	"math"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

var emailRuleRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

// ValidateFieldRules checks a value against OpenUI 1.0 validation rules (language.md 5.4).
func ValidateFieldRules(rules map[string]any, val any) bool {
	if len(rules) == 0 {
		return true
	}

	empty := isEmptyValidationValue(val)
	if req, ok := rules["required"]; ok && ToBoolean(req) {
		if empty {
			return false
		}
	}
	// Every rule except `required` skips empty values.
	if empty {
		return true
	}

	strVal := ToString(val)
	isStr := false
	if s, ok := val.(string); ok {
		strVal = s
		isStr = true
	}

	if v, ok := rules["email"]; ok && ToBoolean(v) {
		if !isStr || !emailRuleRe.MatchString(strVal) {
			return false
		}
	}

	if v, ok := rules["url"]; ok && ToBoolean(v) {
		if !isStr {
			return false
		}
		u, err := url.ParseRequestURI(strVal)
		if err != nil || u.Scheme == "" || u.Host == "" {
			return false
		}
	}

	if v, ok := rules["numeric"]; ok && ToBoolean(v) {
		if !isNumericRule(val) {
			return false
		}
	}

	if v, ok := rules["minLength"]; ok {
		minLen := int(ToNumber(v))
		if utf8.RuneCountInString(strVal) < minLen {
			return false
		}
	}

	if v, ok := rules["maxLength"]; ok {
		maxLen := int(ToNumber(v))
		if utf8.RuneCountInString(strVal) > maxLen {
			return false
		}
	}

	if v, ok := rules["min"]; ok {
		minVal := ToNumber(v)
		num, okNum := parseFloatPrefix(val)
		if !okNum || num < minVal {
			return false
		}
	}

	if v, ok := rules["max"]; ok {
		maxVal := ToNumber(v)
		num, okNum := parseFloatPrefix(val)
		if !okNum || num > maxVal {
			return false
		}
	}

	if v, ok := rules["pattern"]; ok {
		pat := ToString(v)
		re, err := regexp.Compile(pat)
		if err != nil || !re.MatchString(strVal) {
			return false
		}
	}

	return true
}

func isEmptyValidationValue(val any) bool {
	if val == nil {
		return true
	}
	switch x := val.(type) {
	case string:
		return x == ""
	case []any:
		return len(x) == 0
	case map[string]any:
		return len(x) == 0
	}
	return false
}

// isNumericRule matches language.md 5.4:
// a number that is not NaN, or a non-blank string whose ECMAScript parseFloat is not NaN ("12abc" passes).
func isNumericRule(val any) bool {
	switch x := val.(type) {
	case float64:
		return !math.IsNaN(x)
	case int, int64:
		return true
	case string:
		_, ok := parseJSFloat(x)
		return ok
	default:
		return false
	}
}

func parseFloatPrefix(val any) (float64, bool) {
	switch x := val.(type) {
	case float64:
		return x, !math.IsNaN(x)
	case int:
		return float64(x), true
	case int64:
		return float64(x), true
	case string:
		return parseJSFloat(x)
	default:
		return 0, false
	}
}

// parseJSFloat implements ECMAScript parseFloat prefix parsing.
func parseJSFloat(s string) (float64, bool) {
	s = strings.TrimLeft(s, " \t\n\r\v\f")
	if s == "" {
		return 0, false
	}
	if strings.HasPrefix(s, "Infinity") || strings.HasPrefix(s, "+Infinity") {
		return math.Inf(1), true
	}
	if strings.HasPrefix(s, "-Infinity") {
		return math.Inf(-1), true
	}
	// Scan longest valid float prefix.
	i := 0
	n := len(s)
	if i < n && (s[i] == '+' || s[i] == '-') {
		i++
	}
	digits := 0
	for i < n && s[i] >= '0' && s[i] <= '9' {
		i++
		digits++
	}
	if i < n && s[i] == '.' {
		i++
		for i < n && s[i] >= '0' && s[i] <= '9' {
			i++
			digits++
		}
	}
	if digits == 0 {
		return 0, false
	}
	if i < n && (s[i] == 'e' || s[i] == 'E') {
		save := i
		i++
		if i < n && (s[i] == '+' || s[i] == '-') {
			i++
		}
		expDigits := 0
		for i < n && s[i] >= '0' && s[i] <= '9' {
			i++
			expDigits++
		}
		if expDigits == 0 {
			i = save
		}
	}
	f, err := strconv.ParseFloat(s[:i], 64)
	if err != nil || math.IsNaN(f) {
		return 0, false
	}
	return f, true
}
