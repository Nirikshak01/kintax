package render

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/audio"
	"github.com/Nirikshak01/kintax/internal/openui"
)

// PlanOptions overrides Video properties from CLI flags.
type PlanOptions struct {
	FullHD  bool
	FPS     int
	Aspect  string
	Theme   string
	Offline bool
	Source  string
}

// VideoPlan is the resolved deterministic timeline ready to render.
type VideoPlan struct {
	Width         int
	Height        int
	FPS           int
	Aspect        string
	ThemeName     string
	Grain         bool
	Offline       bool
	Palette       ThemePalette
	TotalDuration float64
	TotalFrames   int
	ProgramHash   string
	Music         *BgmPlan
	Scenes        []ScenePlan
	MuteSFX       bool
	BaseState     map[string]any
	ParsedStmts   []*openui.Statement
}

// CameraFocusPlan zooms the camera toward TargetID during [StartSec, EndSec].
type CameraFocusPlan struct {
	TargetID string
	Zoom     float64
	StartSec float64
	EndSec   float64
}

// BgmPlan configures background music.
type BgmPlan struct {
	Track   string
	Volume  float64
	FadeIn  float64
	FadeOut float64
	BPM     float64
}

// VoicePlan configures scene voiceover narration.
type VoicePlan struct {
	Text        string
	Voice       string
	Speed       float64
	Volume      float64
	Pause       float64
	DurationSec float64
}

// SfxPlan configures a sound effect trigger inside a scene.
type SfxPlan struct {
	Sound  string
	At     float64
	Volume float64
}

// CaptionWord holds one timed caption token relative to scene start.
type CaptionWord struct {
	Word     string
	StartSec float64
	EndSec   float64
}

// ScenePlan represents one resolved scene in the timeline.
type ScenePlan struct {
	ID            string
	Index         int
	StartSec      float64
	DurationSec   float64
	Transition    string
	TransitionDur float64
	Camera        string
	CameraFocuses []CameraFocusPlan
	BgHex         string
	Layout        string
	DesignW       float64
	DesignH       float64
	DesignFit     string
	ContentHash   string
	Visuals       []*openui.ComponentValue
	Voices        []VoicePlan
	Sfx           []SfxPlan
	CaptionCues   []CaptionWord
	MuteSFX       bool
	IsReactive    bool
}

// ResolveDimensions returns pixel width and height for an aspect ratio and resolution tier.
func ResolveDimensions(aspect string, fullHD bool) (int, int) {
	switch aspect {
	case "9:16":
		if fullHD {
			return 1080, 1920
		}
		return 720, 1280
	case "1:1":
		if fullHD {
			return 1080, 1080
		}
		return 720, 720
	default: // 16:9
		if fullHD {
			return 1920, 1080
		}
		return 1280, 720
	}
}

// BuildPlan compiles an evaluated OpenUI tree into a VideoPlan.
func BuildPlan(res *openui.EvalResult, opts PlanOptions) (*VideoPlan, error) {
	if res == nil || res.Root == nil {
		return nil, fmt.Errorf("no valid root component to render")
	}
	if res.Root.Type != "Video" {
		return nil, fmt.Errorf("root component must be Video, got %s", res.Root.Type)
	}

	props := res.Root.Props
	aspect := strProp(props, "aspect", "16:9")
	if opts.Aspect != "" {
		aspect = opts.Aspect
	}
	fps := int(numProp(props, "fps", 30))
	if opts.FPS > 0 {
		fps = opts.FPS
	}
	if fps <= 0 {
		fps = 30
	}
	w, h := ResolveDimensions(aspect, opts.FullHD)

	theme := strProp(props, "theme", "dark")
	if opts.Theme != "" {
		theme = opts.Theme
	}
	accentHex := strProp(props, "accent", "")
	bgHex := strProp(props, "bg", "")
	palette := DefaultPalette(theme, accentHex, bgHex)

	grain := true
	if gVal, ok := props["grain"].(bool); ok {
		grain = gVal
	}

	plan := &VideoPlan{
		Width:     w,
		Height:    h,
		FPS:       fps,
		Aspect:    aspect,
		ThemeName: palette.Name,
		Grain:     grain,
		Offline:   opts.Offline,
		MuteSFX:   boolProp(props, "muteSfx", false),
		Palette:   palette,
	}

	if musicRaw, ok := props["music"].(*openui.ComponentValue); ok && musicRaw != nil && musicRaw.Type == "Bgm" {
		plan.Music = &BgmPlan{
			Track:   strProp(musicRaw.Props, "track", "tech-pulse"),
			Volume:  numProp(musicRaw.Props, "volume", 0.2),
			FadeIn:  numProp(musicRaw.Props, "fadeIn", 0.5),
			FadeOut: numProp(musicRaw.Props, "fadeOut", 1.0),
		}
	}

	rawScenes, _ := props["scenes"].([]any)
	cursorSec := 0.0
	for idx, item := range rawScenes {
		sc, ok := item.(*openui.ComponentValue)
		if !ok || sc == nil || sc.Type != "Scene" {
			continue
		}
		sp := buildScenePlan(idx, sc, cursorSec, plan)
		plan.Scenes = append(plan.Scenes, sp)
		cursorSec += sp.DurationSec
	}

	if len(plan.Scenes) == 0 {
		return nil, fmt.Errorf("Video has no valid scenes")
	}

	plan.TotalDuration = cursorSec
	plan.TotalFrames = int(math.Ceil(plan.TotalDuration * float64(plan.FPS)))
	if plan.TotalFrames < 1 {
		plan.TotalFrames = 1
	}

	hashInput, _ := json.Marshal(res.Root)
	hSum := sha256.Sum256(append(hashInput, []byte(fmt.Sprintf("|%dx%d@%d", w, h, fps))...))
	plan.ProgramHash = hex.EncodeToString(hSum[:12])

	if opts.Source != "" {
		AttachSource(plan, opts.Source, res)
	}

	return plan, nil
}

