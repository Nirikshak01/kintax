import React from "react";
import type { CSSProperties } from "react";
import type { CodeBlockNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";
import { getSurfaceStyle } from "./surface";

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
      color = "color-mix(in srgb, var(--kx-code-ink) 52%, transparent)";
    } else if (val.startsWith('"') || val.startsWith("'")) {
      color = "color-mix(in srgb, var(--kx-secondary) 75%, var(--kx-code-ink))";
    } else if (/^\d/.test(val)) {
      color = "var(--kx-warning)";
    } else if (KEYWORDS.has(val)) {
      color = "var(--kx-accent)";
    } else if (/^[A-Z]/.test(val)) {
      color = "color-mix(in srgb, var(--kx-accent) 62%, var(--kx-code-ink))";
    }

    tokens.push({ text: val, color });
  }
  return tokens;
}

/**
 * Pure line-formatter for aspect ratio:
 * - In landscape (16:9 / 1:1): preserves lines verbatim without wrapping.
 * - In portrait (9:16): keeps font at 2.6cqmin (>= 28px) and breaks long commands
 *   at chosen boundaries (preferring before `|`, then `&&`/`||`, `, `, flags, whitespace)
 *   so code stays readable without shrinking below 28px.
 */
export function formatCodeLinesForAspect(
  code: string,
  isPortrait: boolean,
  maxCharsPortrait = 36
): string[] {
  const rawLines = code.split("\n");
  if (!isPortrait) return rawLines;

  const limit = Math.max(20, maxCharsPortrait);
  const out: string[] = [];

  for (const rawLine of rawLines) {
    let remaining = rawLine;
    while (remaining.length > limit) {
      let splitAt = -1;
      let trimLeadingSpace = false;

      // 1. Prefer breaking right BEFORE a pipe `|` within window
      for (let i = Math.min(limit, remaining.length - 1); i >= 6; i--) {
        if (remaining[i] === "|" && remaining[i - 1] !== "|") {
          splitAt = i;
          break;
        }
      }
      // If pipe exists just slightly past limit on first pass (e.g. up to limit + 8), still prefer pipe over mid-arg split
      if (splitAt === -1) {
        const pipeIdx = remaining.indexOf(" | ", 6);
        if (pipeIdx > 0 && pipeIdx <= limit + 8) {
          splitAt = pipeIdx + 1;
        }
      }

      // 2. Next prefer breaking before && or ||
      if (splitAt === -1) {
        const andIdx = remaining.lastIndexOf(" && ", limit);
        const orIdx = remaining.lastIndexOf(" || ", limit);
        const best = Math.max(andIdx, orIdx);
        if (best >= 6) {
          splitAt = best + 1;
        }
      }

      // 3. Next prefer breaking after comma `, ` or semicolon `; ` or before CLI flag ` --`
      if (splitAt === -1) {
        const commaIdx = remaining.lastIndexOf(", ", limit - 1);
        const semiIdx = remaining.lastIndexOf("; ", limit - 1);
        const flagIdx = remaining.lastIndexOf(" --", limit);
        const bestPunct = Math.max(commaIdx, semiIdx);
        if (bestPunct >= 8 && bestPunct >= flagIdx) {
          splitAt = bestPunct + 2;
          trimLeadingSpace = true;
        } else if (flagIdx >= 6) {
          splitAt = flagIdx + 1;
        }
      }

      // 4. Fallback: break at whitespace <= limit, or clean URL path `/` boundary
      if (splitAt === -1) {
        const wsIdx = remaining.lastIndexOf(" ", limit);
        if (wsIdx >= 6) {
          splitAt = wsIdx + 1;
          trimLeadingSpace = true;
        } else {
          const slashIdx = remaining.lastIndexOf("/", limit);
          if (
            slashIdx >= 10 &&
            remaining[slashIdx - 1] !== "/" &&
            remaining[slashIdx - 1] !== ":"
          ) {
            splitAt = slashIdx;
          }
        }
      }

      // 5. Hard break only if no delimiter exists
      if (splitAt <= 0) {
        splitAt = limit;
      }

      const head = remaining.slice(0, splitAt).replace(/\s+$/, "");
      let tail = remaining.slice(splitAt);
      if (trimLeadingSpace) {
        tail = tail.replace(/^\s+/, "");
      }
      out.push(head);
      remaining = tail ? `  ${tail}` : "";
      if (!remaining) break;
    }

    if (remaining.length > 0 || rawLine.length === 0) {
      out.push(remaining);
    }
  }

  return out;
}

