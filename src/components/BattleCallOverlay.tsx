import React, { useEffect } from 'react';
import { CholaFlagBanner } from './CholaCrest';

interface BattleCallOverlayProps {
  visible: boolean;
  firstAttackerText: string;
  onDismiss: () => void;
}

export const BattleCallOverlay: React.FC<BattleCallOverlayProps> = ({
  visible,
  firstAttackerText,
  onDismiss,
}) => {
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(onDismiss, 2100);
    return () => window.clearTimeout(timer);
  }, [visible, onDismiss]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Battle commences"
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050911]/85 backdrop-blur-sm px-4"
    >
      <div className="animate-conch-rise relative w-full max-w-md rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-b from-[#11223B] via-[#0B1628] to-[#070B12] p-6 sm:p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
        {/* Flanking Chola Flags */}
        <div className="flex items-end justify-center gap-4 mb-3">
          <CholaFlagBanner className="w-12 h-20 opacity-90" />
          <img
            src="/assets/chola/conch_blower.png"
            alt="Chola watchman sounding the battle conch shell atop the mast"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-44 sm:h-52 w-auto object-contain drop-shadow-[0_10px_22px_rgba(212,175,55,0.28)] select-none"
          />
          <CholaFlagBanner className="w-12 h-20 opacity-90" flipped />
        </div>

        <div className="flex items-center justify-center gap-2 mb-1">
          <img
            src="/assets/chola/conch_shell.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-8 h-5 object-contain"
          />
          <span className="text-xs font-semibold tracking-[0.2em] text-[#D4AF37] uppercase">
            Shankha Sounded
          </span>
          <img
            src="/assets/chola/conch_shell.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-8 h-5 object-contain -scale-x-100"
          />
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6] text-balance">
          Both Fleets Ready — Battle!
        </h2>
        <p className="mt-2 text-sm text-[#F4CE6A] font-medium">
          {firstAttackerText}
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer mt-5 min-h-[42px] rounded-xl border border-[#D4AF37]/50 bg-[#142947] px-5 py-2 text-xs font-semibold tracking-wide text-[#F5EFE6] hover:bg-[#1B355B] hover:border-[#F4CE6A] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
        >
          Tap to Enter Battle
        </button>
      </div>
    </div>
  );
};
