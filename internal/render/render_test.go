package render

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

func TestBuildAudioFilterArgs(t *testing.T) {
	// 1. Empty audio -> -an
	anArgs := BuildAudioFilterArgs(AudioMixSpec{DurationSec: 5})
	if len(anArgs) != 1 || anArgs[0] != "-an" {
		t.Fatalf("expected [-an], got %+v", anArgs)
	}

	// 2. BGM + SFX (no VO -> default BGM 0.20, default SFX 0.50)
	bgmSfx := strings.Join(BuildAudioFilterArgs(AudioMixSpec{
		DurationSec: 6.0,
		BGMPath:     "/tmp/bgm.mp3",
		Cues:        []ResolvedAudioCue{{Time: 1.0, FilePath: "/tmp/sfx1.wav"}},
	}), " ")
	for _, want := range []string{
		"volume=0.2000",
		"adelay=1000|1000,volume=0.50",
		"amix=inputs=2",
		"apad=whole_dur=6.000,atrim=0:6.000,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[aout]",
	} {
		if !strings.Contains(bgmSfx, want) {
			t.Fatalf("BGM+SFX expected %q in args: %s", want, bgmSfx)
		}
	}

	// 3. VO + BGM + SFX -> min(bgm*0.25, 0.08), apad before asplit=2, sidechaincompress, loudnorm
	voBgmSfx := strings.Join(BuildAudioFilterArgs(AudioMixSpec{
		DurationSec:   10.0,
		BGMPath:       "/tmp/bgm.mp3",
		BGMVolume:     0.35,
		VoiceoverPath: "/tmp/vo.wav",
		Cues: []ResolvedAudioCue{
			{Time: 0.25, FilePath: "/tmp/sfx1.wav", Volume: 0.9},
			{Time: 3.1, FilePath: "/tmp/sfx2.wav"},
		},
	}), " ")
	for _, want := range []string{
		"-stream_loop -1 -i /tmp/bgm.mp3",
		"-i /tmp/vo.wav",
		"apad=whole_dur=10.000,asplit=2[vo_mix][vo_sc]",
		"volume=0.0800",
		"[bgm_raw][vo_sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[bgm]",
		"adelay=250|250,volume=0.90",
		"adelay=3100|3100,volume=0.50",
		"amix=inputs=4",
		"apad=whole_dur=10.000,atrim=0:10.000,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[aout]",
		"-c:a aac -b:a 192k",
	} {
		if !strings.Contains(voBgmSfx, want) {
			t.Fatalf("VO+BGM+SFX expected %q in args: %s", want, voBgmSfx)
		}
	}

	// 4. VO only -> apad without asplit=2, loudnorm
	voOnly := strings.Join(BuildAudioFilterArgs(AudioMixSpec{
		DurationSec:   8.0,
		VoiceoverPath: "/tmp/vo.wav",
	}), " ")
	if strings.Contains(voOnly, "asplit=2") || strings.Contains(voOnly, "sidechaincompress") {
		t.Fatalf("VO-only should not use asplit or sidechaincompress: %s", voOnly)
	}
	for _, want := range []string{
		"apad=whole_dur=8.000[vo]",
		"[vo]apad=whole_dur=8.000,atrim=0:8.000,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[aout]",
	} {
		if !strings.Contains(voOnly, want) {
			t.Fatalf("VO-only expected %q in args: %s", want, voOnly)
		}
	}

	// 5. SFX only -> default volume 0.50, loudnorm
	sfxOnly := strings.Join(BuildAudioFilterArgs(AudioMixSpec{
		DurationSec: 4.0,
		Cues:        []ResolvedAudioCue{{Time: 0.5, FilePath: "/tmp/sfx.wav"}},
	}), " ")
	for _, want := range []string{
		"adelay=500|500,volume=0.50[sfx0]",
		"[sfx0]apad=whole_dur=4.000,atrim=0:4.000,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[aout]",
	} {
		if !strings.Contains(sfxOnly, want) {
			t.Fatalf("SFX-only expected %q in args: %s", want, sfxOnly)
		}
	}
}

