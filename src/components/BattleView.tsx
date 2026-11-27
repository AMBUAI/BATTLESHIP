import React, { useEffect, useState } from 'react';
import { Anchor, Crosshair, ShieldAlert, WifiOff } from 'lucide-react';
import {
  SHIP_SPECS,
  type AttackRecord,
  type Coord,
  type PlacedShip,
  type ShipId,
  type SunkShipInfo,
} from '../shared/battleship';
import { CholaCompassRose, CholaFlagBanner } from './CholaCrest';
import { SeaGrid, type ActiveImpactEffect, type ActiveProjectile } from './SeaGrid';

interface BattleViewProps {
  isMultiplayer: boolean;
  roomCode?: string | null;
  isMyTurn: boolean;
  isAnimating: boolean;
  myFleet: PlacedShip[];
  myAttacks: AttackRecord[];
  incomingAttacks: AttackRecord[];
  myShipsRemaining: number;
  opponentShipsRemaining: number;
  mySunkShipIds: ShipId[];
  opponentSunkShips: SunkShipInfo[];
  lastActionText: string | null;
  lastPlayerShot: Coord | null;
  lastEnemyShot: Coord | null;
  enemyBoardProjectile: ActiveProjectile | null;
  enemyBoardImpact: ActiveImpactEffect | null;
  playerBoardProjectile: ActiveProjectile | null;
  playerBoardImpact: ActiveImpactEffect | null;
  // Multiplayer network & grace status
  wsReconnecting?: boolean;
  opponentConnected?: boolean;
  opponentDisconnectDeadline?: number | null;
  onFireShot: (coord: Coord) => void;
  onLeaveMatch: () => void;
}

