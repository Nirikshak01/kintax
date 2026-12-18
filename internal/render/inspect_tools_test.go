package render

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseTimestamps(t *testing.T) {
	ts, err := ParseTimestamps("0.5, 3.25, 36.0")
	if err != nil {
		t.Fatalf("ParseTimestamps valid failed: %v", err)
	}
	if len(ts) != 3 || ts[0] != 0.5 || ts[1] != 3.25 || ts[2] != 36.0 {
		t.Fatalf("unexpected parsed timestamps: %+v", ts)
	}

	for _, bad := range []string{"", "  ", "1.0,,2.0", "-0.5", "abc", "NaN"} {
		if _, err := ParseTimestamps(bad); err == nil {
			t.Fatalf("expected error for invalid timestamps %q", bad)
		}
	}
}

func TestFindSceneAtTimeAndSampleTimestamps(t *testing.T) {
	scenes := []SceneMetaSummary{
		{ID: "s1", Index: 0, StartTime: 0, EndTime: 3.0, Duration: 3.0, Transition: "cut"},
		{ID: "s2", Index: 1, StartTime: 2.5, EndTime: 6.5, Duration: 4.0, Transition: "wipe-up", TransitionDuration: 0.5},
		{ID: "s3", Index: 2, StartTime: 6.5, EndTime: 9.5, Duration: 3.0, Transition: "cut"},
	}

	id, idx, local := FindSceneAtTime(scenes, 4.0)
	if id != "s2" || idx != 1 || local != 1.5 {
		t.Fatalf("unexpected FindSceneAtTime(4.0): id=%s idx=%d local=%v", id, idx, local)
	}

	samples := SceneSampleTimestamps(scenes, 9.5)
	if len(samples) != 6 {
		t.Fatalf("expected 6 mid+nearEnd samples across 3 scenes, got %d: %+v", len(samples), samples)
	}
	// s1 sole window is [0.02, 2.48]; s2 sole window is [3.02, 6.45]; s3 sole window is [6.52, 9.45]
	if samples[0] < 0 || samples[1] >= 2.5 {
		t.Fatalf("s1 samples should stay inside sole window before transition: %+v", samples[:2])
	}
	if samples[2] < 3.0 || samples[3] >= 6.5 {
		t.Fatalf("s2 samples should stay inside sole window after transition: %+v", samples[2:4])
	}
}

func TestCompareSemverAndCheckMinVersion(t *testing.T) {
	if CompareSemver("2.5.1", "2.5.0") != 1 {
		t.Fatalf("expected 2.5.1 > 2.5.0")
	}
	if CompareSemver("v2.5.1", "2.5.1") != 0 {
		t.Fatalf("expected v2.5.1 == 2.5.1")
	}
	if CompareSemver("2.4.9", "2.5.0") != -1 {
		t.Fatalf("expected 2.4.9 < 2.5.0")
	}
	if err := CheckMinVersion("2.5.1", "2.5.0"); err != nil {
		t.Fatalf("unexpected error for compatible version: %v", err)
	}
	if err := CheckMinVersion("2.5.1", "3.0.0"); err == nil || !strings.Contains(err.Error(), "upgrade") {
		t.Fatalf("expected upgrade error for stale binary, got: %v", err)
	}
}

func TestRunDoctorJSONAndSecretRedaction(t *testing.T) {
	secret := "monid_test_secret_value_should_never_leak"
	t.Setenv("MONID_API_KEY", secret)

	fakeChrome := filepath.Join(t.TempDir(), "chrome")
	if err := os.WriteFile(fakeChrome, []byte("#!/bin/sh\necho 'Chromium 130.0.0'\n"), 0o755); err != nil {
		t.Fatalf("write fake chrome: %v", err)
	}
	t.Setenv("KINTAX_CHROME_PATH", fakeChrome)

	report := RunDoctor("2.5.1")
	b, err := json.Marshal(report)
	if err != nil {
		t.Fatalf("marshal doctor report: %v", err)
	}
	raw := string(b)
	if strings.Contains(raw, secret) {
		t.Fatalf("doctor report leaked MONID_API_KEY value!")
	}
	if !report.Monid.Configured || report.Monid.Source != "env" {
		t.Fatalf("expected Monid configured from env, got %+v", report.Monid)
	}
	if !report.Browser.OK || report.Browser.Path != fakeChrome {
		t.Fatalf("expected browser OK with fake chrome, got %+v", report.Browser)
	}
	if !report.KintaxDir.Writable {
		t.Fatalf("expected writable .kintax check, got %+v", report.KintaxDir)
	}
}

func TestInspectElementFontPxSerialization(t *testing.T) {
	el := InspectElement{
		ID:        "hero",
		Component: "KineticText",
		FontPx:    92.5,
	}
	raw, err := json.Marshal(el)
	if err != nil {
		t.Fatalf("marshal InspectElement: %v", err)
	}
	if !strings.Contains(string(raw), `"fontPx":92.5`) {
		t.Fatalf("expected fontPx in JSON output, got %s", string(raw))
	}
}
