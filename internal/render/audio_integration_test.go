package render

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
)

func TestRenderMP4WithAudioAndCredits(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not available")
	}

	prog := `root = Video([intro], music, "16:9", 15)
music = Bgm("tech-pulse", 0.25)
intro = Scene([tw, cur, hit, ic, em], 2.0, "fade")
tw = TypewriterText("Audio synced!", "top", "md", 24, true)
cur = Cursor(["top-left", "center"], [0.8], "arrow")
hit = Sfx("whoosh-fast", 0.0)
ic = Icon("lucide:zap", 48)
em = Emoji("🚀", 48)`

	lib := library.Compile()
	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("parse errors: %+v", res.Errors)
	}
	plan, err := BuildPlan(res, PlanOptions{})
	if err != nil {
		t.Fatal(err)
	}

	tmpDir := t.TempDir()
	wavPath, credits, cleanup, err := PrepareAudioAndCredits(plan, &config.Config{TTSProvider: "none", AllowSilent: true}, tmpDir)
	if err != nil {
		t.Fatalf("PrepareAudioAndCredits: %v", err)
	}
	defer cleanup()
	if wavPath == "" {
		t.Fatal("expected non-empty WAV path for Bgm + Sfx + auto cursor/typing SFX")
	}

	mp4Path := filepath.Join(tmpDir, "with_audio.mp4")
	_, err = RenderMP4(plan, RenderOptions{
		OutputPath: mp4Path,
		AudioPath:  wavPath,
		NoCache:    true,
		Preset:     "ultrafast",
	})
	if err != nil {
		t.Fatalf("RenderMP4: %v", err)
	}

	if err := assets.WriteCreditsFile(mp4Path, credits); err != nil {
		t.Fatalf("WriteCreditsFile: %v", err)
	}

	creditsBytes, err := os.ReadFile(filepath.Join(tmpDir, "CREDITS.txt"))
	if err != nil {
		t.Fatalf("read CREDITS.txt: %v", err)
	}
	cStr := string(creditsBytes)
	for _, expect := range []string{"Inter", "JetBrains Mono", "tech-pulse", "whoosh-fast", "Noto Emoji", "Iconify"} {
		if !strings.Contains(cStr, expect) {
			t.Fatalf("CREDITS.txt missing %q:\n%s", expect, cStr)
		}
	}

	// Verify both video and audio streams exist in MP4
	out, err := exec.Command("ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", mp4Path).Output()
	if err != nil {
		t.Fatalf("ffprobe: %v", err)
	}
	streams := string(out)
	if !strings.Contains(streams, "video") || !strings.Contains(streams, "audio") {
		t.Fatalf("expected both video and audio streams in MP4, got: %q", streams)
	}
}
