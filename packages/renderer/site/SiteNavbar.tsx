import React from "react";
import { ArrowRight } from "lucide-react";
import { KintaxLogo } from "../components/KintaxLogo";

export type SiteRoute = "landing" | "studio" | "docs";

export interface SiteNavbarProps {
  activeRoute: SiteRoute;
  onNavigate: (route: SiteRoute, options?: { hash?: string; presetId?: string }) => void;
}

export const SiteNavbar: React.FC<SiteNavbarProps> = ({
  activeRoute,
  onNavigate,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#F7F5F0]/80 backdrop-blur-md">
      <div className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        {/* Left: Logo only in clean borderless circular pill */}
        <button
          type="button"
          onClick={() => onNavigate("landing")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_6px_22px_rgba(20,20,19,0.08)] transition-transform hover:scale-105 cursor-pointer focus:outline-none"
          aria-label="Kintax Home"
        >
          <KintaxLogo size={30} showWordmark={false} tone="dark" />
        </button>

        {/* Center: Floating rounded pill nav box */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1 rounded-full bg-white/95 p-1.5 shadow-[0_6px_24px_rgba(20,20,19,0.07)] text-sm font-medium text-[#6B6860]"
        >
          <button
            type="button"
            onClick={() => onNavigate("landing", { hash: "overview" })}
            className={`cursor-pointer rounded-full px-4 py-1.5 transition-colors hover:text-[#141413] ${
              activeRoute === "landing"
                ? "bg-[#F1ECE4] text-[#141413] font-semibold"
                : ""
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => onNavigate("landing", { hash: "mcp-tools" })}
            className="cursor-pointer rounded-full px-4 py-1.5 transition-colors hover:text-[#141413]"
          >
            MCP Tools
          </button>
          <button
            type="button"
            onClick={() => onNavigate("docs")}
            className={`cursor-pointer rounded-full px-4 py-1.5 transition-colors hover:text-[#141413] ${
              activeRoute === "docs"
                ? "bg-[#F1ECE4] text-[#141413] font-semibold"
                : ""
            }`}
          >
            Docs
          </button>
          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className={`cursor-pointer rounded-full px-4 py-1.5 transition-colors hover:text-[#141413] ${
              activeRoute === "studio"
                ? "bg-[#F1ECE4] text-[#141413] font-semibold"
                : ""
            }`}
          >
            Studio
          </button>
        </nav>

        {/* Right: Floating GitHub pill + Terracotta Open Studio pill */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("docs")}
            className="md:hidden rounded-full bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#6B6860] shadow-[0_6px_20px_rgba(20,20,19,0.07)] hover:text-[#141413] cursor-pointer"
          >
            Docs
          </button>

          <a
            href="https://github.com/Nirikshak01/kintax"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Kintax on GitHub"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white/95 px-4 text-sm font-medium text-[#141413] shadow-[0_6px_24px_rgba(20,20,19,0.07)] transition-colors hover:bg-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
              <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.52.1.71-.23.71-.5v-1.76c-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.53-1.17-1.53-.95-.65.07-.64.07-.64 1.05.07 1.61 1.08 1.61 1.08.94 1.6 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.4-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.77 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.44.21 2.5.1 2.77.67.73 1.08 1.67 1.08 2.82 0 4.03-2.45 4.92-4.79 5.18.38.33.72.97.72 1.96v2.9c0 .28.19.61.72.5A10.5 10.5 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>

          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#D97757] px-5 text-xs sm:text-sm font-semibold text-white shadow-[0_6px_20px_rgba(217,119,87,0.28)] transition-colors hover:bg-[#C66647] whitespace-nowrap cursor-pointer"
          >
            <span>Open Studio</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
