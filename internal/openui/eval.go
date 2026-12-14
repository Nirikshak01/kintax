package openui

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

// omitSentinel marks values that should be omitted from arrays/props (unresolved refs, dropped components, inline reserved).
type omitSentinel struct{}

var omitVal = omitSentinel{}

func isOmit(v any) bool {
	_, ok := v.(omitSentinel)
	return ok
}

// Diagnostic represents a structured OpenUI 1.0 error or warning.
type Diagnostic struct {
	Source      string `json:"source"`
	Code        string `json:"code"`
	StatementID string `json:"statementId,omitempty"`
	Component   string `json:"component,omitempty"`
	Path        string `json:"path,omitempty"`
	Message     string `json:"message"`
	Hint        string `json:"hint,omitempty"`
	Severity    string `json:"severity,omitempty"`
}

// EvalResult holds the complete result of parsing and evaluating an OpenUI program.
type EvalResult struct {
	Root       *ComponentValue `json:"root"`
	Errors     []Diagnostic    `json:"errors"`
	Unresolved []string        `json:"unresolved"`
	Orphans    []string        `json:"orphans"`
	Incomplete bool            `json:"incomplete"`
	State      map[string]any  `json:"state,omitempty"`
	Statements []string        `json:"statements,omitempty"`
	EntryID    string          `json:"-"`
}

// EvalOptions controls evaluation behavior.
type EvalOptions struct {
	Streaming     bool
	InitialState  map[string]any
	QueryDefaults map[string]any
}

// Evaluate parses (if given raw text) or evaluates parsed statements against lib.
func Evaluate(stmts []*Statement, incomplete bool, lib *CompiledLibrary, opts EvalOptions) *EvalResult {
	res := &EvalResult{
		Errors:     []Diagnostic{},
		Unresolved: []string{},
		Orphans:    []string{},
		Incomplete: incomplete,
		State:      make(map[string]any),
	}

	// Copy persisted initial state first.
	for k, v := range opts.InitialState {
		res.State[k] = v
	}

	// Build symbol table: later statement with same name wins.
	byName := make(map[string]*Statement)
	var orderedNames []string
	seenName := make(map[string]bool)
	for _, st := range stmts {
		byName[st.Name] = st
		if !seenName[st.Name] {
			seenName[st.Name] = true
			orderedNames = append(orderedNames, st.Name)
		}
	}

	// Track which state variables were declared before each statement index.
	declaredStateOrder := make(map[string]int)
	for i, st := range stmts {
		if st.Kind == StmtState {
			declaredStateOrder[st.Name] = i
		}
	}

	// Initialize state declarations in order (language.md 5.1).
	// During state default initialization, only earlier state declarations,
	// plain value statements, and built-ins are visible.
	stateInitComplete := make(map[string]bool)
	ev := &evaluator{
		lib:               lib,
		byName:            byName,
		res:               res,
		streaming:         opts.Streaming,
		unresolvedSet:     make(map[string]bool),
		reachedSet:        make(map[string]bool),
		visiting:          make(map[string]bool),
		stateInitMode:     true,
		stateInitComplete: stateInitComplete,
	}

	for _, st := range stmts {
		if st.Kind != StmtState {
			continue
		}
		// Only use the final definition of this state variable if duplicated.
		if byName[st.Name] != st {
			continue
		}
		val := ev.evalExpr(st.Expr, st.Name, false)
		if isOmit(val) {
			val = nil
		}
		// Defaults apply only if not already set in InitialState.
		if _, exists := res.State[st.Name]; !exists {
			res.State[st.Name] = val
		}
		stateInitComplete[st.Name] = true
	}

	// Switch to full evaluation mode.
	ev.stateInitMode = false
	ev.unresolvedSet = make(map[string]bool)
	ev.reachedSet = make(map[string]bool)
	ev.visiting = make(map[string]bool)
	// Reset errors collected during state init? Only keep errors from actual tree evaluation if any;
	// actually state init shouldn't produce component errors unless an unknown func is called, let's reset and re-check or keep?
	// Resetting avoids double-reporting if a state default references a value statement.
	res.Errors = []Diagnostic{}

	// Mark reachability from Query and Mutation statements (language.md 2.3).
	for _, name := range orderedNames {
		st := byName[name]
		if st.Kind == StmtQuery || st.Kind == StmtMutation {
			ev.reachedSet[st.Name] = true
			if call, ok := st.Expr.(*CallExpr); ok {
				for _, arg := range call.Args {
					_ = ev.evalExpr(arg, st.Name, false)
				}
			}
		}
	}

	// Determine entry statement per language.md 2.2.
	rootStmt, hasRootStmt := byName["root"]
	var entryStmt *Statement
	fallbackUsed := false

	if hasRootStmt {
		entryStmt = rootStmt
		ev.reachedSet["root"] = true
	} else if lib != nil && lib.Spec != nil && lib.Spec.Root != "" {
		// First value statement whose value is a call to the library's root component.
		for _, name := range orderedNames {
			st := byName[name]
			if st.Kind != StmtValue {
				continue
			}
			if call, ok := st.Expr.(*CallExpr); ok && !call.IsFunc && call.Name == lib.Spec.Root {
				entryStmt = st
				fallbackUsed = true
				ev.reachedSet[st.Name] = true
				break
			}
		}
	}

	if entryStmt != nil {
		res.EntryID = entryStmt.Name
		val := ev.evalStatement(entryStmt, true)
		if comp, ok := val.(*ComponentValue); ok && comp != nil {
			res.Root = comp
			if fallbackUsed && !opts.Streaming {
				res.Errors = append(res.Errors, Diagnostic{
					Source:      "parser",
					Code:        "no-root",
					StatementID: entryStmt.Name,
					Message:     fmt.Sprintf("No root statement; using %s (%s) as fallback entry", entryStmt.Name, lib.Spec.Root),
					Severity:    "warning",
				})
			}
		} else {
			if !opts.Streaming {
				res.Errors = append(res.Errors, Diagnostic{
					Source:  "parser",
					Code:    "no-root",
					Message: "root statement did not evaluate to a component",
				})
			}
		}
	} else {
		if !opts.Streaming {
			if len(stmts) > 0 {
				res.Errors = append(res.Errors, Diagnostic{
					Source:  "parser",
					Code:    "no-root",
					Message: "No root statement or fallback root component found",
				})
			} else {
				// Empty program yields no-root or parse-failed depending on raw text; handled by caller if raw non-empty.
				res.Errors = append(res.Errors, Diagnostic{
					Source:  "parser",
					Code:    "no-root",
					Message: "No root statement found",
				})
			}
		}
	}

	// Collect unresolved names (sorted for determinism).
	for u := range ev.unresolvedSet {
		res.Unresolved = append(res.Unresolved, u)
	}
	sort.Strings(res.Unresolved)

	// Collect orphans per language.md 2.2 & 2.3 using static AST reachability:
	// When there is no root statement and no fallback entry, there are no orphans.
	if hasRootStmt || fallbackUsed {
		staticReached := computeStaticReachable(entryStmt, byName)
		for _, name := range orderedNames {
			st := byName[name]
			if st.Kind != StmtValue {
				continue
			}
			if !staticReached[st.Name] {
				res.Orphans = append(res.Orphans, st.Name)
			}
		}
	}

	return res
}

