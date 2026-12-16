import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

export const AGENT_LOGOS = [
  {
    id: "agy",
    name: "Antigravity (AGY)",
    logoSrc: "/logos/antigravity.png",
  },
  {
    id: "claude",
    name: "Claude",
    logoSrc: "/logos/claude.png",
  },
  {
    id: "codex",
    name: "Codex",
    logoSrc: "/logos/codex.svg",
  },
  {
    id: "opencode",
    name: "OpenCode",
    logoSrc: "/logos/opencode.png",
  },
  {
    id: "hermes",
    name: "Hermes",
    logoSrc: "/logos/hermes.png",
  },
] as const;

/**
 * Real brand logos for supported AI coding & motion agents.
 */
export const AgentLogoStrip: React.FC = () => {
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B6860]">
        Works with your AI agent
      </span>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5">
        {AGENT_LOGOS.map((agent) => (
          <div
            key={agent.name}
            className="inline-flex items-center gap-2 text-[13px] font-semibold tracking-tight text-[#141413]/80 transition-colors hover:text-[#141413]"
          >
            <img
              src={agent.logoSrc}
              alt=""
              aria-hidden="true"
              loading="eager"
              className="w-5 h-5 object-contain rounded-[4px] shrink-0"
            />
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
      className={`inline-flex min-w-[92px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${baseStyles} ${className}`}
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
