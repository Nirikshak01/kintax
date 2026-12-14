package openui

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
	"testing"
)

type expectedFixture struct {
	Root         json.RawMessage     `json:"root"`
	Errors       []expectedError     `json:"errors"`
	ErrorObjects []map[string]any    `json:"errorObjects"`
	Unresolved   []string            `json:"unresolved"`
	Orphans      []string            `json:"orphans"`
	Incomplete   bool                `json:"incomplete"`
	State        map[string]any      `json:"state"`
	Statements   []string            `json:"statements"`
}

type expectedError struct {
	Code        string `json:"code"`
	StatementID string `json:"statementId"`
}

func loadTestLibrary(t *testing.T, fixtureRoot string) *CompiledLibrary {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(fixtureRoot, "library.json"))
	if err != nil {
		t.Fatalf("read library.json: %v", err)
	}
	spec, err := ParseLibrarySpec(data)
	if err != nil {
		t.Fatalf("parse library.json: %v", err)
	}
	lib := spec.Compile()
	lib.RegisterFunction("Upper", func(args map[string]any) (any, error) {
		s, _ := args["text"].(string)
		return strings.ToUpper(s), nil
	})
	return lib
}

func TestConformanceFixtures10(t *testing.T) {
	fixtureRoot := filepath.Join("..", "..", "testdata", "openui-1.0")
	lib := loadTestLibrary(t, fixtureRoot)

	areas := []string{"grammar", "entry", "evaluation", "errors", "streaming", "editing", "state", "actions"}
	total := 0
	passed := 0

	for _, area := range areas {
		areaDir := filepath.Join(fixtureRoot, area)
		entries, err := os.ReadDir(areaDir)
		if err != nil {
			t.Fatalf("readdir %s: %v", area, err)
		}
		for _, ent := range entries {
			if !ent.IsDir() {
				continue
			}
			caseDir := filepath.Join(areaDir, ent.Name())
			caseName := area + "/" + ent.Name()
			total++

			ok := t.Run(caseName, func(t *testing.T) {
				// Validation rules fixture
				valPath := filepath.Join(caseDir, "validation.json")
				if _, err := os.Stat(valPath); err == nil {
					runValidationCase(t, valPath)
					return
				}

				expBytes, err := os.ReadFile(filepath.Join(caseDir, "expected.json"))
				if err != nil {
					t.Fatalf("read expected.json: %v", err)
				}
				var exp expectedFixture
				if err := json.Unmarshal(expBytes, &exp); err != nil {
					t.Fatalf("unmarshal expected.json: %v", err)
				}

				// Streaming case
				chunksPath := filepath.Join(caseDir, "chunks.json")
				if _, err := os.Stat(chunksPath); err == nil {
					chunksBytes, err := os.ReadFile(chunksPath)
					if err != nil {
						t.Fatalf("read chunks.json: %v", err)
					}
					var chunks []string
					if err := json.Unmarshal(chunksBytes, &chunks); err != nil {
						t.Fatalf("unmarshal chunks.json: %v", err)
					}
					sp := NewStreamParser()
					for _, ch := range chunks {
						stmts, inc := sp.Push(ch)
						// Every chunk must produce a valid evaluate without panic
						_ = Evaluate(stmts, inc, lib, EvalOptions{Streaming: true})
					}
					streamStmts, streamInc := sp.End()
					streamRes := Evaluate(streamStmts, streamInc, lib, EvalOptions{Streaming: false})
					compareEvalResult(t, streamRes, &exp, expBytes, false)

					joined := strings.Join(chunks, "")
					batchRes := ParseAndEvaluate(joined, lib, EvalOptions{Streaming: false})
					compareEvalResult(t, batchRes, &exp, expBytes, false)
					return
				}

				// Editing case
				patchPath := filepath.Join(caseDir, "patch.oui")
				if _, err := os.Stat(patchPath); err == nil {
					baseBytes, err := os.ReadFile(filepath.Join(caseDir, "input.oui"))
					if err != nil {
						t.Fatalf("read input.oui: %v", err)
					}
					patchBytes, err := os.ReadFile(patchPath)
					if err != nil {
						t.Fatalf("read patch.oui: %v", err)
					}
					mergedText, stmtNames := MergeStatements(string(baseBytes), string(patchBytes))
					res := ParseAndEvaluate(mergedText, lib, EvalOptions{})
					res.Statements = stmtNames
					compareEvalResult(t, res, &exp, expBytes, true)
					return
				}

				// Standard program case
				inBytes, err := os.ReadFile(filepath.Join(caseDir, "input.oui"))
				if err != nil {
					t.Fatalf("read input.oui: %v", err)
				}
				res := ParseAndEvaluate(string(inBytes), lib, EvalOptions{})
				compareEvalResult(t, res, &exp, expBytes, false)

				// Roundtrip check
				if strings.Contains(ent.Name(), "-roundtrip-") {
					serialized := SerializeTree(res, lib)
					rtRes := ParseAndEvaluate(serialized, lib, EvalOptions{})
					var expMap map[string]any
					_ = json.Unmarshal(expBytes, &expMap)
					rtBytes, _ := json.Marshal(rtRes.Root)
					var gotRoot any
					_ = json.Unmarshal(rtBytes, &gotRoot)
					if !reflect.DeepEqual(gotRoot, expMap["root"]) {
						t.Fatalf("roundtrip mismatch:\nserialized:\n%s\ngot: %#v\nwant: %#v", serialized, gotRoot, expMap["root"])
					}
				}
			})
			if ok {
				passed++
			}
		}
	}
	t.Logf("OpenUI 1.0 conformance level-1 fixtures: %d/%d passed", passed, total)
}

