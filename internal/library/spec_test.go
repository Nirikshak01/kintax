package library

import (
	"testing"

	"github.com/Nirikshak01/kintax/internal/openui"
)

func TestKINTAXLibraryConformanceAndExample(t *testing.T) {
	spec := BuildSpec()
	if spec.Root != "Video" {
		t.Fatalf("expected root Video, got %q", spec.Root)
	}
	if len(VisualComponentNames) != 24 {
		t.Fatalf("expected 24 visual components, got %d", len(VisualComponentNames))
	}

	// Verify spec rules (prompt.md 3.1): required props before optional props.
	for _, entry := range spec.Schema.Defs.Entries {
		reqSet := make(map[string]bool)
		for _, r := range entry.Value.Required {
			reqSet[r] = true
		}
		seenOptional := false
		for _, prop := range entry.Value.Properties.Entries {
			if reqSet[prop.Key] {
				if seenOptional {
					t.Errorf("component %s has required prop %s after optional prop", entry.Key, prop.Key)
				}
			} else {
				seenOptional = true
			}
		}
	}

	lib := Compile()
	example := `root = Video([intro, proof], music, "16:9", 30)
music = Bgm("tech-pulse", 0.2)
intro = Scene([bg, title, voice, hit], "auto", "fade")
bg = GridPulse("#ffffff", 0.08)
title = KineticText("Ship videos in 10 lines.", "center", "xl", "spring-pop")
voice = Voice("Ship videos in ten lines.")
hit = Sfx("whoosh-fast", 0.0)
proof = Scene([stat], 4, "slide-up")
stat = BigStat("60s", "from one file", "center")`

	res := openui.ParseAndEvaluate(example, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("expected 0 errors on example, got: %+v", res.Errors)
	}
	if len(res.Unresolved) != 0 || len(res.Orphans) != 0 {
		t.Fatalf("unexpected unresolved=%v orphans=%v", res.Unresolved, res.Orphans)
	}
	if res.Root == nil || res.Root.Type != "Video" {
		t.Fatalf("expected Video root, got %#v", res.Root)
	}
}

func TestKINTAXBrokenComponentDropAndHint(t *testing.T) {
	lib := Compile()
	prog := `root = Video([intro], null, "16:9", 30)
intro = Scene([title, bad], 3, "fade")
title = KineticText("Hello")
bad = HologramCard("nope")`

	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if res.Root == nil {
		t.Fatal("expected root to still render when one child component is unknown")
	}
	if len(res.Errors) != 1 {
		t.Fatalf("expected 1 error, got %+v", res.Errors)
	}
	err := res.Errors[0]
	if err.Code != "unknown-component" || err.StatementID != "bad" || err.Hint == "" {
		t.Fatalf("unexpected error shape: %+v", err)
	}
}

func TestPromptDeterminism(t *testing.T) {
	spec := BuildSpec()
	opts := DefaultPromptOptions()
	p1 := openui.GenerateSystemPrompt(spec, opts)
	p2 := openui.GenerateSystemPrompt(spec, opts)
	if p1 == "" || p1 != p2 {
		t.Fatal("prompt generation must be non-empty and deterministic")
	}
}
