package library

import (
	"sync"

	"github.com/Nirikshak01/kintax/internal/openui"
)

// VisualComponentNames lists the exact 24 core visual components in v0.0.1.
var VisualComponentNames = []string{
	"KineticText",
	"TypewriterText",
	"WordHighlight",
	"Captions",
	"LowerThird",
	"BulletList",
	"BigStat",
	"Counter",
	"Badge",
	"CodeBlock",
	"TerminalWindow",
	"BrowserFrame",
	"PhoneMockup",
	"Card",
	"ChatBubble",
	"Keycap",
	"Cursor",
	"BarChart",
	"LineChart",
	"Icon",
	"Emoji",
	"Image",
	"UnderlineDraw",
	"GridPulse",
}

// StructuralComponentNames lists the video timeline and audio components.
var StructuralComponentNames = []string{
	"Video",
	"Scene",
	"Bgm",
	"Voice",
	"Sfx",
}

// ProComponentNames lists the 17 studio v0.0.2 motion graphics and camera components.
var ProComponentNames = []string{
	"CameraFocus",
	"MaskText",
	"CipherText",
	"MarkerHighlight",
	"WordMorph",
	"PathDraw",
	"Annotate",
	"NodeGraph",
	"Odometer",
	"AreaChart",
	"DonutChart",
	"SplitBar",
	"BentoGrid",
	"CodeDiff",
	"CompareSlider",
	"ZoomLens",
	"DeviceFrame",
	"VideoClip",
	"MotionCard",
}

// GraphicPrimitiveNames lists the v0.1.0 EGAKU-style drawable primitives and compositor layers.
var GraphicPrimitiveNames = []string{
	"DefGrad",
	"MeshBg",
	"PatternRect",
	"GlassRect",
	"Frame",
	"Pill",
	"Divider",
	"Barcode",
	"Group",
	"Rect",
	"Circle",
	"Ellipse",
	"Star",
	"Polygon",
	"Line",
	"Path",
	"Text",
}

