package openui

import (
	"strings"
)

// MergeStatements merges a patch program into base program per language.md section 7.
// It returns the merged OpenUI Lang text and the ordered list of statement names.
func MergeStatements(baseRaw, patchRaw string) (mergedText string, stmtNames []string) {
	basePrep := PreprocessText(baseRaw, false)
	patchPrep := PreprocessText(patchRaw, false)

	baseStmts, _ := ParseStatements(basePrep)
	patchStmts, _ := ParseStatements(patchPrep)

	// Deduplicate base statements: keep order of first appearance, last definition wins.
	var ordered []*Statement
	idxByName := make(map[string]int)
	for _, st := range baseStmts {
		if idx, exists := idxByName[st.Name]; exists {
			ordered[idx] = st
		} else {
			idxByName[st.Name] = len(ordered)
			ordered = append(ordered, st)
		}
	}

	// Apply patch statements in order.
	for _, pst := range patchStmts {
		isDelete := false
		if lit, ok := pst.Expr.(*LiteralExpr); ok && lit.Kind == LitNull {
			isDelete = true
		}

		if isDelete {
			if idx, exists := idxByName[pst.Name]; exists {
				ordered[idx] = nil
				delete(idxByName, pst.Name)
			}
			continue
		}

		if idx, exists := idxByName[pst.Name]; exists {
			ordered[idx] = pst
		} else {
			idxByName[pst.Name] = len(ordered)
			ordered = append(ordered, pst)
		}
	}

	// Compact deleted entries.
	var compacted []*Statement
	byName := make(map[string]*Statement)
	for _, st := range ordered {
		if st == nil {
			continue
		}
		compacted = append(compacted, st)
		byName[st.Name] = st
	}

	// Garbage-collect unreachable value statements if `root` exists (language.md 7).
	if _, hasRoot := byName["root"]; hasRoot {
		reachable := make(map[string]bool)
		var visitExpr func(Expr)
		var visitStmt func(string)

		visitStmt = func(name string) {
			if reachable[name] {
				return
			}
			st, ok := byName[name]
			if !ok {
				return
			}
			reachable[name] = true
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
				// For @Set, @Reset, @Run, args may be RefExprs; @Run targets queries/mutations.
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

		visitStmt("root")
		for _, st := range compacted {
			if st.Kind == StmtQuery || st.Kind == StmtMutation {
				reachable[st.Name] = true
				visitExpr(st.Expr)
			}
		}

		var kept []*Statement
		for _, st := range compacted {
			if st.Kind == StmtState || st.Kind == StmtQuery || st.Kind == StmtMutation || reachable[st.Name] {
				kept = append(kept, st)
			}
		}
		compacted = kept
	}

	var lines []string
	for _, st := range compacted {
		stmtNames = append(stmtNames, st.Name)
		lines = append(lines, strings.TrimSpace(st.Raw))
	}
	return strings.Join(lines, "\n"), stmtNames
}
