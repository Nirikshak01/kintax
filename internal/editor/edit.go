package editor

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/openui"
)

// Patch merges patchText into src using OpenUI 1.0 incremental merge rules.
func Patch(src, patchText string) (string, *openui.EvalResult, error) {
	merged, _ := openui.MergeStatements(src, patchText)
	lib := library.Compile()
	res := openui.ParseAndEvaluate(merged, lib, openui.EvalOptions{})
	if res.Root == nil {
		return merged, res, fmt.Errorf("patched program has no valid root")
	}
	return merged + "\n", res, nil
}

// CutOptions configures non-LLM scene trimming, splitting, speed-ramping, removal, and reordering.
type CutOptions struct {
	Remove   []string
	Reorder  []string
	Trim     map[string]float64
	Split    map[string]float64
	Speed    map[string]float64
	ClipTrim map[string][2]float64
}

// Cut applies scene removal, reordering, and duration trimming to src.
func Cut(src string, opts CutOptions) (string, *openui.EvalResult, error) {
	prep := openui.PreprocessText(src, false)
	stmts, _ := openui.ParseStatements(prep)
	if len(stmts) == 0 {
		return "", nil, fmt.Errorf("no valid statements found")
	}

	byName := make(map[string]*openui.Statement)
	for _, st := range stmts {
		byName[st.Name] = st
	}

	rootStmt, ok := byName["root"]
	if !ok {
		return "", nil, fmt.Errorf("missing root statement")
	}
	rootCall, ok := rootStmt.Expr.(*openui.CallExpr)
	if !ok || rootCall.Name != "Video" || len(rootCall.Args) == 0 {
		return "", nil, fmt.Errorf("root must be a Video(...) call")
	}
	scenesArr, ok := rootCall.Args[0].(*openui.ArrayExpr)
	if !ok {
		return "", nil, fmt.Errorf("Video first argument must be an array of scenes")
	}

	var curOrder []string
	for _, el := range scenesArr.Elements {
		if ref, ok := el.(*openui.RefExpr); ok && !ref.IsState {
			curOrder = append(curOrder, ref.Name)
		}
	}

	// Remove scenes
	if len(opts.Remove) > 0 {
		rmSet := make(map[string]bool)
		for _, r := range opts.Remove {
			rmSet[r] = true
		}
		var kept []string
		for _, s := range curOrder {
			if !rmSet[s] {
				kept = append(kept, s)
			}
		}
		curOrder = kept
	}

	// Reorder scenes
	if len(opts.Reorder) > 0 {
		valid := make(map[string]bool)
		for _, s := range curOrder {
			valid[s] = true
		}
		var reordered []string
		for _, s := range opts.Reorder {
			s = strings.TrimSpace(s)
			if s != "" && valid[s] {
				reordered = append(reordered, s)
			}
		}
		if len(reordered) > 0 {
			curOrder = reordered
		}
	}

	var patchLines []string
	// Rebuild Video(...) statement
	newArgs := make([]string, len(rootCall.Args))
	newArgs[0] = "[" + strings.Join(curOrder, ", ") + "]"
	for i := 1; i < len(rootCall.Args); i++ {
		newArgs[i] = formatExpr(rootCall.Args[i])
	}
	patchLines = append(patchLines, fmt.Sprintf("root = Video(%s)", strings.Join(newArgs, ", ")))

	// Trim scene durations
	for sceneName, dur := range opts.Trim {
		st, ok := byName[sceneName]
		if !ok {
			return "", nil, fmt.Errorf("scene %q not found", sceneName)
		}
		scCall, ok := st.Expr.(*openui.CallExpr)
		if !ok || scCall.Name != "Scene" {
			return "", nil, fmt.Errorf("statement %q is not a Scene", sceneName)
		}
		args := make([]string, maxInt(len(scCall.Args), 2))
		for i := 0; i < len(args); i++ {
			if i < len(scCall.Args) {
				args[i] = formatExpr(scCall.Args[i])
			} else {
				args[i] = "null"
			}
		}
		args[1] = strconv.FormatFloat(dur, 'g', -1, 64)
		patchLines = append(patchLines, fmt.Sprintf("%s = Scene(%s)", sceneName, strings.Join(args, ", ")))
	}

	// Speed-ramp scenes (updates numeric Scene duration and any VideoClip children speeds)
	for sceneName, spd := range opts.Speed {
		if spd <= 0 {
			continue
		}
		st, ok := byName[sceneName]
		if !ok {
			return "", nil, fmt.Errorf("scene %q not found", sceneName)
		}
		scCall, ok := st.Expr.(*openui.CallExpr)
		if !ok || scCall.Name != "Scene" || len(scCall.Args) == 0 {
			return "", nil, fmt.Errorf("statement %q is not a Scene", sceneName)
		}
		args := make([]string, maxInt(len(scCall.Args), 2))
		for i := 0; i < len(args); i++ {
			if i < len(scCall.Args) {
				args[i] = formatExpr(scCall.Args[i])
			} else {
				args[i] = "null"
			}
		}
		if len(scCall.Args) >= 2 {
			if lit, ok := scCall.Args[1].(*openui.LiteralExpr); ok && lit.Kind == openui.LitNumber && lit.Num > 0 {
				args[1] = strconv.FormatFloat(lit.Num/spd, 'g', -1, 64)
			}
		}
		patchLines = append(patchLines, fmt.Sprintf("%s = Scene(%s)", sceneName, strings.Join(args, ", ")))

		if arr, ok := scCall.Args[0].(*openui.ArrayExpr); ok {
			for _, el := range arr.Elements {
				if ref, ok := el.(*openui.RefExpr); ok && !ref.IsState {
					if cs, ok := byName[ref.Name]; ok {
						if vcCall, ok := cs.Expr.(*openui.CallExpr); ok && vcCall.Name == "VideoClip" {
							vcArgs := make([]string, maxInt(len(vcCall.Args), 4))
							for i := 0; i < len(vcArgs); i++ {
								if i < len(vcCall.Args) {
									vcArgs[i] = formatExpr(vcCall.Args[i])
								} else {
									vcArgs[i] = "null"
								}
							}
							vcArgs[3] = strconv.FormatFloat(spd, 'g', -1, 64)
							patchLines = append(patchLines, fmt.Sprintf("%s = VideoClip(%s)", ref.Name, strings.Join(vcArgs, ", ")))
						}
					}
				}
			}
		}
	}

	// Direct VideoClip trimStart / trimEnd edits
	for clipName, tr := range opts.ClipTrim {
		st, ok := byName[clipName]
		if !ok {
			return "", nil, fmt.Errorf("clip %q not found", clipName)
		}
		vcCall, ok := st.Expr.(*openui.CallExpr)
		if !ok || vcCall.Name != "VideoClip" {
			return "", nil, fmt.Errorf("statement %q is not a VideoClip", clipName)
		}
		vcArgs := make([]string, maxInt(len(vcCall.Args), 3))
		for i := 0; i < len(vcArgs); i++ {
			if i < len(vcCall.Args) {
				vcArgs[i] = formatExpr(vcCall.Args[i])
			} else {
				vcArgs[i] = "null"
			}
		}
		vcArgs[1] = strconv.FormatFloat(tr[0], 'g', -1, 64)
		if tr[1] > tr[0] {
			vcArgs[2] = strconv.FormatFloat(tr[1], 'g', -1, 64)
		}
		patchLines = append(patchLines, fmt.Sprintf("%s = VideoClip(%s)", clipName, strings.Join(vcArgs, ", ")))
	}

	// Split scene at timestamp into scene + scene_part2
	for sceneName, splitAt := range opts.Split {
		if splitAt <= 0 {
			continue
		}
		st, ok := byName[sceneName]
		if !ok {
			return "", nil, fmt.Errorf("scene %q not found", sceneName)
		}
		scCall, ok := st.Expr.(*openui.CallExpr)
		if !ok || scCall.Name != "Scene" || len(scCall.Args) == 0 {
			return "", nil, fmt.Errorf("statement %q is not a Scene", sceneName)
		}
		origDur := splitAt * 2.0
		if len(scCall.Args) >= 2 {
			if lit, ok := scCall.Args[1].(*openui.LiteralExpr); ok && lit.Kind == openui.LitNumber && lit.Num > splitAt {
				origDur = lit.Num
			}
		}
		part2Dur := origDur - splitAt
		if part2Dur < 0.5 {
			part2Dur = 1.0
		}

		// Update part 1 duration
		args1 := make([]string, maxInt(len(scCall.Args), 2))
		for i := 0; i < len(args1); i++ {
			if i < len(scCall.Args) {
				args1[i] = formatExpr(scCall.Args[i])
			} else {
				args1[i] = "null"
			}
		}
		args1[1] = strconv.FormatFloat(splitAt, 'g', -1, 64)
		patchLines = append(patchLines, fmt.Sprintf("%s = Scene(%s)", sceneName, strings.Join(args1, ", ")))

		part2Name := uniqueStmtName(byName, sceneName+"_part2")
		var part2Children []string
		if arr, ok := scCall.Args[0].(*openui.ArrayExpr); ok {
			for _, el := range arr.Elements {
				if ref, ok := el.(*openui.RefExpr); ok && !ref.IsState {
					if cs, ok := byName[ref.Name]; ok {
						if vcCall, ok := cs.Expr.(*openui.CallExpr); ok && vcCall.Name == "VideoClip" {
							vc2Name := uniqueStmtName(byName, ref.Name+"_part2")
							vcArgs := make([]string, maxInt(len(vcCall.Args), 2))
							tStart := 0.0
							for i := 0; i < len(vcArgs); i++ {
								if i < len(vcCall.Args) {
									vcArgs[i] = formatExpr(vcCall.Args[i])
								} else {
									vcArgs[i] = "null"
								}
							}
							if len(vcCall.Args) >= 2 {
								if lit, ok := vcCall.Args[1].(*openui.LiteralExpr); ok && lit.Kind == openui.LitNumber {
									tStart = lit.Num
								}
							}
							vcArgs[1] = strconv.FormatFloat(tStart+splitAt, 'g', -1, 64)
							patchLines = append(patchLines, fmt.Sprintf("%s = VideoClip(%s)", vc2Name, strings.Join(vcArgs, ", ")))
							part2Children = append(part2Children, vc2Name)
							continue
						}
					}
				}
				part2Children = append(part2Children, formatExpr(el))
			}
		}
		args2 := make([]string, maxInt(len(scCall.Args), 2))
		args2[0] = "[" + strings.Join(part2Children, ", ") + "]"
		args2[1] = strconv.FormatFloat(part2Dur, 'g', -1, 64)
		for i := 2; i < len(scCall.Args); i++ {
			args2[i] = formatExpr(scCall.Args[i])
		}
		patchLines = append(patchLines, fmt.Sprintf("%s = Scene(%s)", part2Name, strings.Join(args2, ", ")))

		// Insert part2 right after sceneName in root Video.scenes
		var nextOrder []string
		for _, s := range curOrder {
			nextOrder = append(nextOrder, s)
			if s == sceneName {
				nextOrder = append(nextOrder, part2Name)
			}
		}
		curOrder = nextOrder
		newArgs[0] = "[" + strings.Join(curOrder, ", ") + "]"
		patchLines[0] = fmt.Sprintf("root = Video(%s)", strings.Join(newArgs, ", "))
	}

	return Patch(src, strings.Join(patchLines, "\n"))
}

