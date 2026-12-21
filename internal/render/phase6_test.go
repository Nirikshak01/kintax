package render

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestAudioCueFilterGraphWithDuckGroup(t *testing.T) {
	args := BuildAudioFilterArgs(AudioMixSpec{
		DurationSec:   8.0,
		BGMPath:       "/tmp/bgm.mp3",
		BGMVolume:     0.30,
		VoiceoverPath: "/tmp/vo.mp3",
		Cues: []ResolvedAudioCue{
			{Time: 1.25, FilePath: "/tmp/whoosh.wav", Volume: 0.8},
			{Time: 3.50, FilePath: "/tmp/chime.wav", Volume: 0.6, DuckGroup: "vo"},
		},
	})
	joined := strings.Join(args, " ")

	for _, want := range []string{
		"asplit=3[vo_mix][vo_sc_0][vo_sc_1]",
		"[bgm_raw][vo_sc_0]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[bgm]",
		"adelay=1250|1250,volume=0.80[sfx0]",
		"adelay=3500|3500,volume=0.60[sfx_raw_1]",
		"[sfx_raw_1][vo_sc_1]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=250[sfx1]",
		"amix=inputs=4",
		"aresample=44100,aformat=channel_layouts=stereo[aout]",
	} {
		if !strings.Contains(joined, want) {
			t.Fatalf("expected %q in filter graph:\n%s", want, joined)
		}
	}
}

func TestFitPolicyModesAnd10sWith4sVO(t *testing.T) {
	// ParseFitPolicy
	for _, tc := range []struct {
		raw  string
		want FitPolicy
	}{
		{"", FitPolicyPadAudio},
		{"pad-audio", FitPolicyPadAudio},
		{"pad-video", FitPolicyPadVideo},
		{"trim", FitPolicyTrim},
		{"strict", FitPolicyStrict},
	} {
		got, err := ParseFitPolicy(tc.raw)
		if err != nil || got != tc.want {
			t.Fatalf("ParseFitPolicy(%q) = (%q, %v), want %q", tc.raw, got, err, tc.want)
		}
	}
	if _, err := ParseFitPolicy("bad-policy"); err == nil {
		t.Fatalf("expected error for invalid fit-policy")
	}

	// 1. pad-audio: 10s composition + 4s VO -> 10.0s + warning
	dur, warn, err := ResolveFitPolicyDuration(10.0, 4.0, FitPolicyPadAudio)
	if err != nil || dur != 10.0 || warn == "" {
		t.Fatalf("pad-audio (10s comp, 4s VO): got dur=%.2f warn=%q err=%v", dur, warn, err)
	}

	// 2. pad-video: 10s composition + 14s VO -> 14.0s + warning
	dur, warn, err = ResolveFitPolicyDuration(10.0, 14.0, FitPolicyPadVideo)
	if err != nil || dur != 14.0 || warn == "" {
		t.Fatalf("pad-video (10s comp, 14s VO): got dur=%.2f warn=%q err=%v", dur, warn, err)
	}

	// 3. trim: 10s composition + 4s VO -> 4.0s + warning
	dur, warn, err = ResolveFitPolicyDuration(10.0, 4.0, FitPolicyTrim)
	if err != nil || dur != 4.0 || warn == "" {
		t.Fatalf("trim (10s comp, 4s VO): got dur=%.2f warn=%q err=%v", dur, warn, err)
	}

	// 4. strict: diff > 0.25s fails; <= 0.25s succeeds
	if _, _, err := ResolveFitPolicyDuration(10.0, 4.0, FitPolicyStrict); err == nil {
		t.Fatalf("expected strict fit-policy to fail on 6s mismatch")
	}
	dur, warn, err = ResolveFitPolicyDuration(10.0, 10.15, FitPolicyStrict)
	if err != nil || dur != 10.0 || warn != "" {
		t.Fatalf("strict within 0.25s should succeed: dur=%.2f warn=%q err=%v", dur, warn, err)
	}
}

