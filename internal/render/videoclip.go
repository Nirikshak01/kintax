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
	"github.com/Nirikshak01/kintax/internal/openui"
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
	videoStreamsMu  sync.Mutex
	videoStreams    = make(map[string]*videoPipeStream)
	mediaProbeCache sync.Map // key: path -> *MediaProbeInfo
)

func cachedProbeMedia(path string) *MediaProbeInfo {
	if path == "" {
		return nil
	}
	if v, ok := mediaProbeCache.Load(path); ok {
		return v.(*MediaProbeInfo)
	}
	info, err := ProbeMedia(path)
	if err != nil || info == nil {
		return nil
	}
	mediaProbeCache.Store(path, info)
	return info
}

func resolveVideoFocalPoint(c *openui.ComponentValue, src string, tSec float64) (float64, float64) {
	hasX := false
	hasY := false
	fx := 0.5
	fy := 0.35
	if c != nil {
		if v, ok := c.Props["focalX"]; ok && v != nil {
			fx = clamp01(numProp(c.Props, "focalX", 0.5))
			hasX = true
		}
		if v, ok := c.Props["focalY"]; ok && v != nil {
			fy = clamp01(numProp(c.Props, "focalY", 0.35))
			hasY = true
		}
	}
	if hasX && hasY {
		return fx, fy
	}
	cacheKey := "vid:" + src
	var ax, ay float64
	if cached, ok := focalPointCache.Load(cacheKey); ok {
		pt := cached.([2]float64)
		ax, ay = pt[0], pt[1]
	} else {
		ax, ay = detectVideoSaliency(src, tSec)
		focalPointCache.Store(cacheKey, [2]float64{ax, ay})
	}
	if !hasX {
		fx = ax
	}
	if !hasY {
		fy = ay
	}
	return fx, fy
}

func clamp01(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}

func detectVideoSaliency(src string, tSec float64) (float64, float64) {
	info := cachedProbeMedia(src)
	if info == nil || !info.HasVideo || info.Width < 4 || info.Height < 4 {
		return 0.5, 0.35
	}
	pw := 120
	ph := int(math.Round(float64(pw) * float64(info.Height) / float64(info.Width)))
	if ph < 16 {
		ph = 16
	}
	if ph%2 != 0 {
		ph++
	}
	cmd := exec.Command("ffmpeg",
		"-v", "error",
		"-ss", fmt.Sprintf("%.3f", math.Max(0, tSec)),
		"-i", src,
		"-vframes", "1",
		"-vf", fmt.Sprintf("scale=%d:%d", pw, ph),
		"-f", "rawvideo",
		"-pix_fmt", "rgba",
		"pipe:1",
	)
	out, err := cmd.Output()
	if err != nil || len(out) < pw*ph*4 {
		return 0.5, 0.35
	}
	img := &image.RGBA{
		Pix:    out[:pw*ph*4],
		Stride: pw * 4,
		Rect:   image.Rect(0, 0, pw, ph),
	}
	return DetectFocalPoint(img)
}