func buildScenePlan(idx int, sc *openui.ComponentValue, startSec float64, vp *VideoPlan) ScenePlan {
	props := sc.Props
	transition := strProp(props, "transition", "cut")
	transDur := 0.0
	if transition != "cut" && transition != "" {
		transDur = 0.4
	}

	sp := ScenePlan{
		ID:            fmt.Sprintf("scene-%d", idx),
		Index:         idx,
		StartSec:      startSec,
		Transition:    transition,
		TransitionDur: transDur,
		Camera:        strProp(props, "camera", "none"),
		BgHex:         strProp(props, "bg", ""),
		Layout:        strProp(props, "layout", "auto"),
		DesignW:       numProp(props, "designW", 0),
		DesignH:       numProp(props, "designH", 0),
		DesignFit:     strProp(props, "designFit", "fit"),
		MuteSFX:       boolProp(props, "muteSfx", false),
	}

	children, _ := props["children"].([]any)
	for _, ch := range children {
		comp, ok := ch.(*openui.ComponentValue)
		if !ok || comp == nil {
			continue
		}
		switch comp.Type {
		case "Voice":
			text := strProp(comp.Props, "text", "")
			speed := numProp(comp.Props, "speed", 1.0)
			if speed <= 0 {
				speed = 1.0
			}
			estDur := EstimateSpeechDuration(text, speed)
			pause := 0.25
			if _, ok := comp.Props["pause"]; ok {
				pause = math.Max(0, numProp(comp.Props, "pause", 0.25))
			}
			sp.Voices = append(sp.Voices, VoicePlan{
				Text:        text,
				Voice:       strProp(comp.Props, "voice", ""),
				Speed:       speed,
				Volume:      numProp(comp.Props, "volume", 1.0),
				Pause:       pause,
				DurationSec: estDur,
			})
		case "Sfx":
			sp.Sfx = append(sp.Sfx, SfxPlan{
				Sound:  strProp(comp.Props, "sound", "click"),
				At:     numProp(comp.Props, "at", 0.0),
				Volume: numProp(comp.Props, "volume", 0.7),
			})
		case "CameraFocus":
			zoom := numProp(comp.Props, "zoom", 1.35)
			if zoom < 1.0 {
				zoom = 1.0
			}
			sp.CameraFocuses = append(sp.CameraFocuses, CameraFocusPlan{
				TargetID: strProp(comp.Props, "targetId", ""),
				Zoom:     zoom,
				StartSec: numProp(comp.Props, "startSec", 0.3),
				EndSec:   numProp(comp.Props, "endSec", 0.0),
			})
		default:
			sp.Visuals = append(sp.Visuals, comp)
		}
	}

	dur := parseDurationProp(props["duration"], sp.Voices, sp.Visuals)
	if dur < 0.5 {
		dur = 0.5
	}
	if sp.TransitionDur > dur*0.45 {
		sp.TransitionDur = dur * 0.45
	}
	sp.DurationSec = dur
	sp.CaptionCues = EstimateCaptionCues(sp.Voices)
	if len(sp.CaptionCues) == 0 {
		sp.CaptionCues = loadSceneSRTCues(sp.Visuals, dur)
	}

	// Content hash for scene-level caching (independent of StartSec).
	hashPayload, _ := json.Marshal(struct {
		Visuals    []*openui.ComponentValue
		Focus      []CameraFocusPlan
		Dur        float64
		Camera     string
		BgHex      string
		Layout     string
		DesignW    float64
		DesignH    float64
		DesignFit  string
		Theme      string
		Grain      bool
		W, H, FPS  int
		Accent, Bg string
	}{
		Visuals: sp.Visuals,
		Focus:   sp.CameraFocuses,
		Dur:     sp.DurationSec,
		Camera:  sp.Camera,
		BgHex:   sp.BgHex,
		Layout:  sp.Layout,
		DesignW: sp.DesignW,
		DesignH: sp.DesignH,
		DesignFit: sp.DesignFit,
		Theme:   vp.ThemeName,
		Grain:   vp.Grain,
		W:       vp.Width,
		H:       vp.Height,
		FPS:     vp.FPS,
		Accent:  ColorHex(vp.Palette.Accent),
		Bg:      ColorHex(vp.Palette.Bg),
	})
	sum := sha256.Sum256(hashPayload)
	sp.ContentHash = hex.EncodeToString(sum[:16])

	return sp
}