func runValidationCase(t *testing.T, path string) {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read validation.json: %v", err)
	}
	var doc struct {
		Cases []struct {
			Rules map[string]any `json:"rules"`
			Value any            `json:"value"`
			Valid bool           `json:"valid"`
		} `json:"cases"`
	}
	if err := json.Unmarshal(b, &doc); err != nil {
		t.Fatalf("unmarshal validation.json: %v", err)
	}
	for i, c := range doc.Cases {
		got := ValidateFieldRules(c.Rules, c.Value)
		if got != c.Valid {
			t.Errorf("case %d (rules=%v val=%v): got %v, want %v", i, c.Rules, c.Value, got, c.Valid)
		}
	}
}

func compareEvalResult(t *testing.T, got *EvalResult, exp *expectedFixture, expBytes []byte, checkStatements bool) {
	t.Helper()

	var expRaw map[string]any
	if err := json.Unmarshal(expBytes, &expRaw); err != nil {
		t.Fatalf("unmarshal expRaw: %v", err)
	}

	gotRootBytes, _ := json.Marshal(got.Root)
	var gotRoot any
	_ = json.Unmarshal(gotRootBytes, &gotRoot)
	if !reflect.DeepEqual(gotRoot, expRaw["root"]) {
		expRootJSON, _ := json.MarshalIndent(expRaw["root"], "", "  ")
		gotRootJSON, _ := json.MarshalIndent(gotRoot, "", "  ")
		t.Errorf("root mismatch:\ngot:\n%s\nwant:\n%s", gotRootJSON, expRootJSON)
	}

	if got.Incomplete != exp.Incomplete {
		t.Errorf("incomplete: got %v, want %v", got.Incomplete, exp.Incomplete)
	}

	// Unresolved as set
	gotUnres := append([]string(nil), got.Unresolved...)
	expUnres := append([]string(nil), exp.Unresolved...)
	sort.Strings(gotUnres)
	sort.Strings(expUnres)
	if !equalStringSlices(gotUnres, expUnres) {
		t.Errorf("unresolved: got %v, want %v", gotUnres, expUnres)
	}

	// Orphans as set
	gotOrph := append([]string(nil), got.Orphans...)
	expOrph := append([]string(nil), exp.Orphans...)
	sort.Strings(gotOrph)
	sort.Strings(expOrph)
	if !equalStringSlices(gotOrph, expOrph) {
		t.Errorf("orphans: got %v, want %v", gotOrph, expOrph)
	}

	// Errors as multiset (an entry without statementId matches any statement)
	if !matchErrorMultiset(got.Errors, exp.Errors) {
		t.Errorf("errors mismatch:\ngot:  %#v\nwant: %#v", got.Errors, exp.Errors)
	}

	// ErrorObjects structural check
	if len(exp.ErrorObjects) > 0 {
		gotErrBytes, _ := json.Marshal(got.Errors)
		var gotErrMaps []map[string]any
		_ = json.Unmarshal(gotErrBytes, &gotErrMaps)
		for _, wantObj := range exp.ErrorObjects {
			matched := false
			for _, gotObj := range gotErrMaps {
				allMatch := true
				for k, v := range wantObj {
					if !reflect.DeepEqual(gotObj[k], v) {
						allMatch = false
						break
					}
				}
				if allMatch {
					matched = true
					break
				}
			}
			if !matched {
				t.Errorf("missing expected errorObject %v in %v", wantObj, gotErrMaps)
			}
		}
	}

	// State check (when present in expected.json)
	if _, hasState := expRaw["state"]; hasState {
		gotStateBytes, _ := json.Marshal(got.State)
		var gotStateMap map[string]any
		_ = json.Unmarshal(gotStateBytes, &gotStateMap)
		if len(gotStateMap) == 0 && len(exp.State) == 0 {
			// match empty
		} else if !reflect.DeepEqual(gotStateMap, expRaw["state"]) {
			t.Errorf("state mismatch:\ngot:  %#v\nwant: %#v", gotStateMap, expRaw["state"])
		}
	}

	// Statements order check (editing)
	if checkStatements {
		if !equalStringSlices(got.Statements, exp.Statements) {
			t.Errorf("statements mismatch:\ngot:  %v\nwant: %v", got.Statements, exp.Statements)
		}
	}
}

func equalStringSlices(a, b []string) bool {
	if len(a) == 0 && len(b) == 0 {
		return true
	}
	return reflect.DeepEqual(a, b)
}

func matchErrorMultiset(got []Diagnostic, want []expectedError) bool {
	if len(got) != len(want) {
		return false
	}
	used := make([]bool, len(got))
	for _, w := range want {
		found := false
		for i, g := range got {
			if used[i] {
				continue
			}
			if g.Code != w.Code {
				continue
			}
			if w.StatementID != "" && g.StatementID != w.StatementID {
				continue
			}
			used[i] = true
			found = true
			break
		}
		if !found {
			return false
		}
	}
	return true
}
