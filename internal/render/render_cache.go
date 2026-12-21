package render

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
)

// RenderProgressEvent represents a newline-delimited JSON progress event emitted when --progress --json is active.
type RenderProgressEvent struct {
	Event  string  `json:"event"`
	Frame  int     `json:"frame"`
	Total  int     `json:"total"`
	Scene  string  `json:"scene"`
	EtaSec float64 `json:"etaSec"`
}

// SceneRenderSegment represents a contiguous non-overlapping frame slice for one scene.
type SceneRenderSegment struct {
	SceneID    string
	Index      int
	SpecHash   string
	StartTime  float64
	EndTime    float64
	StartFrame int
	FrameCount int
}

// ParseTimeRange parses "<startSec>:<endSec>" into non-negative start and end seconds.
func ParseTimeRange(spec string) (float64, float64, error) {
	trimmed := strings.TrimSpace(spec)
	parts := strings.Split(trimmed, ":")
	if len(parts) != 2 {
		return 0, 0, fmt.Errorf("invalid range %q (expected startSec:endSec, e.g. 2.5:6.0)", spec)
	}
	startStr := strings.TrimSpace(parts[0])
	endStr := strings.TrimSpace(parts[1])
	if startStr == "" || endStr == "" {
		return 0, 0, fmt.Errorf("invalid range %q (both start and end are required)", spec)
	}
	startSec, err := strconv.ParseFloat(startStr, 64)
	if err != nil || math.IsNaN(startSec) || math.IsInf(startSec, 0) || startSec < 0 {
		return 0, 0, fmt.Errorf("invalid range start %q", startStr)
	}
	endSec, err := strconv.ParseFloat(endStr, 64)
	if err != nil || math.IsNaN(endSec) || math.IsInf(endSec, 0) || endSec <= startSec {
		return 0, 0, fmt.Errorf("invalid range end %q (must be > start %.2f)", endStr, startSec)
	}
	return startSec, endSec, nil
}

// ResolveRenderWindow computes the [startSec, endSec] time window for full, --scene, or --range renders.
func ResolveRenderWindow(scenes []SceneMetaSummary, targetDur float64, sceneID, rangeSpec string) (float64, float64, error) {
	if targetDur <= 0 {
		targetDur = 1.0
	}
	sID := strings.TrimSpace(sceneID)
	rSpec := strings.TrimSpace(rangeSpec)
	if sID != "" && rSpec != "" {
		return 0, 0, fmt.Errorf("cannot specify both --scene and --range")
	}
	if sID != "" {
		var available []string
		for _, sc := range scenes {
			available = append(available, sc.ID)
			if sc.ID == sID {
				start := math.Max(0, sc.StartTime)
				end := math.Min(targetDur, sc.EndTime)
				if end <= start {
					end = math.Min(targetDur, start+sc.Duration)
				}
				return start, end, nil
			}
		}
		return 0, 0, fmt.Errorf("scene %q not found (available: %s)", sID, strings.Join(available, ", "))
	}
	if rSpec != "" {
		start, end, err := ParseTimeRange(rSpec)
		if err != nil {
			return 0, 0, err
		}
		if start >= targetDur {
			return 0, 0, fmt.Errorf("range start %.2fs exceeds composition duration %.2fs", start, targetDur)
		}
		if end > targetDur {
			end = targetDur
		}
		return start, end, nil
	}
	return 0, targetDur, nil
}

// ComputeFrameWindow calculates the exact global frame index start, frame count, and timestamps for [windowStart, windowEnd].
func ComputeFrameWindow(windowStart, windowEnd float64, fps int) (startFrame int, frameCount int, timestamps []float64) {
	if fps <= 0 {
		fps = 30
	}
	if windowEnd <= windowStart {
		windowEnd = windowStart + 1.0/float64(fps)
	}
	startFrame = int(math.Floor(windowStart*float64(fps) + 1e-9))
	if startFrame < 0 {
		startFrame = 0
	}
	endFrame := int(math.Ceil(windowEnd*float64(fps) - 1e-9))
	if endFrame <= startFrame {
		endFrame = startFrame + 1
	}
	frameCount = endFrame - startFrame
	timestamps = make([]float64, frameCount)
	for i := 0; i < frameCount; i++ {
		timestamps[i] = float64(startFrame+i) / float64(fps)
	}
	return startFrame, frameCount, timestamps
}

