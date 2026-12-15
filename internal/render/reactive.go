package render

import (
	"fmt"
	"strings"

	"github.com/Nirikshak01/kintax/internal/library"
	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
)

// BuildPlanFromSource parses, evaluates, and compiles src into a reactive-ready VideoPlan.
func BuildPlanFromSource(src string, opts PlanOptions) (*VideoPlan, error) {
	lib := library.Compile()
	res := openui.ParseAndEvaluate(src, lib, openui.EvalOptions{})
	if res.Root == nil {
		if len(res.Errors) > 0 {
			return nil, fmt.Errorf("openui parse error (%s): %s", res.Errors[0].Code, res.Errors[0].Message)
		}
		return nil, fmt.Errorf("missing root Video statement")
	}
	opts.Source = src
	return BuildPlan(res, opts)
}

// AttachSource stores parsed OpenUI statements and marks scenes requiring per-frame reactive evaluation.
func AttachSource(plan *VideoPlan, src string, res *openui.EvalResult) {
	if plan == nil || strings.TrimSpace(src) == "" {
		return
	}
	clean := openui.PreprocessText(src, false)
	stmts, _ := openui.ParseStatements(clean)
	plan.ParsedStmts = stmts
	if res != nil && len(res.State) > 0 {
		plan.BaseState = cloneAnyMap(res.State)
	}
	detectReactiveScenes(plan, src)
}

func detectReactiveScenes(plan *VideoPlan, src string) {
	if plan == nil || len(plan.ParsedStmts) == 0 {
		return
	}
	hasGlobalReactiveExpr := strings.Contains(src, "@t(") ||
		strings.Contains(src, "@dur(") ||
		strings.Contains(src, "@progress(") ||
		strings.Contains(src, "@lerp(") ||
		strings.Contains(src, "@ease(") ||
		strings.Contains(src, "@spring(") ||
		strings.Contains(src, "@clamp(") ||
		strings.Contains(src, "@fmt(") ||
		strings.Contains(src, "$")

	for i := range plan.Scenes {
		if hasGlobalReactiveExpr || sceneHasInteractiveBinding(plan.Scenes[i].Visuals) {
			plan.Scenes[i].IsReactive = true
		}
	}
}

func sceneHasInteractiveBinding(comps []*openui.ComponentValue) bool {
	for _, c := range comps {
		if c == nil {
			continue
		}
		switch c.Type {
		case "Slider", "Toggle", "Checkbox":
			if strProp(c.Props, "bind", "") != "" {
				return true
			}
		case "Group", "WorldCamera":
			if children, ok := c.Props["children"].([]any); ok {
				for _, ch := range children {
					if cv, ok := ch.(*openui.ComponentValue); ok {
						if sceneHasInteractiveBinding([]*openui.ComponentValue{cv}) {
							return true
						}
					}
				}
			}
		}
	}
	return false
}

