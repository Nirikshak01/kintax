package render

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"io"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/audio"
	"github.com/fogleman/gg"
)

// MediaProbeInfo summarizes probed properties of a user-supplied video/image/audio file.
type MediaProbeInfo struct {
	Path        string  `json:"path"`
	Format      string  `json:"format,omitempty"`
	Width       int     `json:"width"`
	Height      int     `json:"height"`
	FPS         float64 `json:"fps"`
	DurationSec float64 `json:"durationSec"`
	HasVideo    bool    `json:"hasVideo"`
	HasAudio    bool    `json:"hasAudio"`
	VideoCodec  string  `json:"videoCodec,omitempty"`
	AudioCodec  string  `json:"audioCodec,omitempty"`
}

// ProbeMedia inspects a media file with ffprobe.
func ProbeMedia(path string) (*MediaProbeInfo, error) {
	if strings.TrimSpace(path) == "" {
		return nil, fmt.Errorf("empty media path")
	}
	if _, err := os.Stat(path); err != nil {
		return nil, err
	}
	cmd := exec.Command("ffprobe",
		"-v", "error",
		"-show_entries", "format=format_name,duration:stream=codec_type,codec_name,width,height,r_frame_rate",
		"-of", "json",
		path,
	)
	out, err := cmd.Output()
	if err != nil {
		return nil, fmt.Errorf("ffprobe %s: %w", path, err)
	}
	var parsed struct {
		Format struct {
			FormatName string `json:"format_name"`
			Duration   string `json:"duration"`
		} `json:"format"`
		Streams []struct {
			CodecType  string `json:"codec_type"`
			CodecName  string `json:"codec_name"`
			Width      int    `json:"width"`
			Height     int    `json:"height"`
			RFrameRate string `json:"r_frame_rate"`
		} `json:"streams"`
	}
	if err := json.Unmarshal(out, &parsed); err != nil {
		return nil, err
	}
	info := &MediaProbeInfo{
		Path:   path,
		Format: parsed.Format.FormatName,
	}
	if d, err := strconv.ParseFloat(parsed.Format.Duration, 64); err == nil {
		info.DurationSec = d
	}
	for _, s := range parsed.Streams {
		switch s.CodecType {
		case "video":
			info.HasVideo = true
			info.VideoCodec = s.CodecName
			info.Width = s.Width
			info.Height = s.Height
			info.FPS = parseFPSFraction(s.RFrameRate)
		case "audio":
			info.HasAudio = true
			info.AudioCodec = s.CodecName
		}
	}
	return info, nil
}

func parseFPSFraction(frac string) float64 {
	parts := strings.SplitN(strings.TrimSpace(frac), "/", 2)
	if len(parts) == 2 {
		num, err1 := strconv.ParseFloat(parts[0], 64)
		den, err2 := strconv.ParseFloat(parts[1], 64)
		if err1 == nil && err2 == nil && den > 0 {
			return math.Round((num/den)*100) / 100
		}
	}
	if v, err := strconv.ParseFloat(frac, 64); err == nil {
		return v
	}
	return 0
}

const videoRingSlots = 8

type videoRingFrame struct {
	tSec float64
	img  *image.RGBA
}

type videoPipeStream struct {
	mu      sync.Mutex
	src     string
	w, h    int
	fps     int
	cmd     *exec.Cmd
	stdout  io.ReadCloser
	curTime float64
	lastImg *image.RGBA
	ring    [videoRingSlots]videoRingFrame
	ringIdx int
}

var (
	videoStreamsMu sync.Mutex
	videoStreams   = make(map[string]*videoPipeStream)
)

