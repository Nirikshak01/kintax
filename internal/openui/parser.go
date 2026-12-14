package openui

import (
	"strings"
)

type statementSpan struct {
	raw        string
	incomplete bool
}

type ternaryPhase int

const (
	ternaryExpectColon ternaryPhase = iota
	ternaryExpectElseOperand
)

// scanStatementSpans splits preprocessed source into statement-sized chunks
// following language.md section 1.4 and section 4 byte-for-byte.
func scanStatementSpans(src string, isFinal bool) (completed []statementSpan, pending string, pendingIncomplete bool) {
	if src == "" {
		return nil, "", false
	}

	lines := splitLinesPreserve(src)
	var cur strings.Builder
	inQuote := byte(0)
	escaped := false
	var bracketStack []byte
	var ternaryStack []ternaryPhase

	resetState := func() {
		cur.Reset()
		inQuote = 0
		escaped = false
		bracketStack = nil
		ternaryStack = nil
	}

	updateTernaryFromLine := func(line string, startQuote byte, startStackLen int) {
		// Re-lex current accumulated buffer if we want exact token context,
		// or scan the single line cleanly. Re-lexing cur.String() is fast and 100% exact!
		_ = line
		_ = startQuote
		_ = startStackLen
	}
	_ = updateTernaryFromLine

	computeStates := func(buf string) (q byte, esc bool, bstack []byte, tstack []ternaryPhase) {
		// Scan quotes and brackets char-by-char.
		for i := 0; i < len(buf); i++ {
			c := buf[i]
			if q != 0 {
				if esc {
					esc = false
					continue
				}
				if c == '\\' {
					esc = true
					continue
				}
				if c == q {
					q = 0
				}
				continue
			}
			switch c {
			case '"', '\'':
				q = c
			case '(', '[', '{':
				bstack = append(bstack, c)
			case ')':
				if len(bstack) > 0 && bstack[len(bstack)-1] == '(' {
					bstack = bstack[:len(bstack)-1]
				}
			case ']':
				if len(bstack) > 0 && bstack[len(bstack)-1] == '[' {
					bstack = bstack[:len(bstack)-1]
				}
			case '}':
				if len(bstack) > 0 && bstack[len(bstack)-1] == '{' {
					bstack = bstack[:len(bstack)-1]
				}
			}
		}

		// Track open ternaries at bracket depth 0 using tokens.
		toks := Lex(buf)
		depth := 0
		var b2 []byte
		afterDot := false
		for idx, tok := range toks {
			if tok.Kind == TokEOF || tok.Kind == TokNewline {
				continue
			}
			// Ignore postfix field names right after '.'
			if afterDot {
				afterDot = false
				continue
			}
			if tok.Kind == TokDot {
				afterDot = true
				continue
			}
			switch tok.Kind {
			case TokLParen:
				b2 = append(b2, '(')
				depth = len(b2)
			case TokLBracket:
				b2 = append(b2, '[')
				depth = len(b2)
			case TokLBrace:
				b2 = append(b2, '{')
				depth = len(b2)
			case TokRParen:
				if len(b2) > 0 && b2[len(b2)-1] == '(' {
					b2 = b2[:len(b2)-1]
				}
				depth = len(b2)
			case TokRBracket:
				if len(b2) > 0 && b2[len(b2)-1] == '[' {
					b2 = b2[:len(b2)-1]
				}
				depth = len(b2)
			case TokRBrace:
				if len(b2) > 0 && b2[len(b2)-1] == '{' {
					b2 = b2[:len(b2)-1]
				}
				depth = len(b2)
			}

			if depth == 0 {
				if tok.Kind == TokQuestion {
					tstack = append(tstack, ternaryExpectColon)
				} else if tok.Kind == TokColon {
					if len(tstack) > 0 && tstack[len(tstack)-1] == ternaryExpectColon {
						tstack[len(tstack)-1] = ternaryExpectElseOperand
					}
				} else if len(tstack) > 0 && tstack[len(tstack)-1] == ternaryExpectElseOperand {
					// If this token starts a call (e.g. Ident followed by '('), wait for ')'.
					if (tok.Kind == TokUpperIdent || tok.Kind == TokFunc) && idx+1 < len(toks) && toks[idx+1].Kind == TokLParen {
						continue
					}
					switch tok.Kind {
					case TokLowerIdent, TokUpperIdent, TokState, TokString, TokNumber, TokBool, TokNull, TokRParen, TokRBracket, TokRBrace:
						tstack = tstack[:len(tstack)-1]
					}
				}
			}
		}
		return q, esc, bstack, tstack
	}

	nextNonWhitespaceChar := func(fromLine int) (byte, bool) {
		for j := fromLine; j < len(lines); j++ {
			for k := 0; k < len(lines[j]); k++ {
				c := lines[j][k]
				if c != ' ' && c != '\t' && c != '\r' && c != '\n' {
					return c, true
				}
			}
		}
		return 0, false
	}

	for i, line := range lines {
		cur.WriteString(line)
		hasNewline := strings.HasSuffix(line, "\n")
		if !hasNewline {
			// Last line without trailing newline.
			inQuote, escaped, bracketStack, ternaryStack = computeStates(cur.String())
			break
		}

		inQuote, escaped, bracketStack, ternaryStack = computeStates(cur.String())
		if inQuote != 0 || len(bracketStack) > 0 || len(ternaryStack) > 0 {
			continue
		}

		// Check if next line starts with '?'
		nextCh, hasNext := nextNonWhitespaceChar(i + 1)
		if hasNext {
			if nextCh == '?' {
				continue
			}
			// Complete statement!
			raw := strings.TrimRight(cur.String(), "\r\n")
			if strings.TrimSpace(raw) != "" {
				completed = append(completed, statementSpan{raw: raw, incomplete: false})
			}
			resetState()
		} else {
			// No non-whitespace char after this newline yet.
			if isFinal {
				raw := strings.TrimRight(cur.String(), "\r\n")
				if strings.TrimSpace(raw) != "" {
					completed = append(completed, statementSpan{raw: raw, incomplete: false})
				}
				resetState()
			}
			// Otherwise wait in pending because next line might start with '?'
		}
	}

	if cur.Len() > 0 {
		inQuote, escaped, bracketStack, ternaryStack = computeStates(cur.String())
		_ = escaped
		_ = ternaryStack
		isInc := inQuote != 0 || len(bracketStack) > 0
		if isFinal {
			raw := strings.TrimRight(cur.String(), "\r\n")
			if strings.TrimSpace(raw) != "" {
				completed = append(completed, statementSpan{raw: raw, incomplete: isInc})
			}
		} else {
			pending = cur.String()
			pendingIncomplete = isInc
		}
	}

	return completed, pending, pendingIncomplete
}