// decodeVideoFrameAt streams/fetches one RGBA frame from src at timestamp tSec without disk PNGs.
// In "cover" mode it smart-crops around (fx, fy) to exact w x h; in "contain"/"blur-fill" mode it returns aspect-preserving dimensions fitting inside w x h.
func decodeVideoFrameAt(src string, w, h, fps int, tSec float64, fit string, fx, fy float64) *image.RGBA {
	if src == "" || w < 2 || h < 2 {
		return nil
	}
	if fps <= 0 {
		fps = 30
	}
	if tSec < 0 {
		tSec = 0
	}
	// Make target dimensions even for clean scaling
	if w%2 != 0 {
		w++
	}
	if h%2 != 0 {
		h++
	}

	outW, outH := w, h
	vf := fmt.Sprintf("fps=%d,scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d", fps, w, h, w, h)
	info := cachedProbeMedia(src)
	if info != nil && info.HasVideo && info.Width > 0 && info.Height > 0 {
		sw, sh := float64(info.Width), float64(info.Height)
		if fit == "contain" || fit == "blur-fill" {
			sc := math.Min(float64(w)/sw, float64(h)/sh)
			outW = maxInt(2, int(math.Round(sw*sc))&^1)
			outH = maxInt(2, int(math.Round(sh*sc))&^1)
			vf = fmt.Sprintf("fps=%d,scale=%d:%d", fps, outW, outH)
		} else {
			sc := math.Max(float64(w)/sw, float64(h)/sh)
			dw := math.Ceil(sw * sc)
			dh := math.Ceil(sh * sc)
			if int(dw)%2 != 0 {
				dw++
			}
			if int(dh)%2 != 0 {
				dh++
			}
			if int(dw) < w {
				dw = float64(w)
			}
			if int(dh) < h {
				dh = float64(h)
			}
			offX, offY := ComputeSmartCoverOffset(dw, dh, float64(w), float64(h), fx, fy)
			cropX := clampInt(int(math.Round(-offX)), 0, maxInt(0, int(dw)-w))
			cropY := clampInt(int(math.Round(-offY)), 0, maxInt(0, int(dh)-h))
			vf = fmt.Sprintf("fps=%d,scale=%d:%d,crop=%d:%d:%d:%d", fps, int(dw), int(dh), w, h, cropX, cropY)
		}
	}

	frameBytes := outW * outH * 4
	streamKey := fmt.Sprintf("%s|%s|%dx%d@%d|%.2f,%.2f", src, fit, outW, outH, fps, fx, fy)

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
		st = &videoPipeStream{src: src, w: outW, h: outH, fps: fps, curTime: -999}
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

	// Always use st.w * st.h * 4 for reading decoded frames
	frameBytes = st.w * st.h * 4
	buf := make([]byte, frameBytes)
	for st.curTime < tSec-dt*0.45 {
		if _, err := io.ReadFull(st.stdout, buf); err != nil {
			st.closeLocked()
			return st.lastImg
		}
		st.curTime += dt
		img := image.NewRGBA(image.Rect(0, 0, st.w, st.h))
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
	isBg := item.Anchor == "bg" || strings.EqualFold(strProp(c.Props, "layer", ""), "bg")
	defaultRadius := 14.0
	if isBg {
		defaultRadius = 0.0
	}
	radius := numProp(c.Props, "radius", defaultRadius) * lc.Scale
	startOffset := numProp(c.Props, "startSec", 0.0)
	opacity := numProp(c.Props, "opacity", 1.0)

	relT := localT - startOffset
	if relT < 0 {
		return
	}
	clipT := trimStart + relT*speed
	if trimEnd > trimStart && clipT > trimEnd {
		clipT = trimEnd
	}

	var boxW, boxH, cx, cy float64
	if isBg {
		boxW = lc.W
		boxH = lc.H
		cx = lc.W * 0.5
		cy = lc.H * 0.5
	} else {
		boxW = item.Box.W
		boxH = item.Box.H
		cx, cy = item.Box.Center()
	}

	w := int(math.Round(boxW))
	h := int(math.Round(boxH))
	fx, fy := resolveVideoFocalPoint(c, src, trimStart)
	frameImg := decodeVideoFrameAt(src, w, h, plan.FPS, clipT, fit, fx, fy)

	dc.Push()
	x := cx - boxW/2
	y := cy - boxH/2
	if !isBg {
		DrawCardShadow(dc, x, y, boxW, boxH, radius, opacity, lc.Scale, plan.Palette.IsDark)
	}

	if frameImg != nil {
		fb := frameImg.Bounds()
		fw, fh := float64(fb.Dx()), float64(fb.Dy())
		dc.Push()
		dc.DrawRoundedRectangle(x, y, boxW, boxH, radius)
		dc.Clip()
		if fit == "blur-fill" {
			DrawBlurFillBackdrop(dc, frameImg, x, y, boxW, boxH, fx, fy, opacity)
			dx := cx - fw/2
			dy := cy - fh/2
			DrawCardShadow(dc, dx, dy, fw, fh, 8*lc.Scale, opacity*0.8, lc.Scale, true)
			dc.DrawImage(frameImg, int(math.Round(dx)), int(math.Round(dy)))
		} else if fit == "contain" {
			dc.SetColor(ColorWithAlpha(plan.Palette.Bg, opacity))
			dc.DrawRectangle(x, y, boxW, boxH)
			dc.Fill()
			dx := cx - fw/2
			dy := cy - fh/2
			dc.DrawImage(frameImg, int(math.Round(dx)), int(math.Round(dy)))
		} else {
			dc.DrawImage(frameImg, int(math.Round(x)), int(math.Round(y)))
		}
		dc.ResetClip()
		dc.Pop()

		if isBg {
			hasTop, hasBottom, hasCenter := AnalyzeSceneScrimRegions(sc, c)
			scrimMode := strProp(c.Props, "scrim", "auto")
			DrawContrastScrim(dc, 0, 0, lc.W, lc.H, scrimMode, hasTop, hasBottom, hasCenter, opacity)
		} else if radius > 0 {
			dc.SetColor(ColorWithAlpha(plan.Palette.Border, 0.7*opacity))
			dc.SetLineWidth(1.5 * lc.Scale)
			dc.DrawRoundedRectangle(x, y, boxW, boxH, radius)
			dc.Stroke()
		}
	} else {
		dc.SetColor(ColorWithAlpha(plan.Palette.Surface, opacity))
		dc.DrawRoundedRectangle(x, y, boxW, boxH, math.Max(0, radius))
		dc.FillPreserve()
		if !isBg {
			dc.SetColor(ColorWithAlpha(plan.Palette.Border, opacity))
			dc.SetLineWidth(1.5 * lc.Scale)
			dc.Stroke()
		} else {
			dc.ClearPath()
		}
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
	mediaProbeCache.Range(func(k, _ any) bool {
		mediaProbeCache.Delete(k)
		return true
	})
	focalPointCache.Range(func(k, _ any) bool {
		focalPointCache.Delete(k)
		return true
	})
}
