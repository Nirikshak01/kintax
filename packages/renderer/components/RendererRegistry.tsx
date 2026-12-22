import React from "react";
import type { CSSProperties } from "react";
import type { ComponentNode } from "../../lang/types";
import { AudioWaveView } from "./AudioWave";
import { BackdropRenderer } from "./Backdrop";
import { BadgeView } from "./Badge";
import { CalloutView } from "./Callout";
import { CameraRig } from "./Camera";
import { ChartView } from "./Chart";
import { ChatBubbleView } from "./ChatBubble";
import { CodeBlockView } from "./CodeBlock";
import { CommandPillView } from "./CommandPill";
import { CompareSplitView } from "./CompareSplit";
import {
  computeTargetClickPressScale,
} from "./CursorClick";
import { DepthStackView } from "./DepthStack";
import { DeviceFrameView } from "./DeviceFrame";
import { GlowOrbView } from "./GlowOrb";
import { IconView } from "./Icon";
import { KineticTextView } from "./KineticText";
import {
  BentoGridView,
  CenterStackView,
  PosterGridView,
  SplitView,
} from "./Layouts";
import { LogoRowView } from "./LogoRow";
import { MediaBgView } from "./MediaBg";
import { MediaCutoutView } from "./MediaCutout";
import { MetricCounterView } from "./MetricCounter";
import { NodeFlowView } from "./NodeFlow";
import { OverlayView } from "./Overlay";
import { PinView } from "./Pin";
import { PromptBoxView } from "./PromptBox";
import { RichTextView } from "./RichText";
import { SafeZoneView } from "./SafeZone";
import { SelectionBoxView } from "./SelectionBox";
import { SketchAnnotateView } from "./SketchAnnotate";
import { SubtitleTrackView } from "./SubtitleTrack";
import { TickerView } from "./Ticker";
import { TimelineUIView } from "./TimelineUI";
import { VectorStageView } from "./VectorStage";
import { VideoClipView } from "./VideoClip";
import { NeonBorderBoxView } from "./NeonBorderBox";
import { AIGlowPromptView } from "./AIGlowPrompt";
import { SparkleMorphView } from "./SparkleMorph";
import { HorizonBeamView } from "./HorizonBeam";
import { ChecklistCardView } from "./ChecklistCard";
import { ContextActionBarView } from "./ContextActionBar";
import { CTABannerView } from "./CTABanner";
import { GlassCardView } from "./GlassCard";
import { OrbitCarouselView } from "./OrbitCarousel";
import { CylinderCarouselView } from "./CylinderCarousel";
import { InspectorPanelView } from "./InspectorPanel";
import { CardFan3DView } from "./CardFan3D";
import { ParallaxLayerView } from "./ParallaxLayer";
import { TiltStage3DView } from "./TiltStage3D";
import { VariableTypeView } from "./VariableType";
import { EchoTypeStackView } from "./EchoTypeStack";
import { WaveTextView } from "./WaveText";
import { MaskRevealTextView } from "./MaskRevealText";
import { MotionTrailShapeView } from "./MotionTrailShape";
import { SwissGridFrameView } from "./SwissGridFrame";
import { KineticCounterView } from "./KineticCounter";
import { StaggeredGridMaskView } from "./StaggeredGridMask";
import { MicroLoaderView } from "./MicroLoader";
import { LowerThirdView } from "./LowerThird";
import { ChapterCardView } from "./ChapterCard";
import { HookBannerView } from "./HookBanner";
import { WordHighlightCaptionsView } from "./WordHighlightCaptions";
import { ProgressRibbonView } from "./ProgressRibbon";
import { PiPFrameView } from "./PiPFrame";
import { SplitScreenClipView } from "./SplitScreenClip";
import { SocialProofCardView } from "./SocialProofCard";
import { WatermarkBadgeView } from "./WatermarkBadge";
import { useClickTargets, useSceneTime } from "./context";
import { computeExitStyle, computeIdleMotion } from "./surface";
import { buildScopedPartsCss } from "../../lang/parts";

