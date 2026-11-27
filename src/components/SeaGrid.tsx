import React, { useMemo, useState } from 'react';
import {
  COL_LABELS,
  GRID_SIZE,
  ROW_LABELS,
  coordKey,
  coordToLabel,
  getShipCells,
  getShipSpec,
  type AttackRecord,
  type Coord,
  type Orientation,
  type PlacedShip,
  type ShipId,
  type SunkShipInfo,
} from '../shared/battleship';
import { CholaShipSprite } from './CholaShips';

export interface ActiveImpactEffect {
  row: number;
  col: number;
  hit: boolean;
  key: number;
}

export interface ActiveProjectile {
  row: number;
  col: number;
  key: number;
}

interface SeaGridProps {
  variant: 'placement' | 'player' | 'enemy';
  ships?: PlacedShip[];
  sunkShips?: SunkShipInfo[];
  sunkShipIds?: ShipId[];
  attacks?: AttackRecord[];
  canAttack?: boolean;
  onCellTap?: (coord: Coord) => void;
  previewShip?: {
    id: ShipId;
    orientation: Orientation;
    isValid: (row: number, col: number) => boolean;
  } | null;
  onShipTapOnBoard?: (shipId: ShipId) => void;
  projectile?: ActiveProjectile | null;
  impactEffect?: ActiveImpactEffect | null;
  lastShotCoord?: Coord | null;
}