// closeImplicit closes an unterminated string (adding '\' if ending mid-escape)
// and unclosed brackets in reverse order per language.md section 4 rule 2.
func closeImplicit(src string) (closed string, wasIncomplete bool) {
	var q byte
	escaped := false
	var stack []byte
	for i := 0; i < len(src); i++ {
		c := src[i]
		if q != 0 {
			if escaped {
				escaped = false
				continue
			}
			if c == '\\' {
				escaped = true
				continue
			}
			if c == q {
				q = 0
			}
			continue
		}
		switch c {
		case '"', '\'':
			q = c
		case '(', '[', '{':
			stack = append(stack, c)
		case ')':
			if len(stack) > 0 && stack[len(stack)-1] == '(' {
				stack = stack[:len(stack)-1]
			}
		case ']':
			if len(stack) > 0 && stack[len(stack)-1] == '[' {
				stack = stack[:len(stack)-1]
			}
		case '}':
			if len(stack) > 0 && stack[len(stack)-1] == '{' {
				stack = stack[:len(stack)-1]
			}
		}
	}

	wasIncomplete = q != 0 || len(stack) > 0
	if !wasIncomplete {
		return src, false
	}

	var out strings.Builder
	out.Grow(len(src) + len(stack) + 3)
	out.WriteString(src)
	if q != 0 {
		if escaped {
			out.WriteByte('\\')
		}
		out.WriteByte(q)
	}
	for i := len(stack) - 1; i >= 0; i-- {
		switch stack[i] {
		case '(':
			out.WriteByte(')')
		case '[':
			out.WriteByte(']')
		case '{':
			out.WriteByte('}')
		}
	}
	return out.String(), true
}

