package render

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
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

func TestVideoClipKenBurnsDeviceFrameAndAudioMix(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	tmpDir := t.TempDir()
	// Generate a 2.5s synthetic MP4 with video + 440Hz sine audio
	clipPath := filepath.Join(tmpDir, "clip.mp4")
	cmd := exec.Command("ffmpeg", "-y", "-v", "error",
		"-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=2.5",
		"-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=2.5",
		"-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
		clipPath,
	)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("create test clip: %v (%s)", err, string(out))
	}

	info, err := ProbeMedia(clipPath)
	if err != nil {
		t.Fatalf("ProbeMedia: %v", err)
	}
	if !info.HasVideo || !info.HasAudio || info.Width != 640 || info.Height != 360 || info.DurationSec < 2.2 {
		t.Fatalf("unexpected probe info: %+v", info)
	}

	// Create sample still image for Ken Burns test
	imgPath := filepath.Join(tmpDir, "still.png")
	still := image.NewRGBA(image.Rect(0, 0, 320, 180))
	for y := 0; y < 180; y++ {
		for x := 0; x < 320; x++ {
			still.SetRGBA(x, y, color.RGBA{uint8(x % 255), uint8(y), 140, 255})
		}
	}
	f, _ := os.Create(imgPath)
	_ = png.Encode(f, still)
	_ = f.Close()

	prog := `root = Video([s1, s2], music, "16:9", 30, null, null, "linear-dark", true)
music = Bgm("tech-pulse", 0.15)
s1 = Scene([df, ann], 1.5, "fade")
df = DeviceFrame("macbook-pro-14", [vc1], "App Demo", "center")
vc1 = VideoClip("` + clipPath + `", 0.2, 2.0, 1.2, 0.8, "cover", 10, "center")
ann = Annotate("arrow", "df", null, "top-right", 0.3, "Real footage")
s2 = Scene([kb, cap, v2], 1.5, "slide-up")
kb = Image("` + imgPath + `", "cover", "Ken Burns shot", "center", "fade-in", 0.0, 1.0, 1.18, 24, -12, 16)
v2 = Voice("Real footage meets motion graphics.")
cap = Captions("karaoke", "bottom", "sm", 5)`

	lib := library.Compile()
	res := openui.ParseAndEvaluate(prog, lib, openui.EvalOptions{})
	if len(res.Errors) != 0 {
		t.Fatalf("eval errors: %+v", res.Errors)
	}
	plan, err := BuildPlan(res, PlanOptions{Offline: true})
	if err != nil {
		t.Fatalf("BuildPlan: %v", err)
	}

	fonts, err := assets.NewFontCache()
	if err != nil {
		t.Fatal(err)
	}
	defer fonts.Close()

	// Check Ken Burns produces distinct motion frames and non-blank VideoClip render
	fA := RenderFrame(plan, 0.6, fonts)
	fB := RenderFrame(plan, 2.1, fonts)
	fC := RenderFrame(plan, 2.8, fonts)
	if !hasNonUniformPixels(fA.Pix) || !hasNonUniformPixels(fB.Pix) {
		t.Fatal("blank frame during VideoClip/KenBurns render")
	}
	if bytes.Equal(fB.Pix, fC.Pix) {
		t.Fatal("expected Ken Burns + captions to animate between 2.1s and 2.8s")
	}

	// Render full MP4 using bt709 YouTube preset + audio mix + SRT export
	wavPath, _, cleanup, err := PrepareAudioAndCredits(plan, &config.Config{TTSProvider: "none"}, tmpDir)
	if err != nil {
		t.Fatalf("PrepareAudioAndCredits: %v", err)
	}
	defer cleanup()

	outMP4 := filepath.Join(tmpDir, "edit_out.mp4")
	stats, err := RenderMP4(plan, RenderOptions{
		OutputPath: outMP4,
		AudioPath:  wavPath,
		NoCache:    true,
		Preview:    true,
		Preset:     "youtube",
	})
	if err != nil {
		t.Fatalf("RenderMP4: %v", err)
	}
	if stats.Frames < 80 {
		t.Fatalf("expected ~90 frames, got %d", stats.Frames)
	}

	srtPath := filepath.Join(tmpDir, "edit_out.srt")
	if err := ExportSRT(plan, srtPath); err != nil {
		t.Fatalf("ExportSRT: %v", err)
	}
	srtBytes, _ := os.ReadFile(srtPath)
	if !strings.Contains(string(srtBytes), "00:00:") {
		t.Fatalf("unexpected SRT content:\n%s", string(srtBytes))
	}

	// Verify bt709 color tags & audio stream via ffprobe
	out, err := exec.Command("ffprobe", "-v", "error", "-show_entries", "stream=codec_type,color_primaries", "-of", "csv=p=0", outMP4).Output()
	if err != nil {
		t.Fatalf("ffprobe outMP4: %v", err)
	}
	sOut := string(out)
	if !strings.Contains(sOut, "video") || !strings.Contains(sOut, "audio") || !strings.Contains(sOut, "bt709") {
		t.Fatalf("expected video+audio+bt709 in rendered MP4, got: %q", sOut)
	}
}
