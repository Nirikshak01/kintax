import React from "react";
import type { ComponentNode } from "../../lang/types";
import { AudioWaveView } from "./AudioWave";
import { BackdropRenderer } from "./Backdrop";
import { BadgeView } from "./Badge";
import { CameraRig } from "./Camera";
import { ChartView } from "./Chart";
import { ChatBubbleView } from "./ChatBubble";
import { CodeBlockView } from "./CodeBlock";
import { CompareSplitView } from "./CompareSplit";
import { CursorClickView } from "./CursorClick";
import { DeviceFrameView } from "./DeviceFrame";
import { GlowOrbView } from "./GlowOrb";
import { KineticTextView } from "./KineticText";
import {
  BentoGridView,
  CenterStackView,
  PosterGridView,
  SplitView,
} from "./Layouts";
import { MediaCutoutView } from "./MediaCutout";
import { MetricCounterView } from "./MetricCounter";
import { NodeFlowView } from "./NodeFlow";
import { SketchAnnotateView } from "./SketchAnnotate";
import { SubtitleTrackView } from "./SubtitleTrack";
import { TickerView } from "./Ticker";
import { TimelineUIView } from "./TimelineUI";
import { VectorStageView } from "./VectorStage";
import { VideoClipView } from "./VideoClip";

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
    case "CenterStack":
      return <CenterStackView node={node} />;
    case "Split":
      return <SplitView node={node} />;
    case "BentoGrid":
      return <BentoGridView node={node} />;
    case "PosterGrid":
      return <PosterGridView node={node} />;
    case "KineticText":
      return <KineticTextView node={node} />;
    case "Badge":
      return <BadgeView node={node} />;
    case "Ticker":
      return <TickerView node={node} />;
    case "SubtitleTrack":
      return <SubtitleTrackView node={node} useGlobalClock={false} />;
    case "MediaCutout":
      return <MediaCutoutView node={node} />;
    case "MetricCounter":
      return <MetricCounterView node={node} />;
    case "Chart":
      return <ChartView node={node} />;
    case "DeviceFrame":
      return <DeviceFrameView node={node} />;
    case "CodeBlock":
      return <CodeBlockView node={node} />;
    case "SketchAnnotate":
      return <SketchAnnotateView node={node} />;
    case "GlowOrb":
      return <GlowOrbView node={node} />;
    case "VideoClip":
      return <VideoClipView node={node} />;
    case "CursorClick":
      return <CursorClickView node={node} />;
    case "NodeFlow":
      return <NodeFlowView node={node} />;
    case "TimelineUI":
      return <TimelineUIView node={node} />;
    case "VectorStage":
      return <VectorStageView node={node} />;
    case "AudioWave":
      return <AudioWaveView node={node} />;
    case "ChatBubble":
      return <ChatBubbleView node={node} />;
    case "CompareSplit":
      return <CompareSplitView node={node} />;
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