func computeStaticReachable(entry *Statement, byName map[string]*Statement) map[string]bool {
	reached := make(map[string]bool)
	var visitExpr func(Expr)
	var visitStmt func(string)

	visitStmt = func(name string) {
		if reached[name] {
			return
		}
		st, ok := byName[name]
		if !ok {
			return
		}
		reached[name] = true
		visitExpr(st.Expr)
	}

	visitExpr = func(e Expr) {
		if e == nil {
			return
		}
		switch x := e.(type) {
		case *RefExpr:
			if !x.IsState {
				visitStmt(x.Name)
			}
		case *ArrayExpr:
			for _, el := range x.Elements {
				visitExpr(el)
			}
		case *ObjectExpr:
			for _, ent := range x.Entries {
				visitExpr(ent.Value)
			}
		case *CallExpr:
			for _, arg := range x.Args {
				visitExpr(arg)
			}
		case *MemberExpr:
			visitExpr(x.Target)
		case *IndexExpr:
			visitExpr(x.Target)
			visitExpr(x.Index)
		case *UnaryExpr:
			visitExpr(x.Operand)
		case *BinaryExpr:
			visitExpr(x.Left)
			visitExpr(x.Right)
		case *TernaryExpr:
			visitExpr(x.Cond)
			visitExpr(x.Then)
			visitExpr(x.Else)
		case *AssignExpr:
			visitExpr(x.Value)
		}
	}

	if entry != nil {
		visitStmt(entry.Name)
	}
	for _, st := range byName {
		if st.Kind == StmtQuery || st.Kind == StmtMutation {
			reached[st.Name] = true
			visitExpr(st.Expr)
		}
	}
	return reached
}

type evaluator struct {
	lib               *CompiledLibrary
	byName            map[string]*Statement
	res               *EvalResult
	streaming         bool
	unresolvedSet     map[string]bool
	reachedSet        map[string]bool
	visiting          map[string]bool
	locals            map[string]any
	stateInitMode     bool
	stateInitComplete map[string]bool
}

func (e *evaluator) evalStatement(st *Statement, valuePos bool) any {
	if st == nil {
		return omitVal
	}
	e.reachedSet[st.Name] = true

	if st.Kind == StmtQuery {
		if e.stateInitMode {
			return nil
		}
		if call, ok := st.Expr.(*CallExpr); ok && len(call.Args) >= 3 {
			def := e.evalExpr(call.Args[2], st.Name, false)
			if isOmit(def) {
				return nil
			}
			return def
		}
		return nil
	}
	if st.Kind == StmtMutation {
		if e.stateInitMode {
			return nil
		}
		return map[string]any{
			"status": "idle",
			"data":   nil,
			"error":  nil,
		}
	}
	if st.Kind == StmtState {
		// Referencing a $state statement by name without '$' shouldn't normally happen,
		// as $name parses with IsState=true, but handle gracefully.
		return e.res.State[st.Name]
	}

	if e.visiting[st.Name] {
		// Cycle-closing reference is unresolved at this point (language.md 2.3).
		e.unresolvedSet[st.Name] = true
		return omitVal
	}
	e.visiting[st.Name] = true
	defer delete(e.visiting, st.Name)

	return e.evalExpr(st.Expr, st.Name, valuePos)
}