function getWrapperBaseStyle(node: ComponentNode): CSSProperties {
  switch (node.kind) {
    case "Badge":
    case "Icon":
    case "MetricCounter":
    case "SketchAnnotate":
    case "SelectionBox":
      return {
        display: "inline-flex",
        width: "fit-content",
        maxWidth: "100%",
        flexShrink: 0,
      };
    case "KineticText":
    case "RichText":
      return {
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
      };
    case "CommandPill":
      return {
        width: "fit-content",
        maxWidth: "100%",
      };
    case "DeviceFrame":
      return {
        width: "fit-content",
        maxWidth: "100%",
        margin: "0 auto",
      };
    case "CenterStack":
      return {
        width: "100%",
        maxWidth: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems:
          node.align === "start"
            ? "flex-start"
            : node.align === "end"
              ? "flex-end"
              : "center",
        minWidth: 0,
        minHeight: 0,
      };
    case "Split":
    case "BentoGrid":
    case "PosterGrid":
      return {
        width: "100%",
        maxWidth: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        minWidth: 0,
        minHeight: 0,
      };
    case "MediaCutout":
      if (node.mode === "background") {
        return {
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 1,
        };
      }
      return {
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
      };
    case "Overlay":
    case "Pin":
      return {
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: node.zIndex,
      };
    case "Callout":
      return {
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 28,
      };
    case "MediaBg":
      return {
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 1,
      };
    case "SparkleMorph":
      return {
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 35,
      };
    case "ContextActionBar":
      return {
        display: "inline-flex",
        width: "fit-content",
        maxWidth: "100%",
        margin: "0 auto",
      };
    case "HorizonBeam":
      return {
        width: "100%",
        maxWidth: "100%",
        pointerEvents: "none",
      };
    case "ProgressRibbon":
    case "PiPFrame":
    case "WatermarkBadge":
      return {
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 44,
      };
    case "MicroLoader":
    case "KineticCounter":
      return {
        display: "inline-flex",
        width: "fit-content",
        maxWidth: "100%",
        margin: "0 auto",
      };
    case "SafeZone":
      return {
        width: "100%",
        height: "100%",
        maxWidth: "100%",
        flex: 1,
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
      };
    default:
      return {
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
      };
  }
}

const TargetIdWrapper: React.FC<{
  node: ComponentNode;
  children: React.ReactNode;
}> = ({ node, children }) => {
  const { localT, parentDelay, inGrid } = useSceneTime();
  const clickTargets = useClickTargets();

  let pressScale = 1;
  if (node.kind !== "CommandPill") {
    for (const target of clickTargets) {
      if (target.targetId !== node.id) continue;
      const s = computeTargetClickPressScale(localT, target.clickAt);
      if (s < pressScale) pressScale = s;
    }
  }

  const hasBaseTiming = "delay" in node && "duration" in node;
  const effectiveDelay = hasBaseTiming ? parentDelay + (inGrid ? 0 : node.delay) : parentDelay;
  const enterDoneAt = hasBaseTiming ? effectiveDelay + node.duration : effectiveDelay;
  const exitAt = "exitAt" in node ? node.exitAt : undefined;
  const exitType = "exit" in node ? node.exit : undefined;
  const exitDuration = "exitDuration" in node ? node.exitDuration : undefined;
  const idleType = "idle" in node ? node.idle : undefined;

  const exitStyle = computeExitStyle(localT, exitAt, exitType, exitDuration);
  const idleStyle = computeIdleMotion(idleType, localT, enterDoneAt);

  const transforms: string[] = [];
  if (pressScale !== 1) transforms.push(`scale(${pressScale})`);
  if (idleStyle.transform) transforms.push(idleStyle.transform);
  if (exitStyle.transform) transforms.push(exitStyle.transform);

  const combinedOpacity =
    exitStyle.opacity !== 1 || idleStyle.opacity !== 1
      ? Number((exitStyle.opacity * idleStyle.opacity).toFixed(4))
      : undefined;

  const baseStyle = getWrapperBaseStyle(node);
  const pos = "offset" in node ? node.offset : undefined;
  if (pos) {
    if (pos.x !== undefined || pos.y !== undefined) {
      const tx = typeof pos.x === "number" ? `${pos.x}px` : pos.x ?? "0px";
      const ty = typeof pos.y === "number" ? `${pos.y}px` : pos.y ?? "0px";
      transforms.push(`translate3d(${tx}, ${ty}, 0)`);
    }
    if (pos.scale !== undefined) {
      transforms.push(`scale(${pos.scale})`);
    }
  }
  const nodeOpacity = "opacity" in node ? node.opacity : undefined;
  const nodeColor = "color" in node ? node.color : undefined;
  const nodeBg = "background" in node ? node.background : undefined;
  const nodeBorder = "border" in node ? node.border : undefined;
  const nodeShadow = "shadow" in node ? node.shadow : undefined;
  const finalOpacity =
    nodeOpacity !== undefined
      ? Number(((combinedOpacity ?? 1) * nodeOpacity).toFixed(4))
      : combinedOpacity;

  const style: CSSProperties = {
    ...baseStyle,
    ...(transforms.length > 0
      ? { transform: transforms.join(" "), transformOrigin: "center center" }
      : {}),
    ...(finalOpacity !== undefined ? { opacity: finalOpacity } : {}),
    ...(nodeColor !== undefined ? { color: nodeColor } : {}),
    ...(nodeBg === false
      ? { background: "transparent", backgroundColor: "transparent" }
      : typeof nodeBg === "string"
        ? { background: nodeBg }
        : {}),
    ...(nodeBorder === false
      ? { border: "none" }
      : typeof nodeBorder === "string"
        ? { border: nodeBorder }
        : {}),
    ...(nodeShadow === false
      ? { boxShadow: "none" }
      : typeof nodeShadow === "string"
        ? { boxShadow: nodeShadow }
        : {}),
    ...(pos?.zIndex !== undefined ? { zIndex: pos.zIndex } : {}),
    ...(exitStyle.filter ? { filter: exitStyle.filter } : {}),
    ...(exitStyle.pointerEvents ? { pointerEvents: exitStyle.pointerEvents } : {}),
  };

  const morphId = "morphId" in node ? node.morphId : undefined;
  const parts = "parts" in node ? node.parts : undefined;
  const scopedPartsCss = parts ? buildScopedPartsCss(node.id, parts) : "";

  return (
    <div
      data-kintax-id={node.id}
      data-morph-id={morphId || undefined}
      data-click-scale={pressScale !== 1 ? String(pressScale) : undefined}
      data-exit-active={exitStyle.active ? "true" : undefined}
      data-idle={idleType && idleType !== "none" ? idleType : undefined}
      data-has-parts={scopedPartsCss ? "true" : undefined}
      style={style}
    >
      {scopedPartsCss ? (
        <style data-parts-style={node.id}>{scopedPartsCss}</style>
      ) : null}
      {children}
    </div>
  );
};

