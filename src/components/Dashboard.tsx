import React from 'react';
import { Bot, Users } from 'lucide-react';
import { CholaFlagBanner, CholaTigerCrest } from './CholaCrest';
import { CholaShipDockThumbnail } from './CholaShips';
import { SHIP_SPECS } from '../shared/battleship';

interface DashboardProps {
  onSelectVsBot: () => void;
  onSelectMultiplayer: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  onSelectVsBot,
  onSelectMultiplayer,
}) => {
  return (
    <div className="relative flex-1 flex flex-col justify-center overflow-hidden px-4 py-8 sm:py-12">
      {/* Full-bleed Background Video Layer (below flags, crest, slogan & buttons) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <video
          src="/assets/aistudio/Indias-Forgotten-Naval-SnapYT.App_bba7450a.mp4"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="h-full w-full object-cover scale-[1.08] opacity-85"
        />
        {/* Measured contrast scrim so video remains vivid while typography stays crisp */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#070B12]/72 via-[#070B12]/40 to-[#070B12]/82" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(7,11,18,0.16)_0%,rgba(7,11,18,0.68)_100%)]" />
      </div>

      {/* Foreground Content: Crest, Flags, Title, Slogan, Buttons & Armada Roster */}
      <main className="relative z-10 mx-auto w-full max-w-3xl flex flex-col items-center justify-center text-center">
        {/* Royal Chola Tiger Crest flanked by Imperial Tiger Flags */}
        <div className="flex items-center justify-center gap-4 sm:gap-6 mb-4">
          <CholaFlagBanner className="w-12 h-20 sm:w-16 sm:h-24 drop-shadow-[0_8px_18px_rgba(0,0,0,0.85)]" />
          <CholaTigerCrest className="w-20 h-20 sm:w-28 sm:h-28 drop-shadow-[0_10px_24px_rgba(212,175,55,0.35)]" />
          <CholaFlagBanner
            className="w-12 h-20 sm:w-16 sm:h-24 drop-shadow-[0_8px_18px_rgba(0,0,0,0.85)]"
            flipped
          />
        </div>

        <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-wide text-[#F5EFE6] drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)] text-balance">
          Chola Samrajya
        </h1>
        <p className="font-display text-base sm:text-xl font-semibold tracking-[0.26em] text-[#F4CE6A] mt-1 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          BATTLESHIP
        </p>

        {/* Proud Golden Slogan & English Translation (Center Aligned) */}
        <div className="mt-4 px-2 text-center">
          <p className="font-tamil text-lg sm:text-2xl font-bold text-[#F4CE6A] tracking-wide drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]">
            “புலிக்கொடி உயர, கடல் நம் வழி!”
          </p>
          <p className="mt-1 font-display text-xs sm:text-sm font-semibold tracking-wider text-[#F5EFE6]/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            “Raise the Tiger Banner — the Sea is Our Path!”
          </p>
        </div>

        {/* Exactly TWO Translucent Glass Mode Buttons */}
        <div className="mt-7 w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={onSelectVsBot}
            className="group cursor-pointer min-h-[124px] flex flex-col items-start justify-between rounded-2xl border border-[#D4AF37]/55 ring-1 ring-inset ring-white/10 bg-[#0A1628]/45 backdrop-blur-md p-6 text-left shadow-[0_10px_32px_rgba(0,0,0,0.45)] transition-all duration-200 hover:bg-[#10223D]/62 hover:border-[#F4CE6A] hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/45 text-[#F4CE6A]">
                <Bot className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-[#F4CE6A] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                Local Fleet →
              </span>
            </div>
            <div className="mt-4">
              <span className="block font-display text-xl font-bold tracking-wide text-[#F5EFE6]">
                VS BOT
              </span>
              <span className="mt-1 block text-xs sm:text-sm text-[#CBD5E1]">
                Battle the rival naval commander offline.
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onSelectMultiplayer}
            className="group cursor-pointer min-h-[124px] flex flex-col items-start justify-between rounded-2xl border border-[#D4AF37]/45 ring-1 ring-inset ring-white/10 bg-[#0A1628]/45 backdrop-blur-md p-6 text-left shadow-[0_10px_32px_rgba(0,0,0,0.45)] transition-all duration-200 hover:bg-[#10223D]/62 hover:border-[#F4CE6A] hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#9E2A2B]/35 border border-[#D4AF37]/45 text-[#F4CE6A]">
                <Users className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-[#F4CE6A] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                Online 1v1 →
              </span>
            </div>
            <div className="mt-4">
              <span className="block font-display text-xl font-bold tracking-wide text-[#F5EFE6]">
                MULTIPLAYER
              </span>
              <span className="mt-1 block text-xs sm:text-sm text-[#CBD5E1]">
                Host or join a private room with a 6-character code.
              </span>
            </div>
          </button>
        </div>

        {/* Fleet Silhouette Strip (Translucent Glass Cards) */}
        <section className="mt-8 w-full max-w-3xl border-t border-[#D4AF37]/25 pt-5">
          <h2 className="text-xs font-semibold tracking-[0.18em] text-[#F4CE6A]/90 uppercase mb-3.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
            Chola Armada Classes
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {SHIP_SPECS.map((spec) => (
              <div
                key={spec.id}
                className="w-full last:col-span-2 sm:last:col-span-1 last:max-w-[180px] sm:last:max-w-none last:mx-auto flex flex-col items-center justify-between rounded-xl bg-[#081220]/50 backdrop-blur-sm border border-[#D4AF37]/25 ring-1 ring-inset ring-white/5 px-2.5 py-3 shadow-[0_4px_16px_rgba(0,0,0,0.35)]"
              >
                <div className="w-full h-16 flex items-center justify-center">
                  <div
                    style={{ height: `${Math.round((spec.size / 5) * 60)}px` }}
                    className="flex items-center justify-center"
                  >
                    <CholaShipDockThumbnail shipId={spec.id} className="h-full w-auto" />
                  </div>
                </div>
                <span className="mt-2 text-xs font-semibold text-[#F5EFE6] leading-snug text-center">
                  {spec.name}
                </span>
                <span className="mt-0.5 text-[11px] font-mono-tabular text-[#F4CE6A]">
                  {spec.size} cells
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
