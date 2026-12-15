package library

import (
	"fmt"
	"strings"

	"github.com/Nirikshak01/kintax/internal/motion"
	"github.com/Nirikshak01/kintax/internal/openui"
)

// RegisterTimelineFunctions binds reactive @ timeline built-ins (@t, @dur, @progress, @lerp, @ease, @spring, @clamp, @fmt)
// to cl evaluated at scene-local time tSec and scene duration durSec.
func RegisterTimelineFunctions(cl *openui.CompiledLibrary, tSec, durSec float64) {
	if cl == nil {
		return
	}
	if durSec <= 0 {
		durSec = 4.0
	}

	cl.RegisterFunction("t", func(_ map[string]any) (any, error) {
		return openui.NormalizeNumber(tSec), nil
	})
	cl.RegisterFunction("dur", func(_ map[string]any) (any, error) {
		return openui.NormalizeNumber(durSec), nil
	})
	cl.RegisterFunction("progress", func(args map[string]any) (any, error) {
		tv := openui.ToNumber(args["t"])
		delay := openui.ToNumber(args["delay"])
		d := 0.5
		if v, ok := args["dur"]; ok && v != nil {
			d = openui.ToNumber(v)
		}
		return openui.NormalizeNumber(motion.Progress(tv, delay, d)), nil
	})
	cl.RegisterFunction("lerp", func(args map[string]any) (any, error) {
		a := openui.ToNumber(args["a"])
		b := openui.ToNumber(args["b"])
		p := openui.ToNumber(args["p"])
		return openui.NormalizeNumber(motion.Lerp(a, b, p)), nil
	})
	cl.RegisterFunction("ease", func(args map[string]any) (any, error) {
		preset := openui.ToString(args["preset"])
		p := openui.ToNumber(args["p"])
		return openui.NormalizeNumber(motion.Ease(preset, p)), nil
	})
	cl.RegisterFunction("spring", func(args map[string]any) (any, error) {
		p := openui.ToNumber(args["p"])
		stiff := 210.0
		damp := 16.0
		if v, ok := args["stiffness"]; ok && v != nil {
			stiff = openui.ToNumber(v)
		}
		if v, ok := args["damping"]; ok && v != nil {
			damp = openui.ToNumber(v)
		}
		return openui.NormalizeNumber(motion.Spring(p, stiff, damp)), nil
	})
	cl.RegisterFunction("clamp", func(args map[string]any) (any, error) {
		v := openui.ToNumber(args["v"])
		lo := 0.0
		hi := 1.0
		if lv, ok := args["lo"]; ok && lv != nil {
			lo = openui.ToNumber(lv)
		}
		if hv, ok := args["hi"]; ok && hv != nil {
			hi = openui.ToNumber(hv)
		}
		if v < lo {
			v = lo
		}
		if v > hi {
			v = hi
		}
		return openui.NormalizeNumber(v), nil
	})
	cl.RegisterFunction("fmt", func(args map[string]any) (any, error) {
		pattern := openui.ToString(args["pattern"])
		val := args["val"]
		if pattern == "" {
			return openui.ToString(val), nil
		}
		if strings.Contains(pattern, "%d") {
			return fmt.Sprintf(pattern, int64(openui.ToNumber(val))), nil
		}
		if strings.Contains(pattern, "%s") {
			return fmt.Sprintf(pattern, openui.ToString(val)), nil
		}
		return fmt.Sprintf(pattern, openui.ToNumber(val)), nil
	})
}
