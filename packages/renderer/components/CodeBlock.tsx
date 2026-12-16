import React from "react";
import type { CSSProperties } from "react";
import type { CodeBlockNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

interface CodeToken {
  text: string;
  color: string;
}

const KEYWORDS = new Set([
  "const",
  "let",
  "var",
  "function",
  "return",
  "export",
  "import",
  "from",
  "type",
  "interface",
  "async",
  "await",
  "if",
  "else",
  "for",
  "def",
  "class",
  "true",
  "false",
  "null",
  "Video",
  "Scene",
  "KineticText",
  "CenterStack",
  "Split",
  "Badge",
]);

function highlightLineTokens(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const regex =
    /(\/\/.*$|#.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b\d+(?:\.\d+)?(?:ms|s)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|\s+|[^\sA-Za-z0-9_"']+)/g;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    const val = match[0];
    let color = "var(--kx-code-ink)";

    if (val.startsWith("//") || val.startsWith("#")) {
      color = "#64748B";
    } else if (val.startsWith('"') || val.startsWith("'")) {
      color = "#34D399";
    } else if (/^\d/.test(val)) {
      color = "#FBBF24";
    } else if (KEYWORDS.has(val)) {
      color = "#38BDF8";
    } else if (/^[A-Z]/.test(val)) {
      color = "#C084FC";
    }

    tokens.push({ text: val, color });
  }
  return tokens;
}

export const CodeBlockView: React.FC<{ node: CodeBlockNode }> = ({ node }) => {
  const { localT, parentDelay } = useSceneTime();
  const effectiveDelay = parentDelay + node.delay;
  const enterCss = enterStyleToCss(
    getEnterStyle(node.enter, localT, effectiveDelay, Math.min(node.duration, 0.45))
  );

  const totalChars = node.code.length;
  const revealProgress = node.typing
    ? clamp((localT - effectiveDelay) / Math.max(0.2, node.duration), 0, 1)
    : 1;
  const visibleChars = Math.floor(revealProgress * totalChars);
  const visibleText = node.code.slice(0, visibleChars);
  const lines = visibleText.split("\n");

  const isDone = visibleChars >= totalChars;
  const cursorOn =
    node.typing && localT >= effectiveDelay && (!isDone || Math.sin(localT * 9) > 0);

  const cardStyle: CSSProperties = {
    width: "100%",
    maxWidth: "min(68cqw, 92cqw)",
    margin: "0 auto",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: "var(--kx-code-bg)",
    color: "var(--kx-code-ink)",
    border: "1px solid rgba(255, 255, 255, 0.12)",
    boxShadow: "var(--kx-shadow-elevated)",
    overflow: "hidden",
    textAlign: "left",
    ...enterCss,
  };

  return (
    <div data-component="CodeBlock" style={cardStyle}>
      {/* Window Chrome */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "clamp(2px, 1.1cqmin, 14px) clamp(3px, 1.8cqmin, 22px)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "rgba(255, 255, 255, 0.03)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.45cqmin" }}>
          <span
            style={{
              width: "clamp(2px, 0.85cqmin, 11px)",
              height: "clamp(2px, 0.85cqmin, 11px)",
              borderRadius: "999px",
              backgroundColor: "#FF5F56",
            }}
          />
          <span
            style={{
              width: "clamp(2px, 0.85cqmin, 11px)",
              height: "clamp(2px, 0.85cqmin, 11px)",
              borderRadius: "999px",
              backgroundColor: "#FFBD2E",
            }}
          />
          <span
            style={{
              width: "clamp(2px, 0.85cqmin, 11px)",
              height: "clamp(2px, 0.85cqmin, 11px)",
              borderRadius: "999px",
              backgroundColor: "#27C93F",
            }}
          />
          {node.filename && (
            <span
              style={{
                marginLeft: "0.8cqmin",
                fontFamily: "var(--kx-font-mono)",
                fontSize: "var(--kx-text-caption)",
                opacity: 0.72,
              }}
            >
              {node.filename}
            </span>
          )}
        </div>

        <span
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "clamp(2px, 1.1cqmin, 14px)",
            opacity: 0.55,
            textTransform: "uppercase",
          }}
        >
          {node.language}
        </span>
      </div>

      {/* Code Lines */}
      <pre
        style={{
          margin: 0,
          padding: "clamp(3px, 2.2cqmin, 28px)",
          fontFamily: "var(--kx-font-mono)",
          fontSize: "clamp(2.5px, min(1.55cqw, 2.0cqh), 24px)",
          lineHeight: 1.55,
          overflow: "hidden",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {lines.map((line, idx) => {
          const lineNumber = idx + 1;
          const isHighlighted = node.highlightLines.includes(lineNumber);
          const isLastLine = idx === lines.length - 1;
          const tokens = highlightLineTokens(line);

          return (
            <div
              key={lineNumber}
              style={{
                display: "flex",
                alignItems: "baseline",
                backgroundColor: isHighlighted
                  ? "rgba(56, 189, 248, 0.14)"
                  : "transparent",
                borderRadius: "4px",
                padding: "0 0.4em",
                margin: "0 -0.4em",
              }}
            >
              {node.showLineNumbers && (
                <span
                  style={{
                    width: "2.2em",
                    flexShrink: 0,
                    opacity: 0.38,
                    userSelect: "none",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {lineNumber}
                </span>
              )}
              <span style={{ flex: 1 }}>
                {tokens.map((tok, tIdx) => (
                  <span key={tIdx} style={{ color: tok.color }}>
                    {tok.text}
                  </span>
                ))}
                {isLastLine && cursorOn && (
                  <span
                    aria-hidden="true"
                    style={{
                      display: "inline-block",
                      width: "0.5em",
                      height: "1.05em",
                      verticalAlign: "-0.14em",
                      marginLeft: "2px",
                      backgroundColor: "var(--kx-accent)",
                    }}
                  />
                )}
              </span>
            </div>
          );
        })}
      </pre>
    </div>
  );
};