func TestAudioMeterParsersAndRealFile(t *testing.T) {
	probeJSON := []byte(`{
		"format": { "duration": "10.000000" },
		"streams": [
			{ "codec_type": "video", "duration": "10.000000" },
			{ "codec_type": "audio", "duration": "9.984000" }
		]
	}`)
	dur, vid, aud, hasVid, hasAud, err := ParseFFprobeDurations(probeJSON)
	if err != nil {
		t.Fatalf("ParseFFprobeDurations: %v", err)
	}
	if dur != 10.0 || vid != 10.0 || aud != 9.984 || !hasVid || !hasAud {
		t.Fatalf("unexpected durations: dur=%v vid=%v aud=%v hasVid=%v hasAud=%v", dur, vid, aud, hasVid, hasAud)
	}

	eburLog := `
[Parsed_ebur128_0 @ 0x123] Summary:

  Integrated loudness:
    I:         -14.1 LUFS
    Threshold: -24.1 LUFS

  Loudness range:
    LRA:         4.2 LU
    Threshold:   0.0 LUFS

  True peak:
    Peak:      -1.6 dBFS
`
	lufs, tp, lra, err := ParseEbur128Summary(eburLog)
	if err != nil {
		t.Fatalf("ParseEbur128Summary: %v", err)
	}
	if lufs != -14.1 || tp != -1.6 || lra != 4.2 {
		t.Fatalf("unexpected parsed ebur128: lufs=%v tp=%v lra=%v", lufs, tp, lra)
	}
	if !EvaluateBroadcastTarget(true, lufs, tp) {
		t.Fatalf("expected broadcast pass for -14.1 LUFS / -1.6 dBFS")
	}
	if EvaluateBroadcastTarget(true, -22.0, -1.5) {
		t.Fatalf("expected broadcast fail for -22.0 LUFS")
	}

	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	if _, err := exec.LookPath("ffprobe"); err != nil {
		t.Skip("ffprobe not installed")
	}

	tmpWav := filepath.Join(t.TempDir(), "norm.wav")
	cmd := exec.Command("ffmpeg", "-y", "-f", "lavfi",
		"-i", "sine=frequency=440:sample_rate=44100:duration=1",
		"-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
		tmpWav)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("generate wav: %v\n%s", err, string(out))
	}
	meter, err := MeterMediaFile(tmpWav)
	if err != nil {
		t.Fatalf("MeterMediaFile: %v", err)
	}
	if !meter.HasAudio || meter.HasVideo || meter.DurationSec < 0.9 || !meter.PassBroadcastTarget {
		t.Fatalf("unexpected real MeterMediaFile result: %+v", meter)
	}
}

func TestSceneRangeFrameMathAndAudioWindow(t *testing.T) {
	scenes := []SceneMetaSummary{
		{ID: "s1", Index: 0, StartTime: 0, EndTime: 3.0, Duration: 3.0, Transition: "cut", SpecHash: "h1"},
		{ID: "s2", Index: 1, StartTime: 2.5, EndTime: 6.5, Duration: 4.0, Transition: "wipe-up", TransitionDuration: 0.5, SpecHash: "h2"},
		{ID: "s3", Index: 2, StartTime: 6.5, EndTime: 10.0, Duration: 3.5, Transition: "cut", SpecHash: "h3"},
	}

	ws, we, err := ResolveRenderWindow(scenes, 10.0, "s2", "")
	if err != nil || ws != 2.5 || we != 6.5 {
		t.Fatalf("ResolveRenderWindow(s2) = (%.2f, %.2f, %v)", ws, we, err)
	}

	ws, we, err = ResolveRenderWindow(scenes, 10.0, "", "1.5:4.0")
	if err != nil || ws != 1.5 || we != 4.0 {
		t.Fatalf("ResolveRenderWindow(1.5:4.0) = (%.2f, %.2f, %v)", ws, we, err)
	}

	if _, _, err := ResolveRenderWindow(scenes, 10.0, "s1", "0:1"); err == nil {
		t.Fatalf("expected error when both scene and range are set")
	}

	startFrame, count, timestamps := ComputeFrameWindow(2.5, 6.5, 30)
	if startFrame != 75 || count != 120 || len(timestamps) != 120 {
		t.Fatalf("ComputeFrameWindow(2.5..6.5 @30fps) = (%d, %d, len=%d)", startFrame, count, len(timestamps))
	}
	if timestamps[0] != 2.5 {
		t.Fatalf("expected first timestamp 2.5, got %v", timestamps[0])
	}

	cues := []AudioCue{
		{Time: 0.5, SFX: "whoosh"},
		{Time: 3.0, SFX: "pop"},
		{Time: 7.0, SFX: "chime"},
	}
	shifted := FilterAudioCuesForWindow(cues, 2.5, 6.5)
	if len(shifted) != 1 || shifted[0].SFX != "pop" || shifted[0].Time != 0.5 {
		t.Fatalf("unexpected FilterAudioCuesForWindow: %+v", shifted)
	}
}

