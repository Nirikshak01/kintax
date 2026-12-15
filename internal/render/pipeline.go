package render

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"math"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/fogleman/gg"
)

// RenderOptions configures MP4 encoding and caching.
type RenderOptions struct {
	OutputPath string
	AudioPath  string // Optional pre-mixed WAV audio file
	NoCache    bool
	Preview    bool   // Fast render pass (skips slow loudnorm pass)
	CacheDir   string
	Workers    int
	Preset     string
}

// RenderStats summarizes render execution.
type RenderStats struct {
	OutputPath   string        `json:"output"`
	Width        int           `json:"width"`
	Height       int           `json:"height"`
	FPS          int           `json:"fps"`
	Frames       int           `json:"frames"`
	DurationSec  float64       `json:"durationSec"`
	CacheHits    int           `json:"cacheHits"`
	CacheMisses  int           `json:"cacheMisses"`
	Elapsed      time.Duration `json:"-"`
	ElapsedMs    int64         `json:"elapsedMs"`
}

// RenderMP4 renders the VideoPlan using a bounded worker pool and pipes raw RGBA frames to ffmpeg.
func RenderMP4(plan *VideoPlan, opts RenderOptions) (*RenderStats, error) {
	if plan == nil {
		return nil, fmt.Errorf("nil VideoPlan")
	}
	if opts.OutputPath == "" {
		opts.OutputPath = "out.mp4"
	}
	if opts.CacheDir == "" {
		opts.CacheDir = DefaultCacheDir()
	}
	workers := opts.Workers
	if workers <= 0 {
		workers = runtime.NumCPU()
		if workers > 4 {
			workers = 4
		}
		if workers < 1 {
			workers = 1
		}
	}
	x264Preset := opts.Preset
	crf := "20"
	bt709 := false
	switch opts.Preset {
	case "", "medium":
		x264Preset = "medium"
	case "youtube", "reels", "x":
		x264Preset = "medium"
		crf = "18"
		bt709 = true
	}

	start := time.Now()
	sizeStr := fmt.Sprintf("%dx%d", plan.Width, plan.Height)
	fpsStr := fmt.Sprintf("%d", plan.FPS)

	ffArgs := []string{
		"-y",
		"-f", "rawvideo",
		"-pixel_format", "rgba",
		"-video_size", sizeStr,
		"-framerate", fpsStr,
		"-i", "pipe:0",
	}
	if opts.AudioPath != "" {
		ffArgs = append(ffArgs, "-i", opts.AudioPath)
		if !opts.Preview {
			ffArgs = append(ffArgs, "-af", measureLoudnormFilter(opts.AudioPath), "-ar", "48000")
		}
		ffArgs = append(ffArgs, "-c:a", "aac", "-b:a", "192k", "-shortest")
	}
	ffArgs = append(ffArgs,
		"-c:v", "libx264",
		"-pix_fmt", "yuv420p",
		"-preset", x264Preset,
		"-crf", crf,
	)
	if bt709 {
		ffArgs = append(ffArgs,
			"-vf", "scale=out_color_matrix=bt709:out_range=tv",
			"-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
			"-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
		)
	}
	ffArgs = append(ffArgs,
		"-movflags", "+faststart",
		opts.OutputPath,
	)

	cmd := exec.Command("ffmpeg", ffArgs...)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("ffmpeg stdin pipe: %w", err)
	}
	var errBuf bytes.Buffer
	cmd.Stderr = &errBuf
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("start ffmpeg: %w", err)
	}

	stats := &RenderStats{
		OutputPath:  opts.OutputPath,
		Width:       plan.Width,
		Height:      plan.Height,
		FPS:         plan.FPS,
		DurationSec: plan.TotalDuration,
	}

	frameBytes := plan.Width * plan.Height * 4
	var prevEndImg *image.RGBA
	totalFramesWritten := 0

	// Compute frame ranges per scene so sum equals TotalFrames cleanly.
	sceneRanges := computeSceneFrameRanges(plan)

	for sIdx := range plan.Scenes {
		sc := &plan.Scenes[sIdx]
		nFrames := sceneRanges[sIdx]
		if nFrames <= 0 {
			continue
		}

		// Try scene cache ONLY when scene has no incoming non-cut transition OR we cache the raw scene frames!
		// Wait: we ALWAYS cache the pure scene frames (without incoming transition), and composite
		// incoming transition on top of the first few frames if prevEndImg != nil!
		var reader *sceneCacheReader
		if !opts.NoCache {
			if r, err := openSceneCacheReader(opts.CacheDir, sc.ContentHash, plan.Width, plan.Height, nFrames); err == nil {
				reader = r
			}
		}

		if reader != nil {
			stats.CacheHits++
			buf := make([]byte, frameBytes)
			for f := 0; f < nFrames; f++ {
				if err := reader.ReadFrame(buf); err != nil {
					reader.Close()
					_ = stdin.Close()
					_ = cmd.Wait()
					return nil, fmt.Errorf("read scene cache: %w", err)
				}
				sceneImg := &image.RGBA{
					Pix:    buf,
					Stride: plan.Width * 4,
					Rect:   image.Rect(0, 0, plan.Width, plan.Height),
				}
				outPix := buf
				localT := float64(f) / float64(plan.FPS)
				if sIdx > 0 && prevEndImg != nil && sc.Transition != "cut" && sc.TransitionDur > 0 && localT < sc.TransitionDur {
					p := motion.Ease("ease-in-out", localT/sc.TransitionDur)
					comp := compositeTransition(prevEndImg, sceneImg, sc.Transition, p, plan.Palette.Bg)
					outPix = comp.Pix
				}
				if _, err := stdin.Write(outPix); err != nil {
					reader.Close()
					_ = stdin.Close()
					_ = cmd.Wait()
					return nil, fmt.Errorf("write ffmpeg frame: %w", err)
				}
				totalFramesWritten++
			}
			// Keep copy of last frame of this scene for next scene's transition.
			prevEndImg = &image.RGBA{
				Pix:    append([]byte(nil), buf...),
				Stride: plan.Width * 4,
				Rect:   image.Rect(0, 0, plan.Width, plan.Height),
			}
			reader.Close()
			continue
		}

		stats.CacheMisses++
		var writer *sceneCacheWriter
		if !opts.NoCache {
			if w, err := openSceneCacheWriter(opts.CacheDir, sc.ContentHash, plan.Width, plan.Height, nFrames); err == nil {
				writer = w
			}
		}

		lastImg, err := renderSceneStreamed(plan, sc, sIdx, nFrames, workers, prevEndImg, func(rawSceneImg *image.RGBA, finalPix []byte) error {
			if writer != nil {
				if wErr := writer.WriteFrame(rawSceneImg.Pix); wErr != nil {
					writer.Abort()
					writer = nil
				}
			}
			_, wErr := stdin.Write(finalPix)
			return wErr
		})
		if err != nil {
			if writer != nil {
				writer.Abort()
			}
			_ = stdin.Close()
			_ = cmd.Wait()
			return nil, err
		}
		if writer != nil {
			_ = writer.Commit()
		}
		prevEndImg = lastImg
		totalFramesWritten += nFrames
	}

	if err := stdin.Close(); err != nil {
		_ = cmd.Wait()
		return nil, fmt.Errorf("close ffmpeg stdin: %w", err)
	}
	if err := cmd.Wait(); err != nil {
		return nil, fmt.Errorf("ffmpeg failed: %w\n%s", err, errBuf.String())
	}

	stats.Frames = totalFramesWritten
	stats.Elapsed = time.Since(start)
	stats.ElapsedMs = stats.Elapsed.Milliseconds()
	return stats, nil
}