func TestRealFFmpegAudioMixDurationAndLoudness(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	if _, err := exec.LookPath("ffprobe"); err != nil {
		t.Skip("ffprobe not installed")
	}

	tmpDir := t.TempDir()
	voWav := filepath.Join(tmpDir, "vo_4s.wav")
	bgmWav := filepath.Join(tmpDir, "bgm_3s.wav")
	sfxWav := filepath.Join(tmpDir, "sfx.wav")
	outMP4 := filepath.Join(tmpDir, "out_10s.mp4")

	// Generate 4s voiceover (440Hz sine), 3s BGM (220Hz sine), 0.3s SFX (880Hz sine)
	genWav := func(path string, freq int, durSec float64) {
		cmd := exec.Command("ffmpeg", "-y", "-f", "lavfi",
			"-i", "sine=frequency="+strconv.Itoa(freq)+":sample_rate=44100:duration="+strconv.FormatFloat(durSec, 'f', 2, 64),
			path)
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("generate %s: %v\n%s", path, err, string(out))
		}
	}
	genWav(voWav, 440, 4.0)
	genWav(bgmWav, 220, 3.0)
	genWav(sfxWav, 880, 0.3)

	// Encode a 10s video (10 frames at 1 fps) with a 4s voiceover + BGM + SFX
	pipe, err := StartFFmpegPipe(1, outMP4, AudioMixSpec{
		DurationSec:   10.0,
		BGMPath:       bgmWav,
		BGMVolume:     0.35,
		VoiceoverPath: voWav,
		Cues:          []ResolvedAudioCue{{Time: 1.5, FilePath: sfxWav}},
	})
	if err != nil {
		t.Fatalf("StartFFmpegPipe: %v", err)
	}

	img := image.NewRGBA(image.Rect(0, 0, 160, 90))
	var frameBuf bytes.Buffer
	if err := jpeg.Encode(&frameBuf, img, &jpeg.Options{Quality: 75}); err != nil {
		t.Fatalf("jpeg encode: %v", err)
	}
	frameBytes := frameBuf.Bytes()
	for i := 0; i < 10; i++ {
		if err := pipe.WriteFrame(frameBytes); err != nil {
			t.Fatalf("WriteFrame %d: %v", i, err)
		}
	}
	if err := pipe.Finish(); err != nil {
		t.Fatalf("FFmpegPipe Finish: %v", err)
	}

	// Verify output duration is 10s (not truncated to 4s voiceover)
	probeOut, err := exec.Command("ffprobe", "-v", "error", "-show_entries", "format=duration",
		"-of", "default=noprint_wrappers=1:nokey=1", outMP4).CombinedOutput()
	if err != nil {
		t.Fatalf("ffprobe duration: %v\n%s", err, string(probeOut))
	}
	dur, err := strconv.ParseFloat(strings.TrimSpace(string(probeOut)), 64)
	if err != nil {
		t.Fatalf("parse duration %q: %v", string(probeOut), err)
	}
	if dur < 9.8 || dur > 10.2 {
		t.Fatalf("expected 10.0s video with 4s voiceover, got %.3fs", dur)
	}

	// Verify integrated loudness is within -14 ±1 LUFS via ebur128=peak=true
	eburOut, err := exec.Command("ffmpeg", "-i", outMP4, "-af", "ebur128=peak=true", "-f", "null", "-").CombinedOutput()
	if err != nil {
		t.Fatalf("ffmpeg ebur128: %v\n%s", err, string(eburOut))
	}
	reLUFS := regexp.MustCompile(`Summary:[\s\S]*?I:\s*(-?[0-9]+(?:\.[0-9]+)?)\s*LUFS`)
	m := reLUFS.FindStringSubmatch(string(eburOut))
	if len(m) < 2 {
		t.Fatalf("could not parse integrated loudness from ebur128 output:\n%s", string(eburOut))
	}
	lufs, err := strconv.ParseFloat(m[1], 64)
	if err != nil {
		t.Fatalf("parse LUFS %q: %v", m[1], err)
	}
	if lufs < -15.0 || lufs > -13.0 {
		t.Fatalf("expected integrated loudness within -14 ±1 LUFS, got %.2f LUFS", lufs)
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