export const BattleView: React.FC<BattleViewProps> = ({
  isMultiplayer,
  roomCode,
  isMyTurn,
  isAnimating,
  myFleet,
  myAttacks,
  incomingAttacks,
  myShipsRemaining,
  opponentShipsRemaining,
  mySunkShipIds,
  opponentSunkShips,
  lastActionText,
  lastPlayerShot,
  lastEnemyShot,
  enemyBoardProjectile,
  enemyBoardImpact,
  playerBoardProjectile,
  playerBoardImpact,
  wsReconnecting = false,
  opponentConnected = true,
  opponentDisconnectDeadline = null,
  onFireShot,
  onLeaveMatch,
}) => {
  const [mobileBoardTab, setMobileBoardTab] = useState<'enemy' | 'player'>('enemy');
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (playerBoardProjectile || playerBoardImpact) {
      setMobileBoardTab('player');
    }
  }, [playerBoardProjectile, playerBoardImpact]);

  useEffect(() => {
    if (isMyTurn && !isAnimating && !playerBoardImpact) {
      setMobileBoardTab('enemy');
    }
  }, [isMyTurn, isAnimating, playerBoardImpact]);

  useEffect(() => {
    if (!opponentDisconnectDeadline) {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.ceil((opponentDisconnectDeadline - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    update();
    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [opponentDisconnectDeadline]);

  const opponentSunkSet = new Set(opponentSunkShips.map((s) => s.id));
  const mySunkSet = new Set(mySunkShipIds);

  return (
    <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 py-3 sm:py-5">
      {/* Compact Battle Status HUD */}
      <div className="rounded-2xl border border-[#1E2D45] bg-[#0B1628] px-3.5 py-3 sm:px-5 sm:py-3.5 mb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Turn Signal (Icon + Text + Color) */}
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                isMyTurn
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F4CE6A]'
                  : 'border-[#334155] bg-[#0F1E33] text-[#94A3B8]'
              }`}
            >
              {isMyTurn ? <Crosshair className="w-4 h-4" /> : <Anchor className="w-4 h-4" />}
            </span>
            <div>
              <p className="text-sm sm:text-base font-bold text-[#F5EFE6] leading-tight">
                {isMyTurn
                  ? isAnimating
                    ? 'Firing Flaming Stone...'
                    : 'Your Turn — Target Enemy Waters'
                  : isMultiplayer
                  ? "Opponent's Turn — Stand Ready"
                  : 'Rival Admiral Firing...'}
              </p>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {lastActionText || 'Select any untargeted coordinate on the enemy chart.'}
              </p>
            </div>
          </div>

          {/* Fleet Remaining Counters + Leave */}
          <div className="flex items-center gap-4 ml-auto">
            <div className="flex items-center gap-3 text-xs sm:text-sm font-mono-tabular">
              <div className="text-right">
                <span className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">
                  Your Fleet
                </span>
                <span className="font-bold text-[#F5EFE6]">{myShipsRemaining}/5</span>
              </div>
              <span className="text-[#334155]" aria-hidden="true">·</span>
              <div className="text-right">
                <span className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">
                  Enemy Fleet
                </span>
                <span className="font-bold text-[#F4CE6A]">{opponentShipsRemaining}/5</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLeaveMatch}
              className="cursor-pointer min-h-[38px] rounded-lg border border-[#243856] bg-[#0E1B30] px-3.5 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F5EFE6] hover:border-[#8C6239] active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              Exit
            </button>
          </div>
        </div>

        {/* Network / Grace Warnings */}
        {wsReconnecting && (
          <div
            role="status"
            className="mt-2.5 flex items-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#78350F]/30 px-3 py-2 text-xs text-[#FDE68A]"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Connection interrupted — reconnecting to match...</span>
          </div>
        )}

        {isMultiplayer && !opponentConnected && secondsLeft !== null && (
          <div
            role="status"
            className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#78350F]/30 px-3 py-2 text-xs text-[#FDE68A]"
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>
                {roomCode ? `Room ${roomCode}: ` : ''}Opponent disconnected. Victory by abandonment if not back in:
              </span>
            </span>
            <span className="font-mono-tabular font-bold shrink-0">{secondsLeft}s</span>
          </div>
        )}
      </div>

      {/* Mobile Portrait Segmented Board Switcher */}
      <div className="lg:hidden mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#1E2D45] bg-[#091322] p-1">
        <button
          type="button"
          onClick={() => setMobileBoardTab('enemy')}
          className={`cursor-pointer min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A] ${
            mobileBoardTab === 'enemy'
              ? 'bg-[#D4AF37] text-[#070B12]'
              : 'text-[#94A3B8] hover:text-[#F5EFE6]'
          }`}
        >
          <Crosshair className="w-4 h-4 shrink-0" />
          <span>Enemy Waters ({opponentShipsRemaining}/5)</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileBoardTab('player')}
          className={`cursor-pointer min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A] ${
            mobileBoardTab === 'player'
              ? 'bg-[#1B3152] text-[#F5EFE6]'
              : 'text-[#94A3B8] hover:text-[#F5EFE6]'
          }`}
        >
          <Anchor className="w-4 h-4 shrink-0" />
          <span>Your Fleet ({myShipsRemaining}/5)</span>
        </button>
      </div>

      {/* Dual 10x10 War-Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        {/* Player's Own Fleet Grid */}
        <section
          className={`${
            mobileBoardTab === 'player' ? 'block' : 'hidden lg:block'
          } max-w-[480px] w-full mx-auto lg:max-w-none`}
        >
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#F5EFE6] flex items-center gap-2">
              <CholaFlagBanner className="w-4 h-6" />
              <span>Your Fleet Chart</span>
            </h2>
            <span className="text-xs font-mono-tabular text-[#94A3B8]">
              {myShipsRemaining} afloat
            </span>
          </div>

          <SeaGrid
            variant="player"
            ships={myFleet}
            sunkShipIds={mySunkShipIds}
            attacks={incomingAttacks}
            lastShotCoord={lastEnemyShot}
            projectile={playerBoardProjectile}
            impactEffect={playerBoardImpact}
          />

          {/* Your Fleet Roster Status */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-[#94A3B8]">
            {SHIP_SPECS.map((spec) => {
              const sunk = mySunkSet.has(spec.id);
              return (
                <span
                  key={spec.id}
                  className={sunk ? 'line-through text-[#EF4444]/80' : 'text-[#CBD5E1]'}
                >
                  {spec.shortLabel} ({spec.size})
                </span>
              );
            })}
          </div>
        </section>

        {/* Enemy Targeting Grid */}
        <section
          className={`${
            mobileBoardTab === 'enemy' ? 'block' : 'hidden lg:block'
          } max-w-[480px] w-full mx-auto lg:max-w-none`}
        >
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#F4CE6A] flex items-center gap-2">
              <CholaCompassRose className="w-5 h-5" />
              <span>Enemy Targeting Chart</span>
            </h2>
            <span className="text-xs font-mono-tabular text-[#D4AF37]">
              {isMyTurn && !isAnimating ? 'Tap to fire' : 'Locked'}
            </span>
          </div>

          <SeaGrid
            variant="enemy"
            sunkShips={opponentSunkShips}
            attacks={myAttacks}
            canAttack={isMyTurn && !isAnimating && !wsReconnecting}
            onCellTap={onFireShot}
            lastShotCoord={lastPlayerShot}
            projectile={enemyBoardProjectile}
            impactEffect={enemyBoardImpact}
          />

          {/* Enemy Sunk Intel (Only reveals sunk ships) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-[#94A3B8]">
            {SHIP_SPECS.map((spec) => {
              const sunk = opponentSunkSet.has(spec.id);
              return (
                <span
                  key={spec.id}
                  className={sunk ? 'line-through text-[#F59E0B]' : 'text-[#64748B]'}
                >
                  {spec.shortLabel} ({spec.size})
                </span>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
