import React from "react";
import type { CSSProperties } from "react";
import type { ComponentNode } from "../../lang/types";
import { AudioWaveView } from "./AudioWave";
import { BackdropRenderer } from "./Backdrop";
import { BadgeView } from "./Badge";
import { CameraRig } from "./Camera";
import { ChartView } from "./Chart";
import { ChatBubbleView } from "./ChatBubble";
import { CodeBlockView } from "./CodeBlock";
import { CompareSplitView } from "./CompareSplit";
import {
  CursorClickView,
  computeTargetClickPressScale,
} from "./CursorClick";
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
import { OverlayView } from "./Overlay";
import { PinView } from "./Pin";
import { SafeZoneView } from "./SafeZone";
import { SketchAnnotateView } from "./SketchAnnotate";
import { SubtitleTrackView } from "./SubtitleTrack";
import { TickerView } from "./Ticker";
import { TimelineUIView } from "./TimelineUI";
import { VectorStageView } from "./VectorStage";
import { VideoClipView } from "./VideoClip";
import { useClickTargets, useSceneTime } from "./context";

function getWrapperBaseStyle(node: ComponentNode): CSSProperties {
  switch (node.kind) {
    case "Badge":
    case "MetricCounter":
    case "SketchAnnotate":
      return {
        display: "inline-flex",
        width: "fit-content",
        maxWidth: "100%",
        flexShrink: 0,
      };
    case "KineticText":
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
  const { localT } = useSceneTime();
  const clickTargets = useClickTargets();

  let pressScale = 1;
  for (const target of clickTargets) {
    if (target.targetId !== node.id) continue;
    const s = computeTargetClickPressScale(localT, target.clickAt);
    if (s < pressScale) pressScale = s;
  }

  const baseStyle = getWrapperBaseStyle(node);
  const style: CSSProperties =
    pressScale !== 1
      ? {
          ...baseStyle,
          transform: `scale(${pressScale})`,
          transformOrigin: "center center",
        }
      : baseStyle;

  return (
    <div
      data-kintax-id={node.id}
      data-click-scale={pressScale !== 1 ? String(pressScale) : undefined}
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
  const { hideTreeCursor } = useSceneTime();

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
      return hideTreeCursor ? null : <CursorClickView node={node} />;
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
