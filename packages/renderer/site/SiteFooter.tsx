import React from "react";
import { KintaxLogo } from "../components/KintaxLogo";
import type { SiteRoute } from "./SiteNavbar";

export interface SiteFooterProps {
  onNavigate: (
    route: SiteRoute,
    options?: { hash?: string; presetId?: string; docsSection?: string }
  ) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => {
  return (
    <footer className="relative overflow-hidden bg-[#141413] text-[#F7F5F0] pt-16 pb-10">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-10 pb-14 md:grid-cols-12 border-b border-white/10">
          {/* Brand Summary */}
          <div className="md:col-span-5 flex flex-col gap-4">
            <KintaxLogo size={28} tone="light" />
            <p className="max-w-sm text-sm leading-relaxed text-[#A8A39A]">
              Deterministic, OpenUI Lang–driven motion graphics engine for AI
              agents and creators. Stream in the browser or pipe 1080p MP4s
              straight to FFmpeg with zero temp files.
            </p>
            <div className="font-mono text-xs text-[#D97757]">
              Pure f(t) · Zero coordinates · Container-Query Native
            </div>
          </div>

          {/* 3-Column Links */}
          <div className="grid grid-cols-3 gap-6 md:col-span-7 text-sm">
            <div className="flex flex-col gap-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A8A39A]">
                Product
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("studio")}
                className="text-left text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors cursor-pointer"
              >
                Studio
              </button>
              <button
                type="button"
                onClick={() => onNavigate("landing", { hash: "presets" })}
                className="text-left text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors cursor-pointer"
              >
                Presets
              </button>
              <button
                type="button"
                onClick={() => onNavigate("studio")}
                className="text-left text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors cursor-pointer"
              >
                Inspect QA
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A8A39A]">
                Docs
              </h3>
              <button
                type="button"
                onClick={() =>
                  onNavigate("docs", { docsSection: "quick-install" })
                }
                className="text-left text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors cursor-pointer"
              >
                Quickstart
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate("docs", { docsSection: "openui-reference" })
                }
                className="text-left text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors cursor-pointer"
              >
                OpenUI Lang
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate("docs", { docsSection: "connect-agent" })
                }
                className="text-left text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors cursor-pointer"
              >
                MCP Setup
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A8A39A]">
                Project
              </h3>
              <a
                href="https://github.com/Nirikshak01/kintax"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors"
              >
                GitHub
              </a>
              <a
                href="https://github.com/Nirikshak01/kintax/blob/main/SKILL.md"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors"
              >
                SKILL.md
              </a>
              <a
                href="https://github.com/Nirikshak01/kintax/blob/main/LICENSE"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#F7F5F0]/85 hover:text-[#D97757] transition-colors"
              >
                MIT License
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8D8980] font-mono">
          <span>© {new Date().getFullYear()} Kintax Motion Engine</span>
          <span>editorial-light · nothing-mono · midnight-saas · poster-pop</span>
        </div>
      </div>

      {/* Oversized cropped editorial wordmark along bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none mt-4 -mb-14 sm:-mb-20 flex justify-center overflow-hidden"
      >
        <span
          className="font-normal tracking-[-0.04em] leading-[0.82] text-[#F7F5F0]/[0.06]"
          style={{
            fontFamily: '"Instrument Serif", Georgia, serif',
            fontSize: "clamp(96px, 21vw, 280px)",
          }}
        >
          Kintax<span className="text-[#D97757]/35">.</span>
        </span>
      </div>
    </footer>
  );
};