// HookOptions configures attaching SFX, BGM, transitions, ZoomLens, Annotate, or Captions without an LLM.
type HookOptions struct {
	SceneName      string
	SFX            string
	SFXAt          float64
	BGM            string
	BGMVol         float64
	Transition     string
	ZoomTarget     string
	ZoomAt         float64
	AnnotateKind   string
	AnnotateTarget string
	AnnotateAt     float64
	CaptionsStyle  string
}

// Hook attaches an Sfx, Bgm, or Scene transition into src.
func Hook(src string, opts HookOptions) (string, *openui.EvalResult, error) {
	prep := openui.PreprocessText(src, false)
	stmts, _ := openui.ParseStatements(prep)
	if len(stmts) == 0 {
		return "", nil, fmt.Errorf("no valid statements found")
	}

	byName := make(map[string]*openui.Statement)
	for _, st := range stmts {
		byName[st.Name] = st
	}

	var patchLines []string

	if opts.BGM != "" {
		vol := opts.BGMVol
		if vol <= 0 {
			vol = 0.2
		}
		rootStmt, ok := byName["root"]
		if !ok {
			return "", nil, fmt.Errorf("missing root statement")
		}
		rootCall, ok := rootStmt.Expr.(*openui.CallExpr)
		if !ok || rootCall.Name != "Video" {
			return "", nil, fmt.Errorf("root must be a Video(...) call")
		}
		musicID := "music"
		if len(rootCall.Args) >= 2 {
			if ref, ok := rootCall.Args[1].(*openui.RefExpr); ok && !ref.IsState {
				musicID = ref.Name
			}
		}
		patchLines = append(patchLines, fmt.Sprintf("%s = Bgm(%q, %s)", musicID, opts.BGM, strconv.FormatFloat(vol, 'g', -1, 64)))

		args := make([]string, maxInt(len(rootCall.Args), 2))
		for i := 0; i < len(args); i++ {
			if i < len(rootCall.Args) {
				args[i] = formatExpr(rootCall.Args[i])
			} else {
				args[i] = "null"
			}
		}
		args[1] = musicID
		patchLines = append(patchLines, fmt.Sprintf("root = Video(%s)", strings.Join(args, ", ")))
	}

	if opts.SFX != "" || opts.Transition != "" || opts.ZoomTarget != "" || opts.AnnotateKind != "" || opts.CaptionsStyle != "" {
		targetScene := opts.SceneName
		if targetScene == "" {
			// Default to first scene in Video.scenes
			if rootStmt, ok := byName["root"]; ok {
				if rootCall, ok := rootStmt.Expr.(*openui.CallExpr); ok && len(rootCall.Args) > 0 {
					if arr, ok := rootCall.Args[0].(*openui.ArrayExpr); ok && len(arr.Elements) > 0 {
						if ref, ok := arr.Elements[0].(*openui.RefExpr); ok {
							targetScene = ref.Name
						}
					}
				}
			}
		}
		if targetScene == "" {
			return "", nil, fmt.Errorf("no target scene specified or found")
		}
		st, ok := byName[targetScene]
		if !ok {
			return "", nil, fmt.Errorf("scene %q not found", targetScene)
		}
		scCall, ok := st.Expr.(*openui.CallExpr)
		if !ok || scCall.Name != "Scene" || len(scCall.Args) == 0 {
			return "", nil, fmt.Errorf("%q is not a valid Scene", targetScene)
		}

		childrenArr, ok := scCall.Args[0].(*openui.ArrayExpr)
		if !ok {
			return "", nil, fmt.Errorf("scene %q children must be an array", targetScene)
		}
		var childExprs []string
		for _, el := range childrenArr.Elements {
			childExprs = append(childExprs, formatExpr(el))
		}

		if opts.SFX != "" {
			sfxName := uniqueStmtName(byName, targetScene+"_sfx")
			patchLines = append(patchLines, fmt.Sprintf("%s = Sfx(%q, %s)", sfxName, opts.SFX, strconv.FormatFloat(opts.SFXAt, 'g', -1, 64)))
			childExprs = append(childExprs, sfxName)
		}
		if opts.ZoomTarget != "" {
			zName := uniqueStmtName(byName, targetScene+"_zoom")
			patchLines = append(patchLines, fmt.Sprintf("%s = ZoomLens(%q, 1.75, 0.3, 0.4, 0.7, 0.55, 85, \"center\", %s)", zName, opts.ZoomTarget, strconv.FormatFloat(opts.ZoomAt, 'g', -1, 64)))
			childExprs = append(childExprs, zName)
		}
		if opts.AnnotateKind != "" {
			aName := uniqueStmtName(byName, targetScene+"_ann")
			patchLines = append(patchLines, fmt.Sprintf("%s = Annotate(%q, %q, null, \"center\", %s)", aName, opts.AnnotateKind, opts.AnnotateTarget, strconv.FormatFloat(opts.AnnotateAt, 'g', -1, 64)))
			childExprs = append(childExprs, aName)
		}
		if opts.CaptionsStyle != "" {
			cName := uniqueStmtName(byName, targetScene+"_cap")
			patchLines = append(patchLines, fmt.Sprintf("%s = Captions(%q, \"bottom\", \"sm\", 5)", cName, opts.CaptionsStyle))
			childExprs = append(childExprs, cName)
		}

		minArgs := len(scCall.Args)
		if opts.Transition != "" && minArgs < 3 {
			minArgs = 3
		}
		if minArgs < 1 {
			minArgs = 1
		}
		args := make([]string, minArgs)
		for i := 0; i < minArgs; i++ {
			if i == 0 {
				args[0] = "[" + strings.Join(childExprs, ", ") + "]"
			} else if i < len(scCall.Args) {
				args[i] = formatExpr(scCall.Args[i])
			} else {
				args[i] = "null"
			}
		}
		if opts.Transition != "" {
			args[2] = fmt.Sprintf("%q", opts.Transition)
		}
		patchLines = append(patchLines, fmt.Sprintf("%s = Scene(%s)", targetScene, strings.Join(args, ", ")))
	}

	if len(patchLines) == 0 {
		return src, nil, fmt.Errorf("nothing to hook; pass --sfx, --bgm, or --transition")
	}

	return Patch(src, strings.Join(patchLines, "\n"))
}

