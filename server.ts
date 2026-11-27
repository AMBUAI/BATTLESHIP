import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  SHIP_SPECS,
  coordKey,
  coordToLabel,
  getShipCells,
  getShipSpec,
  isValidCoord,
  validateFleetPlacement,
  type AttackRecord,
  type MatchEndReason,
  type PlacedShip,
  type PlayerRole,
  type RematchVote,
  type RoomPhase,
  type SanitizedRoomState,
  type ShipId,
  type SunkShipInfo,
} from './src/shared/battleship.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DISCONNECT_GRACE_MS = 30_000;
const WAITING_ROOM_TTL_MS = 20 * 60 * 1000;
const ACTIVE_ROOM_IDLE_TTL_MS = 30 * 60 * 1000;
const ENDED_ROOM_TTL_MS = 10 * 60 * 1000;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

interface PlayerSlot {
  token: string;
  ws: WebSocket | null;
  connected: boolean;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  disconnectDeadline: number | null;
  fleet: PlacedShip[] | null;
  confirmed: boolean;
  attacksFired: AttackRecord[];
  attackedKeys: Set<string>;
  sunkEnemyShipIds: Set<ShipId>;
  rematchVote: RematchVote;
}

interface GameRoom {
  code: string;
  phase: RoomPhase;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
  currentTurn: PlayerRole | null;
  winner: PlayerRole | null;
  endReason: MatchEndReason | null;
  lastActionText: string | null;
  host: PlayerSlot;
  guest: PlayerSlot | null;
}

const rooms = new Map<string, GameRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const idx = crypto.randomInt(ROOM_CODE_ALPHABET.length);
      code += ROOM_CODE_ALPHABET[idx];
    }
    if (!rooms.has(code)) {
      return code;
    }
  }
  throw new Error('Failed to allocate unique room code');
}

function createPlayerSlot(): PlayerSlot {
  return {
    token: crypto.randomBytes(24).toString('hex'),
    ws: null,
    connected: false,
    disconnectTimer: null,
    disconnectDeadline: null,
    fleet: null,
    confirmed: false,
    attacksFired: [],
    attackedKeys: new Set<string>(),
    sunkEnemyShipIds: new Set<ShipId>(),
    rematchVote: 'none',
  };
}

function getSlot(room: GameRoom, role: PlayerRole): PlayerSlot | null {
  return role === 'host' ? room.host : room.guest;
}

function getOtherRole(role: PlayerRole): PlayerRole {
  return role === 'host' ? 'guest' : 'host';
}

function getSunkShipInfoList(attacker: PlayerSlot, defender: PlayerSlot | null): SunkShipInfo[] {
  if (!defender || !defender.fleet) return [];
  const result: SunkShipInfo[] = [];
  for (const ship of defender.fleet) {
    if (attacker.sunkEnemyShipIds.has(ship.id)) {
      const spec = getShipSpec(ship.id);
      result.push({
        id: ship.id,
        name: spec.name,
        size: spec.size,
        row: ship.row,
        col: ship.col,
        orientation: ship.orientation,
        cells: getShipCells(ship),
      });
    }
  }
  return result;
}