// ParseStatement parses a single statement string (with implicit closing if needed).
func ParseStatement(raw string) (*Statement, bool) {
	closed, incomplete := closeImplicit(raw)
	toks := Lex(closed)
	p := &exprParser{toks: toks}
	p.skipNewlines()

	if p.cur().Kind != TokLowerIdent && p.cur().Kind != TokUpperIdent && p.cur().Kind != TokState {
		return nil, false
	}
	nameTok := p.advance()
	p.skipNewlines()
	if p.cur().Kind != TokEq {
		return nil, false
	}
	p.advance() // consume '='
	p.skipNewlines()

	expr, ok := p.parseExpr()
	if !ok {
		return nil, false
	}

	kind := classifyStatement(nameTok.Kind, expr)
	return &Statement{
		Name:       nameTok.Str,
		Kind:       kind,
		Expr:       expr,
		Raw:        raw,
		Incomplete: incomplete,
	}, true
}

func classifyStatement(lhsKind TokenKind, expr Expr) StatementKind {
	if call, ok := expr.(*CallExpr); ok && !call.IsFunc {
		if call.Name == "Query" {
			return StmtQuery
		}
		if call.Name == "Mutation" {
			return StmtMutation
		}
	}
	if lhsKind == TokState {
		return StmtState
	}
	return StmtValue
}

// ParseStatements parses preprocessed OpenUI Lang source text as a complete program.
func ParseStatements(preprocessed string) (stmts []*Statement, incomplete bool) {
	spans, _, _ := scanStatementSpans(preprocessed, true)
	for _, sp := range spans {
		if sp.incomplete {
			incomplete = true
		}
		if st, ok := ParseStatement(sp.raw); ok {
			stmts = append(stmts, st)
		}
	}
	return stmts, incomplete
}

// exprParser implements the recursive descent grammar from language.md section 1.6.
type exprParser struct {
	toks []Token
	pos  int
}

func (p *exprParser) cur() Token {
	if p.pos >= len(p.toks) {
		return Token{Kind: TokEOF}
	}
	return p.toks[p.pos]
}

func (p *exprParser) peek(offset int) Token {
	idx := p.pos + offset
	if idx < 0 || idx >= len(p.toks) {
		return Token{Kind: TokEOF}
	}
	return p.toks[idx]
}

func (p *exprParser) advance() Token {
	t := p.cur()
	if p.pos < len(p.toks) {
		p.pos++
	}
	return t
}

func (p *exprParser) skipNewlines() {
	for p.cur().Kind == TokNewline {
		p.advance()
	}
}

func (p *exprParser) skipSep() {
	for p.cur().Kind == TokComma || p.cur().Kind == TokNewline {
		p.advance()
	}
}

func (p *exprParser) parseExpr() (Expr, bool) {
	// Check for binding assignment `$name = expression` inside expression (language.md 1.5)
	if p.cur().Kind == TokState && p.peek(1).Kind == TokEq {
		name := p.advance().Str
		p.advance() // consume '='
		p.skipNewlines()
		val, ok := p.parseTernary()
		if !ok {
			return nil, false
		}
		return &AssignExpr{Name: name, Value: val}, true
	}
	return p.parseTernary()
}

func (p *exprParser) parseTernary() (Expr, bool) {
	cond, ok := p.parseOr()
	if !ok {
		return nil, false
	}
	save := p.pos
	p.skipNewlines()
	if p.cur().Kind != TokQuestion {
		p.pos = save
		return cond, true
	}
	p.advance() // '?'
	p.skipNewlines()
	thenExpr, ok := p.parseTernary()
	if !ok {
		return nil, false
	}
	p.skipNewlines()
	if p.cur().Kind != TokColon {
		return nil, false
	}
	p.advance() // ':'
	p.skipNewlines()
	elseExpr, ok := p.parseTernary()
	if !ok {
		return nil, false
	}
	return &TernaryExpr{Cond: cond, Then: thenExpr, Else: elseExpr}, true
}