func uniqueStmtName(existing map[string]*openui.Statement, base string) string {
	if _, ok := existing[base]; !ok {
		existing[base] = &openui.Statement{Name: base}
		return base
	}
	for i := 2; ; i++ {
		cand := fmt.Sprintf("%s_%d", base, i)
		if _, ok := existing[cand]; !ok {
			existing[cand] = &openui.Statement{Name: cand}
			return cand
		}
	}
}

func formatExpr(e openui.Expr) string {
	if e == nil {
		return "null"
	}
	switch x := e.(type) {
	case *openui.LiteralExpr:
		switch x.Kind {
		case openui.LitString:
			return fmt.Sprintf("%q", x.Str)
		case openui.LitNumber:
			return strconv.FormatFloat(x.Num, 'g', -1, 64)
		case openui.LitBool:
			if x.Bool {
				return "true"
			}
			return "false"
		case openui.LitNull:
			return "null"
		}
	case *openui.RefExpr:
		return x.Name
	case *openui.ArrayExpr:
		parts := make([]string, len(x.Elements))
		for i, el := range x.Elements {
			parts[i] = formatExpr(el)
		}
		return "[" + strings.Join(parts, ", ") + "]"
	case *openui.ObjectExpr:
		parts := make([]string, len(x.Entries))
		for i, ent := range x.Entries {
			parts[i] = fmt.Sprintf("%s: %s", ent.Key, formatExpr(ent.Value))
		}
		return "{" + strings.Join(parts, ", ") + "}"
	case *openui.CallExpr:
		prefix := ""
		if x.IsFunc {
			prefix = "@"
		}
		parts := make([]string, len(x.Args))
		for i, a := range x.Args {
			parts[i] = formatExpr(a)
		}
		return fmt.Sprintf("%s%s(%s)", prefix, x.Name, strings.Join(parts, ", "))
	case *openui.MemberExpr:
		return formatExpr(x.Target) + "." + x.Field
	case *openui.IndexExpr:
		return fmt.Sprintf("%s[%s]", formatExpr(x.Target), formatExpr(x.Index))
	case *openui.UnaryExpr:
		return x.Op + formatExpr(x.Operand)
	case *openui.BinaryExpr:
		return fmt.Sprintf("%s %s %s", formatExpr(x.Left), x.Op, formatExpr(x.Right))
	case *openui.TernaryExpr:
		return fmt.Sprintf("%s ? %s : %s", formatExpr(x.Cond), formatExpr(x.Then), formatExpr(x.Else))
	}
	return "null"
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

// Template returns a clean starter .oui program by template name.
func Template(name string) string {
	if tmpl, ok := SceneTemplate(name); ok {
		return tmpl
	}
	switch strings.ToLower(strings.TrimSpace(name)) {
	case "social":
		return `root = Video([hook, stat], music, "9:16", 30)
music = Bgm("focus-beat", 0.22)
hook = Scene([bg, badge, title, hit], 2.5, "fade")
bg = GridPulse("#ffffff", 0.08)
badge = Badge("NEW", "accent", "top")
title = KineticText("One file. Clean motion.", "center", "xl", "spring-pop")
hit = Sfx("whoosh-fast", 0.0)
stat = Scene([metric], 3.0, "slide-up")
metric = BigStat("30fps", "pure Go static binary", "center")
`
	case "explainer":
		return `root = Video([intro, points, chart], music, "16:9", 30)
music = Bgm("ambient-drift", 0.2)
intro = Scene([bg, title, voice1], "auto", "fade")
bg = GridPulse("#ffffff", 0.07)
title = KineticText("How KINTAX Works", "center", "xl", "spring-pop")
voice1 = Voice("Write one OpenUI program and render deterministic video.")
points = Scene([list, cap, voice2], "auto", "slide-left")
list = BulletList(["OpenUI Lang 1.0 parser", "24 motion components", "Offline 48kHz audio mixer"], "center", "Architecture", 0.25)
cap = Captions("pill", "bottom", "sm", 6)
voice2 = Voice("It parses OpenUI Lang, lays out twenty-four components, and mixes audio offline.")
chart = Scene([bars], 3.5, "fade")
bars = BarChart(["Parse", "Layout", "Mix", "Encode"], [15, 25, 40, 100], "Pipeline Speed", "center")
`
	default: // "launch" / "minimal"
		return `root = Video([intro, proof], music, "16:9", 30)
music = Bgm("tech-pulse", 0.2)
intro = Scene([bg, title, voice, hit], "auto", "fade")
bg = GridPulse("#ffffff", 0.08)
title = KineticText("Ship videos in 10 lines.", "center", "xl", "spring-pop")
voice = Voice("Ship videos in ten lines.")
hit = Sfx("whoosh-fast", 0.0)
proof = Scene([stat], 4, "slide-up")
stat = BigStat("60s", "from one file", "center")
`
	}
}