func (e *evaluator) evalExpr(expr Expr, stmtID string, valuePos bool) any {
	if expr == nil {
		return nil
	}
	switch x := expr.(type) {
	case *LiteralExpr:
		switch x.Kind {
		case LitString:
			return x.Str
		case LitNumber:
			return NormalizeNumber(x.Num)
		case LitBool:
			return x.Bool
		case LitNull:
			return nil
		}
		return nil

	case *RefExpr:
		if e.locals != nil {
			if lv, ok := e.locals[x.Name]; ok {
				return lv
			}
		}
		if x.IsState {
			if e.stateInitMode {
				if e.stateInitComplete[x.Name] {
					return e.res.State[x.Name]
				}
				return nil
			}
			if _, ok := e.res.State[x.Name]; !ok {
				// Auto-declare missing $variable with null (language.md 5.1).
				e.res.State[x.Name] = nil
			}
			return e.res.State[x.Name]
		}
		target, ok := e.byName[x.Name]
		if !ok {
			e.unresolvedSet[x.Name] = true
			if valuePos {
				return omitVal
			}
			return nil
		}
		val := e.evalStatement(target, valuePos)
		if isOmit(val) && !valuePos {
			return nil
		}
		return val

	case *AssignExpr:
		// Two-way binding expression `$name = val` or `$name` passed directly.
		if _, ok := e.res.State[x.Name]; !ok {
			e.res.State[x.Name] = nil
		}
		return &BindingValue{Binding: x.Name}

	case *ArrayExpr:
		out := make([]any, 0, len(x.Elements))
		for _, el := range x.Elements {
			// Array element is a value position (language.md 2.1)
			v := e.evalExpr(el, stmtID, true)
			if isOmit(v) {
				continue
			}
			out = append(out, v)
		}
		return out

	case *ObjectExpr:
		out := make(map[string]any, len(x.Entries))
		for _, entry := range x.Entries {
			// Object values are computed expressions (language.md 2.1)
			v := e.evalExpr(entry.Value, stmtID, false)
			if isOmit(v) {
				v = nil
			}
			out[entry.Key] = v
		}
		return out

	case *MemberExpr:
		target := e.evalExpr(x.Target, stmtID, false)
		return evalMember(target, x.Field)

	case *IndexExpr:
		target := e.evalExpr(x.Target, stmtID, false)
		idxVal := e.evalExpr(x.Index, stmtID, false)
		return evalIndex(target, idxVal)

	case *UnaryExpr:
		val := e.evalExpr(x.Operand, stmtID, false)
		switch x.Op {
		case "!":
			return !ToBoolean(val)
		case "-":
			return NormalizeNumber(-ToNumber(val))
		}
		return nil

	case *BinaryExpr:
		if x.Op == "&&" {
			left := e.evalExpr(x.Left, stmtID, false)
			if !ToBoolean(left) {
				return left
			}
			return e.evalExpr(x.Right, stmtID, false)
		}
		if x.Op == "||" {
			left := e.evalExpr(x.Left, stmtID, false)
			if ToBoolean(left) {
				return left
			}
			return e.evalExpr(x.Right, stmtID, false)
		}
		left := e.evalExpr(x.Left, stmtID, false)
		right := e.evalExpr(x.Right, stmtID, false)
		switch x.Op {
		case "+":
			_, ls := left.(string)
			_, rs := right.(string)
			if ls || rs {
				return ToString(left) + ToString(right)
			}
			return NormalizeNumber(ToNumber(left) + ToNumber(right))
		case "-":
			return NormalizeNumber(ToNumber(left) - ToNumber(right))
		case "*":
			return NormalizeNumber(ToNumber(left) * ToNumber(right))
		case "/":
			d := ToNumber(right)
			if d == 0 {
				return float64(0)
			}
			return NormalizeNumber(ToNumber(left) / d)
		case "%":
			d := ToNumber(right)
			if d == 0 {
				return float64(0)
			}
			return NormalizeNumber(math.Mod(ToNumber(left), d))
		case "==":
			return IsLooselyEqual(left, right)
		case "!=":
			return !IsLooselyEqual(left, right)
		case ">":
			return ToNumber(left) > ToNumber(right)
		case "<":
			return ToNumber(left) < ToNumber(right)
		case ">=":
			return ToNumber(left) >= ToNumber(right)
		case "<=":
			return ToNumber(left) <= ToNumber(right)
		}
		return nil

	case *TernaryExpr:
		cond := e.evalExpr(x.Cond, stmtID, false)
		if ToBoolean(cond) {
			return e.evalExpr(x.Then, stmtID, valuePos)
		}
		return e.evalExpr(x.Else, stmtID, valuePos)

	case *CallExpr:
		if x.IsFunc {
			return e.evalFuncOrActionCall(x, stmtID)
		}
		return e.evalComponentOrReservedCall(x, stmtID, valuePos)
	}
	return nil
}

