package openui

import (
	"strings"
)

// StreamParser incrementally parses OpenUI Lang chunks per language.md section 4.
type StreamParser struct {
	raw            strings.Builder
	completedPrep  string
	completedStmts []*Statement
	completedNames map[string]bool
	ended          bool
}

// NewStreamParser creates a new streaming OpenUI Lang parser.
func NewStreamParser() *StreamParser {
	return &StreamParser{
		completedNames: make(map[string]bool),
	}
}

// Push appends a chunk of streamed text and returns the current statement list
// and whether the pending tail had unclosed strings or brackets.
func (sp *StreamParser) Push(chunk string) (stmts []*Statement, incomplete bool) {
	if sp.ended {
		// Chunks after stream end start a new stream (language.md 4.7).
		sp.raw.Reset()
		sp.completedPrep = ""
		sp.completedStmts = nil
		sp.completedNames = make(map[string]bool)
		sp.ended = false
	}
	sp.raw.WriteString(chunk)

	prep := PreprocessText(sp.raw.String(), true)
	if sp.completedPrep != "" && !strings.HasPrefix(prep, sp.completedPrep) {
		// Reconciliation: discard cache and re-parse from start.
		sp.completedPrep = ""
		sp.completedStmts = nil
		sp.completedNames = make(map[string]bool)
	}

	tail := prep[len(sp.completedPrep):]
	completedSpans, pending, pendingInc := scanStatementSpans(tail, false)
	if len(completedSpans) > 0 {
		// Advance completedPrep to just before pending.
		consumedLen := len(tail) - len(pending)
		sp.completedPrep = prep[:len(sp.completedPrep)+consumedLen]
		for _, span := range completedSpans {
			if st, ok := ParseStatement(span.raw); ok {
				sp.completedStmts = append(sp.completedStmts, st)
				sp.completedNames[st.Name] = true
			}
		}
	}

	out := make([]*Statement, len(sp.completedStmts))
	copy(out, sp.completedStmts)

	if strings.TrimSpace(pending) != "" {
		if pst, ok := ParseStatement(pending); ok {
			// Pending statement that needed implicit closing never replaces a completed one.
			if !(pst.Incomplete && sp.completedNames[pst.Name]) {
				out = append(out, pst)
			}
		}
	}
	return out, pendingInc
}

// End finalizes the stream and produces the exact same result as a batch parse.
func (sp *StreamParser) End() (stmts []*Statement, incomplete bool) {
	sp.ended = true
	prep := PreprocessText(sp.raw.String(), false)
	return ParseStatements(prep)
}
