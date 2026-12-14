package audio

import (
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"strings"
)

// VoiceClip is a 48kHz stereo voice track placed at StartSec on the master timeline.
type VoiceClip struct {
	StartSec float64
	EndSec   float64
	Volume   float64
	Samples  [][2]float64 // May be nil when TTS is disabled ("none"); StartSec..EndSec still triggers ducking if desired? Wait: duck only when actual voice audio exists!
}

// SFXEvent is a scheduled SFX trigger on the master timeline.
type SFXEvent struct {
	Sound    string
	StartSec float64
	Volume   float64
	Samples  [][2]float64 // Optional pre-decoded real audio samples (e.g., from manifest CC0 packs)
}

// MixRequest configures a full video audio mixdown.
type MixRequest struct {
	TotalDurationSec float64
	BgmTrack         string
	BgmSamples       [][2]float64 // Optional pre-decoded real BGM samples
	BgmVolume        float64
	BgmFadeIn        float64
	BgmFadeOut       float64
	HasBgm           bool
	Voices           []VoiceClip
	VideoAudio       []VoiceClip // Real VideoClip audio tracks (mixed without triggering BGM speech ducking)
	SFX              []SFXEvent
}

func shouldMicroVarySFX(name string) bool {
	n := strings.ToLower(name)
	for _, kw := range []string{"key", "click", "pop", "tick", "tap", "type", "switch", "hover"} {
		if strings.Contains(n, kw) {
			return true
		}
	}
	return false
}

// MixToBuffer mixes BGM, voices (with ducking), and SFX into a limited 48kHz stereo buffer.
func MixToBuffer(req MixRequest) [][2]float64 {
	totalSamples := int(math.Ceil(req.TotalDurationSec * SampleRate))
	if totalSamples < 1 {
		totalSamples = SampleRate
	}
	mix := make([][2]float64, totalSamples)

	// 1. Voice track & active speech mask for BGM ducking.
	voiceActive := make([]bool, totalSamples)
	for _, vc := range req.Voices {
		if len(vc.Samples) == 0 {
			continue
		}
		vol := vc.Volume
		if vol <= 0 {
			vol = 1.0
		}
		startIdx := int(math.Round(vc.StartSec * SampleRate))
		for i, s := range vc.Samples {
			pos := startIdx + i
			if pos < 0 || pos >= totalSamples {
				continue
			}
			mix[pos][0] += s[0] * vol
			mix[pos][1] += s[1] * vol
			voiceActive[pos] = true
		}
	}

	// 1b. Real VideoClip audio tracks (mixed cleanly, does not trigger speech ducking).
	for _, va := range req.VideoAudio {
		if len(va.Samples) == 0 || va.Volume <= 0 {
			continue
		}
		startIdx := int(math.Round(va.StartSec * SampleRate))
		for i, s := range va.Samples {
			pos := startIdx + i
			if pos < 0 || pos >= totalSamples {
				continue
			}
			mix[pos][0] += s[0] * va.Volume
			mix[pos][1] += s[1] * va.Volume
		}
	}

	// 2. BGM loop with fade-in, fade-out, and broadcast sidechain ducking under voice (35ms attack, 350ms release).
	if req.HasBgm && req.BgmVolume > 0 {
		loop := req.BgmSamples
		if len(loop) == 0 {
			loop = SynthesizeBGMLoop(req.BgmTrack)
		}
		loopLen := len(loop)
		fadeInSamples := int(req.BgmFadeIn * SampleRate)
		fadeOutSamples := int(req.BgmFadeOut * SampleRate)

		duckGain := 1.0
		attackCoeff := 1.0 - math.Exp(-1.0/(0.035*SampleRate))  // 35ms duck attack
		releaseCoeff := 1.0 - math.Exp(-1.0/(0.350*SampleRate)) // 350ms duck release

		for i := 0; i < totalSamples; i++ {
			targetDuck := 1.0
			if voiceActive[i] {
				targetDuck = 0.28 // ~ -11.0 dB under speech
			}
			if targetDuck < duckGain {
				duckGain += attackCoeff * (targetDuck - duckGain)
			} else {
				duckGain += releaseCoeff * (targetDuck - duckGain)
			}

			fade := 1.0
			if fadeInSamples > 0 && i < fadeInSamples {
				fade *= float64(i) / float64(fadeInSamples)
			}
			if fadeOutSamples > 0 && i > totalSamples-fadeOutSamples {
				rem := totalSamples - i
				if rem < 0 {
					rem = 0
				}
				fade *= float64(rem) / float64(fadeOutSamples)
			}

			s := loop[i%loopLen]
			g := req.BgmVolume * duckGain * fade
			mix[i][0] += s[0] * g
			mix[i][1] += s[1] * g
		}
	}

	// 3. SFX events (cache synthesized buffers by canonical sound name; apply deterministic micro-variation to UI clicks/keys/pops).
	sfxCache := make(map[string][][2]float64)
	for idx, ev := range req.SFX {
		var buf [][2]float64
		if len(ev.Samples) > 0 {
			buf = ev.Samples
		} else {
			canon := ResolveSFXName(ev.Sound)
			cached, ok := sfxCache[canon]
			if !ok {
				cached = SynthesizeSFX(canon)
				sfxCache[canon] = cached
			}
			buf = cached
		}
		if shouldMicroVarySFX(ev.Sound) {
			buf = ApplyMicroVariation(buf, "kintax-sfx-var", ev.Sound, fmt.Sprintf("%d-%.4f", idx, ev.StartSec))
		}
		vol := ev.Volume
		if vol <= 0 {
			vol = 0.65
		}
		startIdx := int(math.Round(ev.StartSec * SampleRate))
		for i, s := range buf {
			pos := startIdx + i
			if pos < 0 || pos >= totalSamples {
				continue
			}
			mix[pos][0] += s[0] * vol
			mix[pos][1] += s[1] * vol
		}
	}

	// 4. Soft-knee brickwall limiter (prevents clipping while preserving dynamics).
	for i := range mix {
		mix[i][0] = softLimit(mix[i][0])
		mix[i][1] = softLimit(mix[i][1])
	}
	return mix
}