// BuildSpec constructs KINTAX's official OpenUI 1.0 LibrarySpec.
func BuildSpec() *openui.LibrarySpec {
	propsMap := openui.NewOrderedMap[*openui.SchemaNode]()
	defsMap := openui.NewOrderedMap[*openui.SchemaNode]()
	compsMap := openui.NewOrderedMap[openui.ComponentEntry]()

	visualRefs := make([]*openui.SchemaNode, 0, len(VisualComponentNames)+len(ProComponentNames)+len(GraphicPrimitiveNames))
	for _, n := range VisualComponentNames {
		visualRefs = append(visualRefs, &openui.SchemaNode{Ref: "#/$defs/" + n})
	}
	for _, n := range ProComponentNames {
		visualRefs = append(visualRefs, &openui.SchemaNode{Ref: "#/$defs/" + n})
	}
	for _, n := range GraphicPrimitiveNames {
		visualRefs = append(visualRefs, &openui.SchemaNode{Ref: "#/$defs/" + n})
	}
	sceneChildRefs := append([]*openui.SchemaNode{}, visualRefs...)
	sceneChildRefs = append(sceneChildRefs,
		&openui.SchemaNode{Ref: "#/$defs/Voice"},
		&openui.SchemaNode{Ref: "#/$defs/Sfx"},
	)

	addComp := func(name, desc string, props [][2]any, required []string) {
		propsMap.Set(name, &openui.SchemaNode{Ref: "#/$defs/" + name})
		pOrd := openui.NewOrderedMap[*openui.SchemaNode]()
		for _, pair := range props {
			pOrd.Set(pair[0].(string), pair[1].(*openui.SchemaNode))
		}
		defsMap.Set(name, &openui.SchemaNode{
			Type:        "object",
			Description: desc,
			Properties:  pOrd,
			Required:    required,
		})
	}

	str := func() *openui.SchemaNode { return &openui.SchemaNode{Type: "string"} }
	num := func() *openui.SchemaNode { return &openui.SchemaNode{Type: "number"} }
	boolN := func() *openui.SchemaNode { return &openui.SchemaNode{Type: "boolean"} }
	enumStr := func(vals ...string) *openui.SchemaNode {
		ev := make([]any, len(vals))
		for i, v := range vals {
			ev[i] = v
		}
		return &openui.SchemaNode{Type: "string", Enum: ev}
	}
	arrOf := func(items *openui.SchemaNode) *openui.SchemaNode {
		return &openui.SchemaNode{Type: "array", Items: items}
	}
	anyOf := func(nodes ...*openui.SchemaNode) *openui.SchemaNode {
		return &openui.SchemaNode{AnyOf: nodes}
	}
	anchorSchema := func() *openui.SchemaNode {
		return enumStr("center", "top", "bottom", "left", "right", "top-left", "top-right", "bottom-left", "bottom-right", "auto")
	}
	animSchema := func() *openui.SchemaNode {
		return enumStr("none", "fade-in", "spring-pop", "snappy", "bouncy", "smooth", "cinematic", "gentle", "overshoot", "easeOutExpo", "easeInOutQuart", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in", "type", "word-rise", "kinetic-stack", "masked-reveal", "highlight-sweep", "number-roll")
	}
	sizeSchema := func() *openui.SchemaNode {
		return enumStr("xs", "sm", "md", "lg", "xl", "2xl")
	}

	// Timeline & Audio
	addComp("Video", "Top-level video composition containing scenes, optional BGM, aspect ratio, and FPS.",
		[][2]any{
			{"scenes", arrOf(&openui.SchemaNode{Ref: "#/$defs/Scene"})},
			{"music", &openui.SchemaNode{Ref: "#/$defs/Bgm"}},
			{"aspect", enumStr("16:9", "9:16", "1:1")},
			{"fps", num()},
			{"accent", str()},
			{"bg", str()},
			{"theme", enumStr("linear-dark", "nothing-light", "anthropic-editorial", "swiss-bold", "terminal-mono", "dark", "light")},
			{"grain", boolN()},
			{"muteSfx", boolN()},
		},
		[]string{"scenes"},
	)

	for _, name := range Phase2ComponentNames {
		ref := &openui.SchemaNode{Ref: "#/$defs/" + name}
		visualRefs = append(visualRefs, ref)
		sceneChildRefs = append(sceneChildRefs, ref)
	}

	addComp("Scene", "A timed scene containing visual elements, optional voiceover, and sound effects.",
		[][2]any{
			{"children", arrOf(&openui.SchemaNode{AnyOf: sceneChildRefs})},
			{"duration", anyOf(num(), str())},
			{"transition", enumStr("cut", "fade", "wipe-left", "wipe-right", "wipe-diagonal", "mask-wipe", "whip-pan", "zoom-in", "zoom-out", "zoom-through", "rack-focus", "blur-cut", "match-cut", "slide-up", "slide-left")},
			{"camera", enumStr("none", "static", "zoom-in", "zoom-out", "pan-left", "pan-right", "shake")},
			{"bg", str()},
			{"layout", enumStr("auto", "stack", "overlay", "split")},
			{"designW", num()},
			{"designH", num()},
			{"designFit", enumStr("fit", "cover", "letterbox")},
			{"muteSfx", boolN()},
		},
		[]string{"children"},
	)

	addComp("Bgm", "Background music track with volume (0..1) and optional fade durations in seconds.",
		[][2]any{
			{"track", str()},
			{"volume", num()},
			{"fadeIn", num()},
			{"fadeOut", num()},
		},
		[]string{"track"},
	)

	addComp("Voice", "Spoken narration for the scene; auto-sizes scene duration when Scene duration is \"auto\".",
		[][2]any{
			{"text", str()},
			{"voice", str()},
			{"speed", num()},
			{"volume", num()},
			{"pause", num()},
		},
		[]string{"text"},
	)

	addComp("Sfx", "Sound effect triggered at offset seconds from the start of its parent scene.",
		[][2]any{
			{"sound", str()},
			{"at", num()},
			{"volume", num()},
		},
		[]string{"sound"},
	)

	// Typography & Captions
	addComp("KineticText", "Animated headline or display typography with auto-fit and wrapping.",
		[][2]any{
			{"text", str()},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"animation", animSchema()},
			{"color", str()},
			{"delay", num()},
			{"exit", animSchema()},
			{"morphId", str()},
		},
		[]string{"text"},
	)

	addComp("TypewriterText", "Monospace or display text typed out character by character with keystroke SFX.",
		[][2]any{
			{"text", str()},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"cps", num()},
			{"cursor", boolN()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"text"},
	)

	addComp("WordHighlight", "Text with emphasized accent pill/highlight on one or more target words.",
		[][2]any{
			{"text", str()},
			{"highlight", anyOf(str(), arrOf(str()))},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"text", "highlight"},
	)

	addComp("Captions", "Timed verbatim subtitle overlay synced to scene voiceover, an .srt file, or Whisper transcription.",
		[][2]any{
			{"style", enumStr("clean", "pill", "karaoke", "minimal")},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"maxWords", num()},
			{"color", str()},
			{"srt", str()},
			{"src", str()},
			{"transcribe", boolN()},
		},
		nil,
	)

	addComp("LowerThird", "Speaker or topic bar anchored cleanly near the lower safe margin.",
		[][2]any{
			{"title", str()},
			{"subtitle", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"accent", str()},
			{"delay", num()},
		},
		[]string{"title"},
	)

	addComp("BulletList", "Staggered list of short points with checkmarks or accent markers.",
		[][2]any{
			{"items", arrOf(str())},
			{"anchor", anchorSchema()},
			{"title", str()},
			{"stagger", num()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"items"},
	)

	// Data & Metrics
	addComp("BigStat", "Hero numeric callout paired with a concise descriptive label.",
		[][2]any{
			{"value", str()},
			{"label", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"value"},
	)

	addComp("Counter", "Animated counting number from start to target value.",
		[][2]any{
			{"from", num()},
			{"to", num()},
			{"label", str()},
			{"prefix", str()},
			{"suffix", str()},
			{"anchor", anchorSchema()},
			{"duration", num()},
			{"delay", num()},
		},
		[]string{"from", "to"},
	)

	addComp("Badge", "Compact status pill or tag.",
		[][2]any{
			{"text", str()},
			{"variant", enumStr("solid", "outline", "accent")},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"text"},
	)

	addComp("BarChart", "Animated vertical bar chart with labels and values.",
		[][2]any{
			{"labels", arrOf(str())},
			{"values", arrOf(num())},
			{"title", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"labels", "values"},
	)

	addComp("LineChart", "Animated trend line chart drawn progressively over time.",
		[][2]any{
			{"labels", arrOf(str())},
			{"values", arrOf(num())},
			{"title", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"labels", "values"},
	)

	// Frames & UI Mockups
	addComp("CodeBlock", "Syntax-styled monospace code panel with optional highlighted lines.",
		[][2]any{
			{"code", str()},
			{"lang", str()},
			{"title", str()},
			{"highlightLines", anyOf(arrOf(num()), str())},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
			{"morphId", str()},
		},
		[]string{"code"},
	)

	addComp("TerminalWindow", "macOS-style terminal window animating command typing and output lines.",
		[][2]any{
			{"commands", arrOf(str())},
			{"title", str()},
			{"prompt", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"commands"},
	)

	addComp("BrowserFrame", "Clean browser chrome framing child UI components.",
		[][2]any{
			{"url", str()},
			{"title", str()},
			{"children", arrOf(&openui.SchemaNode{AnyOf: visualRefs})},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"url"},
	)

	addComp("PhoneMockup", "Mobile device bezel framing vertical child components.",
		[][2]any{
			{"children", arrOf(&openui.SchemaNode{AnyOf: visualRefs})},
			{"title", str()},
			{"notch", boolN()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"children"},
	)

	addComp("Card", "Rounded container card with optional header and stacked child components.",
		[][2]any{
			{"children", arrOf(&openui.SchemaNode{AnyOf: visualRefs})},
			{"title", str()},
			{"subtitle", str()},
			{"anchor", anchorSchema()},
			{"layout", enumStr("column", "row")},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"children"},
	)

	addComp("ChatBubble", "Styled chat message bubble aligned left or right.",
		[][2]any{
			{"text", str()},
			{"sender", str()},
			{"align", enumStr("left", "right")},
			{"avatar", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"text"},
	)

	addComp("Keycap", "Keyboard shortcut keycaps with press animation.",
		[][2]any{
			{"keys", anyOf(str(), arrOf(str()))},
			{"label", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"keys"},
	)

	addComp("Cursor", "Animated pointer moving across waypoints/anchors with optional click ripples and SFX.",
		[][2]any{
			{"path", arrOf(anyOf(str(), arrOf(num())))},
			{"clickAt", anyOf(num(), arrOf(num()))},
			{"style", enumStr("arrow", "hand", "dot")},
			{"label", str()},
			{"delay", num()},
		},
		[]string{"path"},
	)

	// Media & Motifs
	addComp("Icon", "Iconify SVG icon rendered cleanly at the requested size and color.",
		[][2]any{
			{"name", str()},
			{"size", num()},
			{"color", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"name"},
	)

	addComp("Emoji", "Twemoji SVG emoji rendered sharply at any resolution.",
		[][2]any{
			{"char", str()},
			{"size", num()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"char"},
	)

	addComp("Image", "Local or cached image asset with cover/contain/blur-fill fit, smart focal crop, Ken Burns pan/zoom, and optional caption.",
		[][2]any{
			{"src", str()},
			{"fit", enumStr("contain", "cover", "blur-fill")},
			{"caption", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
			{"zoomStart", num()},
			{"zoomEnd", num()},
			{"panX", num()},
			{"panY", num()},
			{"radius", num()},
			{"focalX", num()},
			{"focalY", num()},
			{"layer", enumStr("auto", "bg", "foreground")},
			{"scrim", enumStr("auto", "none", "dark", "top", "bottom", "full")},
		},
		[]string{"src"},
	)

	addComp("VideoClip", "Streams a real video file (.mp4/.mov/.webm) with trim, speed ramp, smart focal crop, blur-fill, and synchronized audio mixing.",
		[][2]any{
			{"src", str()},
			{"trimStart", num()},
			{"trimEnd", num()},
			{"speed", num()},
			{"volume", num()},
			{"fit", enumStr("cover", "contain", "blur-fill")},
			{"radius", num()},
			{"anchor", anchorSchema()},
			{"opacity", num()},
			{"startSec", num()},
			{"focalX", num()},
			{"focalY", num()},
			{"layer", enumStr("auto", "bg", "foreground")},
			{"scrim", enumStr("auto", "none", "dark", "top", "bottom", "full")},
		},
		[]string{"src"},
	)

	addComp("UnderlineDraw", "Animated hand-drawn or crisp accent underline stroke.",
		[][2]any{
			{"target", str()},
			{"color", str()},
			{"thickness", num()},
			{"style", enumStr("solid", "hand", "double")},
			{"anchor", anchorSchema()},
			{"delay", num()},
		},
		[]string{"target"},
	)

	addComp("GridPulse", "Subtle monochrome architectural grid background with gentle pulse.",
		[][2]any{
			{"color", str()},
			{"opacity", num()},
			{"spacing", num()},
			{"speed", num()},
		},
		nil,
	)

	// Studio Pro Components (v0.0.2)
	addComp("CameraFocus", "Smoothly pans and zooms camera onto target component ID during [startSec, endSec].",
		[][2]any{
			{"targetId", str()},
			{"zoom", num()},
			{"startSec", num()},
			{"endSec", num()},
		},
		[]string{"targetId"},
	)

	addComp("MaskText", "Clipped box slide-up or slide-down reveal for crisp display typography.",
		[][2]any{
			{"text", str()},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"color", str()},
			{"delay", num()},
			{"direction", enumStr("up", "down")},
		},
		[]string{"text"},
	)

	addComp("CipherText", "Deterministic character-scramble decrypt reveal for code or headlines.",
		[][2]any{
			{"text", str()},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"color", str()},
			{"delay", num()},
			{"duration", num()},
		},
		[]string{"text"},
	)

	addComp("MarkerHighlight", "Animated highlighter sweep painted behind target words.",
		[][2]any{
			{"text", str()},
			{"highlight", anyOf(str(), arrOf(str()))},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"text", "highlight"},
	)

	addComp("WordMorph", "Animated strikethrough on old word followed by spring reveal of new word.",
		[][2]any{
			{"before", str()},
			{"after", str()},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"swapAt", num()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"before", "after"},
	)

	addComp("PathDraw", "Animates any SVG path string d from trim 0.0 to 1.0.",
		[][2]any{
			{"d", str()},
			{"color", str()},
			{"strokeWidth", num()},
			{"anchor", anchorSchema()},
			{"delay", num()},
			{"duration", num()},
			{"fill", str()},
		},
		[]string{"d"},
	)

	addComp("Annotate", "Hand-drawn circle, arrow, underline, or bracket callout over targetId or anchor.",
		[][2]any{
			{"kind", enumStr("circle", "arrow", "underline", "bracket")},
			{"targetId", str()},
			{"color", str()},
			{"anchor", anchorSchema()},
			{"delay", num()},
			{"label", str()},
		},
		[]string{"kind"},
	)

	addComp("NodeGraph", "Animated node-and-edge flow diagram with glowing moving data packets along edges.",
		[][2]any{
			{"nodes", arrOf(str())},
			{"edges", arrOf(str())},
			{"title", str()},
			{"anchor", anchorSchema()},
			{"delay", num()},
			{"packetSpeed", num()},
		},
		[]string{"nodes", "edges"},
	)

	addComp("Odometer", "Physically rolling slot-digit counter with optional prefix, suffix, and label.",
		[][2]any{
			{"target", num()},
			{"prefix", str()},
			{"suffix", str()},
			{"label", str()},
			{"anchor", anchorSchema()},
			{"decimals", num()},
			{"delay", num()},
		},
		[]string{"target"},
	)

	addComp("AreaChart", "Gradient-filled spline chart with animated stroke and moving glowing tracker dot.",
		[][2]any{
			{"labels", arrOf(str())},
			{"values", arrOf(num())},
			{"title", str()},
			{"anchor", anchorSchema()},
			{"color", str()},
			{"delay", num()},
		},
		[]string{"labels", "values"},
	)

	addComp("DonutChart", "Animated radial arc donut chart with legend and center metric readout.",
		[][2]any{
			{"labels", arrOf(str())},
			{"values", arrOf(num())},
			{"title", str()},
			{"centerLabel", str()},
			{"anchor", anchorSchema()},
			{"delay", num()},
		},
		[]string{"labels", "values"},
	)

	addComp("SplitBar", "Animated side-by-side comparison bar duel (e.g. latency or token count).",
		[][2]any{
			{"leftLabel", str()},
			{"leftValue", num()},
			{"rightLabel", str()},
			{"rightValue", num()},
			{"title", str()},
			{"unit", str()},
			{"anchor", anchorSchema()},
			{"delay", num()},
		},
		[]string{"leftLabel", "leftValue", "rightLabel", "rightValue"},
	)

	addComp("BentoGrid", "Staggered multi-card bento grid with sequential active-card spotlight.",
		[][2]any{
			{"cards", arrOf(&openui.SchemaNode{AnyOf: visualRefs})},
			{"columns", num()},
			{"gap", num()},
			{"delay", num()},
			{"spotlight", boolN()},
		},
		[]string{"cards"},
	)

	addComp("CodeDiff", "Animated unified or split code diff showing red removals and green additions.",
		[][2]any{
			{"before", str()},
			{"after", str()},
			{"title", str()},
			{"lang", str()},
			{"anchor", anchorSchema()},
			{"delay", num()},
		},
		[]string{"before", "after"},
	)

	addComp("CompareSlider", "Animated vertical before/after divider scrubbing smoothly between two views.",
		[][2]any{
			{"left", anyOf(&openui.SchemaNode{AnyOf: visualRefs}, str())},
			{"right", anyOf(&openui.SchemaNode{AnyOf: visualRefs}, str())},
			{"labelLeft", str()},
			{"labelRight", str()},
			{"anchor", anchorSchema()},
			{"delay", num()},
			{"startSplit", num()},
			{"endSplit", num()},
		},
		[]string{"left", "right"},
	)

	addComp("ZoomLens", "Circular magnifying lens gliding over target image or component with zoomed detail.",
		[][2]any{
			{"target", anyOf(&openui.SchemaNode{AnyOf: visualRefs}, str())},
			{"zoom", num()},
			{"x", num()},
			{"y", num()},
			{"endX", num()},
			{"endY", num()},
			{"radius", num()},
			{"anchor", anchorSchema()},
			{"delay", num()},
		},
		[]string{"target"},
	)

	addComp("DeviceFrame", "Frames any Image, VideoClip, or UI child inside sleek device bezels (iphone17, pixel10, nothing-phone-3, macbook-pro-14, browser, terminal).",
		[][2]any{
			{"device", enumStr("iphone17", "pixel10", "nothing-phone-3", "macbook-pro-14", "browser", "terminal")},
			{"children", anyOf(arrOf(&openui.SchemaNode{AnyOf: visualRefs}), &openui.SchemaNode{AnyOf: visualRefs})},
			{"title", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
		},
		[]string{"device", "children"},
	)

	addComp("MotionCard", "Studio motion card supporting 6 curated archetypes: title, quote, stat, profile, product, and social post.",
		[][2]any{
			{"variant", enumStr("title", "quote", "stat", "profile", "product", "social", "social-post")},
			{"title", str()},
			{"subtitle", str()},
			{"body", str()},
			{"meta", str()},
			{"avatar", str()},
			{"media", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
			{"accent", str()},
		},
		[]string{"variant", "title"},
	)

	// EGAKU-Style Graphic Primitives & Compositor (v0.1.0)
	blendSchema := func() *openui.SchemaNode {
		return enumStr("normal", "screen", "multiply", "add", "overlay")
	}
	kfAnimSchema := func() *openui.SchemaNode {
		obj := &openui.SchemaNode{Type: "object"}
		return anyOf(str(), obj, arrOf(obj))
	}
	gradRefSchema := func() *openui.SchemaNode {
		return anyOf(str(), &openui.SchemaNode{Ref: "#/$defs/DefGrad"})
	}

	addComp("DefGrad", "Defines a linear or radial multi-stop gradient fill.",
		[][2]any{
			{"type", enumStr("linear", "radial")},
			{"colors", arrOf(str())},
			{"angle", num()},
			{"cx", num()},
			{"cy", num()},
			{"r", num()},
		},
		[]string{"type", "colors"},
	)

	addComp("MeshBg", "Smooth multi-point radial blurred color mesh background with slow organic drift.",
		[][2]any{
			{"colors", arrOf(str())},
			{"flowSpeed", num()},
			{"base", str()},
			{"opacity", num()},
		},
		[]string{"colors"},
	)

	addComp("PatternRect", "Repeating vector pattern fill (dots, hairline_grid, stripes) inside a rectangle or full scene.",
		[][2]any{
			{"pattern", enumStr("dots", "hairline_grid", "stripes")},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"h", num()},
			{"color", str()},
			{"opacity", num()},
			{"spacing", num()},
			{"strokeWidth", num()},
			{"angle", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"pattern"},
	)

	addComp("GlassRect", "Frosted-glass backdrop blur container with subtle tint and 1px inner highlight border.",
		[][2]any{
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"h", num()},
			{"radius", num()},
			{"blur", num()},
			{"tint", str()},
			{"tintAlpha", num()},
			{"borderAlpha", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"x", "y", "w", "h"},
	)

	addComp("Frame", "Editorial corner-bracket or border frame.",
		[][2]any{
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"h", num()},
			{"style", enumStr("corners", "border", "double")},
			{"color", str()},
			{"strokeWidth", num()},
			{"cornerLen", num()},
			{"radius", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"x", "y", "w", "h"},
	)

	addComp("Pill", "Compact typographic pill badge at design coordinates.",
		[][2]any{
			{"text", str()},
			{"x", num()},
			{"y", num()},
			{"bg", str()},
			{"color", str()},
			{"font", enumStr("condensed", "sans", "mono", "serif", "doto")},
			{"size", num()},
			{"padX", num()},
			{"padY", num()},
			{"radius", num()},
			{"borderColor", str()},
			{"anim", kfAnimSchema()},
		},
		[]string{"text", "x", "y"},
	)

	addComp("Divider", "Crisp solid, double, or dashed vector rule between two points.",
		[][2]any{
			{"x1", num()},
			{"y1", num()},
			{"x2", num()},
			{"y2", num()},
			{"style", enumStr("solid", "double", "dashed")},
			{"color", str()},
			{"strokeWidth", num()},
			{"gap", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"x1", "y1", "x2", "y2"},
	)

	addComp("Barcode", "Editorial graphic barcode motif with optional label.",
		[][2]any{
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"h", num()},
			{"code", str()},
			{"color", str()},
			{"showText", boolN()},
			{"anim", kfAnimSchema()},
		},
		[]string{"x", "y", "w", "h"},
	)

	addComp("Group", "Hierarchical transform container (x, y, rot, scale, op, blend, stagger, anim) for child primitives.",
		[][2]any{
			{"children", arrOf(&openui.SchemaNode{AnyOf: visualRefs})},
			{"x", num()},
			{"y", num()},
			{"rot", num()},
			{"scale", num()},
			{"op", num()},
			{"blend", blendSchema()},
			{"stagger", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"children"},
	)

	addComp("Rect", "Drawable rectangle with optional gradient, stroke, radius, rotation, blend, and keyframe anim.",
		[][2]any{
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"h", num()},
			{"fill", str()},
			{"stroke", str()},
			{"strokeWidth", num()},
			{"radius", num()},
			{"grad", gradRefSchema()},
			{"op", num()},
			{"rot", num()},
			{"blend", blendSchema()},
			{"anim", kfAnimSchema()},
		},
		[]string{"x", "y", "w", "h"},
	)

	addComp("Circle", "Drawable circle with optional gradient, stroke, blend, and keyframe anim.",
		[][2]any{
			{"cx", num()},
			{"cy", num()},
			{"r", num()},
			{"fill", str()},
			{"stroke", str()},
			{"strokeWidth", num()},
			{"grad", gradRefSchema()},
			{"op", num()},
			{"blend", blendSchema()},
			{"anim", kfAnimSchema()},
		},
		[]string{"cx", "cy", "r"},
	)

	addComp("Ellipse", "Drawable ellipse with optional gradient, stroke, rotation, blend, and keyframe anim.",
		[][2]any{
			{"cx", num()},
			{"cy", num()},
			{"rx", num()},
			{"ry", num()},
			{"fill", str()},
			{"stroke", str()},
			{"strokeWidth", num()},
			{"grad", gradRefSchema()},
			{"op", num()},
			{"rot", num()},
			{"blend", blendSchema()},
			{"anim", kfAnimSchema()},
		},
		[]string{"cx", "cy", "rx", "ry"},
	)

	addComp("Star", "Drawable starburst or N-point star with optional continuous spin.",
		[][2]any{
			{"cx", num()},
			{"cy", num()},
			{"rOuter", num()},
			{"rInner", num()},
			{"points", num()},
			{"fill", str()},
			{"stroke", str()},
			{"strokeWidth", num()},
			{"rot", num()},
			{"spin", num()},
			{"op", num()},
			{"blend", blendSchema()},
			{"anim", kfAnimSchema()},
		},
		[]string{"cx", "cy", "rOuter"},
	)

	addComp("Polygon", "Drawable regular N-sided polygon with optional continuous spin.",
		[][2]any{
			{"cx", num()},
			{"cy", num()},
			{"r", num()},
			{"sides", num()},
			{"fill", str()},
			{"stroke", str()},
			{"strokeWidth", num()},
			{"rot", num()},
			{"spin", num()},
			{"op", num()},
			{"blend", blendSchema()},
			{"anim", kfAnimSchema()},
		},
		[]string{"cx", "cy", "r"},
	)

	addComp("Line", "Drawable vector line between (x1,y1) and (x2,y2).",
		[][2]any{
			{"x1", num()},
			{"y1", num()},
			{"x2", num()},
			{"y2", num()},
			{"color", str()},
			{"strokeWidth", num()},
			{"cap", enumStr("round", "butt", "square")},
			{"op", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"x1", "y1", "x2", "y2"},
	)

	addComp("Path", "Drawable SVG path with animated trim (0->1), fill, stroke, and keyframe anim.",
		[][2]any{
			{"d", str()},
			{"x", num()},
			{"y", num()},
			{"scale", num()},
			{"fill", str()},
			{"stroke", str()},
			{"strokeWidth", num()},
			{"trim", num()},
			{"op", num()},
			{"blend", blendSchema()},
			{"anim", kfAnimSchema()},
		},
		[]string{"d"},
	)

	addComp("Text", "Precision typographic primitive with font style (condensed|sans|mono|serif|doto), tracking, weight, align, and rotation.",
		[][2]any{
			{"text", str()},
			{"x", num()},
			{"y", num()},
			{"font", enumStr("condensed", "sans", "mono", "serif", "doto")},
			{"size", num()},
			{"weight", enumStr("400", "600", "700")},
			{"color", str()},
			{"tracking", num()},
			{"lineHeight", num()},
			{"align", enumStr("left", "center", "right")},
			{"rot", num()},
			{"maxW", num()},
			{"op", num()},
			{"anim", kfAnimSchema()},
		},
		[]string{"text", "x", "y"},
	)

	// Phase 2: Kinetic Typography, Light+Dark UI Controls & WorldCamera
	addComp("TextAnimator", "Staggered kinetic text animator (glyph|word|line, 40-100ms stagger, auto edge-to-edge display fit, constant line-count wrap).",
		[][2]any{
			{"text", str()},
			{"mode", enumStr("glyph", "word", "line")},
			{"stagger", num()},
			{"anchor", anchorSchema()},
			{"size", anyOf(sizeSchema(), num(), enumStr("auto"))},
			{"anim", enumStr("rise", "pop", "slide-left", "slide-right", "mask-up", "fade", "drop", "flip")},
			{"color", str()},
			{"x", num()},
			{"y", num()},
			{"rot", num()},
			{"scale", num()},
			{"op", num()},
			{"delay", num()},
			{"dur", num()},
			{"maxW", num()},
			{"tracking", num()},
			{"font", enumStr("sans", "condensed", "mono", "serif", "doto")},
			{"weight", enumStr("400", "600", "700")},
			{"align", enumStr("left", "center", "right")},
		},
		[]string{"text"},
	)

	addComp("Marquee", "Seamless infinite horizontal ticker ribbon for slogans, stats, and logos.",
		[][2]any{
			{"items", anyOf(arrOf(str()), str())},
			{"speed", num()},
			{"direction", enumStr("left", "right")},
			{"anchor", anchorSchema()},
			{"color", str()},
			{"bg", str()},
			{"size", num()},
			{"gap", num()},
			{"separator", str()},
			{"rot", num()},
			{"font", enumStr("sans", "condensed", "mono", "serif", "doto")},
			{"y", num()},
			{"op", num()},
		},
		[]string{"items"},
	)

	addComp("Slider", "Interactive/animated UI slider that can bind its live value to a $variable.",
		[][2]any{
			{"label", str()},
			{"value", num()},
			{"min", num()},
			{"max", num()},
			{"unit", str()},
			{"bind", str()},
			{"anchor", anchorSchema()},
			{"accent", str()},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"delay", num()},
		},
		[]string{"label", "value"},
	)

	addComp("Toggle", "Crisp Light/Dark switch toggle that can bind its boolean state to a $variable.",
		[][2]any{
			{"label", str()},
			{"checked", boolN()},
			{"bind", str()},
			{"anchor", anchorSchema()},
			{"accent", str()},
			{"subtitle", str()},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"delay", num()},
		},
		[]string{"label", "checked"},
	)

	addComp("Checkbox", "Crisp Light/Dark checkbox row that can bind its boolean state to a $variable.",
		[][2]any{
			{"label", str()},
			{"checked", boolN()},
			{"bind", str()},
			{"anchor", anchorSchema()},
			{"accent", str()},
			{"subtitle", str()},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"delay", num()},
		},
		[]string{"label", "checked"},
	)

	addComp("ChipGroup", "Selectable pill filter group for tags, modes, and controls.",
		[][2]any{
			{"chips", arrOf(str())},
			{"active", anyOf(str(), num(), arrOf(str()))},
			{"anchor", anchorSchema()},
			{"accent", str()},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"delay", num()},
			{"anim", animSchema()},
		},
		[]string{"chips"},
	)

	addComp("Popover", "Floating callout card with directional arrow pointing toward a target component or anchor.",
		[][2]any{
			{"title", str()},
			{"body", str()},
			{"target", str()},
			{"placement", enumStr("top", "bottom", "left", "right", "auto")},
			{"badge", str()},
			{"anchor", anchorSchema()},
			{"accent", str()},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"delay", num()},
			{"anim", animSchema()},
		},
		[]string{"title", "body"},
	)

	stackCardItem := &openui.SchemaNode{
		AnyOf: []*openui.SchemaNode{
			str(),
			{
				Type: "object",
				Properties: openui.NewOrderedMap[*openui.SchemaNode](),
			},
		},
	}
	stackCardItem.AnyOf[1].Properties.Set("title", str())
	stackCardItem.AnyOf[1].Properties.Set("subtitle", str())
	stackCardItem.AnyOf[1].Properties.Set("tag", str())
	stackCardItem.AnyOf[1].Properties.Set("value", str())
	stackCardItem.AnyOf[1].Properties.Set("accent", str())

	addComp("CardStack", "Layered 3-card fan/deck highlighting activeIndex smoothly across time.",
		[][2]any{
			{"cards", arrOf(stackCardItem)},
			{"activeIndex", num()},
			{"anchor", anchorSchema()},
			{"x", num()},
			{"y", num()},
			{"w", num()},
			{"h", num()},
			{"delay", num()},
		},
		[]string{"cards"},
	)

	addComp("Connector", "Curved animated cubic-bezier connector arrow linking two component IDs.",
		[][2]any{
			{"from", str()},
			{"to", str()},
			{"label", str()},
			{"color", str()},
			{"curve", num()},
			{"dashed", boolN()},
			{"arrow", boolN()},
			{"delay", num()},
			{"dur", num()},
			{"strokeW", num()},
		},
		[]string{"from", "to"},
	)

	camKFProps := openui.NewOrderedMap[*openui.SchemaNode]()
	camKFProps.Set("at", num())
	camKFProps.Set("x", num())
	camKFProps.Set("y", num())
	camKFProps.Set("zoom", num())
	camKFProps.Set("ease", enumStr("linear", "snappy", "smooth", "cinematic", "easeOutExpo", "easeInOutQuart"))
	addComp("WorldCamera", "Continuous virtual canvas camera panning/zooming smoothly across beats without cuts.",
		[][2]any{
			{"children", arrOf(&openui.SchemaNode{AnyOf: sceneChildRefs})},
			{"keyframes", arrOf(&openui.SchemaNode{Type: "object", Properties: camKFProps})},
			{"worldW", num()},
			{"worldH", num()},
			{"bg", str()},
			{"grid", boolN()},
			{"gridColor", str()},
			{"gridSpacing", num()},
		},
		[]string{"children", "keyframes"},
	)

	funcSchemas := openui.NewOrderedMap[*openui.FunctionSchema]()
	funcEntries := openui.NewOrderedMap[openui.FunctionEntry]()
	addFunc := func(name, sig, desc string, params [][2]any, required []string, ret *openui.SchemaNode) {
		pMap := openui.NewOrderedMap[*openui.SchemaNode]()
		for _, p := range params {
			pMap.Set(p[0].(string), p[1].(*openui.SchemaNode))
		}
		funcSchemas.Set(name, &openui.FunctionSchema{
			Description: desc,
			Params: &openui.SchemaNode{
				Type:       "object",
				Properties: pMap,
				Required:   required,
			},
			Returns: ret,
		})
		funcEntries.Set(name, openui.FunctionEntry{
			Signature:   sig,
			Description: desc,
		})
	}
	addFunc("t", "@t()", "Current scene-local playback time in seconds.", nil, nil, num())
	addFunc("dur", "@dur()", "Current scene duration in seconds.", nil, nil, num())
	addFunc("progress", "@progress(t, delay?, dur?)", "Normalized 0..1 progress between delay and delay+dur.",
		[][2]any{{"t", num()}, {"delay", num()}, {"dur", num()}}, []string{"t"}, num())
	addFunc("lerp", "@lerp(a, b, p)", "Linearly interpolate from a to b using p in [0,1].",
		[][2]any{{"a", num()}, {"b", num()}, {"p", num()}}, []string{"a", "b", "p"}, num())
	addFunc("ease", "@ease(preset, p)", "Apply easing preset (snappy|smooth|cinematic|easeOutExpo|bouncy|overshoot) to p.",
		[][2]any{{"preset", str()}, {"p", num()}}, []string{"preset", "p"}, num())
	addFunc("spring", "@spring(p, stiffness?, damping?)", "Critically/under-damped spring curve at progress p.",
		[][2]any{{"p", num()}, {"stiffness", num()}, {"damping", num()}}, []string{"p"}, num())
	addFunc("clamp", "@clamp(v, lo?, hi?)", "Clamp number v into [lo, hi] (default [0,1]).",
		[][2]any{{"v", num()}, {"lo", num()}, {"hi", num()}}, []string{"v"}, num())
	addFunc("fmt", "@fmt(pattern, val)", "Format val using printf verb pattern (e.g. \"%.0f\", \"%d%%\").",
		[][2]any{{"pattern", str()}, {"val", anyOf(num(), str(), boolN())}}, []string{"pattern", "val"}, str())

	spec := &openui.LibrarySpec{
		ID:      "kintax",
		Version: "0.2.0",
		Root:    "Video",
		Schema: &openui.RootSchema{
			Properties: propsMap,
			Defs:       defsMap,
			Functions:  funcSchemas,
		},
		Components: compsMap,
		Functions:  funcEntries,
		ComponentGroups: []openui.ComponentGroup{
			{
				Name:       "Timeline & Audio",
				Components: []string{"Video", "Scene", "Bgm", "Voice", "Sfx"},
			},
			{
				Name:       "Typography & Captions",
				Components: []string{"KineticText", "TypewriterText", "WordHighlight", "Captions", "LowerThird", "BulletList"},
			},
			{
				Name:       "Data & Metrics",
				Components: []string{"BigStat", "Counter", "Badge", "BarChart", "LineChart"},
			},
			{
				Name:       "Frames & UI Mockups",
				Components: []string{"CodeBlock", "TerminalWindow", "BrowserFrame", "PhoneMockup", "Card", "ChatBubble", "Keycap", "Cursor"},
			},
			{
				Name:       "Media & Motifs",
				Components: []string{"Icon", "Emoji", "Image", "VideoClip", "UnderlineDraw", "GridPulse", "PathDraw", "Annotate"},
			},
			{
				Name:       "Studio Pro & Motion",
				Components: []string{"CameraFocus", "MaskText", "CipherText", "MarkerHighlight", "WordMorph", "NodeGraph", "Odometer", "AreaChart", "DonutChart", "SplitBar", "BentoGrid", "CodeDiff", "CompareSlider", "ZoomLens", "DeviceFrame", "MotionCard"},
			},
			{
				Name:       "Reactive UI & Kinetic Motion",
				Components: Phase2ComponentNames,
			},
			{
				Name:       "Graphic Primitives & Compositor",
				Components: GraphicPrimitiveNames,
			},
		},
	}

	// Derive signatures automatically from schema so schema and components never disagree.
	for _, entry := range defsMap.Entries {
		compsMap.Set(entry.Key, openui.ComponentEntry{
			Signature:   openui.DeriveSignature(entry.Key, spec),
			Description: entry.Value.Description,
		})
	}

	return spec
}

// Phase2ComponentNames lists Phase 2 kinetic typography, light+dark UI controls, and WorldCamera components.
var Phase2ComponentNames = []string{
	"TextAnimator",
	"Marquee",
	"Slider",
	"Toggle",
	"Checkbox",
	"ChipGroup",
	"Popover",
	"CardStack",
	"Connector",
	"WorldCamera",
}

var (
	baseCompileOnce sync.Once
	baseCompiledLib *openui.CompiledLibrary
)

func getBaseCompiledLibrary() *openui.CompiledLibrary {
	baseCompileOnce.Do(func() {
		baseCompiledLib = BuildSpec().Compile()
	})
	return baseCompiledLib
}

func cloneCompiledWithTime(tSec, durSec float64) *openui.CompiledLibrary {
	base := getBaseCompiledLibrary()
	clone := *base
	clone.CustomImpls = make(map[string]openui.CustomFuncImpl, len(base.CustomImpls)+8)
	for k, v := range base.CustomImpls {
		clone.CustomImpls[k] = v
	}
	RegisterTimelineFunctions(&clone, tSec, durSec)
	return &clone
}

// Compile returns the compiled KINTAX library ready for parsing/validation.
func Compile() *openui.CompiledLibrary {
	return cloneCompiledWithTime(0, 4.0)
}

// CompileWithTime compiles the KINTAX library with @t/@dur/@lerp/@ease/@spring bound to tSec/durSec.
func CompileWithTime(tSec, durSec float64) *openui.CompiledLibrary {
	return cloneCompiledWithTime(tSec, durSec)
}

// DefaultPromptOptions returns the standard prompt options for kintax prompt / LLM generation.
func DefaultPromptOptions() openui.PromptOptions {
	return openui.PromptOptions{
		BuiltinFunctions: true,
		InlineMode:       false,
		Preamble:         "You are writing KINTAX v0.2.0 OpenUI Lang 1.0 programs to generate deterministic reactive UI, Jitter/Swiss/Bauhaus motion-graphics, and hybrid videos.",
		Examples: []string{
			`root = Video([intro, proof], music, "16:9", 30)
music = Bgm("tech-pulse", 0.2)
intro = Scene([bg, title, voice, hit], "auto", "whip-pan")
bg = GridPulse("#ffffff", 0.08)
title = TextAnimator("Ship videos in 10 lines.", "word", 0.07, "center", "auto", "rise")
voice = Voice("Ship videos in ten lines.")
hit = Sfx("whoosh-fast", 0.0)
proof = Scene([stat], 4, "zoom-through")
stat = BigStat("60s", "from one file", "center")`,
			`root = Video([s1], null, "16:9", 30, "#D9532F", "#FAFAFA", "nothing-light")
$scaleVal = 24
s1 = Scene([cam], 4.5, "cut")
cam = WorldCamera([g1, g2, conn], [{at: 0, x: 420, y: 360, zoom: 1.05}, {at: 2.2, x: 980, y: 360, zoom: 1.12, ease: "cinematic"}], 1600, 900, "#FAFAFA", true)
g1 = Group([sld], 180, 200)
sld = Slider("Scale", @lerp(24, 96, @ease("snappy", @progress(@t(), 0.3, 2.5))), 10, 100, "x", "scaleVal", null, "#D9532F", 0, 0, 380)
g2 = Group([odo], 820, 200)
odo = Odometer(@fmt("%.0fx", $scaleVal), "Throughput", "center", "#D9532F")
conn = Connector("g1", "g2", "live $scaleVal", "#D9532F", 0.2, false, true, 0.4, 0.8)`,
		},
		AdditionalRules: []string{
			"Use OpenUI 1.0 $variables with bind=\"varName\" on Slider/Toggle/Checkbox and @t()/@dur()/@progress()/@lerp()/@ease()/@spring()/@clamp()/@fmt() to drive live reactive Odometer, BigStat, BarChart, LineChart, and Text values across frames.",
			"Use WorldCamera([children], keyframes, worldW, worldH) with Group(children, x, y) + Connector(from, to) to pan/zoom across beats on one virtual canvas without slide cuts.",
			"Use TextAnimator(text, mode, stagger, anchor, size, anim) with mode=\"word\"|\"glyph\"|\"line\" and stagger=0.04..0.10; keep size=\"auto\" for edge-to-edge display typography.",
			"Transitions whip-pan, zoom-through, mask-wipe, and match-cut trigger cached CC0 SFX automatically unless muteSfx=true is set on Video or Scene.",
		},
	}
}