func evalMember(target any, field string) any {
	if target == nil {
		return nil
	}
	switch t := target.(type) {
	case map[string]any:
		return t[field]
	case []any:
		if field == "length" {
			return float64(len(t))
		}
		out := make([]any, len(t))
		for i, el := range t {
			out[i] = evalMemberPluckElement(el, field)
		}
		return out
	case *ComponentValue:
		return nil
	default:
		return nil
	}
}

func evalMemberPluckElement(el any, field string) any {
	if el == nil {
		return nil
	}
	switch t := el.(type) {
	case map[string]any:
		return t[field]
	case []any:
		if field == "length" {
			return float64(len(t))
		}
		if idx, ok := parseNonNegInt(field); ok && idx < len(t) {
			return t[idx]
		}
		return nil
	default:
		return nil
	}
}

func parseNonNegInt(s string) (int, bool) {
	if s == "" {
		return 0, false
	}
	val := 0
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return 0, false
		}
		val = val*10 + int(s[i]-'0')
	}
	return val, true
}

func evalIndex(target any, idxVal any) any {
	if target == nil || idxVal == nil {
		return nil
	}
	switch t := target.(type) {
	case []any:
		f, ok := ecmaToNumberRaw(idxVal)
		if !ok {
			return nil
		}
		idx := int(f)
		if float64(idx) != f || idx < 0 || idx >= len(t) {
			return nil
		}
		return t[idx]
	case map[string]any:
		return t[ToString(idxVal)]
	default:
		return nil
	}
}

func (e *evaluator) evalFuncOrActionCall(call *CallExpr, stmtID string) any {
	if call.Name == "Action" {
		return e.evalActionWrapper(call, stmtID)
	}
	if IsBuiltinAction(call.Name) {
		item := e.buildBuiltinAction(call, stmtID)
		return &ActionValue{Actions: []ActionItem{item}}
	}
	if e.lib != nil {
		if ca, ok := e.lib.CustomActions[call.Name]; ok {
			item, valid := e.buildCustomAction(ca, call, stmtID)
			if !valid {
				return &ActionValue{Actions: []ActionItem{}}
			}
			return &ActionValue{Actions: []ActionItem{item}}
		}
	}

	if call.Name == "Each" {
		return e.evalEach(call, stmtID)
	}

	if IsBuiltinFunction(call.Name) {
		args := make([]any, len(call.Args))
		for i, a := range call.Args {
			v := e.evalExpr(a, stmtID, false)
			if isOmit(v) {
				v = nil
			}
			args[i] = v
		}
		res, _ := evalBuiltinFunc(call.Name, args)
		return res
	}

	// Custom library function
	if e.lib != nil {
		if cf, ok := e.lib.CustomFuncs[call.Name]; ok {
			if e.stateInitMode {
				// Custom library functions run only in the client, not in state defaults (language.md 5.1).
				return nil
			}
			return e.evalCustomFunc(cf, call, stmtID)
		}
	}

	// Unknown @Name
	e.res.Errors = append(e.res.Errors, Diagnostic{
		Source:      "parser",
		Code:        "unknown-function",
		StatementID: stmtID,
		Message:     fmt.Sprintf("Unknown function @%s", call.Name),
	})
	return nil
}

func (e *evaluator) evalEach(call *CallExpr, stmtID string) any {
	if len(call.Args) < 3 {
		return []any{}
	}
	arrVal := e.evalExpr(call.Args[0], stmtID, false)
	arr, ok := arrVal.([]any)
	if !ok {
		return []any{}
	}
	varNameVal := e.evalExpr(call.Args[1], stmtID, false)
	varName := ToString(varNameVal)
	if varName == "" {
		return []any{}
	}
	tmpl := call.Args[2]
	out := make([]any, 0, len(arr))

	prevLocals := e.locals
	for _, el := range arr {
		newLocals := make(map[string]any, len(prevLocals)+1)
		for k, v := range prevLocals {
			newLocals[k] = v
		}
		newLocals[varName] = el
		e.locals = newLocals
		val := e.evalExpr(tmpl, stmtID, true)
		if !isOmit(val) {
			out = append(out, val)
		}
	}
	e.locals = prevLocals
	return out
}

