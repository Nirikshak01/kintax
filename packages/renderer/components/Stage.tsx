import React from "react";
import type { CompiledScene, TransitionType } from "../../lang/types";
import { clamp } from "../core/physics";
import { getAspectClassName, useClock } from "../core/clock";
import { SceneView, type SceneRole } from "./Scene";
import { SubtitleTrackView } from "./SubtitleTrack";

export interface ActiveSceneEntry {
  scene: CompiledScene;
  role: SceneRole;
  transitionProgress: number;
  transitionType: TransitionType;
  zIndex: number;
}

/**
 * Pure resolver determining which scene(s) are active at timestamp `t`.
 * When `t` falls inside a transition overlap window [curr.startTime, prev.endTime),
 * returns BOTH outgoing and incoming scenes; once p === 1, returns only incoming as "sole".
 */
export function resolveActiveScenes(
  scenes: CompiledScene[],
  t: number
): ActiveSceneEntry[] {
  if (scenes.length === 0) return [];

  const totalEnd = scenes[scenes.length - 1].endTime;
  const clampedT = clamp(t, 0, Math.max(0, totalEnd));

  // Check transition overlap between consecutive scenes [curr.startTime, prev.endTime)
  for (let i = 1; i < scenes.length; i++) {
    const prev = scenes[i - 1];
    const curr = scenes[i];
    const overlap = prev.endTime - curr.startTime;

    if (
      overlap > 0.0001 &&
      curr.transition !== "cut" &&
      clampedT >= curr.startTime &&
      clampedT < prev.endTime
    ) {
      const p = clamp((clampedT - curr.startTime) / overlap, 0, 1);
      return [
        {
          scene: prev,
          role: "outgoing",
          transitionProgress: p,
          transitionType: curr.transition,
          zIndex: 1,
        },
        {
          scene: curr,
          role: "incoming",
          transitionProgress: p,
          transitionType: curr.transition,
          zIndex: 2,
        },
      ];
    }
  }

  // Otherwise find single active scene (prefer latest matching scene at boundary)
  for (let i = scenes.length - 1; i >= 0; i--) {
    const s = scenes[i];
    if (clampedT >= s.startTime && clampedT <= s.endTime) {
      // Optional scene-0 intro transition
      if (
        i === 0 &&
        s.transition !== "cut" &&
        s.transitionDuration > 0 &&
        clampedT < s.transitionDuration
      ) {
        const p = clamp(clampedT / s.transitionDuration, 0, 1);
        return [
          {
            scene: s,
            role: p >= 1 ? "sole" : "incoming",
            transitionProgress: p,
            transitionType: s.transition,
            zIndex: 1,
          },
        ];
      }

      return [
        {
          scene: s,
          role: "sole",
          transitionProgress: 1,
          transitionType: "cut",
          zIndex: 1,
        },
      ];
    }
  }

  // Fallback to last scene if clamped at end
  const last = scenes[scenes.length - 1];
  return [
    {
      scene: last,
      role: "sole",
      transitionProgress: 1,
      transitionType: "cut",
      zIndex: 1,
    },
  ];
}

export interface StageProps {
  className?: string;
}

export const Stage: React.FC<StageProps> = ({ className = "" }) => {
  const { t, aspect, theme, themeTokens, timeline } = useClock();

  const scenes = timeline?.scenes ?? [];
  const activeEntries = resolveActiveScenes(scenes, t);
  const hasGlobalSubtitles = Boolean(
    timeline?.subtitles && timeline.subtitles.cues.length > 0
  );

  return (
    <div
      data-kintax-stage=""
      data-theme={theme}
      data-aspect={aspect}
      className={`kintax-stage ${getAspectClassName(aspect)} ${className}`.trim()}
      style={themeTokens.cssVars}
    >
      {activeEntries.length === 0 ? (
        <div
          className="kx-scene-layer"
          style={{
            backgroundColor: "var(--kx-bg)",
            color: "var(--kx-muted)",
            fontSize: "var(--kx-text-body)",
            fontFamily: "var(--kx-font-mono)",
          }}
        >
          <span>No scenes compiled yet</span>
        </div>
      ) : (
        activeEntries.map((entry) => (
          <SceneView
            key={entry.scene.id}
            scene={entry.scene}
            role={entry.role}
            transitionProgress={entry.transitionProgress}
            transitionType={entry.transitionType}
            hasGlobalSubtitles={hasGlobalSubtitles}
            zIndex={entry.zIndex}
          />
        ))
      )}

      {timeline?.subtitles && (
        <SubtitleTrackView node={timeline.subtitles} useGlobalClock={true} />
      )}

      <div className="kx-grain" aria-hidden="true" />
    </div>
  );
};