// evalSceneVisualsAt re-evaluates reactive @timeline expressions and two-way UI control $bindings
// at scene-local playback time localT (seconds), returning resolved visuals and live state.
func evalSceneVisualsAt(plan *VideoPlan, sc ScenePlan, localT float64) ([]*openui.ComponentValue, map[string]any) {
	if plan == nil || !sc.IsReactive || len(plan.ParsedStmts) == 0 {
		return sc.Visuals, plan.BaseState
	}
	dur := sc.DurationSec
	if dur <= 0 {
		dur = 3.0
	}
	if localT < 0 {
		localT = 0
	}
	if localT > dur {
		localT = dur
	}

	cl := library.CompileWithTime(localT, dur)
	initState1 := cloneAnyMap(plan.BaseState)
	if initState1 == nil {
		initState1 = make(map[string]any)
	}
	initState1["t"] = localT
	initState1["dur"] = dur
	initState1["progress"] = motion.Clamp01(localT / dur)

	res1 := openui.Evaluate(plan.ParsedStmts, false, cl, openui.EvalOptions{
		InitialState: initState1,
	})
	if res1 == nil || res1.Root == nil {
		return sc.Visuals, plan.BaseState
	}

	visuals1 := extractSceneVisuals(res1.Root, sc.Index)
	if visuals1 == nil {
		return sc.Visuals, res1.State
	}

	// Collect live values from any Slider / Toggle / Checkbox with bind="varName".
	bound := make(map[string]any)
	collectBoundControlUpdates(visuals1, bound)
	if len(bound) == 0 {
		return visuals1, res1.State
	}

	// Pass 2: apply live bound values so $variables update downstream BigStat, Odometer, BarChart, LineChart, Text.
	initState2 := cloneAnyMap(res1.State)
	if initState2 == nil {
		initState2 = make(map[string]any)
	}
	bareSet := make(map[string]bool, len(bound))
	for k, v := range bound {
		bare := strings.TrimPrefix(k, "$")
		bareSet[bare] = true
		initState2[bare] = v
		initState2["$"+bare] = v
	}

	stmts2 := make([]*openui.Statement, 0, len(plan.ParsedStmts))
	for _, st := range plan.ParsedStmts {
		if st == nil {
			continue
		}
		if st.Kind == openui.StmtState {
			stBare := strings.TrimPrefix(st.Name, "$")
			if bareSet[stBare] {
				continue
			}
		}
		stmts2 = append(stmts2, st)
	}

	res2 := openui.Evaluate(stmts2, false, cl, openui.EvalOptions{
		InitialState: initState2,
	})
	if res2 == nil || res2.Root == nil {
		return visuals1, initState2
	}
	visuals2 := extractSceneVisuals(res2.Root, sc.Index)
	if visuals2 == nil {
		return visuals1, res2.State
	}
	return visuals2, res2.State
}

func extractSceneVisuals(root *openui.ComponentValue, sceneIdx int) []*openui.ComponentValue {
	if root == nil {
		return nil
	}
	scenesRaw, ok := root.Props["scenes"].([]any)
	if !ok || sceneIdx < 0 || sceneIdx >= len(scenesRaw) {
		return nil
	}
	scVal, ok := scenesRaw[sceneIdx].(*openui.ComponentValue)
	if !ok || scVal == nil {
		return nil
	}
	childrenRaw, ok := scVal.Props["children"].([]any)
	if !ok {
		return nil
	}
	var visuals []*openui.ComponentValue
	for _, ch := range childrenRaw {
		cv, ok := ch.(*openui.ComponentValue)
		if !ok || cv == nil {
			continue
		}
		switch cv.Type {
		case "Voice", "Sfx", "Bgm":
			continue
		}
		visuals = append(visuals, cv)
	}
	return visuals
}

func collectBoundControlUpdates(comps []*openui.ComponentValue, out map[string]any) {
	for _, c := range comps {
		if c == nil {
			continue
		}
		switch c.Type {
		case "Slider":
			if b := strings.TrimSpace(strProp(c.Props, "bind", "")); b != "" {
				out[b] = numProp(c.Props, "value", 0)
			}
		case "Toggle", "Checkbox":
			if b := strings.TrimSpace(strProp(c.Props, "bind", "")); b != "" {
				out[b] = boolProp(c.Props, "checked", false)
			}
		}
		if childrenRaw, ok := c.Props["children"].([]any); ok {
			var sub []*openui.ComponentValue
			for _, ch := range childrenRaw {
				if cv, ok := ch.(*openui.ComponentValue); ok && cv != nil {
					sub = append(sub, cv)
				}
			}
			if len(sub) > 0 {
				collectBoundControlUpdates(sub, out)
			}
		}
	}
}

func cloneAnyMap(m map[string]any) map[string]any {
	if len(m) == 0 {
		return nil
	}
	out := make(map[string]any, len(m))
	for k, v := range m {
		out[k] = v
	}
	return out
}
