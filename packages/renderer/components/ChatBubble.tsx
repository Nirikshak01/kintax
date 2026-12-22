import React from "react";
import type { CSSProperties } from "react";
import type { ChatBubbleNode } from "../../lang/types";
import {
  clamp,
  enterStyleToCss,
  getEnterStyle,
  getTypewriterText,
} from "../core/physics";
import { useSceneTime } from "./context";
import { getSurfaceStyle } from "./surface";

export interface ChatBubbleState {
  visiblePrompt: string;
  promptDone: boolean;
  isThinking: boolean;
  thinkingDots: [number, number, number];
  showReply: boolean;
  replyDelay: number;
}

export function computeChatBubbleState(
  node: ChatBubbleNode,
  localT: number,
  parentDelay = 0
): ChatBubbleState {
  const effectiveDelay = parentDelay + node.delay;
  const promptDur = node.typing
    ? clamp(node.prompt.length * 0.025, 0.35, Math.max(0.45, node.duration * 0.85))
    : 0.2;

  const visiblePrompt = node.typing
    ? getTypewriterText(node.prompt, localT, effectiveDelay, promptDur)
    : node.prompt;

  const promptEnd = effectiveDelay + promptDur;
  const promptDone = localT >= promptEnd || !node.typing;

  const thinkDur = node.reply ? 0.5 : 0;
  const replyDelay = promptEnd + thinkDur;
  const isThinking = Boolean(node.reply) && promptDone && localT < replyDelay;

  const d0 = clamp((Math.sin(localT * 9.5) + 1) * 0.5, 0.25, 1);
  const d1 = clamp((Math.sin(localT * 9.5 - 1.2) + 1) * 0.5, 0.25, 1);
  const d2 = clamp((Math.sin(localT * 9.5 - 2.4) + 1) * 0.5, 0.25, 1);

  const showReply = Boolean(node.reply) && localT >= replyDelay;

  return {
    visiblePrompt,
    promptDone,
    isThinking,
    thinkingDots: [
      Number(d0.toFixed(3)),
      Number(d1.toFixed(3)),
      Number(d2.toFixed(3)),
    ],
    showReply,
    replyDelay,
  };
}