func softLimit(x float64) float64 {
	const threshold = 0.85
	const ceiling = 0.98
	ax := math.Abs(x)
	if ax <= threshold {
		return x
	}
	excess := ax - threshold
	compressed := threshold + (ceiling-threshold)*math.Tanh(excess/(ceiling-threshold))
	if x < 0 {
		return -compressed
	}
	return compressed
}

// WriteWAV writes 48kHz stereo 16-bit PCM samples to path.
func WriteWAV(path string, samples [][2]float64) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()

	dataBytes := uint32(len(samples) * 4)
	var hdr [44]byte
	copy(hdr[0:4], "RIFF")
	binary.LittleEndian.PutUint32(hdr[4:8], 36+dataBytes)
	copy(hdr[8:12], "WAVE")
	copy(hdr[12:16], "fmt ")
	binary.LittleEndian.PutUint32(hdr[16:20], 16) // PCM chunk size
	binary.LittleEndian.PutUint16(hdr[20:22], 1)  // PCM format
	binary.LittleEndian.PutUint16(hdr[22:24], 2)  // stereo
	binary.LittleEndian.PutUint32(hdr[24:28], SampleRate)
	binary.LittleEndian.PutUint32(hdr[28:32], SampleRate*4)
	binary.LittleEndian.PutUint16(hdr[32:34], 4)  // block align
	binary.LittleEndian.PutUint16(hdr[34:36], 16) // bits per sample
	copy(hdr[36:40], "data")
	binary.LittleEndian.PutUint32(hdr[40:44], dataBytes)

	if _, err := f.Write(hdr[:]); err != nil {
		return err
	}

	buf := make([]byte, len(samples)*4)
	for i, s := range samples {
		l := int16(math.Max(-32767, math.Min(32767, math.Round(s[0]*32767))))
		r := int16(math.Max(-32767, math.Min(32767, math.Round(s[1]*32767))))
		binary.LittleEndian.PutUint16(buf[i*4:i*4+2], uint16(l))
		binary.LittleEndian.PutUint16(buf[i*4+2:i*4+4], uint16(r))
	}
	_, err = f.Write(buf)
	return err
}

// ReadWAV decodes a 16-bit PCM WAV file (48kHz stereo expected) into float64 stereo samples.
func ReadWAV(path string) ([][2]float64, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	if len(b) < 44 || string(b[0:4]) != "RIFF" || string(b[8:12]) != "WAVE" {
		return nil, fmt.Errorf("invalid WAV header")
	}
	channels := int(binary.LittleEndian.Uint16(b[22:24]))
	bits := int(binary.LittleEndian.Uint16(b[34:36]))
	if bits != 16 || (channels != 1 && channels != 2) {
		return nil, fmt.Errorf("unsupported WAV format (%dch, %dbit)", channels, bits)
	}
	// Find "data" chunk
	pos := 12
	for pos+8 <= len(b) {
		chunkID := string(b[pos : pos+4])
		chunkSize := int(binary.LittleEndian.Uint32(b[pos+4 : pos+8]))
		if chunkID == "data" {
			dataStart := pos + 8
			dataEnd := dataStart + chunkSize
			if dataEnd > len(b) {
				dataEnd = len(b)
			}
			pcm := b[dataStart:dataEnd]
			frameBytes := channels * 2
			count := len(pcm) / frameBytes
			out := make([][2]float64, count)
			for i := 0; i < count; i++ {
				off := i * frameBytes
				l := float64(int16(binary.LittleEndian.Uint16(pcm[off:off+2]))) / 32768.0
				r := l
				if channels == 2 {
					r = float64(int16(binary.LittleEndian.Uint16(pcm[off+2:off+4]))) / 32768.0
				}
				out[i] = [2]float64{l, r}
			}
			return out, nil
		}
		pos += 8 + chunkSize
		if chunkSize%2 == 1 {
			pos++
		}
	}
	return nil, fmt.Errorf("missing WAV data chunk")
}
