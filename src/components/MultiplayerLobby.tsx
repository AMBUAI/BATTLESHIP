import React, { useState } from 'react';
import { ArrowLeft, Check, Copy, Loader2, LogIn, PlusCircle, Share2, ShieldAlert } from 'lucide-react';

interface MultiplayerLobbyProps {
  mode: 'choose' | 'waiting';
  roomCode: string | null;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onHost: () => void;
  onJoin: (code: string) => void;
  onCancelWaiting: () => void;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  mode,
  roomCode,
  loading,
  error,
  onBack,
  onHost,
  onJoin,
  onCancelWaiting,
}) => {
  const [subMode, setSubMode] = useState<'select' | 'join'>('select');
  const [codeInput, setCodeInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const handleCopy = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareNote('Copy the 6-character code manually.');
    }
  };

  const handleShare = async () => {
    if (!roomCode) return;
    const text = `Join my Chola Samrajya Battleship match. Room Code: ${roomCode}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Chola Samrajya — Battleship',
          text,
        });
        return;
      } catch {
        // User cancelled share sheet or unavailable
      }
    }
    await handleCopy();
    setShareNote('Room code copied for sharing.');
    setTimeout(() => setShareNote(null), 2400);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    onJoin(cleaned);
  };

  if (mode === 'waiting' && roomCode) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-8 sm:py-12">
        <div className="rounded-2xl border border-[#8C6239]/55 bg-[#0B1628] p-6 sm:p-8 text-center shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
          <p className="text-xs font-medium tracking-[0.2em] text-[#D4AF37] uppercase">
            Multiplayer Room Ready
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#F5EFE6]">
            Share Room Code
          </h2>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Send this 6-character code to your opponent. Fleet placement begins as soon as they join.
          </p>

          <div className="mt-6 rounded-xl border border-[#D4AF37]/50 bg-[#070B12] px-4 py-5">
            <span className="block font-mono-tabular text-3xl sm:text-4xl font-bold tracking-[0.28em] text-[#F4CE6A] pl-[0.28em]">
              {roomCode}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2A3F5F] bg-[#11223B] px-4 py-2.5 text-sm font-medium text-[#F5EFE6] transition-all hover:bg-[#172C4B] hover:border-[#D4AF37] active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              {copied ? <Check className="w-4 h-4 text-[#F4CE6A]" /> : <Copy className="w-4 h-4 text-[#D4AF37]" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#070B12] transition-all hover:bg-[#F4CE6A] active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </button>
          </div>

          {shareNote && (
            <p className="mt-3 text-xs text-[#D4AF37]">{shareNote}</p>
          )}

          <div className="mt-7 flex items-center justify-center gap-2.5 text-sm text-[#B6C2D2]">
            <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
            <span>Waiting for opponent to join...</span>
          </div>

          <button
            type="button"
            onClick={onCancelWaiting}
            className="cursor-pointer mt-6 min-h-[44px] w-full rounded-xl border border-[#243856] bg-[#091322] px-4 py-2.5 text-sm font-medium text-[#94A3B8] transition-all hover:text-[#F5EFE6] hover:border-[#8C6239] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
          >
            Cancel Room
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:py-12">
      <button
        type="button"
        onClick={() => {
          if (subMode === 'join') {
            setSubMode('select');
          } else {
            onBack();
          }
        }}
        className="cursor-pointer mb-5 min-h-[44px] inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-medium text-[#94A3B8] hover:text-[#F4CE6A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{subMode === 'join' ? 'Back to Multiplayer' : 'Back to Dashboard'}</span>
      </button>

      <div className="rounded-2xl border border-[#8C6239]/55 bg-[#0B1628] p-6 sm:p-8 shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
        <p className="text-xs font-medium tracking-[0.2em] text-[#D4AF37] uppercase">
          Online 1v1 Naval Battle
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-bold text-[#F5EFE6]">
          {subMode === 'select' ? 'Host or Join Match' : 'Enter Room Code'}
        </h2>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#EF4444]/50 bg-[#7F1D1D]/30 px-4 py-3 text-sm text-[#FCA5A5]"
          >
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {subMode === 'select' ? (
          <div className="mt-6 grid grid-cols-1 gap-4">
            <button
              type="button"
              disabled={loading}
              onClick={onHost}
              className="group cursor-pointer min-h-[88px] flex items-center justify-between gap-4 rounded-xl border border-[#D4AF37]/50 bg-[#112138] p-5 text-left transition-all hover:bg-[#162B47] hover:border-[#F4CE6A] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F4CE6A]">
                  <PlusCircle className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <span className="block font-display text-lg font-bold text-[#F5EFE6]">
                    HOST
                  </span>
                  <span className="mt-0.5 block text-xs sm:text-sm text-[#94A3B8]">
                    Create a new 6-character room code for a friend.
                  </span>
                </div>
              </div>
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37] shrink-0" />
              ) : (
                <span className="text-sm font-semibold text-[#F4CE6A] group-hover:translate-x-0.5 transition-transform shrink-0 whitespace-nowrap">
                  Create →
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => setSubMode('join')}
              className="group cursor-pointer min-h-[88px] flex items-center justify-between gap-4 rounded-xl border border-[#243856] bg-[#0E1B30] p-5 text-left transition-all hover:bg-[#142540] hover:border-[#D4AF37]/70 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9E2A2B]/30 border border-[#D4AF37]/35 text-[#F4CE6A]">
                  <LogIn className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <span className="block font-display text-lg font-bold text-[#F5EFE6]">
                    JOIN
                  </span>
                  <span className="mt-0.5 block text-xs sm:text-sm text-[#94A3B8]">
                    Enter a 6-character code shared by the host.
                  </span>
                </div>
              </div>
              <span className="text-sm font-semibold text-[#D4AF37] group-hover:translate-x-0.5 transition-transform shrink-0 whitespace-nowrap">
                Enter Code →
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleJoinSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="room-code-input" className="block text-xs font-medium text-[#B6C2D2] mb-2">
                6-Character Room Code
              </label>
              <input
                id="room-code-input"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={6}
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                }
                placeholder="e.g. K7M4P9"
                className="w-full min-h-[52px] rounded-xl border border-[#2A3F5F] bg-[#070B12] px-4 text-center font-mono-tabular text-2xl font-bold tracking-[0.26em] text-[#F4CE6A] placeholder:text-[#475569] placeholder:tracking-normal placeholder:text-base focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || codeInput.trim().length !== 6}
              className="cursor-pointer min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070B12] transition-all hover:bg-[#F4CE6A] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Join Room</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
