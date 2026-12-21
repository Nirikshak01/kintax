import React from "react";
import type { MicroLoaderNode, MicroLoaderVariant } from "../../lang/types";
import { enterStyleToCss, getEnterStyle } from "../core/physics";
import { useSceneTime } from "./context";

export const MICRO_LOADER_VARIANTS: readonly MicroLoaderVariant[] = [
  "ring-arc",
  "ring-dash",
  "ring-split",
  "dots-wave",
  "dots-orbit",
  "dots-pulse",
  "fade-rings",
  "ball-bounce",
  "ball-squash",
  "clock-sweep",
  "hourglass",
  "pendulum",
  "wifi-pulse",
  "signal-bars",
  "radar-ping",
  "search-scan",
  "mail-open",
  "upload-arrow",
  "download-arrow",
  "truck-move",
  "book-flip",
  "spark-spin",
  "check-draw",
  "lock-click",
  "sync-arrows",
  "play-pulse",
  "mic-level",
  "bell-ring",
  "heart-beat",
  "code-blink",
] as const;

function renderVariant(
  variant: MicroLoaderVariant,
  t: number,
  color: string,
  sw: number
): React.ReactNode {
  const phase = t * Math.PI * 2;
  const deg = ((t * 360) % 360 + 360) % 360;
  const pulse = 0.5 + 0.5 * Math.sin(phase);
  const loop = ((t % 1) + 1) % 1;

  switch (variant) {
    case "ring-arc":
      return (
        <g transform={`rotate(${deg.toFixed(1)} 24 24)`}>
          <circle cx="24" cy="24" r="16" fill="none" stroke={color} strokeOpacity="0.18" strokeWidth={sw} />
          <path d="M24 8 A16 16 0 0 1 40 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </g>
      );
    case "ring-dash":
      return (
        <circle
          cx="24"
          cy="24"
          r="16"
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray="24 14"
          transform={`rotate(${deg.toFixed(1)} 24 24)`}
        />
      );
    case "ring-split":
      return (
        <g transform={`rotate(${deg.toFixed(1)} 24 24)`}>
          <path d="M24 8 A16 16 0 0 1 39 18" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <path d="M24 40 A16 16 0 0 1 9 30" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </g>
      );
    case "dots-wave":
      return [12, 24, 36].map((cx, i) => (
        <circle
          key={i}
          cx={cx}
          cy={24 - Math.sin(phase - i * 0.85) * 6}
          r={3.8}
          fill={color}
        />
      ));
    case "dots-orbit":
      return [0, 1, 2, 3].map((i) => {
        const a = phase + (i * Math.PI) / 2;
        return (
          <circle
            key={i}
            cx={24 + Math.cos(a) * 13}
            cy={24 + Math.sin(a) * 13}
            r={3.5 - i * 0.45}
            fill={color}
            opacity={1 - i * 0.2}
          />
        );
      });
    case "dots-pulse":
      return [12, 24, 36].map((cx, i) => {
        const s = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(phase - i * 0.9));
        return <circle key={i} cx={cx} cy={24} r={4.2 * s} fill={color} opacity={0.35 + s * 0.65} />;
      });
    case "fade-rings":
      return [0, 0.5].map((off, i) => {
        const u = ((loop + off) % 1);
        return (
          <circle
            key={i}
            cx="24"
            cy="24"
            r={4 + u * 16}
            fill="none"
            stroke={color}
            strokeWidth={sw * 0.8}
            opacity={1 - u}
          />
        );
      });
    case "ball-bounce": {
      const y = 34 - Math.abs(Math.sin(phase)) * 20;
      return (
        <>
          <line x1="12" y1="40" x2="36" y2="40" stroke={color} strokeOpacity="0.3" strokeWidth={sw * 0.8} strokeLinecap="round" />
          <circle cx="24" cy={y} r="6" fill={color} />
        </>
      );
    }
    case "ball-squash": {
      const h = Math.abs(Math.sin(phase));
      const sx = 1 + (1 - h) * 0.28;
      const sy = 1 - (1 - h) * 0.26;
      return (
        <ellipse cx="24" cy={34 - h * 18} rx={6 * sx} ry={6 * sy} fill={color} />
      );
    }
    case "clock-sweep":
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="none" stroke={color} strokeWidth={sw} />
          <line x1="24" y1="24" x2="24" y2="14" stroke={color} strokeWidth={sw} strokeLinecap="round" transform={`rotate(${(deg * 0.25).toFixed(1)} 24 24)`} />
          <line x1="24" y1="24" x2="24" y2="11" stroke={color} strokeWidth={sw * 0.8} strokeLinecap="round" transform={`rotate(${deg.toFixed(1)} 24 24)`} />
        </>
      );
    case "hourglass":
      return (
        <g transform={`rotate(${(Math.floor(t) * 180 + Math.pow(loop, 4) * 180).toFixed(1)} 24 24)`}>
          <path d="M14 10 H34 L24 24 L34 38 H14 L24 24 Z" fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="14" y1="10" x2="34" y2="10" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <line x1="14" y1="38" x2="34" y2="38" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </g>
      );
    case "pendulum": {
      const swing = Math.sin(phase) * 32;
      return (
        <g transform={`rotate(${swing.toFixed(1)} 24 8)`}>
          <line x1="24" y1="8" x2="24" y2="34" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <circle cx="24" cy="36" r="5" fill={color} />
        </g>
      );
    }
    case "wifi-pulse":
      return (
        <>
          <circle cx="24" cy="35" r="2.8" fill={color} />
          {[9, 15, 21].map((r, i) => (
            <path
              key={i}
              d={`M ${24 - r * 0.72} ${35 - r * 0.65} A ${r} ${r} 0 0 1 ${24 + r * 0.72} ${35 - r * 0.65}`}
              fill="none"
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
              opacity={0.25 + 0.75 * (0.5 + 0.5 * Math.sin(phase - i * 0.9))}
            />
          ))}
        </>
      );
    case "signal-bars":
      return [0, 1, 2, 3].map((i) => {
        const h = 8 + i * 5.5;
        const on = (loop * 4) > i;
        return (
          <rect
            key={i}
            x={10 + i * 8}
            y={38 - h}
            width="5"
            height={h}
            rx="2"
            fill={color}
            opacity={on ? 1 : 0.25}
          />
        );
      });
    case "radar-ping":
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="none" stroke={color} strokeOpacity="0.28" strokeWidth={sw * 0.7} />
          <circle cx="24" cy="24" r="9" fill="none" stroke={color} strokeOpacity="0.28" strokeWidth={sw * 0.7} />
          <g transform={`rotate(${deg.toFixed(1)} 24 24)`}>
            <line x1="24" y1="24" x2="24" y2="8" stroke={color} strokeWidth={sw} strokeLinecap="round" />
            <circle cx="24" cy="14" r="2.4" fill={color} />
          </g>
        </>
      );
    case "search-scan": {
      const dx = Math.cos(phase) * 4;
      const dy = Math.sin(phase) * 3;
      return (
        <g transform={`translate(${dx.toFixed(1)} ${dy.toFixed(1)})`}>
          <circle cx="21" cy="21" r="9" fill="none" stroke={color} strokeWidth={sw} />
          <line x1="28" y1="28" x2="36" y2="36" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </g>
      );
    }
    case "mail-open":
      return (
        <>
          <rect x="9" y="15" width="30" height="20" rx="3" fill="none" stroke={color} strokeWidth={sw} />
          <path
            d={`M9 17 L24 ${(27 - pulse * 10).toFixed(1)} L39 17`}
            fill="none"
            stroke={color}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </>
      );
    case "upload-arrow":
      return (
        <>
          <line x1="12" y1="36" x2="36" y2="36" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <g transform={`translate(0 ${(4 - loop * 10).toFixed(1)})`}>
            <line x1="24" y1="30" x2="24" y2="12" stroke={color} strokeWidth={sw} strokeLinecap="round" />
            <path d="M17 19 L24 12 L31 19" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </>
      );
    case "download-arrow":
      return (
        <>
          <line x1="12" y1="36" x2="36" y2="36" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <g transform={`translate(0 ${(-4 + loop * 10).toFixed(1)})`}>
            <line x1="24" y1="12" x2="24" y2="30" stroke={color} strokeWidth={sw} strokeLinecap="round" />
            <path d="M17 23 L24 30 L31 23" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </>
      );
    case "truck-move": {
      const bob = Math.sin(phase * 2) * 1.4;
      return (
        <g transform={`translate(0 ${bob.toFixed(1)})`}>
          <rect x="8" y="16" width="20" height="14" rx="2" fill="none" stroke={color} strokeWidth={sw} />
          <path d="M28 20 H36 L40 25 V30 H28 Z" fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="15" cy="32" r="3.2" fill={color} />
          <circle cx="34" cy="32" r="3.2" fill={color} />
        </g>
      );
    }
    case "book-flip": {
      const tilt = Math.sin(phase) * 12;
      return (
        <>
          <path d="M24 14 C18 11 12 12 9 14 V34 C12 32 18 31 24 34" fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M24 14 C30 11 36 12 39 14 V34 C36 32 30 31 24 34" fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <line x1="24" y1="14" x2={24 + tilt * 0.8} y2="32" stroke={color} strokeWidth={sw * 0.8} strokeLinecap="round" />
        </>
      );
    }
    case "spark-spin":
      return (
        <path
          d="M24 7 L27.5 20.5 L41 24 L27.5 27.5 L24 41 L20.5 27.5 L7 24 L20.5 20.5 Z"
          fill={color}
          transform={`rotate(${deg.toFixed(1)} 24 24) scale(${(0.84 + pulse * 0.16).toFixed(2)})`}
          style={{ transformOrigin: "24px 24px" }}
        />
      );
    case "check-draw": {
      const draw = 32 * (1 - Math.min(1, loop * 1.4));
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="none" stroke={color} strokeOpacity="0.28" strokeWidth={sw} />
          <path
            d="M15 24 L21 30 L33 17"
            fill="none"
            stroke={color}
            strokeWidth={sw * 1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="32"
            strokeDashoffset={draw.toFixed(1)}
          />
        </>
      );
    }
    case "lock-click": {
      const lift = pulse * 3;
      return (
        <>
          <path d={`M17 ${22 - lift} V16 A7 7 0 0 1 31 ${16 - lift} V${22 - lift}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <rect x="13" y="21" width="22" height="16" rx="3" fill="none" stroke={color} strokeWidth={sw} />
          <circle cx="24" cy="29" r="2.2" fill={color} />
        </>
      );
    }
    case "sync-arrows":
      return (
        <g transform={`rotate(${deg.toFixed(1)} 24 24)`}>
          <path d="M12 20 A13 13 0 0 1 35 16" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <path d="M36 28 A13 13 0 0 1 13 32" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <path d="M32 11 L36 17 L29 19" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 37 L12 31 L19 29" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case "play-pulse":
      return (
        <>
          <circle cx="24" cy="24" r={12 + pulse * 6} fill="none" stroke={color} strokeWidth={sw * 0.7} opacity={1 - pulse * 0.7} />
          <polygon points="19,15 35,24 19,33" fill={color} />
        </>
      );
    case "mic-level":
      return (
        <>
          <rect x="19" y="10" width="10" height="18" rx="5" fill={color} opacity={0.4 + pulse * 0.6} />
          <path d="M14 23 A10 10 0 0 0 34 23" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <line x1="24" y1="33" x2="24" y2="39" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </>
      );
    case "bell-ring": {
      const rock = Math.sin(phase * 2) * 14;
      return (
        <g transform={`rotate(${rock.toFixed(1)} 24 10)`}>
          <path d="M14 31 H34 L31 25 V20 A7 7 0 0 0 17 20 V25 Z" fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <circle cx="24" cy="35" r="2.6" fill={color} />
        </g>
      );
    }
    case "heart-beat": {
      const beat = 1 + Math.pow(Math.max(0, Math.sin(phase)), 6) * 0.24;
      return (
        <path
          d="M24 37 C24 37 10 28 10 18 A7 7 0 0 1 24 15 A7 7 0 0 1 38 18 C38 28 24 37 24 37 Z"
          fill={color}
          transform={`translate(24 24) scale(${beat.toFixed(3)}) translate(-24 -24)`}
        />
      );
    }
    case "code-blink":
    default:
      return (
        <>
          <path d="M16 17 L9 24 L16 31" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M32 17 L39 24 L32 31" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          <line
            x1="21"
            y1="32"
            x2="27"
            y2="16"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            opacity={pulse > 0.35 ? 1 : 0.2}
          />
        </>
      );
  }
}

export const MicroLoaderView: React.FC<{ node: MicroLoaderNode }> = ({ node }) => {
  const { localT, parentDelay, themeTokens, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);
  const enterCss = enterStyleToCss(
    getEnterStyle(inGrid ? "none" : node.enter, localT, effectiveDelay, node.duration)
  );
  const speed = Math.max(0.1, node.speed ?? 1);
  const t = Math.max(0, localT - effectiveDelay) * speed;
  const size = Math.max(18, Math.min(180, node.size ?? 48));
  const color = node.color ?? themeTokens.colors.accent;
  const sw = Math.max(1.2, Math.min(6, node.strokeWidth ?? 3));

  return (
    <div
      data-component="MicroLoader"
      data-variant={node.variant}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
        ...enterCss,
      }}
    >
      <svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        role="img"
        aria-label={node.variant}
      >
        {renderVariant(node.variant, t, color, sw)}
      </svg>
    </div>
  );
};