export const ChatBubbleView: React.FC<{ node: ChatBubbleNode }> = ({ node }) => {
  const { localT, parentDelay, aspect, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );

  const isPortrait = aspect === "9:16";
  const isDarkCard = node.bubbleTheme === "dark";
  const state = computeChatBubbleState(node, localT, inGrid ? parentDelay - node.delay : parentDelay);

  const replyEnter = enterStyleToCss(
    getEnterStyle("spring-up", localT, state.replyDelay, 0.42)
  );

  const frameStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: "1.6cqmin",
    width: "100%",
    maxWidth: isPortrait ? "min(78cqw, 100%)" : "min(74cqw, 100%)",
    margin: "0 auto",
    padding: "2.2cqmin",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: isDarkCard
      ? "color-mix(in srgb, var(--kx-code-bg) 90%, transparent)"
      : "color-mix(in srgb, var(--kx-bg-elevated) 92%, transparent)",
    border: isDarkCard
      ? "1px solid color-mix(in srgb, var(--kx-code-ink) 14%, transparent)"
      : "1px solid var(--kx-surface-border)",
    boxShadow: "var(--kx-shadow-elevated)",
    color: isDarkCard ? "var(--kx-code-ink)" : "var(--kx-ink)",
    ...getSurfaceStyle(node.surface, isDarkCard),
    ...enterCss,
  };

  return (
    <div
      data-component="ChatBubble"
      data-surface={node.surface ?? "solid"}
      data-thinking={state.isThinking ? "true" : "false"}
      data-reply-visible={state.showReply ? "true" : "false"}
      style={frameStyle}
    >
      {/* User Prompt Row */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: "0.5cqmin",
        }}
      >
        {node.sender && (
          <span
            style={{
              fontFamily: "var(--kx-font-mono)",
              fontSize: "var(--kx-text-caption)",
              color: isDarkCard
                ? "color-mix(in srgb, var(--kx-code-ink) 64%, transparent)"
                : "var(--kx-muted)",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {node.sender}
          </span>
        )}
        <div
          style={{
            maxWidth: "86%",
            padding: "1.25cqmin 1.8cqmin",
            borderRadius: "1.6cqmin 1.6cqmin 0.4cqmin 1.6cqmin",
            backgroundColor: "var(--kx-accent)",
            color: "var(--kx-accent-ink)",
            fontFamily: "var(--kx-font-body)",
            fontSize: "var(--kx-text-body)",
            fontWeight: 600,
            lineHeight: 1.35,
            textAlign: "left",
          }}
        >
          {state.visiblePrompt || "\u00A0"}
          {node.typing && !state.promptDone && (
            <span
              aria-hidden="true"
              style={{
                display: "inline-block",
                width: "0.1em",
                height: "0.95em",
                marginLeft: "0.12em",
                verticalAlign: "-0.1em",
                backgroundColor: "var(--kx-accent-ink)",
                opacity: Math.sin(localT * 10) > 0 ? 1 : 0.25,
              }}
            />
          )}
        </div>
      </div>

      {/* Deterministic Thinking Dots */}
      {state.isThinking && (
        <div
          data-chat-thinking="true"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.7cqmin",
            alignSelf: "flex-start",
            padding: "1.1cqmin 1.6cqmin",
            borderRadius: "1.5cqmin",
            backgroundColor: isDarkCard
              ? "color-mix(in srgb, var(--kx-code-ink) 8%, transparent)"
              : "color-mix(in srgb, var(--kx-ink) 6%, transparent)",
          }}
        >
          {state.thinkingDots.map((dot, idx) => (
            <span
              key={idx}
              style={{
                width: "0.85cqmin",
                height: "0.85cqmin",
                borderRadius: "999px",
                backgroundColor: "var(--kx-accent)",
                opacity: dot,
                transform: `scale(${(0.75 + dot * 0.35).toFixed(3)})`,
              }}
            />
          ))}
        </div>
      )}

      {/* Assistant Reply Row */}
      {node.reply && state.showReply && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            gap: "0.5cqmin",
            ...replyEnter,
          }}
        >
          {node.assistant && (
            <span
              style={{
                fontFamily: "var(--kx-font-mono)",
                fontSize: "var(--kx-text-caption)",
                color: "var(--kx-accent)",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              {node.assistant}
            </span>
          )}
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "1.1cqmin",
              maxWidth: "90%",
              padding: "1.35cqmin 1.8cqmin",
              borderRadius: "1.6cqmin 1.6cqmin 1.6cqmin 0.4cqmin",
              backgroundColor: isDarkCard
                ? "color-mix(in srgb, var(--kx-code-ink) 7%, transparent)"
                : "color-mix(in srgb, var(--kx-ink) 5%, transparent)",
              border: isDarkCard
                ? "1px solid color-mix(in srgb, var(--kx-code-ink) 12%, transparent)"
                : "1px solid var(--kx-surface-border)",
              fontFamily: "var(--kx-font-body)",
              fontSize: "var(--kx-text-body)",
              fontWeight: 500,
              lineHeight: 1.4,
              textAlign: "left",
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              style={{
                width: "2.1cqmin",
                height: "2.1cqmin",
                flexShrink: 0,
                marginTop: "0.2cqmin",
              }}
            >
              <path
                d="M10 2L11.8 7.6L17.5 9.5L11.8 11.4L10 17L8.2 11.4L2.5 9.5L8.2 7.6L10 2Z"
                fill="var(--kx-accent)"
              />
            </svg>
            <span>{node.reply}</span>
          </div>
        </div>
      )}
    </div>
  );
};
