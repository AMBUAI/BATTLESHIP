import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, RotateCw, Shuffle, Trash2 } from 'lucide-react';
import {
  SHIP_SPECS,
  canPlaceShip,
  generateRandomFleet,
  getShipSpec,
  type Coord,
  type Orientation,
  type PlacedShip,
  type ShipId,
} from '../shared/battleship';
import { CholaShipDockThumbnail } from './CholaShips';
import { SeaGrid } from './SeaGrid';

interface PlacementViewProps {
  isMultiplayer: boolean;
  roomCode?: string | null;
  initialFleet?: PlacedShip[] | null;
  confirmedOnServer?: boolean;
  opponentConfirmed?: boolean;
  opponentConnected?: boolean;
  opponentDisconnectDeadline?: number | null;
  onConfirmFleet: (fleet: PlacedShip[]) => void;
  onExitMatch: () => void;
}

export const PlacementView: React.FC<PlacementViewProps> = ({
  isMultiplayer,
  roomCode,
  initialFleet = null,
  confirmedOnServer = false,
  opponentConfirmed = false,
  opponentConnected = true,
  opponentDisconnectDeadline = null,
  onConfirmFleet,
  onExitMatch,
}) => {
  const [placedShips, setPlacedShips] = useState<PlacedShip[]>(() => initialFleet ?? []);
  const [selectedShipId, setSelectedShipId] = useState<ShipId | null>(() =>
    initialFleet && initialFleet.length === SHIP_SPECS.length ? null : SHIP_SPECS[0].id
  );
  const [orientation, setOrientation] = useState<Orientation>('H');
  const [placementFeedback, setPlacementFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const prevConfirmedRef = React.useRef(confirmedOnServer);

  useEffect(() => {
    if (confirmedOnServer && initialFleet && initialFleet.length === SHIP_SPECS.length) {
      setPlacedShips(initialFleet);
      setSelectedShipId(null);
    } else if (prevConfirmedRef.current && !confirmedOnServer && !initialFleet) {
      // Rematch started: clear previous board
      setPlacedShips([]);
      setSelectedShipId(SHIP_SPECS[0].id);
      setPlacementFeedback(null);
    }
    prevConfirmedRef.current = confirmedOnServer;
  }, [confirmedOnServer, initialFleet]);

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

  // Keyboard shortcut 'R' to rotate active ship
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        if (confirmedOnServer) return;
        setOrientation((prev) => (prev === 'H' ? 'V' : 'H'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmedOnServer]);

  const placedMap = useMemo(() => {
    const map = new Map<ShipId, PlacedShip>();
    for (const ship of placedShips) {
      map.set(ship.id, ship);
    }
    return map;
  }, [placedShips]);

  const nextUnplacedShipId = (ships: PlacedShip[]): ShipId | null => {
    const ids = new Set(ships.map((s) => s.id));
    const next = SHIP_SPECS.find((spec) => !ids.has(spec.id));
    return next ? next.id : null;
  };

  const handleToggleOrientation = () => {
    if (confirmedOnServer) return;
    setOrientation((prev) => (prev === 'H' ? 'V' : 'H'));
    setPlacementFeedback(null);
  };

  const handleAutoArrange = () => {
    if (confirmedOnServer) return;
    const randomFleet = generateRandomFleet();
    setPlacedShips(randomFleet);
    setSelectedShipId(null);
    setPlacementFeedback(null);
  };

  const handleClear = () => {
    if (confirmedOnServer) return;
    setPlacedShips([]);
    setSelectedShipId(SHIP_SPECS[0].id);
    setPlacementFeedback(null);
  };

  const handleCellTap = (coord: Coord) => {
    if (confirmedOnServer) return;
    if (!selectedShipId) return;

    const candidate: PlacedShip = {
      id: selectedShipId,
      row: coord.row,
      col: coord.col,
      orientation,
    };

    if (!canPlaceShip(candidate, placedShips, selectedShipId)) {
      setPlacementFeedback('Cannot place there — ships cannot overlap or extend past the 10×10 chart.');
      return;
    }

    const updated = [...placedShips.filter((s) => s.id !== selectedShipId), candidate];
    setPlacedShips(updated);
    setPlacementFeedback(null);
    setSelectedShipId(nextUnplacedShipId(updated));
  };

  const handleShipTapOnBoard = (shipId: ShipId) => {
    if (confirmedOnServer) return;
    const existing = placedMap.get(shipId);
    if (!existing) return;
    // Pick the ship up for repositioning / rotation
    setPlacedShips((prev) => prev.filter((s) => s.id !== shipId));
    setSelectedShipId(shipId);
    setOrientation(existing.orientation);
    setPlacementFeedback(`Selected ${getShipSpec(shipId).name} — tap the chart to reposition or rotate.`);
  };

  const handleDockSelect = (shipId: ShipId) => {
    if (confirmedOnServer) return;
    if (placedMap.has(shipId)) {
      // Pick up from board if already placed so player can move or rotate it
      const existing = placedMap.get(shipId)!;
      setPlacedShips((prev) => prev.filter((s) => s.id !== shipId));
      setSelectedShipId(shipId);
      setOrientation(existing.orientation);
      setPlacementFeedback(`Moved ${getShipSpec(shipId).name} back to dock — tap chart to place.`);
    } else {
      setSelectedShipId(shipId);
      setPlacementFeedback(null);
    }
  };

  const allPlaced = placedShips.length === SHIP_SPECS.length;

  return (
    <div className="mx-auto w-full max-w-5xl px-3 sm:px-6 py-4 sm:py-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#D4AF37] uppercase">
            {isMultiplayer && roomCode ? `Room ${roomCode} · Fleet Deployment` : 'Vs Bot · Fleet Deployment'}
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6]">
            {confirmedOnServer ? 'Fleet Anchored & Ready' : 'Deploy Your Chola Armada'}
          </h1>
        </div>

        <button
          type="button"
          onClick={onExitMatch}
          className="cursor-pointer min-h-[40px] rounded-lg border border-[#243856] bg-[#0B1628] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#94A3B8] hover:text-[#F5EFE6] hover:border-[#8C6239] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
        >
          Leave Match
        </button>
      </div>

      {/* Opponent Disconnect Grace Banner */}
      {isMultiplayer && !opponentConnected && secondsLeft !== null && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-[#F59E0B]/50 bg-[#78350F]/30 px-4 py-3 text-sm text-[#FDE68A] flex items-center justify-between gap-3"
        >
          <span>Opponent disconnected. Waiting for reconnection...</span>
          <span className="font-mono-tabular font-bold shrink-0">{secondsLeft}s</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        {/* Left: 10x10 Fleet Chart */}
        <div className="w-full max-w-[480px] mx-auto lg:max-w-none">
          <SeaGrid
            variant="placement"
            ships={placedShips}
            onCellTap={handleCellTap}
            onShipTapOnBoard={handleShipTapOnBoard}
            previewShip={
              !confirmedOnServer && selectedShipId
                ? {
                    id: selectedShipId,
                    orientation,
                    isValid: (row, col) =>
                      canPlaceShip(
                        { id: selectedShipId, row, col, orientation },
                        placedShips,
                        selectedShipId
                      ),
                  }
                : null
            }
          />

          <p className="mt-2.5 text-xs text-center text-[#94A3B8]">
            {confirmedOnServer
              ? 'Your ship positions are locked and hidden from the enemy.'
              : selectedShipId
              ? `Tap any coordinate to place ${getShipSpec(selectedShipId).name} (${orientation === 'H' ? 'Horizontal' : 'Vertical'}). Tap a placed ship to move it.`
              : 'All 5 vessels positioned. Tap any vessel on the chart to adjust, or confirm battle.'}
          </p>

          {placementFeedback && (
            <p role="status" className="mt-2 text-xs text-center text-[#FBBF24]">
              {placementFeedback}
            </p>
          )}
        </div>

        {/* Right: Dock & Placement Controls */}
        <aside className="rounded-2xl border border-[#1E2D45] bg-[#0B1628] p-4 sm:p-5 space-y-4">
          {confirmedOnServer ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-[#F4CE6A] mx-auto" />
              <h2 className="font-display text-lg font-bold text-[#F5EFE6]">
                Deployment Confirmed
              </h2>
              <div className="flex items-center justify-center gap-2 text-sm text-[#B6C2D2]">
                <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                <span>
                  {opponentConfirmed
                    ? 'Starting battle...'
                    : 'Waiting for opponent to finish placing ships...'}
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Action Controls */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleToggleOrientation}
                  className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#12223A] px-3 py-2 text-xs sm:text-sm font-medium text-[#F4CE6A] hover:bg-[#172C4B] hover:border-[#F4CE6A] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
                >
                  <RotateCw className="w-4 h-4 shrink-0" />
                  <span>{orientation === 'H' ? 'Horiz' : 'Vert'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleAutoArrange}
                  className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#243856] bg-[#0F1E33] px-3 py-2 text-xs sm:text-sm font-medium text-[#F5EFE6] hover:bg-[#162945] hover:border-[#8C6239] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
                >
                  <Shuffle className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                  <span>Random</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  disabled={placedShips.length === 0}
                  className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#243856] bg-[#0F1E33] px-3 py-2 text-xs sm:text-sm font-medium text-[#94A3B8] hover:bg-[#162945] hover:text-[#F5EFE6] hover:border-[#8C6239] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Clear</span>
                </button>
              </div>

              {/* Five Chola Ship Dock */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span>Fleet Roster</span>
                  <span className="font-mono-tabular">{placedShips.length}/5 placed</span>
                </div>

                {SHIP_SPECS.map((spec) => {
                  const isPlaced = placedMap.has(spec.id);
                  const isSelected = selectedShipId === spec.id;

                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => handleDockSelect(spec.id)}
                      className={`cursor-pointer w-full min-h-[52px] flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A] ${
                        isSelected
                          ? 'border-[#F4CE6A] bg-[#162B47]'
                          : isPlaced
                          ? 'border-[#1E3352] bg-[#091322] opacity-80 hover:opacity-100'
                          : 'border-[#243856] bg-[#0E1C31] hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-[#F5EFE6] truncate">
                          {spec.name}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                          {spec.size} cells · {isPlaced ? 'Placed (tap to move)' : isSelected ? 'Selected' : 'Tap to place'}
                        </span>
                      </div>

                      <div className="shrink-0 w-10 h-11 flex items-center justify-center">
                        <CholaShipDockThumbnail shipId={spec.id} className="h-10 w-auto" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Confirm CTA */}
              <button
                type="button"
                disabled={!allPlaced}
                onClick={() => onConfirmFleet(placedShips)}
                className="cursor-pointer min-h-[48px] w-full rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070B12] transition-all hover:bg-[#F4CE6A] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
              >
                {allPlaced ? 'Confirm Fleet & Begin Battle' : `Place ${SHIP_SPECS.length - placedShips.length} More Vessel${SHIP_SPECS.length - placedShips.length === 1 ? '' : 's'}`}
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
