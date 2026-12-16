import React from "react";

const LEADERBOARD_URL =
  "https://www.burnthechat.com/leaderboard/?project=953e8cfe-595c-41fc-9ccd-dda73d3faf20&utm_source=copy&utm_medium=social&utm_campaign=burn_the_chat&utm_content=953e8cfe-595c-41fc-9ccd-dda73d3faf20";
const LAUNCH_VIDEO_URL =
  "https://x.com/Nirikshak01/status/2133286890254319728";

export const AnnouncementBanner: React.FC = () => {
  return (
    <div
      role="region"
      aria-label="Buildathon announcement"
      className="relative w-full overflow-hidden border-b border-white/10 bg-[#141413] text-[#F7F5F0]"
      style={{
        fontFamily:
          '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      {/* Subtle low-opacity repeating side watermarks on desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden md:flex items-center justify-between select-none"
      >
        <span className="pl-4 font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-white/[0.055] whitespace-nowrap">
          OPENUI &nbsp;•&nbsp; BURN THE CHAT &nbsp;•&nbsp; OPENUI &nbsp;•&nbsp; BURN THE CHAT
        </span>
        <span className="pr-4 font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-white/[0.055] whitespace-nowrap">
          OPENUI &nbsp;•&nbsp; BURN THE CHAT &nbsp;•&nbsp; OPENUI &nbsp;•&nbsp; BURN THE CHAT
        </span>
        {/* Soft center fade so watermark never competes with centered copy */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(20,20,19,0.96) 24%, rgba(20,20,19,0.96) 76%, transparent 100%)",
          }}
        />
      </div>

      {/* Centered Editorial Message & Links */}
      <div className="relative z-10 mx-auto flex min-h-[38px] max-w-6xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-1.5 text-center text-[12px] sm:text-[12.5px] leading-snug tracking-[-0.01em]">
        <span className="inline-flex items-center gap-2 font-medium text-[#F7F5F0]">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#D97757] opacity-65" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#D97757]" />
          </span>
          <span>Live in the Burn The Chat OpenUI Buildathon</span>
        </span>

        <span className="text-white/25 select-none" aria-hidden="true">
          |
        </span>

        <a
          href={LEADERBOARD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#E68A6B] transition-colors hover:text-[#D97757] hover:underline underline-offset-4"
        >
          Upvote Kintax on the Leaderboard →
        </a>

        <span className="hidden sm:inline-flex items-center gap-2.5">
          <span className="text-white/25 select-none" aria-hidden="true">
            |
          </span>
          <a
            href={LAUNCH_VIDEO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#F7F5F0]/80 transition-colors hover:text-[#D97757] hover:underline underline-offset-4"
          >
            Watch the AI-directed launch video →
          </a>
        </span>
      </div>
    </div>
  );
};