// PartitionSceneSegments splits [0, targetDur] across scenes into contiguous non-overlapping frame segments.
func PartitionSceneSegments(scenes []SceneMetaSummary, targetDur float64, fps int) []SceneRenderSegment {
	if fps <= 0 {
		fps = 30
	}
	totalFrames := int(math.Ceil(targetDur * float64(fps)))
	if totalFrames < 1 {
		totalFrames = 1
	}
	if len(scenes) == 0 {
		return []SceneRenderSegment{{
			SceneID:    "scene_1",
			Index:      0,
			StartTime:  0,
			EndTime:    targetDur,
			StartFrame: 0,
			FrameCount: totalFrames,
		}}
	}

	out := make([]SceneRenderSegment, 0, len(scenes))
	cursorFrame := 0
	for i, s := range scenes {
		segStartTime := float64(cursorFrame) / float64(fps)
		var segEndFrame int
		var segEndTime float64
		if i == len(scenes)-1 {
			segEndFrame = totalFrames
			segEndTime = targetDur
		} else {
			nextStart := scenes[i+1].StartTime
			segEndFrame = int(math.Floor(nextStart*float64(fps) + 1e-9))
			if segEndFrame <= cursorFrame {
				segEndFrame = cursorFrame + 1
			}
			if segEndFrame > totalFrames {
				segEndFrame = totalFrames
			}
			segEndTime = float64(segEndFrame) / float64(fps)
		}
		frameCount := segEndFrame - cursorFrame
		if frameCount <= 0 {
			continue
		}
		out = append(out, SceneRenderSegment{
			SceneID:    s.ID,
			Index:      s.Index,
			SpecHash:   s.SpecHash,
			StartTime:  segStartTime,
			EndTime:    segEndTime,
			StartFrame: cursorFrame,
			FrameCount: frameCount,
		})
		cursorFrame = segEndFrame
	}
	return out
}

// ComputeSceneCacheKey builds a deterministic SHA-256 key from a scene's compiled spec hash,
// referenced asset hashes, and render settings (aspect, fps, scale, frame window).
func ComputeSceneCacheKey(seg SceneRenderSegment, aspect string, fps int, scale float64, assetHashes map[string]string) string {
	h := sha256.New()
	fmt.Fprintf(h, "scene=%s|idx=%d|spec=%s|aspect=%s|fps=%d|scale=%.4f|startFrame=%d|frames=%d\n",
		seg.SceneID, seg.Index, seg.SpecHash, aspect, fps, scale, seg.StartFrame, seg.FrameCount)

	if len(assetHashes) > 0 {
		keys := make([]string, 0, len(assetHashes))
		for k := range assetHashes {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			fmt.Fprintf(h, "asset:%s=%s\n", k, assetHashes[k])
		}
	}
	return hex.EncodeToString(h.Sum(nil))[:24]
}

// AutoChunkedDurationThreshold enables per-scene chunked rendering automatically for long-form videos (>45s).
const AutoChunkedDurationThreshold = 45.0

// ShouldUseChunkedRender determines whether the render pipeline should render each scene
// independently to a content-hashed MP4 chunk and concatenate via FFmpeg concat demuxer.
func ShouldUseChunkedRender(opts RenderOptions, targetDur float64, sceneCount int) bool {
	if sceneCount <= 0 {
		return false
	}
	if strings.TrimSpace(opts.Scene) != "" || strings.TrimSpace(opts.Range) != "" {
		return false
	}
	if opts.Chunked || opts.Resume || strings.TrimSpace(opts.CacheDir) != "" {
		return true
	}
	return targetDur > AutoChunkedDurationThreshold
}

// BuildConcatListContent formats an FFmpeg concat demuxer file list with single-quote escaping.
func BuildConcatListContent(chunkPaths []string) string {
	var listBuf strings.Builder
	for _, p := range chunkPaths {
		abs, err := filepath.Abs(p)
		if err != nil {
			abs = p
		}
		escaped := strings.ReplaceAll(abs, "'", "'\\''")
		listBuf.WriteString(fmt.Sprintf("file '%s'\n", escaped))
	}
	return listBuf.String()
}

// ConcatCachedChunksWithAudio concatenates silent H.264 scene MP4 chunks via FFmpeg's concat demuxer
// and muxes the mixed audio bus in a single pass.
func ConcatCachedChunksWithAudio(chunkPaths []string, outputPath string, audio AudioMixSpec) error {
	if len(chunkPaths) == 0 {
		return fmt.Errorf("no scene chunks to concatenate")
	}
	ffmpegPath, err := exec.LookPath("ffmpeg")
	if err != nil {
		return fmt.Errorf("ffmpeg not found in PATH: %w", err)
	}

	tmpListFile, err := os.CreateTemp("", "kintax-concat-*.txt")
	if err != nil {
		return fmt.Errorf("create concat list: %w", err)
	}
	listPath := tmpListFile.Name()
	defer os.Remove(listPath)

	listContent := BuildConcatListContent(chunkPaths)
	if _, err := tmpListFile.WriteString(listContent); err != nil {
		_ = tmpListFile.Close()
		return fmt.Errorf("write concat list: %w", err)
	}
	_ = tmpListFile.Close()

	args := []string{
		"-y",
		"-f", "concat",
		"-safe", "0",
		"-i", listPath,
	}
	args = append(args, BuildAudioFilterArgs(audio)...)
	args = append(args,
		"-c:v", "copy",
		"-movflags", "+faststart",
		outputPath,
	)

	out, err := exec.Command(ffmpegPath, args...).CombinedOutput()
	if err != nil {
		return fmt.Errorf("ffmpeg concat failed: %w\n%s", err, tailString(string(out), 1200))
	}
	return nil
}

func evenScaledDim(base int, scale float64) int {
	if base <= 0 {
		return 0
	}
	if scale <= 0 || math.Abs(scale-1.0) <= 1e-4 {
		return (base / 2) * 2
	}
	v := int(math.Floor(float64(base) * scale))
	v = (v / 2) * 2
	if v < 2 {
		v = 2
	}
	return v
}
