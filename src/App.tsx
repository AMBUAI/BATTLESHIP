import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Maximize2, Minimize2, Volume2, VolumeX, X } from 'lucide-react';
import {
  SHIP_SPECS,
  coordKey,
  coordToLabel,
  getShipCells,
  getShipSpec,
  type AttackRecord,
  type Coord,
  type MatchEndReason,
  type PlacedShip,
  type PlayerRole,
  type RoomPhase,
  type SanitizedRoomState,
  type ShipId,
  type SunkShipInfo,
} from './shared/battleship';
import {
  chooseBotShot,
  createBotMatchState,
  recordBotShotResult,
  type BotMatchState,
} from './game/botAi';
import { soundEngine } from './utils/sound';
import { CholaTigerCrest } from './components/CholaCrest';
import { Dashboard } from './components/Dashboard';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PlacementView } from './components/PlacementView';
import { BattleView } from './components/BattleView';
import { ResultView } from './components/ResultView';
import { BattleCallOverlay } from './components/BattleCallOverlay';
import type { ActiveImpactEffect, ActiveProjectile } from './components/SeaGrid';

type AppScreen =
  | 'DASHBOARD'
  | 'BOT_PLACEMENT'
  | 'BOT_BATTLE'
  | 'BOT_RESULT'
  | 'MP_LOBBY'
  | 'MP_RECONNECTING'
  | 'MP_ROOM';

interface StoredMpSession {
  roomCode: string;
  playerToken: string;
}

const MP_SESSION_KEY = 'chola_battleship_mp_session';

function saveMpSession(session: StoredMpSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(MP_SESSION_KEY);
    } else {
      sessionStorage.setItem(MP_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage unavailability
  }
}