func (e *evaluator) evalCustomFunc(cf *CompiledFunction, call *CallExpr, stmtID string) any {
	if len(call.Args) > len(cf.Params) {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "parser",
			Code:        "excess-args",
			StatementID: stmtID,
			Message:     fmt.Sprintf("Too many arguments for @%s", cf.Name),
			Hint:        cf.Hint,
		})
	}

	argMap := make(map[string]any, len(cf.Params))
	for idx, param := range cf.Params {
		if idx >= len(call.Args) {
			if param.HasDefault {
				argMap[param.Name] = param.Default
				continue
			}
			if param.Required {
				e.res.Errors = append(e.res.Errors, Diagnostic{
					Source:      "parser",
					Code:        "missing-required",
					StatementID: stmtID,
					Path:        "/" + param.Name,
					Message:     fmt.Sprintf("Missing required argument %q for @%s", param.Name, cf.Name),
					Hint:        cf.Hint,
				})
				return nil
			}
			continue
		}

		argExpr := call.Args[idx]
		val := e.evalExpr(argExpr, stmtID, false)
		if isOmit(val) {
			val = nil
		}

		// Explicit null literal vs runtime null (e.g. unset $var / unresolved ref)
		_, isLitNull := isLiteralNull(argExpr)
		isLiteral := isLiteralExpr(argExpr)

		if val == nil {
			if param.HasDefault {
				argMap[param.Name] = param.Default
				continue
			}
			if param.Required {
				if isLitNull {
					e.res.Errors = append(e.res.Errors, Diagnostic{
						Source:      "parser",
						Code:        "null-required",
						StatementID: stmtID,
						Path:        "/" + param.Name,
						Message:     fmt.Sprintf("Null required argument %q for @%s", param.Name, cf.Name),
						Hint:        cf.Hint,
					})
				}
				return nil
			}
			continue
		}

		// Type check against param schema
		if !e.matchesSchema(val, param.Schema) {
			code := "runtime-error"
			if isLiteral {
				code = "type-mismatch"
			}
			if !e.streaming || isLiteral {
				e.res.Errors = append(e.res.Errors, Diagnostic{
					Source:      "parser",
					Code:        code,
					StatementID: stmtID,
					Path:        "/" + param.Name,
					Message:     fmt.Sprintf("Type mismatch for argument %q of @%s", param.Name, cf.Name),
					Hint:        cf.Hint,
				})
			}
			if param.HasDefault {
				argMap[param.Name] = param.Default
				continue
			}
			if param.Required {
				return nil
			}
			continue
		}

		argMap[param.Name] = val
	}

	impl := e.lib.CustomImpls[cf.Name]
	if impl == nil {
		return nil
	}
	ret, err := impl(argMap)
	if err != nil {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "runtime",
			Code:        "runtime-error",
			StatementID: stmtID,
			Message:     err.Error(),
		})
		return nil
	}
	if cf.Returns != nil && ret != nil && !e.matchesSchema(ret, cf.Returns) {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "runtime",
			Code:        "runtime-error",
			StatementID: stmtID,
			Message:     fmt.Sprintf("Return type mismatch for @%s", cf.Name),
		})
		return nil
	}
	return ret
}

func (e *evaluator) evalActionWrapper(call *CallExpr, stmtID string) any {
	var items []ActionItem
	if len(call.Args) > 0 {
		val := e.evalExpr(call.Args[0], stmtID, false)
		if arr, ok := val.([]any); ok {
			for _, el := range arr {
				if av, ok := el.(*ActionValue); ok {
					items = append(items, av.Actions...)
				}
			}
		} else if av, ok := val.(*ActionValue); ok {
			items = append(items, av.Actions...)
		}
	}
	return &ActionValue{Actions: items}
}

func (e *evaluator) buildBuiltinAction(call *CallExpr, stmtID string) ActionItem {
	switch call.Name {
	case "Set":
		args := []any{}
		if len(call.Args) >= 1 {
			if ref, ok := call.Args[0].(*RefExpr); ok {
				if ref.IsState {
					if _, exists := e.res.State[ref.Name]; !exists {
						e.res.State[ref.Name] = nil
					}
				}
				args = append(args, ref.Name)
			}
		}
		if len(call.Args) >= 2 {
			v := e.evalExpr(call.Args[1], stmtID, false)
			if isOmit(v) {
				v = nil
			}
			args = append(args, v)
		}
		return ActionItem{Action: "Set", Args: args}

	case "Reset":
		args := make([]any, 0, len(call.Args))
		for _, a := range call.Args {
			if ref, ok := a.(*RefExpr); ok {
				if ref.IsState {
					if _, exists := e.res.State[ref.Name]; !exists {
						e.res.State[ref.Name] = nil
					}
				}
				args = append(args, ref.Name)
			}
		}
		return ActionItem{Action: "Reset", Args: args}

	case "Run":
		args := make([]any, 0, len(call.Args))
		for _, a := range call.Args {
			if ref, ok := a.(*RefExpr); ok {
				e.reachedSet[ref.Name] = true
				args = append(args, ref.Name)
			}
		}
		return ActionItem{Action: "Run", Args: args}

	case "ToAssistant":
		args := make([]any, 0, 2)
		if len(call.Args) >= 1 {
			msg := e.evalExpr(call.Args[0], stmtID, false)
			if isOmit(msg) {
				msg = nil
			}
			args = append(args, msg)
		}
		if len(call.Args) >= 2 {
			ctx := e.evalExpr(call.Args[1], stmtID, false)
			if !isOmit(ctx) && ctx != nil {
				args = append(args, ctx)
			}
		}
		return ActionItem{Action: "ToAssistant", Args: args}

	case "OpenUrl":
		args := make([]any, 0, 1)
		if len(call.Args) >= 1 {
			u := e.evalExpr(call.Args[0], stmtID, false)
			if isOmit(u) {
				u = nil
			}
			args = append(args, u)
		}
		return ActionItem{Action: "OpenUrl", Args: args}
	}
	return ActionItem{Action: call.Name, Args: []any{}}
}

