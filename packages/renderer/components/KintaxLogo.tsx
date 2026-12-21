import React from "react";

export interface KintaxLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
  tone?: "dark" | "light";
}

/**
 * Official Kintax mascot logo emblem + wordmark.
 */
export const KintaxLogo: React.FC<KintaxLogoProps> = ({
  className = "",
  size = 28,
  showWordmark = true,
  tone = "dark",
}) => {
  const ink = tone === "dark" ? "#141413" : "#F7F5F0";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src="/favicon.svg"
        alt={showWordmark ? "" : "Kintax"}
        aria-hidden={showWordmark ? true : undefined}
        width={size}
        height={size}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />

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