function loadMpSession(): StoredMpSession | null {
  try {
    const raw = sessionStorage.getItem(MP_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredMpSession>;
    if (typeof parsed.roomCode === 'string' && typeof parsed.playerToken === 'string') {
      return { roomCode: parsed.roomCode, playerToken: parsed.playerToken };
    }
  } catch {
    // Ignore malformed storage
  }
  return null;
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('DASHBOARD');
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Bot Mode State
  const botRef = useRef<BotMatchState | null>(null);
  const botTimersRef = useRef<number[]>([]);
  const [botPlayerFleet, setBotPlayerFleet] = useState<PlacedShip[]>([]);
  const [botPlayerAttacks, setBotPlayerAttacks] = useState<AttackRecord[]>([]);
  const [botIncomingAttacks, setBotIncomingAttacks] = useState<AttackRecord[]>([]);
  const [botSunkByPlayer, setBotSunkByPlayer] = useState<SunkShipInfo[]>([]);
  const [playerSunkByBotIds, setPlayerSunkByBotIds] = useState<ShipId[]>([]);
  const [botTurn, setBotTurn] = useState<'player' | 'bot'>('player');
  const [botWinner, setBotWinner] = useState<'player' | 'bot' | null>(null);
  const [botLastActionText, setBotLastActionText] = useState<string | null>(null);
  const [botLastPlayerShot, setBotLastPlayerShot] = useState<Coord | null>(null);
  const [botLastEnemyShot, setBotLastEnemyShot] = useState<Coord | null>(null);

  // Shared Animation State
  const [isAnimating, setIsAnimating] = useState(false);
  const [enemyBoardProjectile, setEnemyBoardProjectile] = useState<ActiveProjectile | null>(null);
  const [enemyBoardImpact, setEnemyBoardImpact] = useState<ActiveImpactEffect | null>(null);
  const [playerBoardProjectile, setPlayerBoardProjectile] = useState<ActiveProjectile | null>(null);
  const [playerBoardImpact, setPlayerBoardImpact] = useState<ActiveImpactEffect | null>(null);
  const animCounterRef = useRef(0);
  const [battleCall, setBattleCall] = useState<{ visible: boolean; firstAttackerText: string }>({
    visible: false,
    firstAttackerText: '',
  });
  const pendingBotFirstMoveRef = useRef<PlacedShip[] | null>(null);

  // Multiplayer State
  const wsRef = useRef<WebSocket | null>(null);
  const mpSessionRef = useRef<StoredMpSession | null>(null);
  const mpRoleRef = useRef<PlayerRole | null>(null);
  const prevMpPhaseRef = useRef<RoomPhase | null>(null);
  const mpManualCloseRef = useRef(false);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const pingIntervalRef = useRef<number | null>(null);
  const mpAnimTimersRef = useRef<number[]>([]);
  const flightActiveRef = useRef(false);
  const pendingSyncRef = useRef<SanitizedRoomState | null>(null);

  const [mpLoading, setMpLoading] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpState, setMpState] = useState<SanitizedRoomState | null>(null);
  const [wsReconnecting, setWsReconnecting] = useState(false);
  const [mpLastPlayerShot, setMpLastPlayerShot] = useState<Coord | null>(null);
  const [mpLastEnemyShot, setMpLastEnemyShot] = useState<Coord | null>(null);

  const clearAnimationEffects = useCallback(() => {
    flightActiveRef.current = false;
    pendingSyncRef.current = null;
    setIsAnimating(false);
    setEnemyBoardProjectile(null);
    setEnemyBoardImpact(null);
    setPlayerBoardProjectile(null);
    setPlayerBoardImpact(null);
  }, []);

  const clearBotTimers = useCallback(() => {
    for (const id of botTimersRef.current) {
      window.clearTimeout(id);
    }
    botTimersRef.current = [];
  }, []);

  const clearMpTimers = useCallback(() => {
    for (const id of mpAnimTimersRef.current) {
      window.clearTimeout(id);
    }
    mpAnimTimersRef.current = [];
  }, []);

  const closeWebSocket = useCallback((manual: boolean) => {
    mpManualCloseRef.current = manual;
    if (reconnectTimeoutRef.current !== null) {
      window.clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (pingIntervalRef.current !== null) {
      window.clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Fullscreen may be restricted in certain embedded previews
    }
  };

  // Trigger projectile -> impact sequence on a target board
  const playShotAnimation = useCallback(
    (
      targetBoard: 'enemy' | 'player',
      row: number,
      col: number,
      hit: boolean,
      sunk: boolean,
      onImpact: (() => void) | null,
      onComplete: () => void,
      timerBucket: React.MutableRefObject<number[]>
    ) => {
      const key = ++animCounterRef.current;
      flightActiveRef.current = true;
      setIsAnimating(true);
      soundEngine.playLaunch();

      if (targetBoard === 'enemy') {
        setEnemyBoardProjectile({ row, col, key });
      } else {
        setPlayerBoardProjectile({ row, col, key });
      }

      const t1 = window.setTimeout(() => {
        flightActiveRef.current = false;
        if (targetBoard === 'enemy') {
          setEnemyBoardProjectile(null);
          setEnemyBoardImpact({ row, col, hit, key });
        } else {
          setPlayerBoardProjectile(null);
          setPlayerBoardImpact({ row, col, hit, key });
        }

        if (sunk) {
          soundEngine.playSunk();
        } else if (hit) {
          soundEngine.playHit();
        } else {
          soundEngine.playSplash();
        }

        if (onImpact) {
          onImpact();
        }
      }, 360);

      const t2 = window.setTimeout(() => {
        if (targetBoard === 'enemy') {
          setEnemyBoardImpact(null);
        } else {
          setPlayerBoardImpact(null);
        }
        setIsAnimating(false);
        onComplete();
      }, 780);

      timerBucket.current.push(t1, t2);
    },
    []
  );

  // ---------------- VS BOT LOGIC ----------------
  const startBotPlacement = () => {
    clearBotTimers();
    clearAnimationEffects();
    setBannerNotice(null);
    pendingBotFirstMoveRef.current = null;
    setBattleCall({ visible: false, firstAttackerText: '' });
    botRef.current = createBotMatchState();
    setBotPlayerFleet([]);
    setBotPlayerAttacks([]);
    setBotIncomingAttacks([]);
    setBotSunkByPlayer([]);
    setPlayerSunkByBotIds([]);
    setBotWinner(null);
    setBotLastActionText(null);
    setBotLastPlayerShot(null);
    setBotLastEnemyShot(null);
    setScreen('BOT_PLACEMENT');
  };

  const executeBotTurn = useCallback(
    (
      currentPlayerFleet: PlacedShip[],
      currentIncoming: AttackRecord[],
      currentSunkIds: ShipId[]
    ) => {
      const bot = botRef.current;
      if (!bot) return;

      const tThink = window.setTimeout(() => {
        const target = chooseBotShot(bot.memory);
        let hitShip: PlacedShip | null = null;
        for (const ship of currentPlayerFleet) {
          if (getShipCells(ship).some((c) => c.row === target.row && c.col === target.col)) {
            hitShip = ship;
            break;
          }
        }

        const hit = hitShip !== null;
        const nextIncoming: AttackRecord[] = [...currentIncoming, { row: target.row, col: target.col, hit }];
        const nextAttackSet = new Set(nextIncoming.map((a) => coordKey(a.row, a.col)));

        let sunkShip: PlacedShip | null = null;
        const nextSunkIds = [...currentSunkIds];
        if (hit && hitShip) {
          const allHit = getShipCells(hitShip).every((c) =>
            nextAttackSet.has(coordKey(c.row, c.col))
          );
          if (allHit && !nextSunkIds.includes(hitShip.id)) {
            sunkShip = hitShip;
            nextSunkIds.push(hitShip.id);
          }
        }

        recordBotShotResult(bot.memory, target, hit, sunkShip);

        playShotAnimation(
          'player',
          target.row,
          target.col,
          hit,
          Boolean(sunkShip),
          () => {
            setBotIncomingAttacks(nextIncoming);
            setPlayerSunkByBotIds(nextSunkIds);
            setBotLastEnemyShot(target);

            const label = coordToLabel(target.row, target.col);
            if (sunkShip) {
              setBotLastActionText(`Rival Admiral sunk your ${getShipSpec(sunkShip.id).name} at ${label}!`);
            } else if (hit) {
              setBotLastActionText(`Rival Admiral hit your vessel at ${label}!`);
            } else {
              setBotLastActionText(`Rival Admiral missed at ${label}.`);
            }
          },
          () => {
            if (nextSunkIds.length >= SHIP_SPECS.length) {
              setBotWinner('bot');
              setScreen('BOT_RESULT');
            } else {
              setBotTurn('player');
            }
          },
          botTimersRef
        );
      }, 480);

      botTimersRef.current.push(tThink);
    },
    [playShotAnimation]
  );

  const handleConfirmBotFleet = (fleet: PlacedShip[]) => {
    setBotPlayerFleet(fleet);
    const firstTurn: 'player' | 'bot' = Math.random() < 0.5 ? 'player' : 'bot';
    setBotTurn(firstTurn);
    setBotLastActionText(
      firstTurn === 'player'
        ? 'Battle begins! Your fleet has the first volley.'
        : 'Battle begins! Rival Admiral fires the opening volley.'
    );
    setScreen('BOT_BATTLE');

    pendingBotFirstMoveRef.current = firstTurn === 'bot' ? fleet : null;
    soundEngine.playConchHorn();
    setBattleCall({
      visible: true,
      firstAttackerText:
        firstTurn === 'player'
          ? 'Your Fleet Strikes First!'
          : 'Rival Admiral Fires the Opening Volley!',
    });
  };

  const handleDismissBattleCall = useCallback(() => {
    setBattleCall((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    if (pendingBotFirstMoveRef.current) {
      const fleet = pendingBotFirstMoveRef.current;
      pendingBotFirstMoveRef.current = null;
      executeBotTurn(fleet, [], []);
    }
  }, [executeBotTurn]);

  const handleBotFireShot = (coord: Coord) => {
    if (botTurn !== 'player' || isAnimating || !botRef.current) return;
    if (botPlayerAttacks.some((a) => a.row === coord.row && a.col === coord.col)) return;

    const bot = botRef.current;
    let hitShip: PlacedShip | null = null;
    for (const ship of bot.fleet) {
      if (getShipCells(ship).some((c) => c.row === coord.row && c.col === coord.col)) {
        hitShip = ship;
        break;
      }
    }

    const hit = hitShip !== null;
    const record: AttackRecord = { row: coord.row, col: coord.col, hit };
    const nextAttacks = [...botPlayerAttacks, record];
    const nextAttackSet = new Set(nextAttacks.map((a) => coordKey(a.row, a.col)));

    let newlySunk: SunkShipInfo | null = null;
    const nextSunkList = [...botSunkByPlayer];
    if (hit && hitShip) {
      const cells = getShipCells(hitShip);
      const allHit = cells.every((c) => nextAttackSet.has(coordKey(c.row, c.col)));
      if (allHit && !bot.sunkByPlayer.has(hitShip.id)) {
        bot.sunkByPlayer.add(hitShip.id);
        record.sunkShipId = hitShip.id;
        const spec = getShipSpec(hitShip.id);
        newlySunk = {
          id: hitShip.id,
          name: spec.name,
          size: spec.size,
          row: hitShip.row,
          col: hitShip.col,
          orientation: hitShip.orientation,
          cells,
        };
        nextSunkList.push(newlySunk);
      }
    }

    playShotAnimation(
      'enemy',
      coord.row,
      coord.col,
      hit,
      Boolean(newlySunk),
      () => {
        setBotPlayerAttacks(nextAttacks);
        setBotSunkByPlayer(nextSunkList);
        setBotLastPlayerShot(coord);

        const label = coordToLabel(coord.row, coord.col);
        if (newlySunk) {
          setBotLastActionText(`Enemy ${newlySunk.name} sunk at ${label}!`);
        } else if (hit) {
          setBotLastActionText(`Direct hit at ${label}!`);
        } else {
          setBotLastActionText(`Shot splashed at ${label}.`);
        }
      },
      () => {
        if (nextSunkList.length >= SHIP_SPECS.length) {
          soundEngine.playVictory();
          setBotWinner('player');
          setScreen('BOT_RESULT');
        } else {
          setBotTurn('bot');
          executeBotTurn(botPlayerFleet, botIncomingAttacks, playerSunkByBotIds);
        }
      },
      botTimersRef
    );
  };

  // ---------------- MULTIPLAYER WEBSOCKET LOGIC ----------------
  const applySyncedState = useCallback((nextState: SanitizedRoomState) => {
    const prevPhase = prevMpPhaseRef.current;
    prevMpPhaseRef.current = nextState.phase;
    mpRoleRef.current = nextState.role;
    setMpState(nextState);

    if (prevPhase === 'PLACEMENT' && nextState.phase === 'BATTLE') {
      soundEngine.playConchHorn();
      setBattleCall({
        visible: true,
        firstAttackerText:
          nextState.currentTurn === nextState.role
            ? 'Your Fleet Strikes First!'
            : 'Opponent Fires the Opening Volley!',
      });
    }

    if (nextState.phase === 'WAITING') {
      setScreen('MP_LOBBY');
    } else {
      setScreen('MP_ROOM');
    }
  }, []);

  const connectWebSocket = useCallback(
    (session: StoredMpSession) => {
      closeWebSocket(false);
      mpSessionRef.current = session;
      saveMpSession(session);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptsRef.current = 0;
        setWsReconnecting(false);
        setMpError(null);
        ws.send(
          JSON.stringify({
            type: 'AUTH',
            roomCode: session.roomCode,
            playerToken: session.playerToken,
          })
        );

        if (pingIntervalRef.current !== null) {
          window.clearInterval(pingIntervalRef.current);
        }
        pingIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 15_000);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data as string) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = msg.type;

        if (type === 'SESSION_INVALID') {
          closeWebSocket(true);
          saveMpSession(null);
          mpSessionRef.current = null;
          mpRoleRef.current = null;
          setMpState(null);
          setWsReconnecting(false);
          setBannerNotice(
            typeof msg.message === 'string' ? msg.message : 'Room session expired.'
          );
          setScreen('DASHBOARD');
          return;
        }

        if (type === 'ERROR') {
          setMpError(typeof msg.message === 'string' ? msg.message : 'Action rejected.');
          return;
        }

        if (type === 'REMATCH_DECLINED') {
          closeWebSocket(true);
          saveMpSession(null);
          mpSessionRef.current = null;
          mpRoleRef.current = null;
          setMpState(null);
          clearAnimationEffects();
          setBannerNotice('Opponent declined the rematch and left the room.');
          setScreen('DASHBOARD');
          return;
        }

        if (type === 'SHOT_RESOLVED') {
          const attacker = msg.attacker as PlayerRole;
          const row = msg.row as number;
          const col = msg.col as number;
          const hit = Boolean(msg.hit);
          const sunk = Boolean(msg.sunkShip);
          const winner = (msg.winner as PlayerRole | null) ?? null;

          const myRole = mpRoleRef.current;
          const targetBoard: 'enemy' | 'player' =
            myRole && attacker === myRole ? 'enemy' : 'player';

          if (targetBoard === 'enemy') {
            setMpLastPlayerShot({ row, col });
          } else {
            setMpLastEnemyShot({ row, col });
          }

          playShotAnimation(
            targetBoard,
            row,
            col,
            hit,
            sunk,
            () => {
              if (pendingSyncRef.current) {
                const buffered = pendingSyncRef.current;
                pendingSyncRef.current = null;
                applySyncedState(buffered);
              }
            },
            () => {
              if (winner && myRole && winner === myRole) {
                soundEngine.playVictory();
              }
            },
            mpAnimTimersRef
          );
          return;
        }

        if (type === 'STATE_SYNC') {
          const nextState = msg.state as SanitizedRoomState;
          if (flightActiveRef.current && nextState.phase !== 'ENDED') {
            pendingSyncRef.current = nextState;
          } else if (flightActiveRef.current && nextState.phase === 'ENDED') {
            // Buffer final win/loss screen until projectile lands at 270ms + brief impact
            pendingSyncRef.current = nextState;
          } else {
            applySyncedState(nextState);
          }
          return;
        }
      };

      ws.onclose = () => {
        if (pingIntervalRef.current !== null) {
          window.clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        if (mpManualCloseRef.current || !mpSessionRef.current) return;

        setWsReconnecting(true);
        const attempt = reconnectAttemptsRef.current++;
        const delay = Math.min(5000, 800 * Math.pow(1.5, attempt));
        reconnectTimeoutRef.current = window.setTimeout(() => {
          if (mpSessionRef.current && !mpManualCloseRef.current) {
            connectWebSocket(mpSessionRef.current);
          }
        }, delay);
      };
    },
    [applySyncedState, clearAnimationEffects, closeWebSocket, playShotAnimation]
  );

  // Restore session once on initial mount if page refreshed during an active match
  useEffect(() => {
    const existing = loadMpSession();
    if (existing) {
      setScreen('MP_RECONNECTING');
      connectWebSocket(existing);
    }
    return () => {
      clearBotTimers();
      clearMpTimers();
      closeWebSocket(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleHostRoom = async () => {
    setMpLoading(true);
    setMpError(null);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      const data = (await res.json()) as {
        roomCode?: string;
        playerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.roomCode || !data.playerToken) {
        setMpError(data.error || 'Could not create room.');
        return;
      }
      connectWebSocket({ roomCode: data.roomCode, playerToken: data.playerToken });
    } catch {
      setMpError('Network error while creating room.');
    } finally {
      setMpLoading(false);
    }
  };

  const handleJoinRoom = async (code: string) => {
    setMpLoading(true);
    setMpError(null);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomCode: code }),
      });
      const data = (await res.json()) as {
        roomCode?: string;
        playerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.roomCode || !data.playerToken) {
        setMpError(data.error || 'Unable to join room.');
        return;
      }
      connectWebSocket({ roomCode: data.roomCode, playerToken: data.playerToken });
    } catch {
      setMpError('Network error while joining room.');
    } finally {
      setMpLoading(false);
    }
  };

  const handleConfirmMpFleet = (fleet: PlacedShip[]) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'SUBMIT_FLEET', fleet }));
  };

  const handleMpFireShot = (coord: Coord) => {
    if (!mpState || mpState.phase !== 'BATTLE') return;
    if (mpState.currentTurn !== mpState.role || isAnimating || wsReconnecting) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({ type: 'FIRE_SHOT', row: coord.row, col: coord.col })
    );
  };

  const handleMpPlayAgain = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'REMATCH_VOTE', accept: true }));
  };

  const handleMpDeclineOrLeave = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (mpState?.phase === 'ENDED') {
        wsRef.current.send(JSON.stringify({ type: 'REMATCH_VOTE', accept: false }));
      } else {
        wsRef.current.send(JSON.stringify({ type: 'LEAVE_ROOM' }));
      }
    }
    closeWebSocket(true);
    clearMpTimers();
    clearAnimationEffects();
    saveMpSession(null);
    mpSessionRef.current = null;
    mpRoleRef.current = null;
    prevMpPhaseRef.current = null;
    setBattleCall({ visible: false, firstAttackerText: '' });
    setMpState(null);
    setMpLastPlayerShot(null);
    setMpLastEnemyShot(null);
    setScreen('DASHBOARD');
  };

  const handleReturnDashboardFromBot = () => {
    clearBotTimers();
    clearAnimationEffects();
    pendingBotFirstMoveRef.current = null;
    setBattleCall({ visible: false, firstAttackerText: '' });
    botRef.current = null;
    setScreen('DASHBOARD');
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#070B12] text-[#F5EFE6]">
      {/* Compact Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-14 border-b border-[#1E2D45] bg-[#070B12]/90 backdrop-blur-md">
        <div className="mx-auto h-full max-w-6xl px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <CholaTigerCrest className="w-8 h-8 shrink-0" />
            <span className="font-display text-sm sm:text-base font-bold tracking-wide text-[#F5EFE6] truncate">
              Chola Samrajya
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
              className="cursor-pointer min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1E2D45] bg-[#0B1628]/90 px-3 text-xs font-medium text-[#F5EFE6] hover:bg-[#11223B] hover:border-[#D4AF37]/60 hover:text-[#F4CE6A] active:scale-[0.97] transition-all shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-[#D4AF37]" />
              ) : (
                <Maximize2 className="w-4 h-4 text-[#D4AF37]" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute naval audio' : 'Mute naval audio'}
              className="cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#1E2D45] bg-[#0B1628]/90 text-[#D4AF37] hover:bg-[#11223B] hover:border-[#D4AF37]/60 active:scale-[0.97] transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Dismissible Notice Banner */}
      {bannerNotice && (
        <div className="mx-auto w-full max-w-2xl px-4 pt-3">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#8C6239]/60 bg-[#121F34] px-4 py-2.5 text-xs sm:text-sm text-[#F4CE6A]">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer p-1 text-[#94A3B8] hover:text-[#F5EFE6] rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active Screen Router */}
      <div className="flex-1 flex flex-col">
        {screen === 'DASHBOARD' && (
          <Dashboard
            onSelectVsBot={startBotPlacement}
            onSelectMultiplayer={() => {
              setBannerNotice(null);
              setMpError(null);
              setMpState(null);
              setScreen('MP_LOBBY');
            }}
          />
        )}

        {screen === 'BOT_PLACEMENT' && (
          <PlacementView
            isMultiplayer={false}
            onConfirmFleet={handleConfirmBotFleet}
            onExitMatch={handleReturnDashboardFromBot}
          />
        )}

        {screen === 'BOT_BATTLE' && (
          <BattleView
            isMultiplayer={false}
            isMyTurn={botTurn === 'player'}
            isAnimating={isAnimating}
            myFleet={botPlayerFleet}
            myAttacks={botPlayerAttacks}
            incomingAttacks={botIncomingAttacks}
            myShipsRemaining={SHIP_SPECS.length - playerSunkByBotIds.length}
            opponentShipsRemaining={SHIP_SPECS.length - botSunkByPlayer.length}
            mySunkShipIds={playerSunkByBotIds}
            opponentSunkShips={botSunkByPlayer}
            lastActionText={botLastActionText}
            lastPlayerShot={botLastPlayerShot}
            lastEnemyShot={botLastEnemyShot}
            enemyBoardProjectile={enemyBoardProjectile}
            enemyBoardImpact={enemyBoardImpact}
            playerBoardProjectile={playerBoardProjectile}
            playerBoardImpact={playerBoardImpact}
            onFireShot={handleBotFireShot}
            onLeaveMatch={handleReturnDashboardFromBot}
          />
        )}

        {screen === 'BOT_RESULT' && (
          <ResultView
            won={botWinner === 'player'}
            endReason={'ALL_SHIPS_SUNK' satisfies MatchEndReason}
            isMultiplayer={false}
            myShipsRemaining={SHIP_SPECS.length - playerSunkByBotIds.length}
            opponentShipsRemaining={SHIP_SPECS.length - botSunkByPlayer.length}
            myAttacks={botPlayerAttacks}
            onPlayAgain={startBotPlacement}
            onDashboard={handleReturnDashboardFromBot}
          />
        )}

        {screen === 'MP_RECONNECTING' && (
          <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#D4AF37] mb-3" />
            <p className="font-display text-lg font-bold text-[#F5EFE6]">
              Restoring Naval Session
            </p>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Reconnecting to your match state...
            </p>
            <button
              type="button"
              onClick={handleMpDeclineOrLeave}
              className="cursor-pointer mt-5 min-h-[44px] rounded-xl border border-[#243856] bg-[#0B1628] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F5EFE6] hover:border-[#D4AF37]/50 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4CE6A]"
            >
              Cancel & Return to Dashboard
            </button>
          </div>
        )}

        {screen === 'MP_LOBBY' && (
          <MultiplayerLobby
            mode={mpState?.phase === 'WAITING' ? 'waiting' : 'choose'}
            roomCode={mpState?.roomCode ?? null}
            loading={mpLoading}
            error={mpError}
            onBack={() => setScreen('DASHBOARD')}
            onHost={handleHostRoom}
            onJoin={handleJoinRoom}
            onCancelWaiting={handleMpDeclineOrLeave}
          />
        )}

        {screen === 'MP_ROOM' && mpState && (
          <>
            {mpState.phase === 'PLACEMENT' && (
              <PlacementView
                key={`mp-place-${mpState.roomCode}`}
                isMultiplayer={true}
                roomCode={mpState.roomCode}
                initialFleet={mpState.myFleet}
                confirmedOnServer={mpState.myConfirmed}
                opponentConfirmed={mpState.opponentConfirmed}
                opponentConnected={mpState.opponentConnected}
                opponentDisconnectDeadline={mpState.opponentDisconnectDeadline}
                onConfirmFleet={handleConfirmMpFleet}
                onExitMatch={handleMpDeclineOrLeave}
              />
            )}

            {mpState.phase === 'BATTLE' && (
              <BattleView
                isMultiplayer={true}
                roomCode={mpState.roomCode}
                isMyTurn={mpState.currentTurn === mpState.role}
                isAnimating={isAnimating}
                myFleet={mpState.myFleet ?? []}
                myAttacks={mpState.myAttacks}
                incomingAttacks={mpState.incomingAttacks}
                myShipsRemaining={mpState.myShipsRemaining}
                opponentShipsRemaining={mpState.opponentShipsRemaining}
                mySunkShipIds={mpState.mySunkShipIds}
                opponentSunkShips={mpState.opponentSunkShips}
                lastActionText={mpState.lastActionText}
                lastPlayerShot={mpLastPlayerShot}
                lastEnemyShot={mpLastEnemyShot}
                enemyBoardProjectile={enemyBoardProjectile}
                enemyBoardImpact={enemyBoardImpact}
                playerBoardProjectile={playerBoardProjectile}
                playerBoardImpact={playerBoardImpact}
                wsReconnecting={wsReconnecting}
                opponentConnected={mpState.opponentConnected}
                opponentDisconnectDeadline={mpState.opponentDisconnectDeadline}
                onFireShot={handleMpFireShot}
                onLeaveMatch={handleMpDeclineOrLeave}
              />
            )}

            {mpState.phase === 'ENDED' && (
              <ResultView
                won={mpState.winner === mpState.role}
                endReason={mpState.endReason}
                isMultiplayer={true}
                myShipsRemaining={mpState.myShipsRemaining}
                opponentShipsRemaining={mpState.opponentShipsRemaining}
                myAttacks={mpState.myAttacks}
                myRematchVote={mpState.myRematchVote}
                opponentRematchVote={mpState.opponentRematchVote}
                opponentConnected={mpState.opponentConnected}
                onPlayAgain={handleMpPlayAgain}
                onDeclineRematch={handleMpDeclineOrLeave}
                onDashboard={handleMpDeclineOrLeave}
              />
            )}
          </>
        )}
      </div>

      {/* Website Credit Footer */}
      <footer className="border-t border-[#1E2D45]/70 bg-[#070B12] py-3 px-4 text-center">
        <p className="text-xs text-[#94A3B8]">
          Developed by{' '}
          <span className="font-display font-semibold tracking-wider text-[#D4AF37]">
            PRAKALP STUDIOS
          </span>
        </p>
      </footer>

      {/* Conch Blower Battle Start Ceremony (Both VS BOT & MULTIPLAYER) */}
      <BattleCallOverlay
        visible={battleCall.visible}
        firstAttackerText={battleCall.firstAttackerText}
        onDismiss={handleDismissBattleCall}
      />
    </div>
  );
}