/**
 * Complete recursive AST-to-React renderer registry for all OpenUI Lang v2.5 nodes.
 */
export const RendererRegistry: React.FC<{ node: ComponentNode }> = ({
  node,
}) => {
  switch (node.kind) {
    case "Camera":
      return <CameraRig node={node}>{null}</CameraRig>;
    case "Backdrop":
      return <BackdropRenderer node={node} />;
    case "SubtitleTrack":
      return <SubtitleTrackView node={node} useGlobalClock={false} />;
    case "GlowOrb":
      return <GlowOrbView node={node} />;
    case "CursorClick":
    case "CursorDrag":
      // Scene.tsx always renders all scene cursors in the top-level overlay pass.
      return null;
    case "CenterStack":
      return (
        <TargetIdWrapper node={node}>
          <CenterStackView node={node} />
        </TargetIdWrapper>
      );
    case "Split":
      return (
        <TargetIdWrapper node={node}>
          <SplitView node={node} />
        </TargetIdWrapper>
      );
    case "BentoGrid":
      return (
        <TargetIdWrapper node={node}>
          <BentoGridView node={node} />
        </TargetIdWrapper>
      );
    case "PosterGrid":
      return (
        <TargetIdWrapper node={node}>
          <PosterGridView node={node} />
        </TargetIdWrapper>
      );
    case "KineticText":
      return (
        <TargetIdWrapper node={node}>
          <KineticTextView node={node} />
        </TargetIdWrapper>
      );
    case "Badge":
      return (
        <TargetIdWrapper node={node}>
          <BadgeView node={node} />
        </TargetIdWrapper>
      );
    case "Ticker":
      return (
        <TargetIdWrapper node={node}>
          <TickerView node={node} />
        </TargetIdWrapper>
      );
    case "MediaCutout":
      return (
        <TargetIdWrapper node={node}>
          <MediaCutoutView node={node} />
        </TargetIdWrapper>
      );
    case "MetricCounter":
      return (
        <TargetIdWrapper node={node}>
          <MetricCounterView node={node} />
        </TargetIdWrapper>
      );
    case "Chart":
      return (
        <TargetIdWrapper node={node}>
          <ChartView node={node} />
        </TargetIdWrapper>
      );
    case "DeviceFrame":
      return (
        <TargetIdWrapper node={node}>
          <DeviceFrameView node={node} />
        </TargetIdWrapper>
      );
    case "CodeBlock":
      return (
        <TargetIdWrapper node={node}>
          <CodeBlockView node={node} />
        </TargetIdWrapper>
      );
    case "SketchAnnotate":
      return (
        <TargetIdWrapper node={node}>
          <SketchAnnotateView node={node} />
        </TargetIdWrapper>
      );
    case "VideoClip":
      return (
        <TargetIdWrapper node={node}>
          <VideoClipView node={node} />
        </TargetIdWrapper>
      );
    case "NodeFlow":
      return (
        <TargetIdWrapper node={node}>
          <NodeFlowView node={node} />
        </TargetIdWrapper>
      );
    case "TimelineUI":
      return (
        <TargetIdWrapper node={node}>
          <TimelineUIView node={node} />
        </TargetIdWrapper>
      );
    case "VectorStage":
      return (
        <TargetIdWrapper node={node}>
          <VectorStageView node={node} />
        </TargetIdWrapper>
      );
    case "AudioWave":
      return (
        <TargetIdWrapper node={node}>
          <AudioWaveView node={node} />
        </TargetIdWrapper>
      );
    case "ChatBubble":
      return (
        <TargetIdWrapper node={node}>
          <ChatBubbleView node={node} />
        </TargetIdWrapper>
      );
    case "CompareSplit":
      return (
        <TargetIdWrapper node={node}>
          <CompareSplitView node={node} />
        </TargetIdWrapper>
      );
    case "Overlay":
      return (
        <TargetIdWrapper node={node}>
          <OverlayView node={node} />
        </TargetIdWrapper>
      );
    case "Pin":
      return (
        <TargetIdWrapper node={node}>
          <PinView node={node} />
        </TargetIdWrapper>
      );
    case "SafeZone":
      return (
        <TargetIdWrapper node={node}>
          <SafeZoneView node={node} />
        </TargetIdWrapper>
      );
    case "Icon":
      return (
        <TargetIdWrapper node={node}>
          <IconView node={node} />
        </TargetIdWrapper>
      );
    case "LogoRow":
      return (
        <TargetIdWrapper node={node}>
          <LogoRowView node={node} />
        </TargetIdWrapper>
      );
    case "CommandPill":
      return (
        <TargetIdWrapper node={node}>
          <CommandPillView node={node} />
        </TargetIdWrapper>
      );
    case "RichText":
      return (
        <TargetIdWrapper node={node}>
          <RichTextView node={node} />
        </TargetIdWrapper>
      );
    case "PromptBox":
      return (
        <TargetIdWrapper node={node}>
          <PromptBoxView node={node} />
        </TargetIdWrapper>
      );
    case "SelectionBox":
      return (
        <TargetIdWrapper node={node}>
          <SelectionBoxView node={node} />
        </TargetIdWrapper>
      );
    case "DepthStack":
      return (
        <TargetIdWrapper node={node}>
          <DepthStackView node={node} />
        </TargetIdWrapper>
      );
    case "Callout":
      return (
        <TargetIdWrapper node={node}>
          <CalloutView node={node} />
        </TargetIdWrapper>
      );
    case "MediaBg":
      return (
        <TargetIdWrapper node={node}>
          <MediaBgView node={node} />
        </TargetIdWrapper>
      );
    case "AudioCue":
      return null;
    case "NeonBorderBox":
      return (
        <TargetIdWrapper node={node}>
          <NeonBorderBoxView node={node} />
        </TargetIdWrapper>
      );
    case "AIGlowPrompt":
      return (
        <TargetIdWrapper node={node}>
          <AIGlowPromptView node={node} />
        </TargetIdWrapper>
      );
    case "SparkleMorph":
      return (
        <TargetIdWrapper node={node}>
          <SparkleMorphView node={node} />
        </TargetIdWrapper>
      );
    case "HorizonBeam":
      return (
        <TargetIdWrapper node={node}>
          <HorizonBeamView node={node} />
        </TargetIdWrapper>
      );
    case "ChecklistCard":
      return (
        <TargetIdWrapper node={node}>
          <ChecklistCardView node={node} />
        </TargetIdWrapper>
      );
    case "ContextActionBar":
      return (
        <TargetIdWrapper node={node}>
          <ContextActionBarView node={node} />
        </TargetIdWrapper>
      );
    case "CTABanner":
      return (
        <TargetIdWrapper node={node}>
          <CTABannerView node={node} />
        </TargetIdWrapper>
      );
    case "GlassCard":
      return (
        <TargetIdWrapper node={node}>
          <GlassCardView node={node} />
        </TargetIdWrapper>
      );
    case "OrbitCarousel":
      return (
        <TargetIdWrapper node={node}>
          <OrbitCarouselView node={node} />
        </TargetIdWrapper>
      );
    case "CylinderCarousel":
      return (
        <TargetIdWrapper node={node}>
          <CylinderCarouselView node={node} />
        </TargetIdWrapper>
      );
    case "InspectorPanel":
      return (
        <TargetIdWrapper node={node}>
          <InspectorPanelView node={node} />
        </TargetIdWrapper>
      );
    case "CardFan3D":
      return (
        <TargetIdWrapper node={node}>
          <CardFan3DView node={node} />
        </TargetIdWrapper>
      );
    case "ParallaxLayer":
      return (
        <TargetIdWrapper node={node}>
          <ParallaxLayerView node={node} />
        </TargetIdWrapper>
      );
    case "TiltStage3D":
      return (
        <TargetIdWrapper node={node}>
          <TiltStage3DView node={node} />
        </TargetIdWrapper>
      );
    case "VariableType":
      return (
        <TargetIdWrapper node={node}>
          <VariableTypeView node={node} />
        </TargetIdWrapper>
      );
    case "EchoTypeStack":
      return (
        <TargetIdWrapper node={node}>
          <EchoTypeStackView node={node} />
        </TargetIdWrapper>
      );
    case "WaveText":
      return (
        <TargetIdWrapper node={node}>
          <WaveTextView node={node} />
        </TargetIdWrapper>
      );
    case "MaskRevealText":
      return (
        <TargetIdWrapper node={node}>
          <MaskRevealTextView node={node} />
        </TargetIdWrapper>
      );
    case "MotionTrailShape":
      return (
        <TargetIdWrapper node={node}>
          <MotionTrailShapeView node={node} />
        </TargetIdWrapper>
      );
    case "SwissGridFrame":
      return (
        <TargetIdWrapper node={node}>
          <SwissGridFrameView node={node} />
        </TargetIdWrapper>
      );
    case "KineticCounter":
      return (
        <TargetIdWrapper node={node}>
          <KineticCounterView node={node} />
        </TargetIdWrapper>
      );
    case "StaggeredGridMask":
      return (
        <TargetIdWrapper node={node}>
          <StaggeredGridMaskView node={node} />
        </TargetIdWrapper>
      );
    case "MicroLoader":
      return (
        <TargetIdWrapper node={node}>
          <MicroLoaderView node={node} />
        </TargetIdWrapper>
      );
    case "LowerThird":
      return (
        <TargetIdWrapper node={node}>
          <LowerThirdView node={node} />
        </TargetIdWrapper>
      );
    case "ChapterCard":
      return (
        <TargetIdWrapper node={node}>
          <ChapterCardView node={node} />
        </TargetIdWrapper>
      );
    case "HookBanner":
      return (
        <TargetIdWrapper node={node}>
          <HookBannerView node={node} />
        </TargetIdWrapper>
      );
    case "WordHighlightCaptions":
      return (
        <TargetIdWrapper node={node}>
          <WordHighlightCaptionsView node={node} />
        </TargetIdWrapper>
      );
    case "ProgressRibbon":
      return (
        <TargetIdWrapper node={node}>
          <ProgressRibbonView node={node} />
        </TargetIdWrapper>
      );
    case "PiPFrame":
      return (
        <TargetIdWrapper node={node}>
          <PiPFrameView node={node} />
        </TargetIdWrapper>
      );
    case "SplitScreenClip":
      return (
        <TargetIdWrapper node={node}>
          <SplitScreenClipView node={node} />
        </TargetIdWrapper>
      );
    case "SocialProofCard":
      return (
        <TargetIdWrapper node={node}>
          <SocialProofCardView node={node} />
        </TargetIdWrapper>
      );
    case "WatermarkBadge":
      return (
        <TargetIdWrapper node={node}>
          <WatermarkBadgeView node={node} />
        </TargetIdWrapper>
      );
    default: {
      const _exhaustive: never = node;
      return _exhaustive ? null : null;
    }
  }
};

export const RendererRegistryList: React.FC<{ nodes: ComponentNode[] }> = ({
  nodes,
}) => {
  return (
    <>
      {nodes.map((child) => (
        <RendererRegistry key={child.id} node={child} />
      ))}
    </>
  );
};