func (e *evaluator) buildCustomAction(ca *CompiledAction, call *CallExpr, stmtID string) (ActionItem, bool) {
	if len(call.Args) > len(ca.Params) {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "parser",
			Code:        "excess-args",
			StatementID: stmtID,
			Message:     fmt.Sprintf("Too many arguments for @%s", ca.Name),
			Hint:        ca.Hint,
		})
	}
	args := make([]any, 0, len(ca.Params))
	for i, param := range ca.Params {
		if i >= len(call.Args) {
			if param.HasDefault {
				args = append(args, param.Default)
				continue
			}
			if param.Required {
				e.res.Errors = append(e.res.Errors, Diagnostic{
					Source:      "parser",
					Code:        "missing-required",
					StatementID: stmtID,
					Path:        "/" + param.Name,
					Message:     fmt.Sprintf("Missing required argument %q for @%s", param.Name, ca.Name),
					Hint:        ca.Hint,
				})
				return ActionItem{}, false
			}
			continue
		}
		val := e.evalExpr(call.Args[i], stmtID, false)
		if isOmit(val) {
			val = nil
		}
		if val == nil {
			if param.HasDefault {
				args = append(args, param.Default)
				continue
			}
			if param.Required {
				return ActionItem{}, false
			}
			continue
		}
		if !e.matchesSchema(val, param.Schema) {
			code := "runtime-error"
			if isLiteralExpr(call.Args[i]) {
				code = "type-mismatch"
			}
			e.res.Errors = append(e.res.Errors, Diagnostic{
				Source:      "parser",
				Code:        code,
				StatementID: stmtID,
				Path:        "/" + param.Name,
				Message:     fmt.Sprintf("Type mismatch for argument %q of @%s", param.Name, ca.Name),
				Hint:        ca.Hint,
			})
			return ActionItem{}, false
		}
		args = append(args, val)
	}
	return ActionItem{Action: ca.Name, Args: args}, true
}

func (e *evaluator) evalComponentOrReservedCall(call *CallExpr, stmtID string, valuePos bool) any {
	if call.Name == "Action" {
		return e.evalActionWrapper(call, stmtID)
	}
	if call.Name == "Query" || call.Name == "Mutation" {
		if valuePos {
			e.res.Errors = append(e.res.Errors, Diagnostic{
				Source:      "parser",
				Code:        "inline-reserved",
				StatementID: stmtID,
				Component:   call.Name,
				Message:     fmt.Sprintf("%s is only valid as the top-level right side of a statement", call.Name),
			})
			return omitVal
		}
		return nil
	}

	if e.lib == nil {
		return &ComponentValue{Type: call.Name, Props: map[string]any{}}
	}
	cs, ok := e.lib.Components[call.Name]
	if !ok {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "parser",
			Code:        "unknown-component",
			StatementID: stmtID,
			Component:   call.Name,
			Message:     fmt.Sprintf("Unknown component %s", call.Name),
			Hint:        fmt.Sprintf("Available components: %s", strings.Join(e.lib.ComponentOrder, ", ")),
		})
		return omitVal
	}

	if len(call.Args) > len(cs.Props) {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "parser",
			Code:        "excess-args",
			StatementID: stmtID,
			Component:   cs.Name,
			Message:     fmt.Sprintf("Too many arguments for %s", cs.Name),
			Hint:        cs.Hint,
		})
	}

	props := make(map[string]any)
	for i, prop := range cs.Props {
		if i >= len(call.Args) {
			if prop.Required {
				if prop.HasDefault {
					props[prop.Name] = prop.Default
					continue
				}
				if !e.streaming {
					e.res.Errors = append(e.res.Errors, Diagnostic{
						Source:      "parser",
						Code:        "missing-required",
						StatementID: stmtID,
						Component:   cs.Name,
						Path:        "/" + prop.Name,
						Message:     fmt.Sprintf("missing required field \"/%s\"", prop.Name),
						Hint:        cs.Hint,
					})
				}
				return omitVal
			}
			continue
		}

		argExpr := call.Args[i]
		// Bindable prop with direct $state reference -> { "$binding": "$name" }
		if prop.Bindable {
			if ref, ok := argExpr.(*RefExpr); ok && ref.IsState {
				if _, exists := e.res.State[ref.Name]; !exists {
					e.res.State[ref.Name] = nil
				}
				props[prop.Name] = &BindingValue{Binding: ref.Name}
				continue
			}
		}

		val, hadUnresolved := e.evalPropExpr(argExpr, stmtID, prop.Schema)
		if isOmit(val) || val == nil {
			if prop.Required {
				if prop.HasDefault {
					props[prop.Name] = prop.Default
					continue
				}
				_, isExplicitNull := isLiteralNull(argExpr)
				if isExplicitNull {
					e.res.Errors = append(e.res.Errors, Diagnostic{
						Source:      "parser",
						Code:        "null-required",
						StatementID: stmtID,
						Component:   cs.Name,
						Path:        "/" + prop.Name,
						Message:     fmt.Sprintf("required field \"/%s\" cannot be null", prop.Name),
						Hint:        cs.Hint,
					})
					return omitVal
				}
				// While streaming, don't report missing-required caused only by unresolved references (language.md 2.3).
				if e.streaming && hadUnresolved {
					return omitVal
				}
				if !e.streaming {
					e.res.Errors = append(e.res.Errors, Diagnostic{
						Source:      "parser",
						Code:        "missing-required",
						StatementID: stmtID,
						Component:   cs.Name,
						Path:        "/" + prop.Name,
						Message:     fmt.Sprintf("missing required field \"/%s\"", prop.Name),
						Hint:        cs.Hint,
					})
				}
				return omitVal
			}
			continue
		}

		// Validate value against prop schema
		validated, ok := e.validateAndFilterProp(val, prop.Schema, stmtID, cs, "/"+prop.Name)
		if !ok {
			if prop.HasDefault {
				props[prop.Name] = prop.Default
				continue
			}
			if prop.Required {
				return omitVal
			}
			continue
		}
		props[prop.Name] = validated
	}

	return &ComponentValue{
		ID:    stmtID,
		Type:  cs.Name,
		Props: props,
	}
}

