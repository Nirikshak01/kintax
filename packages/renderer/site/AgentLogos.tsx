import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

/**
 * Monochrome custom SVG badges for supported AI coding & motion agents.
 */
export const AgentLogoStrip: React.FC = () => {
  const agents = [
    {
      name: "Antigravity (AGY)",
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M12 3L4.5 19.5H8.6L12 11.8L15.4 19.5H19.5L12 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="17.2" r="1.4" fill="currentColor" />
        </svg>
      ),
    },
    {
      name: "Claude",
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M12 3V21M3 12H21M5.6 5.6L18.4 18.4M18.4 5.6L5.6 18.4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ),
    },
    {
      name: "Codex",
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="15"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M8.5 9.5L11.5 12L8.5 14.5M13 14.5H16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    },
    {
      name: "OpenCode",
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M8.5 7.5L4 12L8.5 16.5M15.5 7.5L20 12L15.5 16.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      ),
    },
    {
      name: "Hermes",
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M4 14.5C7 9 13 6 20 5.5C17.5 9.5 15 12 10.5 13.5L17.5 14C14.5 17 10.5 18.5 6 18.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    },
  ];

  return (
    <div className="flex flex-col items-center gap-3">
      <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B6860]">
        Works with your AI agent
      </span>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5">
        {agents.map((agent) => (
          <div
            key={agent.name}
            className="inline-flex items-center gap-2 text-[13px] font-semibold tracking-tight text-[#141413]/75 transition-colors hover:text-[#141413]"
          >
            {agent.icon}
            <span>{agent.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export interface CopyButtonProps {
  text: string;
  tone?: "dark" | "light";
  label?: string;
  className?: string;
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  text,
  tone = "dark",
  label = "Copy",
  className = "",
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const baseStyles =
    tone === "dark"
      ? "bg-white/10 text-[#F7F5F0] hover:bg-white/18 border border-white/12"
      : "bg-[#EFECE4] text-[#141413] hover:bg-[#E5E0D5] border border-[#141413]/12";

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Copied to clipboard" : `Copy ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${baseStyles} ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#D97757]" aria-hidden="true" />
          <span>Copied!</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
};
