import React from "react";

export interface KintaxLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
  tone?: "dark" | "light";
}

/**
 * Custom Kintax geometric aperture / play-frame kinetic emblem + wordmark.
 */
export const KintaxLogo: React.FC<KintaxLogoProps> = ({
  className = "",
  size = 28,
  showWordmark = true,
  tone = "dark",
}) => {
  const ink = tone === "dark" ? "#141413" : "#F7F5F0";
  const accent = "#D97757";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer architectural aperture frame */}
        <rect
          x="2.25"
          y="2.25"
          width="27.5"
          height="27.5"
          rx="7"
          stroke={ink}
          strokeWidth="2.2"
        />
        {/* Kinetic frame brackets & play-cut diagonal */}
        <path
          d="M10.5 9.5V22.5M10.5 16L18.5 9.5M14.2 13L21.5 22.5"
          stroke={ink}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Warm terracotta focal dot */}
        <circle cx="22.5" cy="10.2" r="2.6" fill={accent} />
      </svg>

      {showWordmark && (
        <span
          className="text-[19px] font-bold tracking-[-0.03em]"
          style={{
            color: ink,
            fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
          }}
        >
          Kintax
        </span>
      )}
    </span>
  );
};
