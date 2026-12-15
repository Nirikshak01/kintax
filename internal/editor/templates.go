package editor

import "strings"

// SceneTemplateNames lists the 8 fillable scene templates introduced in v0.0.3.
var SceneTemplateNames = []string{
	"hook",
	"video-title",
	"photo-story",
	"stat-reveal",
	"comparison",
	"quote",
	"code-demo",
	"outro",
}

// SceneTemplate returns a complete, fillable .oui program centered on one of the 8 curated scene templates.
// Every template works across both 16:9 and 9:16 without overlap or clipping.
func SceneTemplate(name string) (string, bool) {
	key := strings.ToLower(strings.TrimSpace(strings.ReplaceAll(name, "_", "-")))
	switch key {
	case "hook":
		return `root = Video([hook_scene], music, "16:9", 30, "#22d3ee", "#070912", "linear-dark", true)
music = Bgm("tech-pulse", 0.22, 0.2, 0.5)
hook_scene = Scene([bg, badge, headline, kicker, boom, pop], 3.0, "cut")
bg = MeshBg(["#ff2d6e", "#6366f1", "#06b6d4"], 1.3, "#070912", 0.9)
badge = Badge("FIRST 3 SECONDS", "accent", "top", "snappy")
headline = KineticText("Stop Rendering Videos Inside A Browser.", "center", "xl", "kinetic-stack")
kicker = LowerThird("KINTAX v0.0.3", "Pure Go motion engine • 60fps ready", "bottom-left")
boom = Sfx("dsp_sub_boom", 0.0, 0.8)
pop = Sfx("dsp_bubble_pop", 0.25, 0.55)
`, true

	case "video-title", "title":
		return `root = Video([title_scene], music, "16:9", 30, "#38bdf8", "#070912", "linear-dark", true)
music = Bgm("focus-beat", 0.18, 0.3, 0.6)
title_scene = Scene([clip_bg, title_txt, lt, caps], 3.5, "whip-pan")
clip_bg = VideoClip("user-video.mp4", 0.0, 3.5, 1.0, 0.35, "blur-fill", 0, "center")
title_txt = KineticText("Ship Product Launches With Real Footage", "top", "lg", "word-rise")
lt = LowerThird("Alex Rivera — Product Engineering", "Full-bleed footage with auto contrast scrim", "bottom-left")
caps = Captions("karaoke", "bottom", "sm", 6, null, "subs.srt")
`, true

	case "photo-story", "photo":
		return `root = Video([photo_scene], music, "16:9", 30, "#f59e0b", "#090b10", "linear-dark", true)
music = Bgm("ambient-drift", 0.18, 0.4, 0.6)
photo_scene = Scene([photo_bg, story_title, story_lt], 3.5, "blur-cut")
photo_bg = Image("user-photo.jpg", "cover", "", "center", "none", 0.0, 1.0, 1.12, 0, 0, 0)
story_title = KineticText("Every Frame Preserves Your Main Subject", "bottom", "lg", "masked-reveal")
story_lt = LowerThird("Tokyo Field Notes", "Auto-saliency smart crop + Ken Burns", "top-left")
`, true

	case "stat-reveal", "stat":
		return `root = Video([stat_scene], music, "16:9", 30, "#22d3ee", "#070912", "linear-dark", true)
music = Bgm("tech-pulse", 0.2, 0.3, 0.6)
stat_scene = Scene([bg, stat_card, chart], 3.2, "zoom-through")
bg = GridPulse("#ffffff", 0.06)
stat_card = MotionCard("stat", "12.4x", "Render Throughput", "Single static Go binary without headless Chrome overhead.", "+340% faster vs browser farm", null, null, "left", "snappy")
chart = BarChart(["Chrome", "Node", "KINTAX"], [18, 32, 98], "Frames / Sec", "right")
`, true

	case "comparison", "compare":
		return `root = Video([compare_scene], music, "16:9", 30, "#6366f1", "#070912", "linear-dark", true)
music = Bgm("focus-beat", 0.18, 0.3, 0.6)
compare_scene = Scene([bg, header, before_card, after_card], 3.5, "mask-wipe")
bg = GridPulse("#ffffff", 0.06)
header = Badge("SIDE-BY-SIDE 16:9  •  STACKED 9:16", "accent", "top", "snappy")
before_card = Card([before_list], "Before: Browser Farm", "Heavy runtime", "left", "column", "slide-right")
before_list = BulletList(["400 MB+ Chromium image", "Flaky screenshot timing", "Slow cold starts"])
after_card = Card([after_list], "After: KINTAX v0.0.3", "Pure Go engine", "right", "column", "slide-left")
after_list = BulletList(["Single static binary", "Deterministic 30/60 fps", "Built-in -14 LUFS audio"])
`, true

	case "quote":
		return `root = Video([quote_scene], music, "16:9", 30, "#f97316", "#09090b", "linear-dark", true)
music = Bgm("ambient-drift", 0.18, 0.3, 0.6)
quote_scene = Scene([bg, dots, qcard], 3.5, "blur-cut")
bg = MeshBg(["#f97316", "#6366f1", "#0f172a"], 0.9, "#09090b", 0.85)
dots = PatternRect("dots", 0, 0, 1280, 720, "#ffffff", 0.07, 40, 1)
qcard = MotionCard("quote", "Good design is as little design as possible.", "Dieter Rams", "Good design is as little design as possible — less, but better.", "Industrial Design Principle", null, null, "center", "easeOutExpo")
`, true

	case "code-demo", "code":
		return `root = Video([code_scene], music, "16:9", 30, "#22d3ee", "#070912", "linear-dark", true)
music = Bgm("tech-pulse", 0.18, 0.3, 0.6)
code_scene = Scene([bg, badge, code, cur], 3.8, "match-cut")
bg = GridPulse("#ffffff", 0.06)
badge = Badge("ONE FILE WORKFLOW", "accent", "top", "snappy")
code = CodeBlock("root = Video([hook, stat], music, \"16:9\", 30)\nhook = Scene([title], 3.0, \"zoom-through\")\ntitle = KineticText(\"Hello\", \"center\", \"xl\", \"word-rise\")\nstat = Scene([card], 3.0, \"whip-pan\")", "openui", "video.oui", [1, 2, 3], "center")
cur = Cursor(["top-left", "center"], [1.2], "arrow", "Render")
`, true

	case "outro":
		return `root = Video([outro_scene], music, "16:9", 30, "#22d3ee", "#070912", "linear-dark", true)
music = Bgm("tech-pulse", 0.2, 0.2, 0.8)
outro_scene = Scene([bg, card, cta_badge, ring], 3.0, "zoom-through")
bg = MeshBg(["#06b6d4", "#6366f1", "#ff2d6e"], 1.1, "#070912", 0.9)
card = MotionCard("title", "Build Motion Videos in Pure Go", "KINTAX v0.0.3", "Zero Chromium. OpenUI Lang 1.0. Broadcast -14 LUFS audio.", "github.com/Nirikshak01/kintax", null, null, "center", "snappy")
cta_badge = Badge("START WITH: kintax init", "accent", "bottom", "overshoot")
ring = UnderlineDraw("center", "#22d3ee", 4, "solid", "center", 0.2)
`, true
	}
	return "", false
}
