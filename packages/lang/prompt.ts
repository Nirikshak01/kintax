/**
 * Kintax v2.5 — Compact OpenUI Lang System Prompt Generator (~750-950 tokens)
 */

export interface OpenUIPromptOptions {
  /** Optional summary of available SFX/BGM tags from the user's audio manifest. */
  sfxCatalogSummary?: string | readonly string[];
}

const DEFAULT_SFX_SUMMARY =
  "whoosh-soft, whoosh-tech, shutter-click, pop-crisp, marker-draw, riser-hit, sub-drop, bass-drop, click-confirm, chime-warm | bgm: warm-analog-pulse, hyper-katana-drive, titanium-keynote-pad";

/**
 * Builds a compact (~750-950 tokens) OpenUI Lang v2.5 specification and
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

  return `Output ONLY OpenUI Lang v2.5 (.oui) for Kintax.
RULES:\`root=Video(...,scenes=[s1,...])\`+\`s1=Scene(...)\`. Durations:\`3.2s\`,\`450ms\`(min \`0.35s\`). NO x,y,width,height,top,bottom,left,right(except Split/CompareSplit left/right).
ENUMS: aspect:16:9|9:16|1:1; theme:editorial-light|nothing-mono|midnight-saas|poster-pop|katana-crimson|apple-keynote|cyber-terminal; transition:cut|fade|wipe-up|wipe-left|iris|blinds|zoom-punch|morph-blur|whip-left|whip-right|whip-up|flash-slam|split-curtain|shutter-slice; enter:none|spring-up|spring-scale|fade-blur|mask-rise|slide-left|slide-right|pop-tilt|typewriter|scramble|stretch-x|slam-blur|flip-3d|glitch-cut.
27 COMPONENTS(base:delay,duration,enter,sfx,sfxVolume,sfxAt):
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
PROFILES: Editorial/Keynote=2.2-4s scenes,wipe-up/morph-blur/split-curtain,<=8w/hero; Hyper-Kinetic=0.5-1.8s cuts,katana-crimson,whip-left/flash-slam,poster-slam+stretch-x+Camera(shakeAt). anchor<=0.25s; sfx(${resolvedSfx}).
EXAMPLE:
root=Video("9:16","editorial-light",scenes=[s1,s2])
s1=Scene(3s,children=[Camera("push-in"),Backdrop("paper-grain"),CenterStack([Badge("01"),SketchAnnotate("underline",[KineticText("Ship fast.",variant="hero",highlight="fast",enter="mask-rise")])])])
s2=Scene(3.2s,transition="wipe-up",transitionDuration=400ms,sfx="shutter-click",children=[Backdrop("swiss-grid"),Split(left=[MediaCutout("studio desk",shape="polaroid")],right=[MetricCounter(60,suffix="fps",label="Sync")])])`;
}