func (e *evaluator) evalPropExpr(expr Expr, stmtID string, schema *SchemaNode) (any, bool) {
	beforeUnresolved := len(e.unresolvedSet)
	// For array literal in a prop, evaluate elements directly so explicit nulls are preserved
	// while unresolved refs and dropped components are omitted.
	if arrExpr, ok := expr.(*ArrayExpr); ok {
		isCompSlot := schema != nil && schema.Type == "array" && e.isComponentOnlySchema(schema.Items)
		elems := make([]any, 0, len(arrExpr.Elements))
		for _, el := range arrExpr.Elements {
			if _, isNull := isLiteralNull(el); isNull {
				elems = append(elems, nil)
				continue
			}
			v := e.evalExpr(el, stmtID, true)
			if isOmit(v) {
				continue
			}
			if isCompSlot {
				if _, isComp := v.(*ComponentValue); !isComp {
					// Data in component-only slot -> type-mismatch, element left out (language.md 8.4)
					e.res.Errors = append(e.res.Errors, Diagnostic{
						Source:      "parser",
						Code:        "type-mismatch",
						StatementID: stmtID,
						Message:     "Expected component in component slot",
					})
					continue
				}
			}
			elems = append(elems, v)
		}
		return elems, len(e.unresolvedSet) > beforeUnresolved
	}

	val := e.evalExpr(expr, stmtID, true)
	return val, len(e.unresolvedSet) > beforeUnresolved
}

func (e *evaluator) validateAndFilterProp(val any, schema *SchemaNode, stmtID string, cs *ComponentSpec, path string) (any, bool) {
	if schema == nil {
		return val, true
	}

	// Component-only slot
	if e.isComponentOnlySchema(schema) {
		if _, isComp := val.(*ComponentValue); !isComp {
			e.res.Errors = append(e.res.Errors, Diagnostic{
				Source:      "parser",
				Code:        "type-mismatch",
				StatementID: stmtID,
				Component:   cs.Name,
				Path:        path,
				Message:     fmt.Sprintf("Type mismatch for %s", path),
				Hint:        cs.Hint,
			})
			return nil, false
		}
		return val, true
	}

	// Action slot: accepts ActionValue or plain list of ActionValues (language.md 6.3)
	if e.isActionSchema(schema) {
		if _, isAct := val.(*ActionValue); isAct {
			return val, true
		}
		if arr, isArr := val.([]any); isArr {
			allActions := true
			for _, el := range arr {
				if _, isAct := el.(*ActionValue); !isAct {
					allActions = false
					break
				}
			}
			if allActions {
				return val, true
			}
		}
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "parser",
			Code:        "type-mismatch",
			StatementID: stmtID,
			Component:   cs.Name,
			Path:        path,
			Message:     fmt.Sprintf("Expected action for %s", path),
			Hint:        cs.Hint,
		})
		return nil, false
	}

	// Array schema: bare value is type-mismatch (language.md 8.4)
	if schema.Type == "array" {
		arr, ok := val.([]any)
		if !ok {
			e.res.Errors = append(e.res.Errors, Diagnostic{
				Source:      "parser",
				Code:        "type-mismatch",
				StatementID: stmtID,
				Component:   cs.Name,
				Path:        path,
				Message:     fmt.Sprintf("Expected array for %s", path),
				Hint:        cs.Hint,
			})
			return nil, false
		}
		if schema.Items != nil && e.isComponentOnlySchema(schema.Items) {
			filtered := make([]any, 0, len(arr))
			for _, el := range arr {
				if el == nil {
					filtered = append(filtered, nil)
					continue
				}
				if _, isComp := el.(*ComponentValue); !isComp {
					e.res.Errors = append(e.res.Errors, Diagnostic{
						Source:      "parser",
						Code:        "type-mismatch",
						StatementID: stmtID,
						Component:   cs.Name,
						Path:        path,
						Message:     fmt.Sprintf("Expected component in array %s", path),
						Hint:        cs.Hint,
					})
					continue
				}
				filtered = append(filtered, el)
			}
			return filtered, true
		}
		return arr, true
	}

	// Scalar / enum / object checks
	if len(schema.Enum) > 0 {
		if e.streaming {
			return val, true
		}
		matched := false
		for _, allowed := range schema.Enum {
			if valuesEqualStrict(val, allowed) {
				matched = true
				break
			}
		}
		if !matched {
			e.res.Errors = append(e.res.Errors, Diagnostic{
				Source:      "parser",
				Code:        "type-mismatch",
				StatementID: stmtID,
				Component:   cs.Name,
				Path:        path,
				Message:     fmt.Sprintf("Invalid enum value for %s", path),
				Hint:        cs.Hint,
			})
			return nil, false
		}
	}

	if !e.matchesSchema(val, schema) {
		e.res.Errors = append(e.res.Errors, Diagnostic{
			Source:      "parser",
			Code:        "type-mismatch",
			StatementID: stmtID,
			Component:   cs.Name,
			Path:        path,
			Message:     fmt.Sprintf("Type mismatch for %s", path),
			Hint:        cs.Hint,
		})
		return nil, false
	}

	return val, true
}