func (p *exprParser) parseOr() (Expr, bool) {
	left, ok := p.parseAnd()
	if !ok {
		return nil, false
	}
	for p.cur().Kind == TokOr {
		p.advance()
		p.skipNewlines()
		right, ok := p.parseAnd()
		if !ok {
			return nil, false
		}
		left = &BinaryExpr{Op: "||", Left: left, Right: right}
	}
	return left, true
}

func (p *exprParser) parseAnd() (Expr, bool) {
	left, ok := p.parseEquality()
	if !ok {
		return nil, false
	}
	for p.cur().Kind == TokAnd {
		p.advance()
		p.skipNewlines()
		right, ok := p.parseEquality()
		if !ok {
			return nil, false
		}
		left = &BinaryExpr{Op: "&&", Left: left, Right: right}
	}
	return left, true
}

func (p *exprParser) parseEquality() (Expr, bool) {
	left, ok := p.parseComparison()
	if !ok {
		return nil, false
	}
	for p.cur().Kind == TokEqEq || p.cur().Kind == TokNeq {
		op := p.advance().Raw
		p.skipNewlines()
		right, ok := p.parseComparison()
		if !ok {
			return nil, false
		}
		left = &BinaryExpr{Op: op, Left: left, Right: right}
	}
	return left, true
}

func (p *exprParser) parseComparison() (Expr, bool) {
	left, ok := p.parseAdditive()
	if !ok {
		return nil, false
	}
	for p.cur().Kind == TokGt || p.cur().Kind == TokLt || p.cur().Kind == TokGte || p.cur().Kind == TokLte {
		op := p.advance().Raw
		p.skipNewlines()
		right, ok := p.parseAdditive()
		if !ok {
			return nil, false
		}
		left = &BinaryExpr{Op: op, Left: left, Right: right}
	}
	return left, true
}

func (p *exprParser) parseAdditive() (Expr, bool) {
	left, ok := p.parseMultiplicative()
	if !ok {
		return nil, false
	}
	for p.cur().Kind == TokPlus || p.cur().Kind == TokMinus {
		op := p.advance().Raw
		p.skipNewlines()
		right, ok := p.parseMultiplicative()
		if !ok {
			return nil, false
		}
		left = &BinaryExpr{Op: op, Left: left, Right: right}
	}
	return left, true
}

func (p *exprParser) parseMultiplicative() (Expr, bool) {
	left, ok := p.parseUnary()
	if !ok {
		return nil, false
	}
	for p.cur().Kind == TokStar || p.cur().Kind == TokSlash || p.cur().Kind == TokPercent {
		op := p.advance().Raw
		p.skipNewlines()
		right, ok := p.parseUnary()
		if !ok {
			return nil, false
		}
		left = &BinaryExpr{Op: op, Left: left, Right: right}
	}
	return left, true
}

func (p *exprParser) parseUnary() (Expr, bool) {
	if p.cur().Kind == TokBang || p.cur().Kind == TokMinus {
		op := p.advance().Raw
		operand, ok := p.parseUnary()
		if !ok {
			return nil, false
		}
		return &UnaryExpr{Op: op, Operand: operand}, true
	}
	return p.parsePostfix()
}

func (p *exprParser) parsePostfix() (Expr, bool) {
	expr, ok := p.parsePrimary()
	if !ok {
		return nil, false
	}
	for {
		switch p.cur().Kind {
		case TokDot:
			p.advance()
			field := p.readKeyOrField()
			expr = &MemberExpr{Target: expr, Field: field}
		case TokLBracket:
			p.advance()
			p.skipNewlines()
			idxExpr, ok := p.parseExpr()
			if !ok {
				return nil, false
			}
			p.skipNewlines()
			if p.cur().Kind == TokRBracket {
				p.advance()
			}
			expr = &IndexExpr{Target: expr, Index: idxExpr}
		default:
			return expr, true
		}
	}
}

