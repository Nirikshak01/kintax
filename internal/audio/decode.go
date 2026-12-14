package audio

import (
	"bytes"
	"container/list"
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"os/exec"
	"sync"

	"github.com/Nirikshak01/kintax/internal/motion"
)

const maxDecodeCacheEntries = 64

type decodeCacheEntry struct {
	key     string
	samples [][2]float64
}

var (
	decodeMu    sync.Mutex
	decodeMap   = make(map[string]*list.Element)
	decodeOrder = list.New()
)

// DecodeAudioToPCM decodes any audio file (.ogg, .wav, .mp3, .m4a, .flac) into 48kHz float64 stereo PCM
// via ffmpeg pipe without writing intermediate files, using a bounded in-memory LRU cache.
func DecodeAudioToPCM(path string) ([][2]float64, error) {
	st, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	key := fmt.Sprintf("%s|%d|%d", path, st.Size(), st.ModTime().UnixNano())

	decodeMu.Lock()
	if el, ok := decodeMap[key]; ok {
		decodeOrder.MoveToFront(el)
		samples := el.Value.(decodeCacheEntry).samples
		decodeMu.Unlock()
		return samples, nil
	}
	decodeMu.Unlock()

	cmd := exec.Command("ffmpeg",
		"-v", "error",
		"-i", path,
		"-f", "f32le",
		"-ac", "2",
		"-ar", "48000",
		"pipe:1",
	)
	var outBuf, errBuf bytes.Buffer
	cmd.Stdout = &outBuf
	cmd.Stderr = &errBuf
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("ffmpeg decode %s: %w (%s)", path, err, errBuf.String())
	}

	samples := parseF32LEStereo(outBuf.Bytes())

	decodeMu.Lock()
	if el, ok := decodeMap[key]; ok {
		decodeOrder.MoveToFront(el)
	} else {
		el := decodeOrder.PushFront(decodeCacheEntry{key: key, samples: samples})
		decodeMap[key] = el
		for decodeOrder.Len() > maxDecodeCacheEntries {
			oldest := decodeOrder.Back()
			if oldest != nil {
				decodeOrder.Remove(oldest)
				delete(decodeMap, oldest.Value.(decodeCacheEntry).key)
			}
		}
	}
	decodeMu.Unlock()

	return samples, nil
}

// DecodeBytesToPCM decodes encoded audio bytes in memory (e.g. mp3, wav, ogg) into 48kHz stereo PCM.
func DecodeBytesToPCM(data []byte, formatHint string) ([][2]float64, error) {
	if len(data) == 0 {
		return nil, fmt.Errorf("empty audio payload")
	}
	args := []string{"-v", "error"}
	if formatHint != "" {
		args = append(args, "-f", formatHint)
	}
	args = append(args, "-i", "pipe:0", "-f", "f32le", "-ac", "2", "-ar", "48000", "pipe:1")
	cmd := exec.Command("ffmpeg", args...)
	cmd.Stdin = bytes.NewReader(data)
	var outBuf, errBuf bytes.Buffer
	cmd.Stdout = &outBuf
	cmd.Stderr = &errBuf
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("ffmpeg decode bytes (%s): %w (%s)", formatHint, err, errBuf.String())
	}
	samples := parseF32LEStereo(outBuf.Bytes())
	if len(samples) == 0 {
		return nil, fmt.Errorf("ffmpeg decoded zero samples")
	}
	return samples, nil
}

func parseF32LEStereo(raw []byte) [][2]float64 {
	frameCount := len(raw) / 8
	samples := make([][2]float64, frameCount)
	for i := 0; i < frameCount; i++ {
		off := i * 8
		lBits := binary.LittleEndian.Uint32(raw[off : off+4])
		rBits := binary.LittleEndian.Uint32(raw[off+4 : off+8])
		l := float64(math.Float32frombits(lBits))
		r := float64(math.Float32frombits(rBits))
		if math.IsNaN(l) || math.IsInf(l, 0) {
			l = 0
		}
		if math.IsNaN(r) || math.IsInf(r, 0) {
			r = 0
		}
		samples[i] = [2]float64{l, r}
	}
	return samples
}

// ResampleAndGain shifts playback rate (linear interpolation) and scales amplitude.
func ResampleAndGain(samples [][2]float64, rateFactor, gainFactor float64) [][2]float64 {
	if len(samples) == 0 {
		return nil
	}
	if rateFactor <= 0 {
		rateFactor = 1.0
	}
	if rateFactor == 1.0 && gainFactor == 1.0 {
		return samples
	}
	outLen := int(math.Round(float64(len(samples)) / rateFactor))
	if outLen < 1 {
		outLen = 1
	}
	out := make([][2]float64, outLen)
	lastIdx := len(samples) - 1
	for i := 0; i < outLen; i++ {
		pos := float64(i) * rateFactor
		idx := int(pos)
		if idx >= lastIdx {
			out[i] = [2]float64{samples[lastIdx][0] * gainFactor, samples[lastIdx][1] * gainFactor}
			continue
		}
		frac := pos - float64(idx)
		l := samples[idx][0] + (samples[idx+1][0]-samples[idx][0])*frac
		r := samples[idx][1] + (samples[idx+1][1]-samples[idx][1])*frac
		out[i] = [2]float64{l * gainFactor, r * gainFactor}
	}
	return out
}

// ApplyMicroVariation applies deterministic seeded +/-4% pitch/rate and +/-1.5dB gain jitter
// so repeated clicks, key taps, and pops never sound robotic.
func ApplyMicroVariation(samples [][2]float64, seedParts ...string) [][2]float64 {
	if len(samples) == 0 {
		return samples
	}
	rng := motion.SeededRNG(seedParts...)
	// Rate in [0.96, 1.04]
	rate := 0.96 + rng.Float64()*0.08
	// Gain in [-1.5dB, +1.5dB]
	gainDB := -1.5 + rng.Float64()*3.0
	gain := math.Pow(10.0, gainDB/20.0)
	return ResampleAndGain(samples, rate, gain)
}
