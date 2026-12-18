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
import { useClickTargets, useSceneTime } from "./context";
import { computeExitStyle, computeIdleMotion } from "./surface";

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
  const style: CSSProperties = {
    ...baseStyle,
    ...(transforms.length > 0
      ? { transform: transforms.join(" "), transformOrigin: "center center" }
      : {}),
    ...(combinedOpacity !== undefined ? { opacity: combinedOpacity } : {}),
    ...(exitStyle.filter ? { filter: exitStyle.filter } : {}),
    ...(exitStyle.pointerEvents ? { pointerEvents: exitStyle.pointerEvents } : {}),
  };

  return (
    <div
      data-kintax-id={node.id}
      data-click-scale={pressScale !== 1 ? String(pressScale) : undefined}
      data-exit-active={exitStyle.active ? "true" : undefined}
      data-idle={idleType && idleType !== "none" ? idleType : undefined}
      style={style}
    >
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