func loadSceneSRTCues(visuals []*openui.ComponentValue, sceneDur float64) []CaptionWord {
	var srtPath string
	var trimStart, speed float64
	speed = 1.0
	for _, v := range visuals {
		if v == nil {
			continue
		}
		if v.Type == "Captions" {
			if p := strProp(v.Props, "srt", ""); p != "" {
				srtPath = p
			}
		} else if v.Type == "VideoClip" {
			trimStart = numProp(v.Props, "trimStart", 0.0)
			if s := numProp(v.Props, "speed", 1.0); s > 0 {
				speed = s
			}
		}
	}
	if srtPath == "" {
		return nil
	}
	words, err := audio.ParseSRT(srtPath)
	if err != nil || len(words) == 0 {
		return nil
	}
	var out []CaptionWord
	for _, w := range words {
		st := (w.StartSec - trimStart) / speed
		en := (w.EndSec - trimStart) / speed
		if en <= 0 {
			continue
		}
		if st < 0 {
			st = 0
		}
		if sceneDur > 0 && st > sceneDur {
			break
		}
		out = append(out, CaptionWord{
			Word:     w.Word,
			StartSec: st,
			EndSec:   en,
		})
	}
	return out
}

// EstimateSpeechDuration estimates speech duration in seconds from word count.
func EstimateSpeechDuration(text string, speed float64) float64 {
	words := len(strings.Fields(text))
	if words == 0 {
		return 2.0
	}
	if speed <= 0 {
		speed = 1.0
	}
	// ~155 wpm => ~2.58 words/sec, plus 0.7s breathing margin.
	return math.Max(1.8, (float64(words)/2.55)/speed+0.7)
}

// EstimateCaptionCues distributes scene voiceover words proportionally by character weight.
func EstimateCaptionCues(voices []VoicePlan) []CaptionWord {
	if len(voices) == 0 {
		return nil
	}
	var cues []CaptionWord
	cursor := 0.15
	for _, vp := range voices {
		words := strings.Fields(vp.Text)
		if len(words) == 0 {
			continue
		}
		speakDur := math.Max(0.8, vp.DurationSec-0.4)
		totalWeight := 0.0
		weights := make([]float64, len(words))
		for i, w := range words {
			wt := float64(len([]rune(w))) + 1.5
			weights[i] = wt
			totalWeight += wt
		}
		for i, w := range words {
			d := speakDur * (weights[i] / totalWeight)
			cues = append(cues, CaptionWord{
				Word:     w,
				StartSec: cursor,
				EndSec:   cursor + d,
			})
			cursor += d
		}
		pause := vp.Pause
		if pause < 0 {
			pause = 0.25
		}
		cursor += pause
	}
	return cues
}

func parseDurationProp(v any, voices []VoicePlan, visuals []*openui.ComponentValue) float64 {
	switch x := v.(type) {
	case float64:
		if x > 0 {
			return x
		}
	case int:
		if x > 0 {
			return float64(x)
		}
	case string:
		s := strings.TrimSpace(strings.ToLower(x))
		if s != "" && s != "auto" {
			s = strings.TrimSuffix(s, "s")
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				return f
			}
		}
	}
	// "auto" duration: max voice duration or estimated component duration.
	maxDur := 0.0
	for _, vp := range voices {
		if vp.DurationSec > maxDur {
			maxDur = vp.DurationSec
		}
	}
	for _, c := range visuals {
		if c.Type == "TypewriterText" {
			text := strProp(c.Props, "text", "")
			cps := numProp(c.Props, "cps", 24)
			if cps <= 0 {
				cps = 24
			}
			d := float64(len([]rune(text)))/cps + 1.0
			if d > maxDur {
				maxDur = d
			}
		}
	}
	if maxDur > 0 {
		return maxDur
	}
	return 3.0
}

func strProp(props map[string]any, key, def string) string {
	if props == nil {
		return def
	}
	if v, ok := props[key]; ok && v != nil {
		if s, ok := v.(string); ok {
			return s
		}
		return openui.ToString(v)
	}
	return def
}

func numProp(props map[string]any, key string, def float64) float64 {
	if props == nil {
		return def
	}
	if v, ok := props[key]; ok && v != nil {
		switch n := v.(type) {
		case float64:
			return n
		case int:
			return float64(n)
		}
	}
	return def
}

func boolProp(props map[string]any, key string, def bool) bool {
	if props == nil {
		return def
	}
	if v, ok := props[key]; ok && v != nil {
		if b, ok := v.(bool); ok {
			return b
		}
	}
	return def
}
