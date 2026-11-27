import {
  GRID_SIZE,
  SHIP_SPECS,
  coordKey,
  generateRandomFleet,
  getShipCells,
  isValidCoord,
  type Coord,
  type PlacedShip,
  type ShipId,
} from '../shared/battleship.ts';

export interface BotMemory {
  attackedKeys: Set<string>;
  missKeys: Set<string>;
  sunkKeys: Set<string>;
  unsunkHits: Coord[];
  remainingEnemySizes: number[];
}

export interface BotMatchState {
  fleet: PlacedShip[];
  sunkByPlayer: Set<ShipId>;
  memory: BotMemory;
}

export function createBotMatchState(): BotMatchState {
  return {
    fleet: generateRandomFleet(),
    sunkByPlayer: new Set<ShipId>(),
    memory: {
      attackedKeys: new Set<string>(),
      missKeys: new Set<string>(),
      sunkKeys: new Set<string>(),
      unsunkHits: [],
      remainingEnemySizes: SHIP_SPECS.map((s) => s.size),
    },
  };
}

function isBlockedForShip(memory: BotMemory, row: number, col: number): boolean {
  if (!isValidCoord(row, col)) return true;
  const key = coordKey(row, col);
  return memory.missKeys.has(key) || memory.sunkKeys.has(key);
}