// decodeVideoFrameAt streams/fetches one w x h RGBA frame from src at timestamp tSec without disk PNGs.
func decodeVideoFrameAt(src string, w, h, fps int, tSec float64) *image.RGBA {
	if src == "" || w < 2 || h < 2 {
		return nil
	}
	if fps <= 0 {
		fps = 30
	}
	if tSec < 0 {
		tSec = 0
	}
	// Make dimensions even for clean scaling
	if w%2 != 0 {
		w++
	}
	if h%2 != 0 {
		h++
	}
	frameBytes := w * h * 4
	streamKey := fmt.Sprintf("%s|%dx%d@%d", src, w, h, fps)

	videoStreamsMu.Lock()
	st, ok := videoStreams[streamKey]
	if !ok {
		if len(videoStreams) >= 4 {
			for k, old := range videoStreams {
				old.mu.Lock()
				old.closeLocked()
				old.mu.Unlock()
				delete(videoStreams, k)
				break
			}
		}
		st = &videoPipeStream{src: src, w: w, h: h, fps: fps, curTime: -999}
		videoStreams[streamKey] = st
	}
	videoStreamsMu.Unlock()

	st.mu.Lock()
	defer st.mu.Unlock()

	dt := 1.0 / float64(fps)
	// Check 8-slot recent ring buffer first (prevents multi-worker out-of-order ffmpeg respawns!)
	for i := range st.ring {
		rf := &st.ring[i]
		if rf.img != nil && math.Abs(tSec-rf.tSec) < dt*0.48 {
			return rf.img
		}
	}

	// If backwards jump outside ring buffer or large forward jump, reopen scoped stream cleanly at tSec
	if st.cmd == nil || tSec < st.curTime-dt*0.4 || tSec-st.curTime > 1.2 {
		st.closeLocked()
		vf := fmt.Sprintf("fps=%d,scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d", fps, w, h, w, h)
		cmd := exec.Command("ffmpeg",
			"-v", "error",
			"-ss", fmt.Sprintf("%.4f", tSec),
			"-i", src,
			"-vf", vf,
			"-f", "rawvideo",
			"-pix_fmt", "rgba",
			"pipe:1",
		)
		stdout, err := cmd.StdoutPipe()
		if err != nil {
			return st.lastImg
		}
		if err := cmd.Start(); err != nil {
			return st.lastImg
		}
		st.cmd = cmd
		st.stdout = stdout
		st.curTime = tSec - dt
	}

	buf := make([]byte, frameBytes)
	for st.curTime < tSec-dt*0.45 {
		if _, err := io.ReadFull(st.stdout, buf); err != nil {
			st.closeLocked()
			return st.lastImg
		}
		st.curTime += dt
		img := image.NewRGBA(image.Rect(0, 0, w, h))
		copy(img.Pix, buf)
		st.lastImg = img
		st.ring[st.ringIdx] = videoRingFrame{tSec: st.curTime, img: img}
		st.ringIdx = (st.ringIdx + 1) % videoRingSlots
	}
	return st.lastImg
}

func (s *videoPipeStream) closeLocked() {
	if s.stdout != nil {
		_ = s.stdout.Close()
		s.stdout = nil
	}
	if s.cmd != nil && s.cmd.Process != nil {
		_ = s.cmd.Process.Kill()
		_ = s.cmd.Wait()
		s.cmd = nil
	}
}

// ExtractVideoClipAudioPCM extracts 48kHz stereo PCM audio from a trimmed/speed-adjusted video clip via ffmpeg pipe.
func ExtractVideoClipAudioPCM(src string, trimStart, trimEnd, speed float64) ([][2]float64, error) {
	if src == "" {
		return nil, fmt.Errorf("empty src")
	}
	info, err := ProbeMedia(src)
	if err != nil || !info.HasAudio {
		return nil, fmt.Errorf("no audio stream")
	}
	if speed <= 0 {
		speed = 1.0
	}
	args := []string{"-v", "error"}
	if trimStart > 0 {
		args = append(args, "-ss", fmt.Sprintf("%.4f", trimStart))
	}
	if trimEnd > trimStart {
		args = append(args, "-t", fmt.Sprintf("%.4f", trimEnd-trimStart))
	}
	args = append(args, "-i", src)
	if math.Abs(speed-1.0) > 0.02 {
		// Clamp atempo cleanly (chain if > 2.0 or < 0.5)
		args = append(args, "-af", buildAtempoFilter(speed))
	}
	args = append(args, "-f", "f32le", "-ac", "2", "-ar", strconv.Itoa(audio.SampleRate), "pipe:1")

	cmd := exec.Command("ffmpeg", args...)
	var outBuf, errBuf bytes.Buffer
	cmd.Stdout = &outBuf
	cmd.Stderr = &errBuf
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("extract clip audio: %w (%s)", err, errBuf.String())
	}
	raw := outBuf.Bytes()
	n := len(raw) / 8
	samples := make([][2]float64, n)
	for i := 0; i < n; i++ {
		off := i * 8
		l := float64(math.Float32frombits(binary.LittleEndian.Uint32(raw[off : off+4])))
		r := float64(math.Float32frombits(binary.LittleEndian.Uint32(raw[off+4 : off+8])))
		samples[i] = [2]float64{l, r}
	}
	return samples, nil
}