func (p *exprParser) parsePrimary() (Expr, bool) {
	tok := p.cur()
	switch tok.Kind {
	case TokString:
		p.advance()
		return &LiteralExpr{Kind: LitString, Str: tok.Str}, true
	case TokNumber:
		p.advance()
		return &LiteralExpr{Kind: LitNumber, Num: tok.Num}, true
	case TokBadNumber:
		p.advance()
		return &LiteralExpr{Kind: LitNull}, true
	case TokBool:
		p.advance()
		return &LiteralExpr{Kind: LitBool, Bool: tok.Bool}, true
	case TokNull:
		p.advance()
		return &LiteralExpr{Kind: LitNull}, true
	case TokLBracket:
		return p.parseArray()
	case TokLBrace:
		return p.parseObject()
	case TokLParen:
		p.advance()
		p.skipNewlines()
		inner, ok := p.parseExpr()
		if !ok {
			return nil, false
		}
		p.skipNewlines()
		if p.cur().Kind == TokRParen {
			p.advance()
		}
		return inner, true
	case TokFunc:
		name := p.advance().Str
		if p.cur().Kind == TokLParen {
			args := p.parseArgs()
			return &CallExpr{Name: name, IsFunc: true, Args: args}, true
		}
		return &CallExpr{Name: name, IsFunc: true}, true
	case TokUpperIdent:
		name := p.advance().Str
		if p.cur().Kind == TokLParen {
			args := p.parseArgs()
			return &CallExpr{Name: name, IsFunc: false, Args: args}, true
		}
		// Bare uppercase identifier in operand position is a reference (language.md 1.5).
		return &RefExpr{Name: name, IsState: false}, true
	case TokLowerIdent:
		name := p.advance().Str
		return &RefExpr{Name: name, IsState: false}, true
	case TokState:
		name := p.advance().Str
		return &RefExpr{Name: name, IsState: true}, true
	default:
		return nil, false
	}
}

func (p *exprParser) parseArgs() []Expr {
	p.advance() // '('
	var args []Expr
	p.skipSep()
	for p.cur().Kind != TokRParen && p.cur().Kind != TokEOF {
		arg, ok := p.parseExpr()
		if !ok {
			// Skip unexpected token to avoid infinite loop.
			p.advance()
			p.skipSep()
			continue
		}
		args = append(args, arg)
		p.skipSep()
	}
	if p.cur().Kind == TokRParen {
		p.advance()
	}
	return args
}

func (p *exprParser) parseArray() (Expr, bool) {
	p.advance() // '['
	var elems []Expr
	p.skipSep()
	for p.cur().Kind != TokRBracket && p.cur().Kind != TokEOF {
		elem, ok := p.parseExpr()
		if !ok {
			p.advance()
			p.skipSep()
			continue
		}
		elems = append(elems, elem)
		p.skipSep()
	}
	if p.cur().Kind == TokRBracket {
		p.advance()
	}
	return &ArrayExpr{Elements: elems}, true
}

func (p *exprParser) parseObject() (Expr, bool) {
	p.advance() // '{'
	var entries []ObjectEntry
	p.skipSep()
	for p.cur().Kind != TokRBrace && p.cur().Kind != TokEOF {
		key := p.readKeyOrField()
		p.skipNewlines()
		if p.cur().Kind == TokColon {
			p.advance()
		}
		p.skipNewlines()
		val, ok := p.parseExpr()
		if !ok {
			val = &LiteralExpr{Kind: LitNull}
		}
		entries = append(entries, ObjectEntry{Key: key, Value: val})
		p.skipSep()
	}
	if p.cur().Kind == TokRBrace {
		p.advance()
	}
	return &ObjectExpr{Entries: entries}, true
}

// readKeyOrField implements language.md 1.5:
// Object keys / fields may be names, strings, numbers, component names, or $ names ($ dropped).
// Any other token is read as "?".
func (p *exprParser) readKeyOrField() string {
	tok := p.advance()
	switch tok.Kind {
	case TokLowerIdent, TokUpperIdent, TokString, TokBool, TokNull:
		return tok.Str
	case TokState:
		return strings.TrimPrefix(tok.Str, "$")
	case TokNumber:
		return tok.Raw
	default:
		return "?"
	}
}
