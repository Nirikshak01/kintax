package audio

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/gorilla/websocket"
)

func TestManifest8DSPRecipes(t *testing.T) {
	if len(DSPRecipeNames) != 8 {
		t.Fatalf("expected 8 DSP recipes, got %d", len(DSPRecipeNames))
	}
	for _, id := range DSPRecipeNames {
		if got := ResolveSFXName(id); got != id {
			t.Fatalf("ResolveSFXName(%q) = %q", id, got)
		}
		buf := SynthesizeSFX(id)
		if len(buf) < SampleRate/40 {
			t.Fatalf("DSP %s too short: %d", id, len(buf))
		}
		peak := 0.0
		for _, s := range buf {
			if math.IsNaN(s[0]) || math.IsNaN(s[1]) {
				t.Fatalf("DSP %s produced NaN", id)
			}
			peak = math.Max(peak, math.Max(math.Abs(s[0]), math.Abs(s[1])))
		}
		if peak < 0.02 {
			t.Fatalf("DSP %s peak too quiet: %f", id, peak)
		}
	}
}

func TestDecodeAudioToPCMOggMp3Wav(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	dir := t.TempDir()
	wavPath := filepath.Join(dir, "tone.wav")
	tone := make([][2]float64, SampleRate/2)
	for i := range tone {
		v := math.Sin(2*math.Pi*440*float64(i)/SampleRate) * 0.4
		tone[i] = [2]float64{v, v}
	}
	if err := WriteWAV(wavPath, tone); err != nil {
		t.Fatalf("WriteWAV: %v", err)
	}

	oggPath := filepath.Join(dir, "tone.ogg")
	if out, err := exec.Command("ffmpeg", "-y", "-v", "error", "-i", wavPath, "-c:a", "libvorbis", oggPath).CombinedOutput(); err != nil {
		t.Fatalf("encode ogg: %v (%s)", err, string(out))
	}
	mp3Path := filepath.Join(dir, "tone.mp3")
	if out, err := exec.Command("ffmpeg", "-y", "-v", "error", "-i", wavPath, "-c:a", "libmp3lame", mp3Path).CombinedOutput(); err != nil {
		t.Fatalf("encode mp3: %v (%s)", err, string(out))
	}

	for _, p := range []string{wavPath, oggPath, mp3Path} {
		pcm, err := DecodeAudioToPCM(p)
		if err != nil {
			t.Fatalf("DecodeAudioToPCM(%s): %v", p, err)
		}
		if len(pcm) < SampleRate/3 {
			t.Fatalf("decoded %s too short: %d", p, len(pcm))
		}
	}
}

func TestMicroVariationDeterminism(t *testing.T) {
	base := SynthesizeSFX("click")
	a1 := ApplyMicroVariation(base, "kintax-sfx-var", "click", "0-0.1000")
	a2 := ApplyMicroVariation(base, "kintax-sfx-var", "click", "0-0.1000")
	b := ApplyMicroVariation(base, "kintax-sfx-var", "click", "1-0.2000")

	if len(a1) != len(a2) {
		t.Fatalf("non-deterministic length: %d vs %d", len(a1), len(a2))
	}
	for i := range a1 {
		if a1[i] != a2[i] {
			t.Fatalf("non-deterministic sample at %d", i)
		}
	}
	diff := 0.0
	for i := 0; i < len(a1) && i < len(b); i++ {
		diff += math.Abs(a1[i][0] - b[i][0])
	}
	if diff == 0 {
		t.Fatalf("expected different seed to vary sample values")
	}
}

func TestBroadcastDucking35msAttack350msRelease(t *testing.T) {
	// Constant 0.4 amplitude BGM loop with silent voice mask at 1.0..2.0s (silence samples that still mark speech? No: use quiet speech at exact freq? Better: measure energy difference before vs during a pure 1000Hz voice pulse? Even simpler: silent Samples won't mark voiceActive, so place 0.0001 DC? No, use low-amp tone and subtract voice!)
	bgm := make([][2]float64, SampleRate)
	for i := range bgm {
		bgm[i] = [2]float64{0.4, 0.4}
	}
	voice := make([][2]float64, SampleRate)
	for i := range voice {
		voice[i] = [2]float64{0.001, 0.001}
	}
	mix := MixToBuffer(MixRequest{
		TotalDurationSec: 3.0,
		BgmSamples:       bgm,
		BgmVolume:        1.0,
		HasBgm:           true,
		Voices: []VoiceClip{
			{StartSec: 1.0, EndSec: 2.0, Volume: 1.0, Samples: voice},
		},
	})

	pre := mix[int(0.5*SampleRate)][0]
	midDuck := mix[int(1.5*SampleRate)][0] - 0.001
	if pre < 0.35 {
		t.Fatalf("expected pre-voice BGM ~0.4, got %f", pre)
	}
	// ~0.28 * 0.4 = 0.112 (-11 dB)
	if midDuck > 0.14 || midDuck < 0.09 {
		t.Fatalf("expected ducked BGM ~0.112 (-11dB), got %f", midDuck)
	}
}

