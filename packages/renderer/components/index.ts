export { Stage, resolveActiveScenes, type ActiveSceneEntry } from "./Stage";
export {
  SceneView,
  getTransitionStyles,
  type SceneRole,
  type TransitionStyleResult,
} from "./Scene";
export {
  SceneContext,
  ClickTargetsContext,
  useClickTargets,
  useSceneTime,
  useAutoFitText,
  computeAutoFitFontSize,
  resolveAssetSrc,
  type ClickTargetTiming,
} from "./context";
export {
  CameraRig,
  computeCameraTransform,
  computeCameraFollowTransform,
  type CameraFollowGeometry,
} from "./Camera";
export {
  OverlayView,
  computeOverlayPlacement,
  type OverlayPlacement,
} from "./Overlay";
export {
  PinView,
  computePinPosition,
  type PinBoxSize,
  type PinCoordsPct,
} from "./Pin";
export { SafeZoneView } from "./SafeZone";
export { BackdropRenderer } from "./Backdrop";
export {
  CenterStackView,
  SplitView,
  BentoGridView,
  PosterGridView,
} from "./Layouts";
export { KineticTextView } from "./KineticText";
export { BadgeView } from "./Badge";
export { TickerView } from "./Ticker";
export { SubtitleTrackView } from "./SubtitleTrack";
export { MediaCutoutView } from "./MediaCutout";
export { MetricCounterView } from "./MetricCounter";
export { ChartView } from "./Chart";
export { DeviceFrameView } from "./DeviceFrame";
export { CodeBlockView } from "./CodeBlock";
export {
  SketchAnnotateView,
  buildSketchPaths,
  hashStringToSeed,
} from "./SketchAnnotate";
export { GlowOrbView } from "./GlowOrb";
export { VideoClipView } from "./VideoClip";
export {
  CursorClickView,
  computeCursorClickState,
  computeTargetAnchorPct,
  computeTargetClickPressScale,
  renderCursorGlyph,
  renderCursorNameTag,
  type CursorClickState,
  type RectLike,
  type StagePointPct,
} from "./CursorClick";
export {
  CursorDragView,
  computeCursorDragState,
  type CursorDragPhase,
  type CursorDragState,
} from "./CursorDrag";
export {
  resolveTarget,
  partId,
  PART_MAP,
  parseTargetRef,
  getValidPartsForNode,
  getSubTargetIdsForNode,
} from "./targets";
export {
  NodeFlowView,
  computeNodeFlowState,
  type NodeFlowState,
} from "./NodeFlow";
export { TimelineUIView, computeTimelinePlayhead } from "./TimelineUI";
export {
  VectorStageView,
  computeVectorStageMetrics,
  type VectorStageMetrics,
} from "./VectorStage";
export { AudioWaveView, computeAudioWaveLevels } from "./AudioWave";
export {
  ChatBubbleView,
  computeChatBubbleState,
  type ChatBubbleState,
} from "./ChatBubble";
export { CompareSplitView, computeCompareSplitRatio } from "./CompareSplit";
export {
  IconView,
  resolveIconComponent,
  computeIconAnimTransform,
} from "./Icon";
export { LogoRowView } from "./LogoRow";
export {
  CommandPillView,
  computeCommandPillState,
  resolveCommandPillLayout,
  type CommandPillState,
} from "./CommandPill";
export {
  RichTextView,
  parseRichTextTokens,
  type RichTextToken,
  type RichTokenKind,
} from "./RichText";
export {
  PromptBoxView,
  computePromptBoxState,
  type PromptBoxState,
} from "./PromptBox";
export {
  SelectionBoxView,
  computeSelectionBoxResizeScale,
  computeSelectionBoxChromeOpacity,
} from "./SelectionBox";
export {
  DepthStackView,
  computeDepthStackLayers,
  type DepthStackLayer,
} from "./DepthStack";
export {
  CalloutView,
  computeCalloutGeometry,
  computeCalloutProgress,
  type CalloutGeometry,
  type CalloutProgress,
} from "./Callout";
export { MediaBgView, computeMediaBgTransform } from "./MediaBg";
export {
  ProEffectsLayer,
  computeGlitchBurstChromaticPx,
  computeProEffectWrapperStyle,
} from "./ProEffectsLayer";
export { RendererRegistry, RendererRegistryList } from "./RendererRegistry";
export {
  ComponentNodeRenderer,
  ComponentListRenderer,
} from "./ComponentRenderer";
// v3.4.7 Phase 2A — Batch A
export { NeonBorderBoxView, computeNeonBorderState } from "./NeonBorderBox";
export { AIGlowPromptView, computeAIGlowPromptState } from "./AIGlowPrompt";
export { SparkleMorphView, computeSparkleMorphState } from "./SparkleMorph";
export { HorizonBeamView } from "./HorizonBeam";
export { ChecklistCardView } from "./ChecklistCard";
export { ContextActionBarView } from "./ContextActionBar";
export { CTABannerView } from "./CTABanner";
export { GlassCardView } from "./GlassCard";
// v3.4.7 Phase 2A — Batch B
export {
  OrbitCarouselView,
  computeOrbitCarouselItem,
  type OrbitItemState,
} from "./OrbitCarousel";
export {
  CylinderCarouselView,
  computeCylinderCardState,
  type CylinderCardState,
} from "./CylinderCarousel";
export {
  InspectorPanelView,
  computeInspectorControlProgress,
} from "./InspectorPanel";
export { CardFan3DView, computeCardFanActiveIndex } from "./CardFan3D";
export { ParallaxLayerView, computeParallaxOffset } from "./ParallaxLayer";
export { TiltStage3DView, computeTiltStageAngles } from "./TiltStage3D";
// v3.4.7 Phase 2B — Batch C
export { VariableTypeView, computeVariableTypeStyle } from "./VariableType";
export { EchoTypeStackView, computeEchoLayerState } from "./EchoTypeStack";
export { WaveTextView, buildWavePath } from "./WaveText";
export { MaskRevealTextView, computeMaskRevealProgress } from "./MaskRevealText";
export { MotionTrailShapeView, sampleMotionTrailPoint } from "./MotionTrailShape";
export { SwissGridFrameView } from "./SwissGridFrame";
export { KineticCounterView, computeOdometerValue } from "./KineticCounter";
export { StaggeredGridMaskView, computeGridMaskTileOrder } from "./StaggeredGridMask";
// v3.4.7 Phase 2B — Batch D
export { MicroLoaderView, MICRO_LOADER_VARIANTS } from "./MicroLoader";
export { LowerThirdView } from "./LowerThird";
export { ChapterCardView } from "./ChapterCard";
export { HookBannerView } from "./HookBanner";
export { WordHighlightCaptionsView, computeActiveWordIndex } from "./WordHighlightCaptions";
export { ProgressRibbonView } from "./ProgressRibbon";
export { PiPFrameView } from "./PiPFrame";
export { SplitScreenClipView } from "./SplitScreenClip";
export { SocialProofCardView } from "./SocialProofCard";
export { WatermarkBadgeView } from "./WatermarkBadge";
