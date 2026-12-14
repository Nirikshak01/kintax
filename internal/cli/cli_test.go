package cli

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCLIBasics(t *testing.T) {
	var out, errBuf bytes.Buffer
	code := Run(nil, &out, &errBuf)
	if code != 0 || !strings.Contains(out.String(), "kintax v"+Version) {
		t.Fatalf("unexpected help output: code=%d out=%q", code, out.String())
	}

	out.Reset()
	code = Run([]string{"prompt", "--json"}, &out, &errBuf)
	if code != 0 {
		t.Fatalf("prompt --json failed: code=%d err=%q", code, errBuf.String())
	}
	var pRes map[string]any
	if err := json.Unmarshal(out.Bytes(), &pRes); err != nil {
		t.Fatalf("invalid json from prompt: %v", err)
	}
	if !strings.Contains(pRes["prompt"].(string), "KineticText") {
		t.Fatal("expected prompt to list KineticText")
	}

	tmpDir := t.TempDir()
	goodFile := filepath.Join(tmpDir, "good.oui")
	err := os.WriteFile(goodFile, []byte(`root = Video([s], null, "16:9", 30)
s = Scene([t], 3, "fade")
t = KineticText("Hello", "center")`), 0644)
	if err != nil {
		t.Fatal(err)
	}

	out.Reset()
	code = Run([]string{"validate", goodFile, "--json"}, &out, &errBuf)
	if code != 0 {
		t.Fatalf("validate goodFile failed: code=%d out=%q", code, out.String())
	}
	var vRes map[string]any
	if err := json.Unmarshal(out.Bytes(), &vRes); err != nil {
		t.Fatal(err)
	}
	if vRes["valid"] != true {
		t.Fatalf("expected valid=true, got %v", vRes)
	}

	badFile := filepath.Join(tmpDir, "bad.oui")
	err = os.WriteFile(badFile, []byte(`root = Video([s])
s = Scene([b])
b = UnknownThing("x")`), 0644)
	if err != nil {
		t.Fatal(err)
	}
	out.Reset()
	code = Run([]string{"validate", badFile, "--json"}, &out, &errBuf)
	if code != 1 {
		t.Fatalf("expected exit 1 on invalid file, got %d", code)
	}
	if !strings.Contains(out.String(), `"statementId": "b"`) {
		t.Fatalf("expected statementId b in validate output, got %q", out.String())
	}

	out.Reset()
	errBuf.Reset()
	code = Run([]string{"validate", filepath.Join(tmpDir, "missing.oui")}, &out, &errBuf)
	if code != 2 {
		t.Fatalf("expected exit 2 on missing file, got %d", code)
	}
}