func computeSceneFrameRanges(plan *VideoPlan) []int {
	out := make([]int, len(plan.Scenes))
	prevEndFrame := 0
	for i, sc := range plan.Scenes {
		endTime := sc.StartSec + sc.DurationSec
		endFrame := int(math.Round(endTime * float64(plan.FPS)))
		if i == len(plan.Scenes)-1 && endFrame <= prevEndFrame {
			endFrame = prevEndFrame + 1
		}
		cnt := endFrame - prevEndFrame
		if cnt < 1 {
			cnt = 1
			endFrame = prevEndFrame + 1
		}
		out[i] = cnt
		prevEndFrame = endFrame
	}
	return out
}

type renderedJob struct {
	idx int
	img *image.RGBA
	err error
}

func renderSceneStreamed(
	plan *VideoPlan,
	sc *ScenePlan,
	sIdx int,
	nFrames int,
	workers int,
	prevEndImg *image.RGBA,
	onFrameOrdered func(rawSceneImg *image.RGBA, finalPix []byte) error,
) (*image.RGBA, error) {
	if workers > nFrames {
		workers = nFrames
	}
	jobs := make(chan int, workers*2)
	results := make(chan renderedJob, workers*2)

	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			fonts, err := assets.NewFontCache()
			if err != nil {
				for idx := range jobs {
					results <- renderedJob{idx: idx, err: err}
				}
				return
			}
			defer fonts.Close()
			for idx := range jobs {
				localT := float64(idx) / float64(plan.FPS)
				img := RenderSceneFrame(plan, sc, localT, fonts)
				results <- renderedJob{idx: idx, img: img}
			}
		}()
	}

	go func() {
		for f := 0; f < nFrames; f++ {
			jobs <- f
		}
		close(jobs)
		wg.Wait()
		close(results)
	}()

	pending := make(map[int]*image.RGBA)
	nextWrite := 0
	var lastImg *image.RGBA

	for res := range results {
		if res.err != nil {
			return nil, res.err
		}
		pending[res.idx] = res.img
		for {
			img, ok := pending[nextWrite]
			if !ok {
				break
			}
			delete(pending, nextWrite)

			outPix := img.Pix
			localT := float64(nextWrite) / float64(plan.FPS)
			if sIdx > 0 && prevEndImg != nil && sc.Transition != "cut" && sc.TransitionDur > 0 && localT < sc.TransitionDur {
				p := motion.Ease("ease-in-out", localT/sc.TransitionDur)
				comp := compositeTransition(prevEndImg, img, sc.Transition, p, plan.Palette.Bg)
				outPix = comp.Pix
			}
			if err := onFrameOrdered(img, outPix); err != nil {
				return nil, err
			}
			if nextWrite == nFrames-1 {
				lastImg = img
			}
			nextWrite++
		}
	}
	return lastImg, nil
}

