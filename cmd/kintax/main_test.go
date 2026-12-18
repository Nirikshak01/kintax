package main

import (
	"errors"
	"flag"
	"testing"
)

func TestParseStillArgs(t *testing.T) {
	opts, err := parseStillArgs([]string{
		"examples/editorial-cutout.oui",
		"--at", "0.5, 3.2, 36.0",
		"-o", "stills_out",
		"--aspect", "9:16",
		"--asset-dir", "myassets",
		"--sidecar",
		"--json",
	})
	if err != nil {
		t.Fatalf("parseStillArgs failed: %v", err)
	}
	if opts.File != "examples/editorial-cutout.oui" {
		t.Fatalf("unexpected file: %q", opts.File)
	}
	if opts.OutDir != "stills_out" || opts.Aspect != "9:16" || opts.AssetDir != "myassets" {
		t.Fatalf("unexpected opts: %+v", opts)
	}
	if !opts.Sidecar || !opts.AsJSON {
		t.Fatalf("expected sidecar and json true: %+v", opts)
	}
	if len(opts.Timestamps) != 3 || opts.Timestamps[0] != 0.5 || opts.Timestamps[2] != 36.0 {
		t.Fatalf("unexpected timestamps: %+v", opts.Timestamps)
	}

	// Flags before positional file and single-file .png target
	opts2, err := parseStillArgs([]string{"--at", "1.25", "-o", "out/frame.png", "demo.oui"})
	if err != nil {
		t.Fatalf("parseStillArgs flags-first failed: %v", err)
	}
	if opts2.File != "demo.oui" || opts2.OutDir != "out/frame.png" || len(opts2.Timestamps) != 1 || opts2.Timestamps[0] != 1.25 {
		t.Fatalf("unexpected flags-first result: %+v", opts2)
	}

	// Help flag returns flag.ErrHelp so main exits 0 cleanly
	if _, err := parseStillArgs([]string{"--help"}); !errors.Is(err, flag.ErrHelp) {
		t.Fatalf("expected flag.ErrHelp for --help, got: %v", err)
	}

	// Error cases
	if _, err := parseStillArgs([]string{"demo.oui"}); err == nil {
		t.Fatalf("expected error when --at is missing")
	}
	if _, err := parseStillArgs([]string{"--at", "-1.0", "demo.oui"}); err == nil {
		t.Fatalf("expected error for negative timestamp")
	}
	if _, err := parseStillArgs([]string{"--at", "1.0"}); err == nil {
		t.Fatalf("expected error when file is missing")
	}
}
