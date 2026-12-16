import React from "react";
import type { ComponentNode } from "../../lang/types";
import { BackdropRenderer } from "./Backdrop";
import { BadgeView } from "./Badge";
import { CameraRig } from "./Camera";
import { ChartView } from "./Chart";
import { CodeBlockView } from "./CodeBlock";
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
import { SketchAnnotateView } from "./SketchAnnotate";
import { SubtitleTrackView } from "./SubtitleTrack";
import { TickerView } from "./Ticker";
import { VideoClipView } from "./VideoClip";

/**
 * Complete recursive AST-to-React renderer registry for all OpenUI Lang v2 nodes.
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
