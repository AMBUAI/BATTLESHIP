import React from 'react';
import { Check, Loader2, RotateCcw, Home, ShieldOff, Trophy } from 'lucide-react';
import type { AttackRecord, MatchEndReason, RematchVote } from '../shared/battleship';
import { CholaFlagBanner, CholaTigerCrest } from './CholaCrest';

interface ResultViewProps {
  won: boolean;
  endReason: MatchEndReason | null;
  isMultiplayer: boolean;
  myShipsRemaining: number;
  opponentShipsRemaining: number;
  myAttacks: AttackRecord[];
  myRematchVote?: RematchVote;
  opponentRematchVote?: RematchVote;
  opponentConnected?: boolean;
  rematchDeclinedNotice?: string | null;
  onPlayAgain: () => void;
  onDeclineRematch?: () => void;
  onDashboard: () => void;
}

export const ResultView: React.FC<ResultViewProps> = ({
  won,
  endReason,
  isMultiplayer,
  myShipsRemaining,
  opponentShipsRemaining,
  myAttacks,
  myRematchVote = 'none',
  opponentRematchVote = 'none',
  opponentConnected = true,
  rematchDeclinedNotice = null,
  onPlayAgain,
  onDeclineRematch,
  onDashboard,
}) => {
  const totalShots = myAttacks.length;
  const totalHits = myAttacks.filter((a) => a.hit).length;
  const accuracy = totalShots > 0 ? Math.round((totalHits / totalShots) * 100) : 0;

  const isAbandonment = endReason === 'ABANDONMENT';
  const title = won
    ? isAbandonment
      ? 'Victory by Abandonment'
      : 'Samrajya Victory'
    : isAbandonment
    ? 'Defeat by Abandonment'
    : 'Fleet Lost';

  const subtitle = won
    ? isAbandonment
      ? 'The opposing commander withdrew or lost connection past the grace period.'
      : 'All five enemy vessels have been sunk beneath the Indian Ocean.'
    : isAbandonment
    ? 'Your fleet lost connection past the grace period and forfeited the battle.'
    : 'Your five Chola warships were lost in battle.';

  const waitingForOpponentRematch = isMultiplayer && myRematchVote === 'accept' && opponentRematchVote !== 'accept';
  const opponentRequestedRematch = isMultiplayer && opponentRematchVote === 'accept' && myRematchVote === 'none';

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:py-14">
      <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#0B1628] p-6 sm:p-8 text-center">
        <div className="flex justify-center mb-4">
          {won ? (
            <div className="flex items-center justify-center gap-3">
              <CholaFlagBanner className="w-10 h-16" />
              <div className="relative">
                <CholaTigerCrest className="w-20 h-20" />
                <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#D4AF37] text-[#070B12]">
                  <Trophy className="w-4 h-4" />
                </span>
              </div>
              <CholaFlagBanner className="w-10 h-16" flipped />
            </div>
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[#8C6239]/50 bg-[#1B1418] text-[#D97706]">
              <ShieldOff className="w-9 h-9" />
            </div>
          )}
        </div>

        <p className="text-xs font-medium tracking-[0.2em] text-[#D4AF37] uppercase">
          Match Complete
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6] text-balance">
          {title}
        </h1>
        <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">{subtitle}</p>

        {/* Match Summary Stats */}
        <div className="mt-6 grid grid-cols-3 gap-2 rounded-xl border border-[#1E2D45] bg-[#070B12] p-3.5">
          <div>
            <span className="block text-[11px] text-[#94A3B8]">Your Ships</span>
            <span className="mt-0.5 block font-mono-tabular text-lg font-bold text-[#F5EFE6]">
              {myShipsRemaining}/5
            </span>
          </div>
          <div className="border-x border-[#1E2D45]">
            <span className="block text-[11px] text-[#94A3B8]">Enemy Ships</span>
            <span className="mt-0.5 block font-mono-tabular text-lg font-bold text-[#F4CE6A]">
              {opponentShipsRemaining}/5
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#94A3B8]">Accuracy</span>
            <span className="mt-0.5 block font-mono-tabular text-lg font-bold text-[#F5EFE6]">
              {accuracy}%
            </span>
          </div>
        </div>

        {/* Mutual Rematch Prompt (Multiplayer) */}
        {opponentRequestedRematch && (
          <div className="mt-5 rounded-xl border border-[#D4AF37]/50 bg-[#12243D] px-4 py-3 text-sm text-[#F4CE6A]">
            Opponent wants a rematch. Accept to begin fleet placement again.
          </div>
        )}

        {waitingForOpponentRematch && (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-[#243856] bg-[#0E1B30] px-4 py-3 text-sm text-[#B6C2D2]">
            <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
            <span>Waiting for opponent to agree to Play Again...</span>
          </div>
        )}

        {isMultiplayer && !opponentConnected && !rematchDeclinedNotice && (
          <div className="mt-5 rounded-xl border border-[#F59E0B]/40 bg-[#78350F]/25 px-4 py-3 text-sm text-[#FDE68A]">
            Opponent disconnected — return to Dashboard to start a new match.
          </div>
        )}

        {rematchDeclinedNotice && (
          <div className="mt-5 rounded-xl border border-[#EF4444]/40 bg-[#7F1D1D]/25 px-4 py-3 text-sm text-[#FCA5A5]">
            {rematchDeclinedNotice}
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {opponentRequestedRematch ? (
            <>
              <button
                type="button"
                onClick={onPlayAgain}
                className="cursor-pointer min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070B12] hover:bg-[#F4CE6A] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
              >
                <Check className="w-4 h-4" />
                <span>Accept Play Again</span>
              </button>
              <button
                type="button"
                onClick={onDeclineRematch || onDashboard}
                className="cursor-pointer min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#243856] bg-[#0F1E33] px-5 py-3 text-sm font-semibold text-[#F5EFE6] hover:border-[#EF4444]/60 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
              >
                <span>Decline</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={waitingForOpponentRematch || (isMultiplayer && !opponentConnected)}
                onClick={onPlayAgain}
                className="cursor-pointer min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070B12] hover:bg-[#F4CE6A] active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>PLAY AGAIN</span>
              </button>
              <button
                type="button"
                onClick={onDashboard}
                className="cursor-pointer min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#243856] bg-[#0F1E33] px-5 py-3 text-sm font-semibold text-[#F5EFE6] hover:bg-[#162945] hover:border-[#8C6239] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
              >
                <Home className="w-4 h-4" />
                <span>DASHBOARD</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
