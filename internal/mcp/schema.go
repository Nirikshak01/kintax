package mcp

import (
	"fmt"
	"sort"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
)

// BuildSchemaPrompt returns the compact OpenUI Lang v2.5 specification (matching packages/lang/prompt.ts)
// enriched with brief available SFX & BGM category summaries from assets-manifest.json.
func BuildSchemaPrompt(m *assets.Manifest) string {
	sfxSummary := "whoosh-soft, whoosh-tech, shutter-click, pop-crisp, marker-draw, riser-hit, sub-drop, bass-drop, click-confirm, chime-warm | bgm: warm-analog-pulse, hyper-katana-drive, titanium-keynote-pad"
	if m != nil {
		sfxCats := make(map[string]struct{})
		for _, f := range m.SFX.DirectFiles {
			if f.Category != "" {
				sfxCats[f.Category] = struct{}{}
			}
		}
		var catList []string
		for c := range sfxCats {
			catList = append(catList, c)
		}
		sort.Strings(catList)

		var bgmMoods []string
		moodSeen := make(map[string]struct{})
		for _, b := range m.BGM {
			if b.Mood != "" {
				if _, ok := moodSeen[b.Mood]; !ok {
					moodSeen[b.Mood] = struct{}{}
					bgmMoods = append(bgmMoods, b.Mood)
				}
			}
		}
		sort.Strings(bgmMoods)

		if len(catList) > 0 || len(bgmMoods) > 0 {
			sfxSummary = fmt.Sprintf(
				"sfx categories: [%s] + 8 procedural DSP recipes (use kintax_assets for exact IDs) | bgm moods: [%s]",
				strings.Join(catList, ", "),
				strings.Join(bgmMoods, ", "),
			)
		}
	}

	return fmt.Sprintf(`Output ONLY OpenUI Lang v2.5 (.oui) for Kintax.
RULES: root=Video(...,scenes=[s1,...]) + s1=Scene(...). Durations: 3.2s, 450ms (min 0.35s). NO x,y,width,height,top,bottom,left,right (except Split/CompareSplit left/right).
ENUMS: aspect:16:9|9:16|1:1; theme:editorial-light|nothing-mono|midnight-saas|poster-pop|katana-crimson|apple-keynote|cyber-terminal; transition:cut|fade|wipe-up|wipe-left|iris|blinds|zoom-punch|morph-blur|whip-left|whip-right|whip-up|flash-slam|split-curtain|shutter-slice; enter:none|spring-up|spring-scale|fade-blur|mask-rise|slide-left|slide-right|pop-tilt|typewriter|scramble|stretch-x|slam-blur|flip-3d|glitch-cut.

27 COMPONENTS (base:delay,duration,enter,sfx,sfxVolume,sfxAt):
Video(aspect,theme,fps,title,bgm,bgmVolume,postFx={bloom,chromatic,grain,vignette,letterbox},subtitles,scenes)
Scene(duration,transition,transitionDuration,padding,flashColor,sfx,children)
SubtitleTrack(style=karaoke|minimal|pill|editorial,position,cues=[{text,start,end,highlight}])
Camera(motion=static|push-in|pull-out|pan-left|pan-right|handheld|ken-burns|tilt-drift|whip-zoom,intensity,rackBlurFrom,rackBlurTo,shakeAt,shakeIntensity,shakeDuration)
Backdrop(variant=solid|swiss-grid|dot-grid|paper-grain|mesh-glow|radial-spot|halftone|scanlines|gradient|perspective-grid|bokeh-particles|spotlight-sweep|flash-strobe,vignette)
GlowOrb(color,size,placement=center|top-left|top-right|bottom-left|bottom-right,intensity)
CenterStack(gap,align,maxWidth,children)
Split(ratio=50-50|60-40|40-60|70-30|30-70,direction=auto|horizontal|vertical,gap,left,right)
BentoGrid(columns,gap,stagger,children)
PosterGrid(columns,gap,tilt,stagger,children)
KineticText(text,variant=hero|title|subtitle|body|eyebrow|quote|mono|poster-slam|outline-stroke,highlight,highlightStyle=marker|underline|pill|accent|glow,viewfinder,bloom)
Badge(text,tone=accent|neutral|success|warning|danger|outline,pulse)
Ticker(items,speed,direction,variant=bar|ribbon|minimal)
SketchAnnotate(shape=underline|circle|box|arrow|squiggle|highlight|bracket|strike,children)
MediaCutout(query,src,shape=cutout|polaroid|card|rounded|circle|arch|full-bleed,frame=shadow|border|glass|sticker,tilt,float,kenBurns)
VideoClip(src,trimStart,fit,muted,blur,dim,rounded)
MetricCounter(from,to,prefix,suffix,decimals,trend,label)
Chart(type=bar|line|area|donut|ring|spark,title,data=[{label,value}])
DeviceFrame(device=phone|browser|terminal|laptop|tablet|watch,title,url,query,src,theme,children)
CodeBlock(code,language,filename,highlightLines,typing)
CursorClick(from,to,clickAt,label,style=pointer|crosshair|dot)
NodeFlow(nodes=[{label,sublabel,icon}],direction,beamStyle=solid|dashed|pulse,activeIndex)
TimelineUI(tracks=[{label,start,end,keyframes}],playheadSpeed,title)
VectorStage(preset=starburst|radar|bezier-editor|wireframe-cube|orbit-rings|wave-ribbon,speed,label)
AudioWave(style=bars|oscilloscope|radial,bars,intensity,label)
ChatBubble(prompt,reply,sender,typing,bubbleTheme=dark|light)
CompareSplit(leftLabel,rightLabel,sweepFrom,sweepTo,left,right)

PROFILES: Editorial/Keynote=2.2-4s scenes,wipe-up/morph-blur/split-curtain,<=8w/hero; Hyper-Kinetic=0.5-1.8s cuts,katana-crimson,whip-left/flash-slam,poster-slam+stretch-x+Camera(shakeAt). anchor<=0.25s; %s.

EXAMPLE:
root = Video(aspect="9:16", theme="editorial-light", fps=30, bgm="digital_lemonade", scenes=[s1, s2])
s1 = Scene(duration=3.2s, transition="cut", sfx="whoosh_fast_air", children=[Camera(motion="push-in", intensity=0.4), Backdrop(variant="paper-grain"), CenterStack(children=[Badge("01", tone="accent", delay=0.05s), SketchAnnotate(shape="underline", delay=0.3s, children=[KineticText("Ship studio motion fast.", variant="hero", highlight="studio motion", enter="mask-rise", delay=0.15s)])])])
s2 = Scene(duration=3.5s, transition="wipe-up", transitionDuration=450ms, sfx="dsp_bubble_pop", children=[Backdrop(variant="swiss-grid"), Split(left=[MediaCutout(query="minimalist studio desk", shape="polaroid", tilt=-2, kenBurns=true)], right=[MetricCounter(from=0, to=60, suffix="fps", label="Deterministic")])])`, sfxSummary)
}