func TestOpenAICompatTTSMock(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	// Prepare a tiny valid WAV payload
	tmpWav := filepath.Join(t.TempDir(), "reply.wav")
	tone := make([][2]float64, SampleRate/4)
	for i := range tone {
		v := math.Sin(2*math.Pi*330*float64(i)/SampleRate) * 0.3
		tone[i] = [2]float64{v, v}
	}
	if err := WriteWAV(tmpWav, tone); err != nil {
		t.Fatal(err)
	}
	wavBytes, err := os.ReadFile(tmpWav)
	if err != nil {
		t.Fatal(err)
	}

	var gotAuth, gotModel, gotVoice string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		gotModel, _ = body["model"].(string)
		gotVoice, _ = body["voice"].(string)
		w.Header().Set("Content-Type", "audio/wav")
		_, _ = w.Write(wavBytes)
	}))
	defer srv.Close()

	cfg := &config.Config{
		TTSProvider: "openai-compat",
		TTSBaseURL:  srv.URL + "/v1",
		TTSAPIKey:   "test-secret",
		TTSModel:    "hexgrad/Kokoro-82M",
		TTSVoice:    "af_heart",
	}
	res, err := SynthesizeTTS("Hello KINTAX studio.", "", 1.0, cfg, t.TempDir())
	if err != nil {
		t.Fatalf("SynthesizeTTS openai-compat: %v", err)
	}
	if gotAuth != "Bearer test-secret" || gotModel != "hexgrad/Kokoro-82M" || gotVoice != "af_heart" {
		t.Fatalf("unexpected request params auth=%q model=%q voice=%q", gotAuth, gotModel, gotVoice)
	}
	if len(res.Samples) == 0 || res.Provider != "openai-compat" {
		t.Fatalf("unexpected result: provider=%q samples=%d", res.Provider, len(res.Samples))
	}
}

func TestEdgeTTSMockWordBoundaryAndMP3(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	tmpDir := t.TempDir()
	tmpWav := filepath.Join(tmpDir, "s.wav")
	tone := make([][2]float64, SampleRate/2)
	for i := range tone {
		v := math.Sin(2*math.Pi*440*float64(i)/SampleRate) * 0.35
		tone[i] = [2]float64{v, v}
	}
	if err := WriteWAV(tmpWav, tone); err != nil {
		t.Fatal(err)
	}
	mp3Bytes, err := exec.Command("ffmpeg", "-y", "-v", "error", "-i", tmpWav, "-f", "mp3", "pipe:1").Output()
	if err != nil || len(mp3Bytes) == 0 {
		t.Fatalf("encode mp3: %v", err)
	}

	upgrader := websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool { return true },
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		// Expect 2 text frames: speech.config + ssml
		_, _, _ = conn.ReadMessage()
		_, _, _ = conn.ReadMessage()

		metaMsg := "Content-Type:application/json; charset=utf-8\r\nPath:audio.metadata\r\n\r\n" +
			`{"Metadata":[{"Type":"WordBoundary","Data":{"Offset":1000000,"Duration":2500000,"text":{"Text":"Ship","BoundaryType":"WordBoundary"}}},{"Type":"WordBoundary","Data":{"Offset":4000000,"Duration":2000000,"text":{"Text":"fast","BoundaryType":"WordBoundary"}}}]}`
		_ = conn.WriteMessage(websocket.TextMessage, []byte(metaMsg))

		hdr := []byte("Path:audio\r\n")
		var pkt bytes.Buffer
		_ = binary.Write(&pkt, binary.BigEndian, uint16(len(hdr)))
		pkt.Write(hdr)
		pkt.Write(mp3Bytes)
		_ = conn.WriteMessage(websocket.BinaryMessage, pkt.Bytes())

		endMsg := "Path:turn.end\r\n\r\n{}"
		_ = conn.WriteMessage(websocket.TextMessage, []byte(endMsg))
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http")
	wavOut := filepath.Join(tmpDir, "out.wav")
	metaOut := filepath.Join(tmpDir, "out.json")
	res, err := synthEdgeTTSFromURL(wsURL, "Ship fast", "en-US-AndrewMultilingualNeural", 1.0, wavOut, metaOut)
	if err != nil {
		t.Fatalf("synthEdgeTTSFromURL: %v", err)
	}
	if len(res.Words) != 2 || res.Words[0].Word != "Ship" || math.Abs(res.Words[0].StartSec-0.1) > 1e-6 {
		t.Fatalf("unexpected WordBoundary timestamps: %+v", res.Words)
	}
	if len(res.Samples) == 0 {
		t.Fatal("expected decoded MP3 samples")
	}
}

func TestEdgeTTSLiveWordBoundary(t *testing.T) {
	if os.Getenv("KINTAX_LIVE_NET") == "" {
		t.Skip("set KINTAX_LIVE_NET=1 to test live edge-tts")
	}
	tmp := t.TempDir()
	res, err := synthEdgeTTS("Ship studio videos fast.", "en-US-AndrewMultilingualNeural", 1.0, filepath.Join(tmp, "live.wav"), filepath.Join(tmp, "live.json"))
	if err != nil {
		t.Fatalf("live synthEdgeTTS failed: %v", err)
	}
	t.Logf("edge-tts duration=%.2fs words=%d: %+v", res.DurationSec, len(res.Words), res.Words)
	if len(res.Samples) == 0 || len(res.Words) < 3 {
		t.Fatalf("expected non-empty samples and >=3 WordBoundary entries, got samples=%d words=%d", len(res.Samples), len(res.Words))
	}
}