func TestSceneCachePartitionInvalidationAndConcat(t *testing.T) {
	scenes := []SceneMetaSummary{
		{ID: "s1", Index: 0, StartTime: 0, EndTime: 3.0, Duration: 3.0, Transition: "cut", SpecHash: "spec_a"},
		{ID: "s2", Index: 1, StartTime: 2.5, EndTime: 6.5, Duration: 4.0, Transition: "wipe-up", TransitionDuration: 0.5, SpecHash: "spec_b"},
	}

	segs := PartitionSceneSegments(scenes, 6.5, 30)
	if len(segs) != 2 {
		t.Fatalf("expected 2 segments, got %d", len(segs))
	}
	if segs[0].StartFrame != 0 || segs[0].FrameCount != 75 || segs[1].StartFrame != 75 || segs[1].FrameCount != 120 {
		t.Fatalf("unexpected segments: %+v", segs)
	}

	kBase := ComputeSceneCacheKey(segs[1], "16:9", 30, 1.0, map[string]string{"logo": "sha_1"})
	kSpecChanged := ComputeSceneCacheKey(SceneRenderSegment{
		SceneID: segs[1].SceneID, Index: segs[1].Index, SpecHash: "spec_b_edited",
		StartFrame: segs[1].StartFrame, FrameCount: segs[1].FrameCount,
	}, "16:9", 30, 1.0, map[string]string{"logo": "sha_1"})
	kAssetChanged := ComputeSceneCacheKey(segs[1], "16:9", 30, 1.0, map[string]string{"logo": "sha_2"})
	kScaleChanged := ComputeSceneCacheKey(segs[1], "16:9", 30, 0.5, map[string]string{"logo": "sha_1"})

	if kBase == kSpecChanged || kBase == kAssetChanged || kBase == kScaleChanged {
		t.Fatalf("cache key failed to invalidate on spec/asset/scale change: base=%s spec=%s asset=%s scale=%s",
			kBase, kSpecChanged, kAssetChanged, kScaleChanged)
	}

	// Verify real concat demuxer on two tiny silent MP4 chunks + audio
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}

	tmpDir := t.TempDir()
	img := image.NewRGBA(image.Rect(0, 0, 160, 90))
	for y := 0; y < 90; y++ {
		for x := 0; x < 160; x++ {
			img.SetRGBA(x, y, color.RGBA{R: 20, G: 80, B: 160, A: 255})
		}
	}
	var jpgBuf bytes.Buffer
	if err := jpeg.Encode(&jpgBuf, img, &jpeg.Options{Quality: 75}); err != nil {
		t.Fatalf("jpeg encode: %v", err)
	}

	c1 := filepath.Join(tmpDir, "c1.mp4")
	c2 := filepath.Join(tmpDir, "c2.mp4")
	for _, cp := range []string{c1, c2} {
		pipe, err := StartFFmpegPipeWithScale(10, cp, AudioMixSpec{}, 1.0)
		if err != nil {
			t.Fatalf("StartFFmpegPipeWithScale: %v", err)
		}
		for i := 0; i < 5; i++ {
			if err := pipe.WriteFrame(jpgBuf.Bytes()); err != nil {
				t.Fatalf("WriteFrame: %v", err)
			}
		}
		if err := pipe.Finish(); err != nil {
			t.Fatalf("Finish chunk: %v", err)
		}
	}

	sfxWav := filepath.Join(tmpDir, "sfx.wav")
	if out, err := exec.Command("ffmpeg", "-y", "-f", "lavfi",
		"-i", "sine=frequency=660:sample_rate=44100:duration=0.2", sfxWav).CombinedOutput(); err != nil {
		t.Fatalf("gen sfx: %v\n%s", err, string(out))
	}

	merged := filepath.Join(tmpDir, "merged.mp4")
	if err := ConcatCachedChunksWithAudio([]string{c1, c2}, merged, AudioMixSpec{
		DurationSec: 1.0,
		Cues:        []ResolvedAudioCue{{Time: 0.2, FilePath: sfxWav, Volume: 0.7}},
	}); err != nil {
		t.Fatalf("ConcatCachedChunksWithAudio: %v", err)
	}

	meter, err := MeterMediaFile(merged)
	if err != nil {
		t.Fatalf("MeterMediaFile(merged): %v", err)
	}
	if !meter.HasVideo || !meter.HasAudio || meter.DurationSec < 0.9 {
		t.Fatalf("unexpected merged video meter: %+v", meter)
	}
}

