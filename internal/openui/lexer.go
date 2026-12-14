package openui

import (
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

// TokenKind identifies lexical token types in OpenUI Lang.
type TokenKind int

const (
	TokEOF TokenKind = iota
	TokNewline
	TokLowerIdent
	TokUpperIdent
	TokState
	TokFunc
	TokString
	TokNumber
	TokBool
	TokNull
	TokEq       // =
	TokEqEq     // ==
	TokNeq      // !=
	TokGt       // >
	TokLt       // <
	TokGte      // >=
	TokLte      // <=
	TokPlus     // +
	TokMinus    // -
	TokStar     // *
	TokSlash    // /
	TokPercent  // %
	TokAnd      // &&
	TokOr       // ||
	TokBang     // !
	TokQuestion // ?
	TokColon    // :
	TokDot      // .
	TokComma    // ,
	TokLParen   // (
	TokRParen   // )
	TokLBracket // [
	TokRBracket // ]
	TokLBrace   // {
	TokRBrace   // }
	TokBadNumber
)

// Token represents a single lexical token.
type Token struct {
	Kind   TokenKind
	Raw    string
	Str    string
	Num    float64
	Bool   bool
	Line   int
	Col    int
	Offset int
}

// IsValue returns true if this token ends a value expression for minus disambiguation.
func (k TokenKind) IsValue() bool {
	switch k {
	case TokLowerIdent, TokUpperIdent, TokState, TokString, TokNumber, TokBool, TokNull, TokRParen, TokRBracket:
		return true
	}
	return false
}

// Lex tokenizes preprocessed OpenUI Lang source text. Lexing never fails.
func Lex(src string) []Token {
	var tokens []Token
	line := 1
	col := 1
	prevKind := TokEOF

	emit := func(tok Token) {
		tokens = append(tokens, tok)
		if tok.Kind != TokNewline {
			prevKind = tok.Kind
		}
	}

	i := 0
	n := len(src)
	for i < n {
		c := src[i]
		if c == ' ' || c == '\t' {
			i++
			col++
			continue
		}
		if c == '\r' {
			if i+1 < n && src[i+1] == '\n' {
				i += 2
				emit(Token{Kind: TokNewline, Raw: "\n", Line: line, Col: col, Offset: i - 2})
				line++
				col = 1
				continue
			}
			i++
			col++
			continue
		}
		if c == '\n' {
			emit(Token{Kind: TokNewline, Raw: "\n", Line: line, Col: col, Offset: i})
			i++
			line++
			col = 1
			continue
		}

		startOff := i
		startLine := line
		startCol := col

		// Strings
		if c == '"' || c == '\'' {
			quote := c
			i++
			col++
			var sb strings.Builder
			for i < n {
				ch := src[i]
				if ch == '\n' {
					sb.WriteByte('\n')
					i++
					line++
					col = 1
					continue
				}
				if ch == '\\' && i+1 < n {
					next := src[i+1]
					if quote == '"' {
						switch next {
						case 'n':
							sb.WriteByte('\n')
							i += 2
							col += 2
						case 't':
							sb.WriteByte('\t')
							i += 2
							col += 2
						case 'r':
							sb.WriteByte('\r')
							i += 2
							col += 2
						case 'b':
							sb.WriteByte('\b')
							i += 2
							col += 2
						case 'f':
							sb.WriteByte('\f')
							i += 2
							col += 2
						case '"', '\\', '/':
							sb.WriteByte(next)
							i += 2
							col += 2
						case 'u':
							if i+6 <= n {
								if r1, err := strconv.ParseUint(src[i+2:i+6], 16, 16); err == nil {
									u1 := rune(r1)
									i += 6
									col += 6
									if utf16.IsSurrogate(u1) && i+6 <= n && src[i] == '\\' && src[i+1] == 'u' {
										if r2, err2 := strconv.ParseUint(src[i+2:i+6], 16, 16); err2 == nil {
											u1 = utf16.DecodeRune(u1, rune(r2))
											i += 6
											col += 6
										}
									}
									sb.WriteRune(u1)
									continue
								}
							}
							sb.WriteByte(next)
							i += 2
							col += 2
						default:
							sb.WriteByte(next)
							i += 2
							col += 2
						}
					} else {
						// Single-quoted string: only \', \\, \n, \t; any other escaped char kept as is.
						switch next {
						case '\'':
							sb.WriteByte('\'')
						case '\\':
							sb.WriteByte('\\')
						case 'n':
							sb.WriteByte('\n')
						case 't':
							sb.WriteByte('\t')
						default:
							sb.WriteByte(next)
						}
						i += 2
						col += 2
					}
					continue
				}
				if ch == quote {
					i++
					col++
					break
				}
				r, size := utf8.DecodeRuneInString(src[i:])
				sb.WriteRune(r)
				i += size
				col++
			}
			emit(Token{Kind: TokString, Raw: src[startOff:i], Str: sb.String(), Line: startLine, Col: startCol, Offset: startOff})
			continue
		}

		// Numbers (and negative numbers when prevKind is not a value)
		isNegNum := c == '-' && i+1 < n && isDigit(src[i+1]) && !prevKind.IsValue()
		if isDigit(c) || isNegNum {
			j := i
			if isNegNum {
				j++
			}
			for j < n && isDigit(src[j]) {
				j++
			}
			if j+1 < n && src[j] == '.' && isDigit(src[j+1]) {
				j++
				for j < n && isDigit(src[j]) {
					j++
				}
			}
			badNum := false
			if j < n && (src[j] == 'e' || src[j] == 'E') {
				j++
				if j < n && (src[j] == '+' || src[j] == '-') {
					j++
				}
				expDigits := 0
				for j < n && isDigit(src[j]) {
					j++
					expDigits++
				}
				if expDigits == 0 {
					badNum = true
				}
			}
			raw := src[i:j]
			col += j - i
			i = j
			if badNum {
				emit(Token{Kind: TokBadNumber, Raw: raw, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
			} else {
				v, err := strconv.ParseFloat(raw, 64)
				if err != nil {
					emit(Token{Kind: TokBadNumber, Raw: raw, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
				} else {
					emit(Token{Kind: TokNumber, Raw: raw, Num: v, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
				}
			}
			continue
		}

		// $state
		if c == '$' && i+1 < n && isIdentStart(src[i+1]) {
			j := i + 2
			for j < n && isIdentPart(src[j]) {
				j++
			}
			raw := src[i:j]
			col += j - i
			i = j
			emit(Token{Kind: TokState, Raw: raw, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
			continue
		}

		// @func
		if c == '@' && i+1 < n && isIdentStart(src[i+1]) {
			j := i + 2
			for j < n && isIdentPart(src[j]) {
				j++
			}
			raw := src[i:j]
			name := raw[1:]
			col += j - i
			i = j
			emit(Token{Kind: TokFunc, Raw: raw, Str: name, Line: startLine, Col: startCol, Offset: startOff})
			continue
		}

		// Identifiers / keywords
		if isIdentStart(c) {
			j := i + 1
			for j < n && isIdentPart(src[j]) {
				j++
			}
			raw := src[i:j]
			col += j - i
			i = j
			switch raw {
			case "true":
				emit(Token{Kind: TokBool, Raw: raw, Bool: true, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
			case "false":
				emit(Token{Kind: TokBool, Raw: raw, Bool: false, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
			case "null":
				emit(Token{Kind: TokNull, Raw: raw, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
			default:
				if raw[0] >= 'A' && raw[0] <= 'Z' {
					emit(Token{Kind: TokUpperIdent, Raw: raw, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
				} else {
					emit(Token{Kind: TokLowerIdent, Raw: raw, Str: raw, Line: startLine, Col: startCol, Offset: startOff})
				}
			}
			continue
		}

		// Two-char operators
		if i+1 < n {
			two := src[i : i+2]
			var kind TokenKind
			matched := true
			switch two {
			case "==":
				kind = TokEqEq
			case "!=":
				kind = TokNeq
			case ">=":
				kind = TokGte
			case "<=":
				kind = TokLte
			case "&&":
				kind = TokAnd
			case "||":
				kind = TokOr
			default:
				matched = false
			}
			if matched {
				emit(Token{Kind: kind, Raw: two, Str: two, Line: startLine, Col: startCol, Offset: startOff})
				i += 2
				col += 2
				continue
			}
		}

		// Single-char operators and punctuation
		var kind TokenKind
		matched := true
		switch c {
		case '=':
			kind = TokEq
		case '>':
			kind = TokGt
		case '<':
			kind = TokLt
		case '+':
			kind = TokPlus
		case '-':
			kind = TokMinus
		case '*':
			kind = TokStar
		case '/':
			kind = TokSlash
		case '%':
			kind = TokPercent
		case '&':
			kind = TokAnd
		case '|':
			kind = TokOr
		case '!':
			kind = TokBang
		case '?':
			kind = TokQuestion
		case ':':
			kind = TokColon
		case '.':
			kind = TokDot
		case ',':
			kind = TokComma
		case '(':
			kind = TokLParen
		case ')':
			kind = TokRParen
		case '[':
			kind = TokLBracket
		case ']':
			kind = TokRBracket
		case '{':
			kind = TokLBrace
		case '}':
			kind = TokRBrace
		default:
			matched = false
		}
		if matched {
			emit(Token{Kind: kind, Raw: string(c), Str: string(c), Line: startLine, Col: startCol, Offset: startOff})
			i++
			col++
			continue
		}

		// Unknown character: skip per language.md section 1.3.
		_, size := utf8.DecodeRuneInString(src[i:])
		i += size
		col++
	}

	emit(Token{Kind: TokEOF, Line: line, Col: col, Offset: n})
	return tokens
}

func isDigit(c byte) bool {
	return c >= '0' && c <= '9'
}

func isIdentStart(c byte) bool {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_'
}

func isIdentPart(c byte) bool {
	return isIdentStart(c) || isDigit(c)
}