function buildSanitizedState(room: GameRoom, role: PlayerRole): SanitizedRoomState {
  const me = getSlot(room, role)!;
  const opponent = getSlot(room, getOtherRole(role));

  return {
    roomCode: room.code,
    role,
    phase: room.phase,
    myFleet: me.fleet,
    myConfirmed: me.confirmed,
    opponentConfirmed: opponent ? opponent.confirmed : false,
    opponentConnected: opponent ? opponent.connected : false,
    opponentDisconnectDeadline: opponent ? opponent.disconnectDeadline : null,
    currentTurn: room.currentTurn,
    myAttacks: me.attacksFired,
    incomingAttacks: opponent ? opponent.attacksFired : [],
    myShipsRemaining: SHIP_SPECS.length - (opponent ? opponent.sunkEnemyShipIds.size : 0),
    opponentShipsRemaining: SHIP_SPECS.length - me.sunkEnemyShipIds.size,
    opponentSunkShips: getSunkShipInfoList(me, opponent),
    mySunkShipIds: opponent ? Array.from(opponent.sunkEnemyShipIds) : [],
    winner: room.winner,
    endReason: room.endReason,
    myRematchVote: me.rematchVote,
    opponentRematchVote: opponent ? opponent.rematchVote : 'none',
    lastActionText: room.lastActionText,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function sendStateSync(room: GameRoom, role: PlayerRole): void {
  const slot = getSlot(room, role);
  if (!slot || !slot.ws) return;
  sendJson(slot.ws, {
    type: 'STATE_SYNC',
    state: buildSanitizedState(room, role),
  });
}

function broadcastStateSync(room: GameRoom): void {
  sendStateSync(room, 'host');
  if (room.guest) {
    sendStateSync(room, 'guest');
  }
}

function clearDisconnectTimer(slot: PlayerSlot | null): void {
  if (!slot) return;
  if (slot.disconnectTimer) {
    clearTimeout(slot.disconnectTimer);
    slot.disconnectTimer = null;
  }
  slot.disconnectDeadline = null;
}

function destroyRoom(code: string): void {
  const room = rooms.get(code);
  if (!room) return;
  clearDisconnectTimer(room.host);
  clearDisconnectTimer(room.guest);
  rooms.delete(code);
}

function handleDisconnectTimeout(roomCode: string, disconnectedRole: PlayerRole): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const slot = getSlot(room, disconnectedRole);
  if (!slot || slot.connected) return;

  slot.disconnectTimer = null;
  slot.disconnectDeadline = null;

  if (room.phase === 'WAITING') {
    destroyRoom(roomCode);
    return;
  }

  if (room.phase === 'PLACEMENT' || room.phase === 'BATTLE') {
    const winnerRole = getOtherRole(disconnectedRole);
    room.phase = 'ENDED';
    room.winner = winnerRole;
    room.endReason = 'ABANDONMENT';
    room.endedAt = Date.now();
    room.updatedAt = Date.now();
    room.currentTurn = null;
    room.lastActionText = 'Match ended by abandonment.';
    broadcastStateSync(room);
  }
}

function resetRoomForRematch(room: GameRoom): void {
  if (!room.guest) return;
  room.phase = 'PLACEMENT';
  room.currentTurn = null;
  room.winner = null;
  room.endReason = null;
  room.endedAt = null;
  room.lastActionText = 'Rematch started — deploy your fleets.';
  room.updatedAt = Date.now();

  for (const slot of [room.host, room.guest]) {
    slot.fleet = null;
    slot.confirmed = false;
    slot.attacksFired = [];
    slot.attackedKeys.clear();
    slot.sunkEnemyShipIds.clear();
    slot.rematchVote = 'none';
  }
}

function cleanupExpiredRooms(): void {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.phase === 'WAITING' && now - room.updatedAt > WAITING_ROOM_TTL_MS) {
      destroyRoom(code);
    } else if (room.phase === 'ENDED' && room.endedAt && now - room.endedAt > ENDED_ROOM_TTL_MS) {
      destroyRoom(code);
    } else if (now - room.updatedAt > ACTIVE_ROOM_IDLE_TTL_MS) {
      destroyRoom(code);
    }
  }
}

