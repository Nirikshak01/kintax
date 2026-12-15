package library

import (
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
		},
		[]string{"scenes"},
	)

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

	spec := &openui.LibrarySpec{
		ID:      "kintax",
		Version: "0.0.3",
		Root:    "Video",
		Schema: &openui.RootSchema{
			Properties: propsMap,
			Defs:       defsMap,
		},
		Components: compsMap,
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

// Compile returns the compiled KINTAX library ready for parsing/validation.
func Compile() *openui.CompiledLibrary {
	return BuildSpec().Compile()
}

// DefaultPromptOptions returns the standard prompt options for kintax prompt / LLM generation.
func DefaultPromptOptions() openui.PromptOptions {
	return openui.PromptOptions{
		BuiltinFunctions: true,
		InlineMode:       false,
		Preamble:         "You are writing KINTAX v0.0.3 OpenUI Lang 1.0 programs to generate deterministic Jitter/Swiss/Bauhaus motion-graphics and hybrid videos.",
		Examples: []string{
			`root = Video([intro, proof], music, "16:9", 30)
music = Bgm("tech-pulse", 0.2)
intro = Scene([bg, title, voice, hit], "auto", "fade")
bg = GridPulse("#ffffff", 0.08)
title = KineticText("Ship videos in 10 lines.", "center", "xl", "spring-pop")
voice = Voice("Ship videos in ten lines.")
hit = Sfx("whoosh-fast", 0.0)
proof = Scene([stat], 4, "slide-up")
stat = BigStat("60s", "from one file", "center")`,
			`root = Video([s1, s2], music, "16:9", 30, "#ff2d6e", "#070912", "linear-dark", true)
music = Bgm("tech-pulse", 0.22, 0.3, 0.8)
s1 = Scene([mesh, grid, glass, tag, slam, boom], 3.0, "cut", "static", null, "overlay", 1280, 720, "fit")
mesh = MeshBg(["#ff2d6e", "#6366f1", "#06b6d4"], 1.2, "#070912")
grid = PatternRect("hairline_grid", 0, 0, 1280, 720, "#ffffff", 0.07, 48, 1)
glass = GlassRect(180, 150, 920, 420, 24, 18, "#0b0f1c", 0.38, 0.30, "snappy")
tag = Pill("MOTION ENGINE", 640, 225, "#ff2d6e", "#ffffff", "mono", 14)
slam = Text("SHIBUYA PULSE", 640, 355, "condensed", 96, "700", "#ffffff", 0.08, 1.05, "center", 0, 860, 1.0, {prop: "dy", from: 40, to: 0, dur: 0.45, ease: "easeOutExpo"})
boom = Sfx("dsp_sub_boom", 0.0, 0.85)
s2 = Scene([mesh, star, endTxt], 2.8, "zoom-through", "static", null, "overlay", 1280, 720, "fit")
star = Star(640, 220, 40, 16, 8, "#22d3ee", null, 0, 0, 72)
endTxt = Text("PURE GO", 640, 380, "condensed", 88, "700", "#ffffff", 0.08, 1.05, "center", 0, 800, 1.0, "snappy")`,
		},
		AdditionalRules: []string{
			"For Anchor-based scenes (KineticText, BigStat, BentoGrid, DeviceFrame), use anchors (center, top, bottom, left, right) instead of raw pixels.",
			"For EGAKU graphic-primitive scenes (MeshBg, PatternRect, GlassRect, Rect, Circle, Star, Polygon, Path, Text, Group), set designW=1280, designH=720, designFit=\"fit\" on Scene so coordinates auto-scale across 16:9, 9:16, and 1:1.",
			"Keep each scene concise (< 50 lines) with layered MeshBg/PatternRect/GlassRect, condensed/serif/mono typography with tracking, and velocity-matched transitions (zoom-through, rack-focus, wipe-diagonal).",
		},
	}
}
