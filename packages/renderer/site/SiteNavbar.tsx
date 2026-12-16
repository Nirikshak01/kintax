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
    <header className="sticky top-0 z-40 border-b border-[#141413]/10 bg-[#F7F5F0]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        {/* Left: Kintax Brand Mark */}
        <button
          type="button"
          onClick={() => onNavigate("landing")}
          className="flex items-center cursor-pointer focus:outline-none"
          aria-label="Kintax Home"
        >
          <KintaxLogo size={28} tone="dark" />
        </button>

        {/* Center: Clean Editorial Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#6B6860]"
        >
          <button
            type="button"
            onClick={() => onNavigate("landing", { hash: "overview" })}
            className={`cursor-pointer transition-colors hover:text-[#141413] ${
              activeRoute === "landing" ? "text-[#141413] font-semibold" : ""
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => onNavigate("landing", { hash: "mcp-tools" })}
            className="cursor-pointer transition-colors hover:text-[#141413]"
          >
            MCP Tools
          </button>
          <button
            type="button"
            onClick={() => onNavigate("docs")}
            className={`cursor-pointer transition-colors hover:text-[#141413] ${
              activeRoute === "docs" ? "text-[#141413] font-semibold" : ""
            }`}
          >
            Docs
          </button>
          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className="cursor-pointer transition-colors hover:text-[#141413]"
          >
            Studio
          </button>
        </nav>

        {/* Right: GitHub + Terracotta Open Studio CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("docs")}
            className="md:hidden rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#6B6860] hover:text-[#141413] cursor-pointer"
          >
            Docs
          </button>

          <a
            href="https://github.com/Nirikshak01/kintax"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Kintax on GitHub"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#141413]/12 bg-white/70 text-[#141413] transition-colors hover:bg-white hover:border-[#141413]/25"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
              <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.52.1.71-.23.71-.5v-1.76c-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.53-1.17-1.53-.95-.65.07-.64.07-.64 1.05.07 1.61 1.08 1.61 1.08.94 1.6 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.4-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.77 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.44.21 2.5.1 2.77.67.73 1.08 1.67 1.08 2.82 0 4.03-2.45 4.92-4.79 5.18.38.33.72.97.72 1.96v2.9c0 .28.19.61.72.5A10.5 10.5 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
            </svg>
          </a>

          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97757] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#C66647] whitespace-nowrap cursor-pointer"
          >
            <span>Open Studio</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