func (e *evaluator) isComponentOnlySchema(schema *SchemaNode) bool {
	if schema == nil || e.lib == nil {
		return false
	}
	if schema.Ref != "" {
		name := strings.TrimPrefix(schema.Ref, "#/$defs/")
		_, isComp := e.lib.Components[name]
		return isComp
	}
	if len(schema.AnyOf) > 0 {
		for _, sub := range schema.AnyOf {
			if !e.isComponentOnlySchema(sub) {
				return false
			}
		}
		return true
	}
	return false
}

func (e *evaluator) isActionSchema(schema *SchemaNode) bool {
	if schema == nil || e.lib == nil {
		return false
	}
	if schema.Ref != "" {
		name := strings.TrimPrefix(schema.Ref, "#/$defs/")
		return e.lib.KnownActions[name]
	}
	if len(schema.AnyOf) > 0 {
		for _, sub := range schema.AnyOf {
			if !e.isActionSchema(sub) {
				return false
			}
		}
		return true
	}
	return false
}

func (e *evaluator) matchesSchema(val any, schema *SchemaNode) bool {
	if schema == nil {
		return true
	}
	if len(schema.AnyOf) > 0 {
		for _, sub := range schema.AnyOf {
			if e.matchesSchema(val, sub) {
				return true
			}
		}
		return false
	}
	if schema.Ref != "" {
		name := strings.TrimPrefix(schema.Ref, "#/$defs/")
		if _, isComp := e.lib.Components[name]; isComp {
			_, ok := val.(*ComponentValue)
			return ok
		}
		if e.lib.KnownActions[name] {
			_, ok := val.(*ActionValue)
			return ok
		}
		if e.lib.Spec != nil && e.lib.Spec.Schema != nil && e.lib.Spec.Schema.Defs != nil {
			if def, ok := e.lib.Spec.Schema.Defs.Get(name); ok {
				return e.matchesSchema(val, def)
			}
		}
	}
	if len(schema.Enum) > 0 {
		for _, allowed := range schema.Enum {
			if valuesEqualStrict(val, allowed) {
				return true
			}
		}
		return false
	}
	switch schema.Type {
	case "":
		return true
	case "string":
		_, ok := val.(string)
		return ok
	case "number", "integer":
		switch val.(type) {
		case float64, int, int64:
			return true
		}
		return false
	case "boolean":
		_, ok := val.(bool)
		return ok
	case "array":
		_, ok := val.([]any)
		return ok
	case "object":
		_, ok := val.(map[string]any)
		return ok
	case "null":
		return val == nil
	}
	return true
}

func valuesEqualStrict(a, b any) bool {
	if ai, ok := a.(int); ok {
		a = float64(ai)
	}
	if bi, ok := b.(int); ok {
		b = float64(bi)
	}
	return a == b
}

func isLiteralNull(expr Expr) (bool, bool) {
	lit, ok := expr.(*LiteralExpr)
	return ok && lit.Kind == LitNull, ok && lit.Kind == LitNull
}

func isLiteralExpr(expr Expr) bool {
	switch x := expr.(type) {
	case *LiteralExpr:
		return true
	case *UnaryExpr:
		return isLiteralExpr(x.Operand)
	case *ArrayExpr:
		return true
	case *ObjectExpr:
		return true
	}
	return false
}
