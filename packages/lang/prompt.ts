/**
 * Kintax v2 — Compact OpenUI Lang v2 System Prompt Generator (~600 tokens)
 */

export interface OpenUIPromptOptions {
  /** Optional summary of available SFX/BGM tags from the user's audio manifest. */
  sfxCatalogSummary?: string | readonly string[];
}

const DEFAULT_SFX_SUMMARY =
  "whoosh-soft, shutter-click, pop-crisp, marker-draw, riser-hit, sub-drop, chime-warm | bgm: warm-analog-pulse, deep-synth-pulse";

/**
 * Builds an ultra-compact (~600 tokens) OpenUI Lang v2 specification and
 * component cheat-sheet for LLM motion-director agents.
 */
export function getOpenUISystemPrompt(
  sfxCatalogSummary?: string | readonly string[] | OpenUIPromptOptions
): string {
  let resolvedSfx: string;
  if (typeof sfxCatalogSummary === "string") {
    resolvedSfx = sfxCatalogSummary.trim() || DEFAULT_SFX_SUMMARY;
  } else if (Array.isArray(sfxCatalogSummary)) {
    resolvedSfx =
      sfxCatalogSummary.length > 0
        ? sfxCatalogSummary.join(", ")
        : DEFAULT_SFX_SUMMARY;
  } else if (
    sfxCatalogSummary &&
    typeof sfxCatalogSummary === "object" &&
    "sfxCatalogSummary" in sfxCatalogSummary
  ) {
    const raw = sfxCatalogSummary.sfxCatalogSummary;
    resolvedSfx = Array.isArray(raw)
      ? raw.join(", ") || DEFAULT_SFX_SUMMARY
      : typeof raw === "string" && raw.trim()
        ? raw.trim()
        : DEFAULT_SFX_SUMMARY;
  } else {
    resolvedSfx = DEFAULT_SFX_SUMMARY;
  }

  return `Output ONLY OpenUI Lang v2 (.oui) for Kintax v2.
RULES: \`root=Video(...,scenes=[s1,...])\` + \`s1=Scene(...)\`. Units:\`3.2s\`,\`450ms\`. NO x,y,width,height,top,bottom,left,right(except Split left/right).
ENUMS: aspect:16:9|9:16|1:1; theme:editorial-light|nothing-mono|midnight-saas|poster-pop; transition:cut|fade|wipe-up|wipe-left|iris|blinds|zoom-punch|morph-blur; enter:none|spring-up|spring-scale|fade-blur|mask-rise|slide-left|slide-right|pop-tilt|typewriter|scramble; gap:none|xs|sm|md|lg|xl.

20 COMPONENTS (base:delay,duration,enter,sfx,sfxVolume,sfxAt):
Video(aspect,theme,fps=30,title,bgm,bgmVolume,subtitles,scenes)
Scene(duration,transition,transitionDuration,padding=none|sm|md|lg,sfx,children)
SubtitleTrack(style=karaoke|minimal|pill|editorial,position=bottom|top,cues=[{text,start,end,highlight}])
Camera(motion=static|push-in|pull-out|pan-left|pan-right|handheld|ken-burns|tilt-drift,intensity,rackBlurFrom,rackBlurTo)
Backdrop(variant=solid|swiss-grid|dot-grid|paper-grain|mesh-glow|radial-spot|halftone|scanlines|gradient,vignette)
GlowOrb(color,secondaryColor,size=sm|md|lg|xl,placement=center|top-left|top-right|bottom-left|bottom-right,intensity)
CenterStack(gap,align=start|center|end,maxWidth=sm|md|lg|full,children)
Split(ratio=50-50|60-40|40-60,direction=auto,reverseOnPortrait,gap,left,right)
BentoGrid(columns,gap,stagger,children)
PosterGrid(columns,gap,tilt,stagger,children)
KineticText(text,variant=hero|title|subtitle|body|eyebrow|quote|mono,align,highlight,highlightStyle=marker|underline|pill|accent|glow,stagger=word|char|none,emphasis)
Badge(text,tone=accent|neutral|success|warning|danger|outline,pulse)
Ticker(items,speed,direction=left|right,variant=bar|ribbon|minimal)
SketchAnnotate(shape=underline|circle|box|arrow|squiggle|highlight|bracket|strike,label,color,children)
MediaCutout(query,src,alt,shape=cutout|polaroid|card|rounded|circle|arch|full-bleed,frame=shadow|border|glass|sticker|none,tilt,float,kenBurns,caption)
VideoClip(src,trimStart,fit=cover|contain,muted,blur,dim,rounded)
MetricCounter(from,to,prefix,suffix,decimals,delta,trendTone=up|down|neutral,label)
Chart(type=bar|line|area|donut|ring|spark,title,data=[{label,value}],showValues,showGrid)
DeviceFrame(device=phone|browser|terminal|laptop,title,url,query,src,theme=dark|light,children)
CodeBlock(code,language,filename,highlightLines,typing,showLineNumbers)

CHOREOGRAPHY: 2.2-4.0s/scene; anchor<=0.25s; <=8w/hero+1 highlight/SketchAnnotate; vary layouts/transitions; sfx(${resolvedSfx}).

EXAMPLE:
root = Video(aspect="9:16", theme="editorial-light", fps=30, bgm="warm-analog-pulse", scenes=[s1, s2])
s1 = Scene(duration=3.2s, transition="cut", sfx="whoosh-soft", children=[Camera(motion="push-in", intensity=0.4), Backdrop(variant="paper-grain"), CenterStack(children=[Badge("01", tone="accent", delay=0.05s), SketchAnnotate(shape="underline", delay=0.3s, children=[KineticText("Ship studio motion fast.", variant="hero", highlight="studio motion", enter="mask-rise", delay=0.15s)])])])
s2 = Scene(duration=3.5s, transition="wipe-up", transitionDuration=450ms, sfx="shutter-click", children=[Backdrop(variant="swiss-grid"), Split(left=[MediaCutout(query="minimalist studio desk", shape="polaroid", tilt=-2, kenBurns=true)], right=[MetricCounter(from=0, to=60, suffix="fps", label="Deterministic")])])`;
}