export const SeaGrid: React.FC<SeaGridProps> = ({
  variant,
  ships = [],
  sunkShips = [],
  sunkShipIds = [],
  attacks = [],
  canAttack = false,
  onCellTap,
  previewShip = null,
  onShipTapOnBoard,
  projectile = null,
  impactEffect = null,
  lastShotCoord = null,
}) => {
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);

  const attackMap = useMemo(() => {
    const map = new Map<string, AttackRecord>();
    for (const a of attacks) {
      map.set(coordKey(a.row, a.col), a);
    }
    return map;
  }, [attacks]);

  const sunkShipSet = useMemo(() => new Set(sunkShipIds), [sunkShipIds]);

  const sunkCellSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of sunkShips) {
      for (const c of s.cells) {
        set.add(coordKey(c.row, c.col));
      }
    }
    if (variant === 'player') {
      for (const ship of ships) {
        if (sunkShipSet.has(ship.id)) {
          for (const c of getShipCells(ship)) {
            set.add(coordKey(c.row, c.col));
          }
        }
      }
    }
    return set;
  }, [sunkShips, sunkShipSet, ships, variant]);

  const shipAtCellMap = useMemo(() => {
    const map = new Map<string, ShipId>();
    if (variant === 'placement') {
      for (const ship of ships) {
        for (const c of getShipCells(ship)) {
          map.set(coordKey(c.row, c.col), ship.id);
        }
      }
    }
    return map;
  }, [ships, variant]);

  const previewCells = useMemo(() => {
    if (variant !== 'placement' || !previewShip || !hoverCoord) return null;
    const spec = getShipSpec(previewShip.id);
    const valid = previewShip.isValid(hoverCoord.row, hoverCoord.col);
    const cells: Coord[] = [];
    for (let i = 0; i < spec.size; i++) {
      const r = previewShip.orientation === 'V' ? hoverCoord.row + i : hoverCoord.row;
      const c = previewShip.orientation === 'H' ? hoverCoord.col + i : hoverCoord.col;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        cells.push({ row: r, col: c });
      }
    }
    return { valid, cells, anchor: hoverCoord, spec };
  }, [variant, previewShip, hoverCoord]);

  const previewCellSet = useMemo(() => {
    const set = new Set<string>();
    if (previewCells) {
      for (const c of previewCells.cells) {
        set.add(coordKey(c.row, c.col));
      }
    }
    return set;
  }, [previewCells]);

  const shipsToRender = useMemo(() => {
    if (variant === 'enemy') {
      return sunkShips.map((s) => ({
        id: s.id,
        row: s.row,
        col: s.col,
        orientation: s.orientation,
        size: s.size,
        sunk: true,
      }));
    }
    return ships.map((s) => ({
      id: s.id,
      row: s.row,
      col: s.col,
      orientation: s.orientation,
      size: getShipSpec(s.id).size,
      sunk: sunkShipSet.has(s.id),
    }));
  }, [variant, ships, sunkShips, sunkShipSet]);

  const isEnemyBoard = variant === 'enemy';

  return (
    <div
      className={`relative select-none rounded-xl p-2 sm:p-3 border transition-colors ${
        isEnemyBoard
          ? canAttack
            ? 'bg-[#091526] border-[#D4AF37]/65 shadow-[0_0_24px_rgba(212,175,55,0.14)]'
            : 'bg-[#091526] border-[#1E2D45]'
          : 'bg-[#081220] border-[#8C6239]/55'
      }`}
      onMouseLeave={() => setHoverCoord(null)}
    >
      {/* Column Header (Compass Corner + 1 - 10) */}
      <div className="grid grid-cols-[18px_1fr] sm:grid-cols-[22px_1fr] gap-1 mb-1 items-center">
        <div className="flex items-center justify-center" aria-hidden="true">
          <img
            src="/assets/chola/compass.png"
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-4 h-4 sm:w-5 sm:h-5 object-contain opacity-85"
          />
        </div>
        <div className="grid grid-cols-10 text-center">
          {COL_LABELS.map((colLabel) => (
            <span
              key={colLabel}
              className="text-[10px] sm:text-xs font-mono-tabular font-semibold text-[#94A3B8]"
            >
              {colLabel}
            </span>
          ))}
        </div>
      </div>

      {/* Main Row Labels + 10x10 Sea Matrix */}
      <div className="grid grid-cols-[18px_1fr] sm:grid-cols-[22px_1fr] gap-1 items-stretch">
        {/* Row Labels (A - J) */}
        <div className="grid grid-rows-10 items-center text-center">
          {ROW_LABELS.map((rowLabel) => (
            <span
              key={rowLabel}
              className="text-[10px] sm:text-xs font-mono-tabular font-semibold text-[#94A3B8]"
            >
              {rowLabel}
            </span>
          ))}
        </div>

        {/* 10x10 Grid Canvas */}
        <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-[#243856] bg-gradient-to-br from-[#0C213D] via-[#09172C] to-[#06101F]">
          {/* Subtle Indian Ocean depth sheen */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(circle at 25% 25%, rgba(56,189,248,0.16) 0%, transparent 45%), radial-gradient(circle at 75% 75%, rgba(212,175,55,0.10) 0%, transparent 50%)',
            }}
          />

          {/* Placed or Sunk Ships Layer */}
          <div className="pointer-events-none absolute inset-0 z-10 overflow-visible">
            {shipsToRender.map((ship) => {
              const leftPct = (ship.col / GRID_SIZE) * 100;
              const topPct = (ship.row / GRID_SIZE) * 100;
              const widthPct =
                ship.orientation === 'H' ? (ship.size / GRID_SIZE) * 100 : (1 / GRID_SIZE) * 100;
              const heightPct =
                ship.orientation === 'V' ? (ship.size / GRID_SIZE) * 100 : (1 / GRID_SIZE) * 100;

              return (
                <div
                  key={ship.id}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${widthPct}%`,
                    height: `${heightPct}%`,
                  }}
                  className="absolute"
                >
                  <CholaShipSprite
                    shipId={ship.id}
                    orientation={ship.orientation}
                    sunk={ship.sunk}
                  />
                </div>
              );
            })}
          </div>

          {/* Interactive 100-cell Grid */}
          <div className="relative z-20 grid grid-cols-10 grid-rows-10 w-full h-full">
            {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => {
              const row = Math.floor(index / GRID_SIZE);
              const col = index % GRID_SIZE;
              const key = coordKey(row, col);
              const attack = attackMap.get(key);
              const isSunkCell = sunkCellSet.has(key);
              const isLastShot =
                lastShotCoord !== null &&
                lastShotCoord.row === row &&
                lastShotCoord.col === col;
              const isPreview = previewCellSet.has(key);
              const existingShipId = shipAtCellMap.get(key);

              const isTargeted = Boolean(attack);
              const isClickable =
                (variant === 'enemy' && canAttack && !isTargeted) ||
                (variant === 'placement' && (Boolean(previewShip) || Boolean(existingShipId)));

              let cellBg = 'bg-transparent';
              if (isPreview && previewCells) {
                cellBg = previewCells.valid
                  ? 'bg-[#D4AF37]/30 ring-1 ring-inset ring-[#F4CE6A]'
                  : 'bg-[#DC2626]/35 ring-1 ring-inset ring-[#F87171]';
              } else if (isSunkCell) {
                cellBg = 'bg-[#7F1D1D]/35';
              } else if (attack?.hit) {
                cellBg = 'bg-[#991B1B]/25';
              } else if (attack && !attack.hit) {
                cellBg = 'bg-[#0F2942]/35';
              }

              const ariaLabel = `${
                isEnemyBoard ? 'Enemy waters' : 'Your fleet'
              } ${coordToLabel(row, col)}${
                attack ? (attack.hit ? ' hit' : ' miss') : ''
              }`;

              return (
                <button
                  key={key}
                  type="button"
                  disabled={!isClickable && variant === 'enemy'}
                  aria-label={ariaLabel}
                  onMouseEnter={() => {
                    if (variant === 'placement') setHoverCoord({ row, col });
                  }}
                  onClick={() => {
                    if (variant === 'placement') {
                      if (existingShipId && onShipTapOnBoard && !previewShip) {
                        onShipTapOnBoard(existingShipId);
                        return;
                      }
                      if (existingShipId && onShipTapOnBoard && previewShip) {
                        if (!previewShip.isValid(row, col)) {
                          onShipTapOnBoard(existingShipId);
                          return;
                        }
                      }
                    }
                    if (onCellTap) {
                      onCellTap({ row, col });
                    }
                  }}
                  className={`relative border-[0.5px] border-[#1E3352]/70 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A] focus-visible:z-30 ${cellBg} ${
                    isClickable
                      ? isEnemyBoard
                        ? 'cursor-crosshair hover:bg-[#D4AF37]/20 active:bg-[#D4AF37]/35'
                        : 'cursor-pointer hover:bg-[#D4AF37]/15'
                      : 'cursor-default'
                  } ${isLastShot ? 'ring-1 ring-inset ring-[#F4CE6A]/85' : ''}`}
                >
                  {/* Miss Marker: Water Splash sprite */}
                  {attack && !attack.hit && (
                    <img
                      src="/assets/chola/water_splash.png"
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="pointer-events-none w-[82%] h-[82%] object-contain opacity-85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
                    />
                  )}

                  {/* Sunk Ship Cell Marker: Wreckage X sprite */}
                  {isSunkCell && (
                    <img
                      src="/assets/chola/wreckage_x.png"
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="pointer-events-none w-[92%] h-[92%] object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                    />
                  )}

                  {/* Active Hit Marker (non-sunk): Blast Crater sprite */}
                  {attack && attack.hit && !isSunkCell && (
                    <img
                      src="/assets/chola/blast_crater.png"
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="pointer-events-none w-[88%] h-[88%] object-contain animate-ember-pulse drop-shadow-[0_0_6px_rgba(245,158,11,0.7)]"
                    />
                  )}

                  {/* Transient Impact Burst: Blast Crater (Hit) or Water Splash (Miss) */}
                  {impactEffect &&
                    impactEffect.row === row &&
                    impactEffect.col === col && (
                      <img
                        key={impactEffect.key}
                        src={
                          impactEffect.hit
                            ? '/assets/chola/blast_crater.png'
                            : '/assets/chola/water_splash.png'
                        }
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className={`pointer-events-none absolute -inset-[35%] w-[170%] h-[170%] max-w-none object-contain z-30 ${
                          impactEffect.hit ? 'animate-hit-burst' : 'animate-splash-ring'
                        }`}
                      />
                    )}
                </button>
              );
            })}
          </div>

          {/* Flaming Stone Projectile Flying From Corner to Target */}
          {projectile && (
            <StoneProjectileFlight
              key={projectile.key}
              row={projectile.row}
              col={projectile.col}
              originCorner={isEnemyBoard ? 'bottom-left' : 'top-right'}
            />
          )}
        </div>
      </div>
    </div>
  );
};

const StoneProjectileFlight: React.FC<{
  row: number;
  col: number;
  originCorner: 'bottom-left' | 'top-right';
}> = ({ row, col, originCorner }) => {
  const endX = ((col + 0.5) / GRID_SIZE) * 100;
  const endY = ((row + 0.5) / GRID_SIZE) * 100;

  const startX = originCorner === 'bottom-left' ? 2 : 98;
  const startY = originCorner === 'bottom-left' ? 98 : 2;

  const dx = endX - startX;
  const dy = endY - startY;
  // In fire_stone.png, the stone head is on the left (-180deg vector), flame tail is on the right.
  // Rotating by (atan2(dy, dx) + 180deg) aims the stone head directly forward along the flight vector!
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 180;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 animate-stone-flight"
        style={
          {
            '--stone-start-x': `${startX}%`,
            '--stone-start-y': `${startY}%`,
            '--stone-end-x': `${endX}%`,
            '--stone-end-y': `${endY}%`,
          } as React.CSSProperties
        }
      >
        <div
          className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2"
          style={{
            transform: `translate(-50%, -50%) rotate(${angleDeg.toFixed(1)}deg)`,
          }}
        >
          <img
            src="/assets/chola/fire_stone.png"
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-12 sm:w-14 h-auto object-contain drop-shadow-[0_0_12px_rgba(249,115,22,0.95)]"
          />
        </div>
      </div>
    </div>
  );
};