func buildAtempoFilter(speed float64) string {
	var parts []string
	rem := speed
	for rem > 2.0 {
		parts = append(parts, "atempo=2.0")
		rem /= 2.0
	}
	for rem < 0.5 {
		parts = append(parts, "atempo=0.5")
		rem /= 0.5
	}
	parts = append(parts, fmt.Sprintf("atempo=%.3f", rem))
	return strings.Join(parts, ",")
}

func drawVideoClip(dc *gg.Context, lc LayoutContext, plan *VideoPlan, sc *ScenePlan, item PlacedComponent, localT float64) {
	c := item.Comp
	src := strProp(c.Props, "src", "")
	trimStart := numProp(c.Props, "trimStart", 0.0)
	trimEnd := numProp(c.Props, "trimEnd", 0.0)
	speed := numProp(c.Props, "speed", 1.0)
	if speed <= 0 {
		speed = 1.0
	}
	fit := strings.ToLower(strProp(c.Props, "fit", "cover"))
	radius := numProp(c.Props, "radius", 14) * lc.Scale
	startOffset := numProp(c.Props, "startSec", 0.0)
	opacity := numProp(c.Props, "opacity", 1.0)
	_ = fit

	relT := localT - startOffset
	if relT < 0 {
		return
	}
	clipT := trimStart + relT*speed
	if trimEnd > trimStart && clipT > trimEnd {
		clipT = trimEnd
	}

	boxW := item.Box.W
	boxH := item.Box.H
	// Full-bleed when anchored center and sized as scene background container
	if item.Anchor == "center" && boxW >= lc.Safe.W*0.95 && len(sc.Visuals) <= 4 && item.Box.X <= lc.MarginX+2 {
		// Allow crisp edge-to-edge when explicitly fit="cover" and near safe bounds, or stay inside box nicely
	}

	cx, cy := item.Box.Center()
	w := int(math.Round(boxW))
	h := int(math.Round(boxH))
	frameImg := decodeVideoFrameAt(src, w, h, plan.FPS, clipT)

	dc.Push()
	x := cx - boxW/2
	y := cy - boxH/2
	DrawCardShadow(dc, x, y, boxW, boxH, radius, opacity, lc.Scale, plan.Palette.IsDark)

	if frameImg != nil {
		dc.Push()
		dc.DrawRoundedRectangle(x, y, boxW, boxH, radius)
		dc.Clip()
		dc.DrawImage(frameImg, int(math.Round(x)), int(math.Round(y)))
		dc.ResetClip()
		dc.Pop()

		if radius > 0 {
			dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*opacity))
			dc.SetLineWidth(1.5 * lc.Scale)
			dc.DrawRoundedRectangle(x, y, boxW, boxH, radius)
			dc.Stroke()
		}
	} else {
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, opacity))
		dc.DrawRoundedRectangle(x, y, boxW, boxH, radius)
		dc.FillPreserve()
		dc.SetColor(ColorWithAlpha(plan.Palette.Border, opacity))
		dc.SetLineWidth(1.5 * lc.Scale)
		dc.Stroke()
		face := lc.Fonts.Face(assets.FontJetBrainsRegular, 15*lc.Scale)
		dc.SetFontFace(face)
		dc.SetColor(ColorWithAlpha(plan.Palette.Muted, opacity))
		dc.DrawStringAnchored("VideoClip: "+filepath.Base(src), cx, cy, 0.5, 0.35)
		_ = color.RGBA{}
	}
	dc.Pop()
}

// ClearRenderCaches closes open video pipe streams and clears cached decoded images to free RAM.
func ClearRenderCaches() {
	videoStreamsMu.Lock()
	for k, st := range videoStreams {
		st.mu.Lock()
		st.closeLocked()
		st.lastImg = nil
		st.ring = [videoRingSlots]videoRingFrame{}
		st.mu.Unlock()
		delete(videoStreams, k)
	}
	videoStreamsMu.Unlock()

	rasterAssetCache.Range(func(k, _ any) bool {
		rasterAssetCache.Delete(k)
		return true
	})
}
