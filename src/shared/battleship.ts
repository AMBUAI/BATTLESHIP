export const GRID_SIZE = 10;

export const ROW_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
export const COL_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

export type ShipId =
  | 'imperial_flagship'
  | 'warship'
  | 'heavy_vessel'
  | 'patrol_vessel'
  | 'scout_vessel';

export interface ShipSpec {
  id: ShipId;
  name: string;
  size: number;
  shortLabel: string;
}

export const SHIP_SPECS: readonly ShipSpec[] = [
  { id: 'imperial_flagship', name: "Rajendra's Great Fleet", size: 5, shortLabel: "Rajendra's Fleet" },
  { id: 'warship', name: 'Chola Warship', size: 4, shortLabel: 'Chola Warship' },
  { id: 'heavy_vessel', name: 'Kadal Kaval (Sea Guard)', size: 3, shortLabel: 'Kadal Kaval' },
  { id: 'patrol_vessel', name: 'Thurai Patrol (Harbour Patrol)', size: 3, shortLabel: 'Thurai Patrol' },
  { id: 'scout_vessel', name: 'Otrai Scout (Scout)', size: 2, shortLabel: 'Otrai Scout' },
] as const;

export type Orientation = 'H' | 'V';

export interface Coord {
  row: number;
  col: number;
}

export interface PlacedShip {
  id: ShipId;
  row: number;
  col: number;
  orientation: Orientation;
}

export interface SunkShipInfo {
  id: ShipId;
  name: string;
  size: number;
  row: number;
  col: number;
  orientation: Orientation;
  cells: Coord[];
}

export interface AttackRecord {
  row: number;
  col: number;
  hit: boolean;
  sunkShipId?: ShipId;
}

export type PlayerRole = 'host' | 'guest';

export type RoomPhase = 'WAITING' | 'PLACEMENT' | 'BATTLE' | 'ENDED';

export type MatchEndReason = 'ALL_SHIPS_SUNK' | 'ABANDONMENT';

export type RematchVote = 'none' | 'accept' | 'decline';

export interface SanitizedRoomState {
  roomCode: string;
  role: PlayerRole;
  phase: RoomPhase;
  myFleet: PlacedShip[] | null;
  myConfirmed: boolean;
  opponentConfirmed: boolean;
  opponentConnected: boolean;
  opponentDisconnectDeadline: number | null;
  currentTurn: PlayerRole | null;
  myAttacks: AttackRecord[];
  incomingAttacks: AttackRecord[];
  myShipsRemaining: number;
  opponentShipsRemaining: number;
  opponentSunkShips: SunkShipInfo[];
  mySunkShipIds: ShipId[];
  winner: PlayerRole | null;
  endReason: MatchEndReason | null;
  myRematchVote: RematchVote;
  opponentRematchVote: RematchVote;
  lastActionText: string | null;
}

export function getShipSpec(id: ShipId): ShipSpec {
  const spec = SHIP_SPECS.find((s) => s.id === id);
  if (!spec) {
    throw new Error(`Unknown ship id: ${id}`);
  }
  return spec;
}

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function coordToLabel(row: number, col: number): string {
  const r = ROW_LABELS[row] ?? '?';
  const c = COL_LABELS[col] ?? '?';
  return `${r}${c}`;
}

export function isValidCoord(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < GRID_SIZE &&
    col >= 0 &&
    col < GRID_SIZE
  );
}

export function getShipCells(ship: PlacedShip): Coord[] {
  const spec = getShipSpec(ship.id);
  const cells: Coord[] = [];
  for (let i = 0; i < spec.size; i++) {
    cells.push({
      row: ship.orientation === 'V' ? ship.row + i : ship.row,
      col: ship.orientation === 'H' ? ship.col + i : ship.col,
    });
  }
  return cells;
}