func TestV347ChunkedRenderAndClipAudioPassThrough(t *testing.T) {
	if ShouldUseChunkedRender(RenderOptions{}, 12.0, 3) {
		t.Fatalf("expected short render without flags to skip chunked cache")
	}
	if !ShouldUseChunkedRender(RenderOptions{Chunked: true}, 12.0, 3) {
		t.Fatalf("expected Chunked:true to enable chunked render")
	}
	if !ShouldUseChunkedRender(RenderOptions{Resume: true}, 12.0, 3) {
		t.Fatalf("expected Resume:true to enable chunked render")
	}
	if !ShouldUseChunkedRender(RenderOptions{}, 46.0, 3) {
		t.Fatalf("expected targetDur > 45s to auto-enable chunked render")
	}
	if ShouldUseChunkedRender(RenderOptions{Chunked: true, Scene: "s1"}, 60.0, 3) {
		t.Fatalf("expected --scene to disable chunked render")
	}
	if ShouldUseChunkedRender(RenderOptions{Chunked: true, Range: "0:5"}, 60.0, 3) {
		t.Fatalf("expected --range to disable chunked render")
	}

	concatList := BuildConcatListContent([]string{"/tmp/it's a scene.mp4"})
	if !strings.Contains(concatList, `file '/tmp/it'\''s a scene.mp4'`) {
		t.Fatalf("unexpected concat list escaping: %q", concatList)
	}

	for _, tc := range []struct {
		speed float64
		want  string
	}{
		{1.0, ""},
		{1.5, "atempo=1.500"},
		{3.0, "atempo=2.0,atempo=1.500"},
		{0.3, "atempo=0.5,atempo=0.600"},
	} {
		got := BuildAtTempoChain(tc.speed)
		if got != tc.want {
			t.Fatalf("BuildAtTempoChain(%.2f) = %q, want %q", tc.speed, got, tc.want)
		}
	}

	args := BuildAudioFilterArgs(AudioMixSpec{
		DurationSec: 6.0,
		ClipAudioTracks: []VideoClipAudioTrack{
			{
				FilePath:    "/tmp/clip.mp4",
				StartSec:    1.0,
				DurationSec: 3.0,
				TrimStart:   0.5,
				TrimEnd:     5.0,
				Speed:       1.5,
				Volume:      0.8,
			},
		},
	})
	joined := strings.Join(args, " ")
	for _, want := range []string{
		"atrim=0.500:5.000",
		"asetpts=PTS-STARTPTS",
		"atempo=1.500",
		"aformat=channel_layouts=stereo",
		"adelay=1000|1000",
		"volume=0.80",
		"[clipa0]",
	} {
		if !strings.Contains(joined, want) {
			t.Fatalf("expected %q in clip audio filter graph:\n%s", want, joined)
		}
	}
}
