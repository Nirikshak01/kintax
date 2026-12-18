import React from "react";
import type { CompiledScene, TransitionType } from "../../lang/types";
import { clamp, getVelocityBlur } from "../core/physics";
import { getAspectClassName, useClock } from "../core/clock";
import { SceneView, type SceneRole } from "./Scene";
import { SubtitleTrackView } from "./SubtitleTrack";
import {
  ProEffectsLayer,
  computeGlitchBurstChromaticPx,
  computeProEffectWrapperStyle,
} from "./ProEffectsLayer";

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
  const postFx = timeline?.postFx;
  const activeEntries = resolveActiveScenes(scenes, t);
  const hasGlobalSubtitles = Boolean(
    timeline?.subtitles && timeline.subtitles.cues.length > 0
  );

  // Compute deterministic directional velocity blur & flash-slam chromatic spike
  let blurX = 0;
  let blurY = 0;
  let flashPeak = 0;
  let glitchTransPx = 0;

  for (const entry of activeEntries) {
    if (entry.role === "incoming" && entry.transitionProgress < 1) {
      const p = entry.transitionProgress;
      if (
        entry.transitionType === "whip-left" ||
        entry.transitionType === "whip-right"
      ) {
        blurX = Math.max(blurX, getVelocityBlur(p));
      } else if (
        entry.transitionType === "whip-up" ||
        entry.transitionType === "whip-down"
      ) {
        blurY = Math.max(blurY, getVelocityBlur(p));
      } else if (
        entry.transitionType === "flash-slam" &&
        p >= 0.35 &&
        p <= 0.65
      ) {
        flashPeak = Math.max(
          flashPeak,
          Math.sin(((p - 0.35) / 0.3) * Math.PI)
        );
      } else if (entry.transitionType === "rgb-glitch-cut") {
        glitchTransPx = Math.max(
          glitchTransPx,
          Math.sin(Math.PI * p) * 5.2
        );
      }
    }
  }

  const burstPx = Math.max(
    computeGlitchBurstChromaticPx(postFx?.effects, t),
    ...activeEntries.map((e) =>
      computeGlitchBurstChromaticPx(e.scene.effects, t - e.scene.startTime)
    )
  );
  const baseChromatic = clamp(postFx?.chromatic ?? 0, 0, 1);
  const chromaticPx = Number(
    (baseChromatic * 3.5 + flashPeak * 4.5 + glitchTransPx + burstPx).toFixed(2)
  );
  const chromaticActive = chromaticPx > 0.05;
  const globalWrapperEffect = computeProEffectWrapperStyle(
    postFx?.effects,
    t,
    timeline?.duration ?? 4
  );

  const bloomIntensity = clamp(postFx?.bloom ?? 0, 0, 1);
  const vignetteOpacity = postFx?.vignette !== undefined ? clamp(postFx.vignette, 0, 1) : 0;
  const grainOpacity =
    postFx?.grain !== undefined ? clamp(postFx.grain, 0, 1) : undefined;
  const hasLetterbox = postFx?.letterbox === true;

  return (
    <div
      data-kintax-stage=""
      data-theme={theme}
      data-aspect={aspect}
      data-letterbox={hasLetterbox ? "true" : "false"}
      data-has-captions={hasGlobalSubtitles ? "true" : "false"}
      className={`kintax-stage ${getAspectClassName(aspect)} ${className}`.trim()}
      style={themeTokens.cssVars}
    >
      {/* Deterministic SVG Filter Defs for Velocity Blur & RGB Chromatic Aberration */}
      <svg
        width="0"
        height="0"
        data-audit-ignore="true"
        aria-hidden="true"
        style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}
      >
        <defs>
          <filter id="kx-blur-x" x="-15%" y="0%" width="130%" height="100%">
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={`${blurX.toFixed(2)} 0`}
            />
          </filter>
          <filter id="kx-blur-y" x="0%" y="-15%" width="100%" height="130%">
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={`0 ${blurY.toFixed(2)}`}
            />
          </filter>
          <filter id="kx-chromatic" x="-5%" y="-5%" width="110%" height="110%">
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
              result="redOnly"
            />
            <feOffset
              in="redOnly"
              dx={chromaticPx}
              dy="0"
              result="redShifted"
            />
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
              result="greenOnly"
            />
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
              result="blueOnly"
            />
            <feOffset
              in="blueOnly"
              dx={-chromaticPx}
              dy="0"
              result="blueShifted"
            />
            <feBlend in="redShifted" in2="greenOnly" mode="screen" result="rg" />
            <feBlend in="rg" in2="blueShifted" mode="screen" />
          </filter>
        </defs>
      </svg>

      <div
        style={{
          position: "absolute",
          inset: 0,
          filter:
            [
              chromaticActive ? "url(#kx-chromatic)" : "",
              globalWrapperEffect.filter ? String(globalWrapperEffect.filter) : "",
            ]
              .filter(Boolean)
              .join(" ") || undefined,
          clipPath: globalWrapperEffect.clipPath,
        }}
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
              hasLetterbox={hasLetterbox}
              zIndex={entry.zIndex}
            />
          ))
        )}
      </div>

      {timeline?.subtitles && (
        <SubtitleTrackView node={timeline.subtitles} useGlobalClock={true} />
      )}

      {/* Global PostFX & Pro Effects Layers (all pointer-events: none) */}
      <ProEffectsLayer
        effects={postFx?.effects}
        t={t}
        duration={timeline?.duration ?? 4}
        zIndexBase={37}
        scope="stage"
      />
      {bloomIntensity > 0 && (
        <div
          data-postfx-bloom="true"
          data-audit-ignore="true"
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 38,
            mixBlendMode: "screen",
            opacity: Number((bloomIntensity * 0.45).toFixed(3)),
            background:
              "radial-gradient(ellipse 75% 65% at 50% 48%, var(--kx-bloom, var(--kx-highlight)) 0%, transparent 72%)",
          }}
        />
      )}

      {vignetteOpacity > 0 && (
        <div
          className="kx-vignette"
          data-postfx-vignette="true"
          data-audit-ignore="true"
          aria-hidden="true"
          style={{ zIndex: 39, opacity: vignetteOpacity }}
        />
      )}

      <div
        className="kx-grain"
        data-audit-ignore="true"
        aria-hidden="true"
        style={grainOpacity !== undefined ? { opacity: grainOpacity } : undefined}
      />

      {hasLetterbox && (
        <>
          <div
            className="kx-letterbox-bar"
            data-postfx-letterbox="top"
            data-audit-ignore="true"
            aria-hidden="true"
            style={{ top: 0, height: "8cqh" }}
          />
          <div
            className="kx-letterbox-bar"
            data-postfx-letterbox="bottom"
            data-audit-ignore="true"
            aria-hidden="true"
            style={{ bottom: 0, height: "8cqh" }}
          />
        </>
      )}
    </div>
  );
};