export const CodeBlockView: React.FC<{ node: CodeBlockNode }> = ({ node }) => {
  const { localT, parentDelay, aspect, inGrid, inSplit } = useSceneTime();
  const isPortrait = aspect === "9:16";
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(
      inGrid ? "none" : node.enter,
      localT,
      effectiveDelay,
      Math.min(node.duration, 0.45)
    )
  );

  // Break full source text first so typewriter reveal never jumps line breaks mid-word
  const formattedFullLines = formatCodeLinesForAspect(
    node.code,
    isPortrait,
    node.showLineNumbers ? 32 : 36
  );
  const formattedFullText = formattedFullLines.join("\n");

  const totalChars = formattedFullText.length;
  const revealProgress = node.typing
    ? clamp((localT - effectiveDelay) / Math.max(0.2, node.duration), 0, 1)
    : 1;
  const visibleChars = Math.floor(revealProgress * totalChars);
  const visibleText = formattedFullText.slice(0, visibleChars);
  const lines = visibleText.split("\n");

  const isDone = visibleChars >= totalChars;
  const cursorOn =
    node.typing && localT >= effectiveDelay && (!isDone || Math.sin(localT * 9) > 0);

  const cardStyle: CSSProperties = {
    width: "100%",
    maxWidth: isPortrait ? "min(84cqw, 100%)" : inSplit ? "100%" : "min(86cqw, 100%)",
    minWidth: 0,
    margin: "0 auto",
    borderRadius: "var(--kx-radius-card)",
    backgroundColor: "var(--kx-code-bg)",
    color: "var(--kx-code-ink)",
    border: "1px solid rgba(255, 255, 255, 0.14)",
    boxShadow: "var(--kx-shadow-elevated)",
    overflow: "hidden",
    textAlign: "left",
    ...getSurfaceStyle(node.surface, true),
    ...enterCss,
  };

  return (
    <div
      data-component="CodeBlock"
      data-surface={node.surface ?? "solid"}
      data-wrap-mode={isPortrait ? "semantic-break" : inSplit ? "split-wrap" : "pre-wrap"}
      style={cardStyle}
    >
      {/* Window Chrome */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "clamp(2px, 1.1cqmin, 14px) clamp(3px, 1.8cqmin, 24px)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "rgba(255, 255, 255, 0.03)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.55cqmin", minWidth: 0 }}>
          <span
            style={{
              width: "clamp(2px, 0.95cqmin, 12px)",
              height: "clamp(2px, 0.95cqmin, 12px)",
              borderRadius: "999px",
              backgroundColor: "#FF5F56",
              flexShrink: 0,
            }}
          />
          <span
            style={{
              width: "clamp(2px, 0.95cqmin, 12px)",
              height: "clamp(2px, 0.95cqmin, 12px)",
              borderRadius: "999px",
              backgroundColor: "#FFBD2E",
              flexShrink: 0,
            }}
          />
          <span
            style={{
              width: "clamp(2px, 0.95cqmin, 12px)",
              height: "clamp(2px, 0.95cqmin, 12px)",
              borderRadius: "999px",
              backgroundColor: "#27C93F",
              flexShrink: 0,
            }}
          />
          {node.filename && (
            <span
              style={{
                marginLeft: "0.8cqmin",
                fontFamily: "var(--kx-font-mono)",
                fontSize: "var(--kx-text-caption)",
                opacity: 0.85,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {node.filename}
            </span>
          )}
        </div>

        <span
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "var(--kx-text-caption)",
            opacity: 0.72,
            textTransform: "uppercase",
            flexShrink: 0,
          }}
        >
          {node.language}
        </span>
      </div>

      {/* Code Lines */}
      <pre
        style={{
          margin: 0,
          padding: "clamp(3px, 1.8cqmin, 24px)",
          fontFamily: "var(--kx-font-mono)",
          fontSize: "var(--kx-text-mono)",
          lineHeight: 1.48,
          overflow: "hidden",
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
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
                  ? "color-mix(in srgb, var(--kx-accent) 16%, transparent)"
                  : "transparent",
                borderRadius: "4px",
                padding: "0 0.4em",
                margin: "0 -0.4em",
                minWidth: 0,
                whiteSpace: "pre-wrap",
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
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  overflowWrap: "anywhere",
                  wordBreak: "break-word",
                }}
              >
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
