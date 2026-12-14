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

// BuildSpec constructs KINTAX's official OpenUI 1.0 LibrarySpec.
func BuildSpec() *openui.LibrarySpec {
	propsMap := openui.NewOrderedMap[*openui.SchemaNode]()
	defsMap := openui.NewOrderedMap[*openui.SchemaNode]()
	compsMap := openui.NewOrderedMap[openui.ComponentEntry]()

	visualRefs := make([]*openui.SchemaNode, 0, len(VisualComponentNames))
	for _, n := range VisualComponentNames {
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
		return enumStr("none", "fade-in", "spring-pop", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in", "type")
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
			{"theme", enumStr("dark", "light")},
		},
		[]string{"scenes"},
	)

	addComp("Scene", "A timed scene containing visual elements, optional voiceover, and sound effects.",
		[][2]any{
			{"children", arrOf(&openui.SchemaNode{AnyOf: sceneChildRefs})},
			{"duration", anyOf(num(), str())},
			{"transition", enumStr("cut", "fade", "wipe-left", "wipe-right", "zoom-in", "zoom-out", "slide-up", "slide-left")},
			{"camera", enumStr("none", "zoom-in", "zoom-out", "pan-left", "pan-right", "shake")},
			{"bg", str()},
			{"layout", enumStr("auto", "stack", "overlay", "split")},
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

	addComp("Captions", "Timed verbatim subtitle overlay synced to scene voiceover.",
		[][2]any{
			{"style", enumStr("clean", "pill", "karaoke", "minimal")},
			{"anchor", anchorSchema()},
			{"size", sizeSchema()},
			{"maxWords", num()},
			{"color", str()},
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

	addComp("Image", "Local or cached image asset with cover/contain fit and optional caption.",
		[][2]any{
			{"src", str()},
			{"fit", enumStr("contain", "cover")},
			{"caption", str()},
			{"anchor", anchorSchema()},
			{"animation", animSchema()},
			{"delay", num()},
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

	spec := &openui.LibrarySpec{
		ID:      "kintax",
		Version: "0.0.2",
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
				Components: []string{"Icon", "Emoji", "Image", "UnderlineDraw", "GridPulse"},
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
		Preamble:         "You are writing KINTAX OpenUI Lang 1.0 programs to generate deterministic motion-graphics videos.",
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
		},
		AdditionalRules: []string{
			"Do not invent raw pixel coordinates; use anchors (center, top, bottom, left, right, top-left, etc.).",
			"Keep text concise so titles and stats breathe inside safe margins across 16:9, 9:16, and 1:1.",
			"Use monochrome black/white with at most one accent color unless the user requests specific colors.",
		},
	}
}