setInterval(cleanupExpiredRooms, 60_000).unref();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/rooms', (_req, res) => {
    const code = generateRoomCode();
    const host = createPlayerSlot();
    const now = Date.now();
    const room: GameRoom = {
      code,
      phase: 'WAITING',
      createdAt: now,
      updatedAt: now,
      endedAt: null,
      currentTurn: null,
      winner: null,
      endReason: null,
      lastActionText: null,
      host,
      guest: null,
    };
    rooms.set(code, room);
    res.status(201).json({
      roomCode: code,
      playerToken: host.token,
      role: 'host' satisfies PlayerRole,
    });
  });

  app.post('/api/rooms/join', (req, res) => {
    const rawCode = typeof req.body?.roomCode === 'string' ? req.body.roomCode : '';
    const code = rawCode.trim().toUpperCase();

    if (!/^[A-Z0-9]{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid 6-character alphanumeric room code.' });
      return;
    }

    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found or has expired.' });
      return;
    }

    if (room.phase === 'ENDED') {
      res.status(410).json({ error: 'This match room has already ended.' });
      return;
    }

    if (room.guest) {
      res.status(409).json({ error: 'This room is already full.' });
      return;
    }

    const guest = createPlayerSlot();
    room.guest = guest;
    room.phase = 'PLACEMENT';
    room.updatedAt = Date.now();
    room.lastActionText = 'Both fleets anchored — position your warships.';

    sendStateSync(room, 'host');

    res.status(200).json({
      roomCode: code,
      playerToken: guest.token,
      role: 'guest' satisfies PlayerRole,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const wsSessions = new WeakMap<WebSocket, { roomCode: string; role: PlayerRole }>();

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(raw.toString('utf8'));
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'ERROR', message: 'Invalid message format.' });
        return;
      }

      const type = msg.type;

      if (type === 'AUTH') {
        const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
        const token = typeof msg.playerToken === 'string' ? msg.playerToken : '';
        const room = rooms.get(roomCode);

        if (!room) {
          sendJson(ws, { type: 'SESSION_INVALID', message: 'Room not found or has expired.' });
          return;
        }

        let role: PlayerRole | null = null;
        if (room.host.token === token) role = 'host';
        else if (room.guest && room.guest.token === token) role = 'guest';

        if (!role) {
          sendJson(ws, { type: 'SESSION_INVALID', message: 'Invalid player session for this room.' });
          return;
        }

        const slot = getSlot(room, role)!;
        if (slot.ws && slot.ws !== ws && slot.ws.readyState === WebSocket.OPEN) {
          slot.ws.close(4000, 'Replaced by newer connection');
        }

        const wasDisconnected = !slot.connected && slot.disconnectDeadline !== null;
        clearDisconnectTimer(slot);
        slot.ws = ws;
        slot.connected = true;
        wsSessions.set(ws, { roomCode, role });

        sendStateSync(room, role);

        const opponentRole = getOtherRole(role);
        const opponent = getSlot(room, opponentRole);
        if (opponent && opponent.ws && wasDisconnected) {
          sendJson(opponent.ws, { type: 'OPPONENT_RECONNECTED' });
          sendStateSync(room, opponentRole);
        }
        return;
      }

      const session = wsSessions.get(ws);
      if (!session) {
        sendJson(ws, { type: 'ERROR', message: 'Unauthenticated connection.' });
        return;
      }

      const room = rooms.get(session.roomCode);
      if (!room) {
        sendJson(ws, { type: 'SESSION_INVALID', message: 'Room expired.' });
        return;
      }

      const me = getSlot(room, session.role);
      const opponentRole = getOtherRole(session.role);
      const opponent = getSlot(room, opponentRole);
      if (!me) return;

      if (type === 'PING') {
        sendJson(ws, { type: 'PONG' });
        return;
      }

      if (type === 'SUBMIT_FLEET') {
        if (room.phase !== 'PLACEMENT') {
          sendJson(ws, { type: 'ERROR', message: 'Fleet placement phase is not active.' });
          return;
        }
        if (me.confirmed) {
          sendJson(ws, { type: 'ERROR', message: 'Your fleet is already locked in.' });
          return;
        }

        const validation = validateFleetPlacement(msg.fleet);
        if (!validation.valid || !validation.fleet) {
          sendJson(ws, { type: 'ERROR', message: validation.error || 'Invalid fleet placement.' });
          return;
        }

        me.fleet = validation.fleet;
        me.confirmed = true;
        room.updatedAt = Date.now();

        if (opponent && opponent.confirmed) {
          room.phase = 'BATTLE';
          room.currentTurn = crypto.randomInt(2) === 0 ? 'host' : 'guest';
          room.lastActionText = 'Both fleets deployed. Battle begins!';
        }

        broadcastStateSync(room);
        return;
      }

      if (type === 'FIRE_SHOT') {
        if (room.phase !== 'BATTLE') {
          sendJson(ws, { type: 'ERROR', message: 'Battle is not currently active.' });
          return;
        }
        if (room.currentTurn !== session.role) {
          sendJson(ws, { type: 'ERROR', message: 'Wait for your turn before firing.' });
          return;
        }
        if (!opponent || !opponent.fleet) {
          sendJson(ws, { type: 'ERROR', message: 'Opponent fleet is not ready.' });
          return;
        }

        const row = msg.row;
        const col = msg.col;
        if (typeof row !== 'number' || typeof col !== 'number' || !isValidCoord(row, col)) {
          sendJson(ws, { type: 'ERROR', message: 'Invalid attack coordinates.' });
          return;
        }

        const key = coordKey(row, col);
        if (me.attackedKeys.has(key)) {
          sendJson(ws, { type: 'ERROR', message: 'Coordinate has already been targeted.' });
          return;
        }

        let hitShip: PlacedShip | null = null;
        for (const ship of opponent.fleet) {
          const cells = getShipCells(ship);
          if (cells.some((c) => c.row === row && c.col === col)) {
            hitShip = ship;
            break;
          }
        }

        const hit = hitShip !== null;
        let sunkShip: SunkShipInfo | null = null;

        me.attackedKeys.add(key);
        const record: AttackRecord = { row, col, hit };

        if (hit && hitShip) {
          const cells = getShipCells(hitShip);
          const allHit = cells.every((c) => me.attackedKeys.has(coordKey(c.row, c.col)));
          if (allHit) {
            me.sunkEnemyShipIds.add(hitShip.id);
            record.sunkShipId = hitShip.id;
            const spec = getShipSpec(hitShip.id);
            sunkShip = {
              id: hitShip.id,
              name: spec.name,
              size: spec.size,
              row: hitShip.row,
              col: hitShip.col,
              orientation: hitShip.orientation,
              cells,
            };
          }
        }

        me.attacksFired.push(record);
        room.updatedAt = Date.now();

        const label = coordToLabel(row, col);
        if (sunkShip) {
          room.lastActionText = `${sunkShip.name} sunk at ${label}!`;
        } else if (hit) {
          room.lastActionText = `Direct hit at ${label}!`;
        } else {
          room.lastActionText = `Shot splashed at ${label}.`;
        }

        if (me.sunkEnemyShipIds.size >= SHIP_SPECS.length) {
          room.phase = 'ENDED';
          room.winner = session.role;
          room.endReason = 'ALL_SHIPS_SUNK';
          room.endedAt = Date.now();
          room.currentTurn = null;
        } else {
          room.currentTurn = opponentRole;
        }

        const shotPayload = {
          type: 'SHOT_RESOLVED',
          attacker: session.role,
          row,
          col,
          hit,
          sunkShip,
          nextTurn: room.currentTurn,
          winner: room.winner,
          endReason: room.endReason,
        };

        sendJson(me.ws, shotPayload);
        sendJson(opponent.ws, shotPayload);
        broadcastStateSync(room);
        return;
      }

      if (type === 'REMATCH_VOTE') {
        if (room.phase !== 'ENDED') return;
        const accept = msg.accept === true;

        if (!accept) {
          me.rematchVote = 'decline';
          if (opponent && opponent.ws) {
            sendJson(opponent.ws, { type: 'REMATCH_DECLINED' });
          }
          destroyRoom(room.code);
          return;
        }

        me.rematchVote = 'accept';
        room.updatedAt = Date.now();

        if (opponent && opponent.rematchVote === 'accept' && opponent.connected) {
          resetRoomForRematch(room);
          broadcastStateSync(room);
        } else {
          broadcastStateSync(room);
        }
        return;
      }

      if (type === 'LEAVE_ROOM') {
        clearDisconnectTimer(me);
        if (room.phase === 'PLACEMENT' || room.phase === 'BATTLE') {
          if (opponent) {
            room.phase = 'ENDED';
            room.winner = opponentRole;
            room.endReason = 'ABANDONMENT';
            room.endedAt = Date.now();
            room.currentTurn = null;
            room.lastActionText = 'Opponent withdrew from the sea battle.';
            me.connected = false;
            me.ws = null;
            sendStateSync(room, opponentRole);
          } else {
            destroyRoom(room.code);
          }
        } else if (room.phase === 'ENDED') {
          if (opponent && opponent.ws) {
            sendJson(opponent.ws, { type: 'REMATCH_DECLINED' });
          }
          destroyRoom(room.code);
        } else {
          destroyRoom(room.code);
        }
      }
    });

    ws.on('close', () => {
      const session = wsSessions.get(ws);
      if (!session) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      const slot = getSlot(room, session.role);
      if (!slot || slot.ws !== ws) return;

      slot.ws = null;
      slot.connected = false;

      if (room.phase === 'ENDED') {
        const opponent = getSlot(room, getOtherRole(session.role));
        if (opponent && opponent.ws) {
          sendStateSync(room, getOtherRole(session.role));
        }
        return;
      }

      clearDisconnectTimer(slot);
      slot.disconnectDeadline = Date.now() + DISCONNECT_GRACE_MS;
      slot.disconnectTimer = setTimeout(() => {
        handleDisconnectTimeout(room.code, session.role);
      }, DISCONNECT_GRACE_MS);

      const opponentRole = getOtherRole(session.role);
      const opponent = getSlot(room, opponentRole);
      if (opponent && opponent.ws) {
        sendJson(opponent.ws, {
          type: 'OPPONENT_DISCONNECTED',
          deadline: slot.disconnectDeadline,
        });
        sendStateSync(room, opponentRole);
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Chola Samrajya Battleship server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