function getLineTargetCandidates(memory: BotMemory): Coord[] {
  if (memory.unsunkHits.length < 2) return [];

  const hitSet = new Set(memory.unsunkHits.map((c) => coordKey(c.row, c.col)));
  const candidates: Coord[] = [];

  for (const hit of memory.unsunkHits) {
    // Check horizontal run
    if (hitSet.has(coordKey(hit.row, hit.col + 1))) {
      let left = hit.col - 1;
      while (hitSet.has(coordKey(hit.row, left))) left--;
      if (isValidCoord(hit.row, left) && !memory.attackedKeys.has(coordKey(hit.row, left))) {
        candidates.push({ row: hit.row, col: left });
      }
      let right = hit.col + 2;
      while (hitSet.has(coordKey(hit.row, right))) right++;
      if (isValidCoord(hit.row, right) && !memory.attackedKeys.has(coordKey(hit.row, right))) {
        candidates.push({ row: hit.row, col: right });
      }
    }

    // Check vertical run
    if (hitSet.has(coordKey(hit.row + 1, hit.col))) {
      let up = hit.row - 1;
      while (hitSet.has(coordKey(up, hit.col))) up--;
      if (isValidCoord(up, hit.col) && !memory.attackedKeys.has(coordKey(up, hit.col))) {
        candidates.push({ row: up, col: hit.col });
      }
      let down = hit.row + 2;
      while (hitSet.has(coordKey(down, hit.col))) down++;
      if (isValidCoord(down, hit.col) && !memory.attackedKeys.has(coordKey(down, hit.col))) {
        candidates.push({ row: down, col: hit.col });
      }
    }
  }

  // Deduplicate
  const seen = new Set<string>();
  return candidates.filter((c) => {
    const key = coordKey(c.row, c.col);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function chooseBotShot(memory: BotMemory): Coord {
  // 1. Target Mode: if we have unsunk hits, investigate intelligently
  if (memory.unsunkHits.length > 0) {
    const lineCandidates = getLineTargetCandidates(memory);
    if (lineCandidates.length > 0) {
      return lineCandidates[Math.floor(Math.random() * lineCandidates.length)];
    }

    // Score orthogonal neighbors of unsunk hits using remaining ship placements
    const neighborScores = new Map<string, { coord: Coord; score: number }>();
    const dirs = [
      { dr: -1, dc: 0 },
      { dr: 1, dc: 0 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 1 },
    ];

    for (const hit of memory.unsunkHits) {
      for (const { dr, dc } of dirs) {
        const nr = hit.row + dr;
        const nc = hit.col + dc;
        if (!isValidCoord(nr, nc)) continue;
        const nKey = coordKey(nr, nc);
        if (memory.attackedKeys.has(nKey)) continue;

        let span = 1;
        // Count open water along this direction
        for (let step = 1; step < 5; step++) {
          const r = hit.row + dr * step;
          const c = hit.col + dc * step;
          if (isBlockedForShip(memory, r, c)) break;
          span++;
        }
        // Plus opposite direction through the hit
        for (let step = 1; step < 5; step++) {
          const r = hit.row - dr * step;
          const c = hit.col - dc * step;
          if (isBlockedForShip(memory, r, c)) break;
          span++;
        }

        const existing = neighborScores.get(nKey);
        const addedScore = span >= 2 ? span : 0.5;
        if (existing) {
          existing.score += addedScore;
        } else {
          neighborScores.set(nKey, { coord: { row: nr, col: nc }, score: addedScore });
        }
      }
    }

    if (neighborScores.size > 0) {
      const sorted = Array.from(neighborScores.values()).sort((a, b) => b.score - a.score);
      const bestScore = sorted[0].score;
      const top = sorted.filter((item) => item.score >= bestScore - 0.01);
      return top[Math.floor(Math.random() * top.length)].coord;
    }
  }

  // 2. Hunt Mode: Probability Density Heatmap over all legal placements of remaining ships
  const heatmap: number[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 0)
  );

  for (const shipSize of memory.remainingEnemySizes) {
    // Horizontal placements
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c <= GRID_SIZE - shipSize; c++) {
        let valid = true;
        for (let i = 0; i < shipSize; i++) {
          if (isBlockedForShip(memory, r, c + i)) {
            valid = false;
            break;
          }
        }
        if (valid) {
          for (let i = 0; i < shipSize; i++) {
            if (!memory.attackedKeys.has(coordKey(r, c + i))) {
              heatmap[r][c + i] += 1;
            }
          }
        }
      }
    }

    // Vertical placements
    for (let r = 0; r <= GRID_SIZE - shipSize; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        let valid = true;
        for (let i = 0; i < shipSize; i++) {
          if (isBlockedForShip(memory, r + i, c)) {
            valid = false;
            break;
          }
        }
        if (valid) {
          for (let i = 0; i < shipSize; i++) {
            if (!memory.attackedKeys.has(coordKey(r + i, c))) {
              heatmap[r + i][c] += 1;
            }
          }
        }
      }
    }
  }

  let maxScore = -1;
  const bestCells: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (memory.attackedKeys.has(coordKey(r, c))) continue;
      // Subtle checkerboard parity bonus so hunt mode sweeps efficiently
      const parityBonus = (r + c) % 2 === 0 ? 0.35 : 0;
      const score = heatmap[r][c] + parityBonus;
      if (score > maxScore + 0.001) {
        maxScore = score;
        bestCells.length = 0;
        bestCells.push({ row: r, col: c });
      } else if (Math.abs(score - maxScore) <= 0.001) {
        bestCells.push({ row: r, col: c });
      }
    }
  }

  if (bestCells.length > 0) {
    return bestCells[Math.floor(Math.random() * bestCells.length)];
  }

  // Fallback to any remaining valid coordinate
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!memory.attackedKeys.has(coordKey(r, c))) {
        return { row: r, col: c };
      }
    }
  }

  return { row: 0, col: 0 };
}

export function recordBotShotResult(
  memory: BotMemory,
  coord: Coord,
  hit: boolean,
  sunkShip: PlacedShip | null
): void {
  const key = coordKey(coord.row, coord.col);
  memory.attackedKeys.add(key);

  if (!hit) {
    memory.missKeys.add(key);
    return;
  }

  memory.unsunkHits.push(coord);

  if (sunkShip) {
    const sunkCells = getShipCells(sunkShip);
    const sunkSet = new Set(sunkCells.map((c) => coordKey(c.row, c.col)));
    for (const sk of sunkSet) {
      memory.sunkKeys.add(sk);
    }
    memory.unsunkHits = memory.unsunkHits.filter(
      (c) => !sunkSet.has(coordKey(c.row, c.col))
    );
    const idx = memory.remainingEnemySizes.indexOf(sunkCells.length);
    if (idx !== -1) {
      memory.remainingEnemySizes.splice(idx, 1);
    }
  }
}