export function canPlaceShip(
  candidate: PlacedShip,
  existingShips: PlacedShip[],
  ignoreShipId?: ShipId
): boolean {
  const spec = SHIP_SPECS.find((s) => s.id === candidate.id);
  if (!spec) return false;
  if (candidate.orientation !== 'H' && candidate.orientation !== 'V') return false;
  if (!Number.isInteger(candidate.row) || !Number.isInteger(candidate.col)) return false;

  const cells = getShipCells(candidate);
  for (const cell of cells) {
    if (!isValidCoord(cell.row, cell.col)) {
      return false;
    }
  }

  const occupied = new Set<string>();
  for (const ship of existingShips) {
    if (ignoreShipId && ship.id === ignoreShipId) continue;
    for (const c of getShipCells(ship)) {
      occupied.add(coordKey(c.row, c.col));
    }
  }

  for (const cell of cells) {
    if (occupied.has(coordKey(cell.row, cell.col))) {
      return false;
    }
  }

  return true;
}

export function validateFleetPlacement(ships: unknown): {
  valid: boolean;
  error?: string;
  fleet?: PlacedShip[];
} {
  if (!Array.isArray(ships) || ships.length !== SHIP_SPECS.length) {
    return { valid: false, error: 'Fleet must contain exactly 5 ships.' };
  }

  const seenIds = new Set<ShipId>();
  const occupied = new Set<string>();
  const validated: PlacedShip[] = [];

  for (const item of ships) {
    if (!item || typeof item !== 'object') {
      return { valid: false, error: 'Invalid ship entry.' };
    }
    const candidate = item as Record<string, unknown>;
    const id = candidate.id as ShipId;
    const row = candidate.row as number;
    const col = candidate.col as number;
    const orientation = candidate.orientation as Orientation;

    const spec = SHIP_SPECS.find((s) => s.id === id);
    if (!spec) {
      return { valid: false, error: 'Invalid ship class.' };
    }
    if (seenIds.has(id)) {
      return { valid: false, error: `Duplicate ship class: ${spec.name}.` };
    }
    seenIds.add(id);

    if (orientation !== 'H' && orientation !== 'V') {
      return { valid: false, error: 'Invalid ship orientation.' };
    }
    if (!Number.isInteger(row) || !Number.isInteger(col)) {
      return { valid: false, error: 'Ship coordinates must be integers.' };
    }

    const placed: PlacedShip = { id, row, col, orientation };
    const cells = getShipCells(placed);
    for (const cell of cells) {
      if (!isValidCoord(cell.row, cell.col)) {
        return { valid: false, error: `${spec.name} extends beyond the 10x10 sea grid.` };
      }
      const key = coordKey(cell.row, cell.col);
      if (occupied.has(key)) {
        return { valid: false, error: `${spec.name} overlaps another vessel.` };
      }
      occupied.add(key);
    }

    validated.push(placed);
  }

  for (const spec of SHIP_SPECS) {
    if (!seenIds.has(spec.id)) {
      return { valid: false, error: `Missing vessel: ${spec.name}.` };
    }
  }

  return { valid: true, fleet: validated };
}

export function generateRandomFleet(): PlacedShip[] {
  const placed: PlacedShip[] = [];
  for (const spec of SHIP_SPECS) {
    let success = false;
    for (let attempt = 0; attempt < 250; attempt++) {
      const orientation: Orientation = Math.random() < 0.5 ? 'H' : 'V';
      const maxRow = orientation === 'V' ? GRID_SIZE - spec.size : GRID_SIZE - 1;
      const maxCol = orientation === 'H' ? GRID_SIZE - spec.size : GRID_SIZE - 1;
      const row = Math.floor(Math.random() * (maxRow + 1));
      const col = Math.floor(Math.random() * (maxCol + 1));
      const candidate: PlacedShip = { id: spec.id, row, col, orientation };
      if (canPlaceShip(candidate, placed)) {
        placed.push(candidate);
        success = true;
        break;
      }
    }
    if (!success) {
      return generateRandomFleet();
    }
  }
  return placed;
}
