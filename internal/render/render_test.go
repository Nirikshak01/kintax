package render

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExtractOuiDirectivesAndOverrides(t *testing.T) {
	src := `root = Video(
  aspect="16:9",
  theme="midnight-saas",
  fps=30,
  bgm="digital_lemonade",
  bgmVolume=0.42,
  scenes=[s1]
)
s1 = Scene(duration=3s, children=[
  VideoClip(src="./demo.mp4", muted=true),
  VideoClip("./second.mp4")
])`

	dirs := ExtractOuiDirectives(src)
	if dirs.BGM != "digital_lemonade" {
		t.Fatalf("expected bgm digital_lemonade, got %q", dirs.BGM)
	}
	if !dirs.HasBGMVolume || dirs.BGMVolume != 0.42 {
		t.Fatalf("expected bgmVolume 0.42, got %v (has=%v)", dirs.BGMVolume, dirs.HasBGMVolume)
	}
	if len(dirs.VideoClips) != 2 || dirs.VideoClips[0] != "./demo.mp4" || dirs.VideoClips[1] != "./second.mp4" {
		t.Fatalf("unexpected VideoClips: %+v", dirs.VideoClips)
	}

	overridden := ApplyOuiOverrides(src, "9:16", 60)
	if !strings.Contains(overridden, `aspect="9:16"`) || !strings.Contains(overridden, `fps=60`) {
		t.Fatalf("overrides not applied: %s", overridden)
	}
}

func TestExtractOuiDirectivesV25KineticAndCompareSplit(t *testing.T) {
	src := `root = Video(
  aspect="16:9",
  theme="katana-crimson",
  fps=60,
  bgm="hyper-katana-drive",
  bgmVolume=0.38,
  postFx={ bloom: 0.45, grain: 0.14, vignette: 0.4, letterbox: true },
  scenes=[s1, s2]
)
s1 = Scene(duration=0.35s, transition="flash-slam", sfx="sub-drop", children=[
  Camera(motion="whip-zoom", intensity=0.8, shakeAt=0.1s, shakeIntensity=0.7),
  KineticText("KATANA", variant="poster-slam", enter="stretch-x", viewfinder=true, bloom=true)
])
s2 = Scene(duration=2.4s, transition="whip-left", transitionDuration=240ms, sfx="whoosh-tech", children=[
  CompareSplit(leftLabel="Before", rightLabel="After", left=[Badge("v2")], right=[Badge("v2.5")])
])`

	dirs := ExtractOuiDirectives(src)
	if dirs.BGM != "hyper-katana-drive" {
		t.Fatalf("expected bgm hyper-katana-drive, got %q", dirs.BGM)
	}
	if !dirs.HasBGMVolume || dirs.BGMVolume != 0.38 {
		t.Fatalf("expected bgmVolume 0.38, got %v", dirs.BGMVolume)
	}

	overridden := ApplyOuiOverrides(src, "9:16", 30)
	if !strings.Contains(overridden, `aspect="9:16"`) || !strings.Contains(overridden, `fps=30`) {
		t.Fatalf("v2.5 overrides not applied: %s", overridden)
	}
}

func TestBuildAudioFilterArgs(t *testing.T) {
	// Empty audio -> -an
	anArgs := BuildAudioFilterArgs(AudioMixSpec{DurationSec: 5})
	if len(anArgs) != 1 || anArgs[0] != "-an" {
		t.Fatalf("expected [-an], got %+v", anArgs)
	}

	// BGM + Voiceover + 2 SFX cues -> ducked BGM + adelay + amix + alimiter
	args := BuildAudioFilterArgs(AudioMixSpec{
		DurationSec:   6.0,
		BGMPath:       "/tmp/bgm.mp3",
		BGMVolume:     0.35,
		VoiceoverPath: "/tmp/vo.wav",
		Cues: []ResolvedAudioCue{
			{Time: 0.25, FilePath: "/tmp/sfx1.wav", Volume: 0.9},
			{Time: 3.1, FilePath: "/tmp/sfx2.wav", Volume: 0.8},
		},
	})
	joined := strings.Join(args, " ")
	for _, want := range []string{
		"-stream_loop -1 -i /tmp/bgm.mp3",
		"-i /tmp/vo.wav",
		"adelay=250|250",
		"adelay=3100|3100",
		"amix=inputs=4",
		"alimiter=limit=0.95",
		"-c:a aac -b:a 192k",
	} {
		if !strings.Contains(joined, want) {
			t.Fatalf("expected %q in ffmpeg args: %s", want, joined)
		}
	}
}

func TestComposeContactSheet(t *testing.T) {
	// Create 8 small JPEG frames in memory
	img := image.NewRGBA(image.Rect(0, 0, 320, 180))
	for y := 0; y < 180; y++ {
		for x := 0; x < 320; x++ {
			img.SetRGBA(x, y, color.RGBA{R: 30, G: 120, B: 200, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 80}); err != nil {
		t.Fatalf("encode sample jpeg: %v", err)
	}

	frames := make([]ContactFrame, 8)
	for i := 0; i < 8; i++ {
		frames[i] = ContactFrame{
			Index: i,
			Time:  float64(i) * 0.75,
			JPEG:  buf.Bytes(),
		}
	}

	sheetBytes, err := ComposeContactSheet(frames)
	if err != nil {
		t.Fatalf("ComposeContactSheet: %v", err)
	}
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(sheetBytes))
	if err != nil {
		t.Fatalf("DecodeConfig contact sheet: %v", err)
	}
	if cfg.Width < 1000 || cfg.Height < 500 {
		t.Fatalf("unexpected contact sheet dimensions %dx%d", cfg.Width, cfg.Height)
	}
}

func TestFindBrowser(t *testing.T) {
	fakeChrome := filepath.Join(t.TempDir(), "chrome")
	if err := os.WriteFile(fakeChrome, []byte("#!/bin/sh\nexit 0\n"), 0o755); err != nil {
		t.Fatalf("write fake chrome: %v", err)
	}
	t.Setenv("KINTAX_CHROME_PATH", fakeChrome)

	p, err := FindBrowser()
	if err != nil {
		t.Fatalf("FindBrowser failed with KINTAX_CHROME_PATH: %v", err)
	}
	if p != fakeChrome {
		t.Fatalf("expected %q, got %q", fakeChrome, p)
	}
}