// RenderSingleFramePNG renders one frame at timestamp tSec and writes a PNG file.
func RenderSingleFramePNG(plan *VideoPlan, tSec float64, outPath string) error {
	fonts, err := assets.NewFontCache()
	if err != nil {
		return err
	}
	defer fonts.Close()
	img := RenderFrame(plan, tSec, fonts)
	f, err := os.Create(outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, img)
}

// RenderContactSheetPNG renders count evenly spaced frames into a labeled contact sheet PNG.
func RenderContactSheetPNG(plan *VideoPlan, cols, count int, outPath string) error {
	if cols <= 0 {
		cols = 4
	}
	if count <= 0 {
		count = 8
	}
	rows := (count + cols - 1) / cols

	fonts, err := assets.NewFontCache()
	if err != nil {
		return err
	}
	defer fonts.Close()

	thumbW := 320
	thumbH := int(math.Round(float64(thumbW) * float64(plan.Height) / float64(plan.Width)))
	pad := 16
	headerH := 26
	sheetW := cols*thumbW + (cols+1)*pad
	sheetH := rows*(thumbH+headerH) + (rows+1)*pad

	dc := gg.NewContext(sheetW, sheetH)
	dc.SetColor(color.RGBA{18, 18, 22, 255})
	dc.Clear()

	face := fonts.Face(assets.FontJetBrainsRegular, 13)
	dc.SetFontFace(face)

	for i := 0; i < count; i++ {
		frac := (float64(i) + 0.5) / float64(count)
		t := frac * plan.TotalDuration
		frame := RenderFrame(plan, t, fonts)
		thumb := downscaleNearestOrBilinear(frame, thumbW, thumbH)

		c := i % cols
		r := i / cols
		x := pad + c*(thumbW+pad)
		y := pad + r*(thumbH+headerH+pad)

		dc.SetColor(color.RGBA{180, 180, 190, 255})
		dc.DrawString(fmt.Sprintf("#%d  t=%.2fs", i+1, t), float64(x), float64(y+16))

		dc.DrawImage(thumb, x, y+headerH)
		dc.SetColor(color.RGBA{63, 63, 70, 255})
		dc.SetLineWidth(1)
		dc.DrawRectangle(float64(x), float64(y+headerH), float64(thumbW), float64(thumbH))
		dc.Stroke()
	}

	f, err := os.Create(outPath)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, dc.Image())
}

func downscaleNearestOrBilinear(src *image.RGBA, dstW, dstH int) *image.RGBA {
	dst := image.NewRGBA(image.Rect(0, 0, dstW, dstH))
	sb := src.Bounds()
	sw, sh := sb.Dx(), sb.Dy()
	for y := 0; y < dstH; y++ {
		sy := y * sh / dstH
		for x := 0; x < dstW; x++ {
			sx := x * sw / dstW
			si := sy*src.Stride + sx*4
			di := y*dst.Stride + x*4
			copy(dst.Pix[di:di+4], src.Pix[si:si+4])
		}
	}
	return dst
}

// measureLoudnormFilter runs pass-1 EBU R128 loudness analysis on wavPath
// and returns a two-pass linear loudnorm filter targeting -14.0 LUFS (±1).
func measureLoudnormFilter(wavPath string) string {
	const fallback = "loudnorm=I=-14:TP=-1.0:LRA=11"
	cmd := exec.Command("ffmpeg",
		"-v", "info",
		"-i", wavPath,
		"-af", "loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json",
		"-f", "null", "-",
	)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return fallback
	}
	txt := string(out)
	start := strings.LastIndex(txt, "{")
	end := strings.LastIndex(txt, "}")
	if start < 0 || end <= start {
		return fallback
	}
	var stats struct {
		InputI       string `json:"input_i"`
		InputTP      string `json:"input_tp"`
		InputLRA     string `json:"input_lra"`
		InputThresh  string `json:"input_thresh"`
		TargetOffset string `json:"target_offset"`
	}
	if err := json.Unmarshal([]byte(txt[start:end+1]), &stats); err != nil {
		return fallback
	}
	if stats.InputI == "" || strings.Contains(strings.ToLower(stats.InputI), "inf") {
		return fallback
	}
	return fmt.Sprintf(
		"loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true",
		stats.InputI, stats.InputTP, stats.InputLRA, stats.InputThresh, stats.TargetOffset,
	)
}

// Unused import guard for draw
var _ = draw.Src
