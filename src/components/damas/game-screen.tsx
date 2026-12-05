'use client';

// Pantalla de partida: tablero + panel lateral (historial, reloj, soplo, controles, chat).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Crown, Lightbulb, RotateCcw, Flag, Handshake, Undo2, ArrowLeftRight, Volume2, VolumeX, LogOut, Send,
} from 'lucide-react';
import { Board } from './board';
import {
  initialState, applyMove, applyHuff, resign, agreeDraw, timeoutLoss, other,
} from '@/lib/engine/rules';
import { moveNotation, soploNotation } from '@/lib/engine/notation';
import { levelName } from '@/lib/engine/levels';
import type { GameAction, GameState, MoveAction, Player } from '@/lib/engine/types';
import { playSound } from '@/lib/sound';
import { useStore, CLOCK_MS, CLOCK_INCREMENT, type GameSetup } from '@/lib/store';
import { useToast } from '@/hooks/use-toast';
import { achievementById } from '@/lib/achievements';
import { requestBotMove, requestHint, cancelBotRequests } from '@/lib/bot-client';
import {
  subscribeRoom, sendSnapshot, sendChat, setRematch, setDrawOffer, resetRoomForRematch,
  setRoomStatus, type RoomRow, type ChatMsg,
} from '@/lib/online';

function fmtClock(ms: number): string {
  if (ms < 0) ms = 0;
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GameScreen({
  setup,
  room,
  onExit,
}: {
  setup: GameSetup;
  room: RoomRow | null;
  onExit: () => void;
}) {
  const soundOn = useStore((s) => s.soundOn);
  const boardTheme = useStore((s) => s.boardTheme);
  const showCoords = useStore((s) => s.showCoords);
  const recordBotResult = useStore((s) => s.recordBotResult);
  const grantAchievement = useStore((s) => s.grantAchievement);
  const { toast } = useToast();

  const [state, setState] = useState<GameState>(() =>
    initialState(setup.size, { leyMayoria: setup.leyMayoria }),
  );
  const [history, setHistory] = useState<string[]>([]);
  const [snapshots, setSnapshots] = useState<GameState[]>([]);
  const [lastAction, setLastAction] = useState<GameAction | null>(null);
  const [flipped, setFlipped] = useState(() => {
    if (setup.mode === 'bot') return setup.myColor === 'black';
    if (setup.mode === 'online' && room) {
      const hostIsWhite = room.host_color === 'white';
      return setup.onlineRole === 'guest' ? hostIsWhite : !hostIsWhite;
    }
    return false;
  });
  const [hint, setHint] = useState<{ from: number; to: number } | null>(null);
  const [assisted, setAssisted] = useState(false);
  const assistedRef = useRef(assisted);
  assistedRef.current = assisted;
  const [botThinking, setBotThinking] = useState(false);
  const [chatMsgs, setChatMsgs] = useState<ChatMsg[]>(room?.chat ?? []);
  const [chatInput, setChatInput] = useState('');
  const [soploWaived, setSoploWaived] = useState(false);
  const [rematchAsked, setRematchAsked] = useState(false);
  const [drawDeclinedMsg, setDrawDeclinedMsg] = useState(false);
  const [clocks, setClocks] = useState({ white: CLOCK_MS[setup.clock], black: CLOCK_MS[setup.clock] });

  const isOnline = setup.mode === 'online';
  const stateRef = useRef(state);
  stateRef.current = state;
  const historyRef = useRef(history);
  historyRef.current = history;
  const clocksRef = useRef(clocks);
  clocksRef.current = clocks;
  const resultRecorded = useRef(false);
  const timeoutHandled = useRef(false);
  const lowTimeWarned = useRef(false);
  const lastSeenDrawOffer = useRef(false);

  // Colores y nombres
  const myColor: Player | null = useMemo(() => {
    if (setup.mode === 'local') return null;
    if (setup.mode === 'bot') return setup.myColor ?? 'white';
    if (!room) return null;
    const hostColor: Player = room.host_color === 'black' ? 'black' : 'white';
    return setup.onlineRole === 'guest' ? other(hostColor) : hostColor;
  }, [setup, room]);
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;

  // Otorga un logro (si es nuevo) y avisa con un toast.
  const grant = useCallback((id: string) => {
    if (grantAchievement(id)) {
      const def = achievementById(id);
      if (def) toast({ title: `Logro desbloqueado: ${def.title}`, description: def.desc });
    }
  }, [grantAchievement, toast]);

  /** ¿La jugada viene de una persona y no es una partida de entrenamiento? */
  const grantPlayAchievement = useCallback(
    (moverTurn: Player, id: string) => {
      if (setup.mode === 'local') return; // dos jugadores en persona: no hay logros personales
      if (moverTurn !== myColorRef.current) return; // la jugó el rival o el bot
      if (setup.mode === 'bot' && assistedRef.current) return; // modo entrenamiento
      grant(id);
    },
    [setup.mode, grant],
  );

  const amHost = !!room && setup.onlineRole === 'host';
  const amHostRef = useRef(amHost);
  amHostRef.current = amHost;
  const roomRef = useRef(room);
  roomRef.current = room;

  const names = useMemo(() => {
    if (setup.mode === 'bot') {
      const bot = `Bot ${levelName(setup.level ?? 3)}`;
      const me = setup.names.white || 'Vos';
      return (setup.myColor ?? 'white') === 'white' ? { white: me, black: bot } : { white: bot, black: me };
    }
    if (setup.mode === 'local') return { white: setup.names.white || 'Blancas', black: setup.names.black || 'Negras' };
    const hostName = room?.host_name || 'Creador de la sala';
    const guestName = room?.guest_name || 'Esperando rival…';
    return room?.host_color === 'white'
      ? { white: hostName, black: guestName }
      : { white: guestName, black: hostName };
  }, [setup, room]);

  const selectable: Player | null = state.result
    ? null
    : setup.mode === 'local'
      ? state.turn
      : state.turn === myColor
        ? myColor
        : null;

  // ——— Sincronización online ———
  useEffect(() => {
    if (!isOnline || !room) return;
    const unsub = subscribeRoom(room.code, (row) => {
      setChatMsgs(row.chat ?? []);
      if (row.state) {
        setHistory(row.state.history);
        if (row.state.clocks) setClocks(row.state.clocks);
        setState(row.state.state);
        setLastAction(row.state.last);
        setSoploWaived(false);
        setHint(null);
        const a = row.state.last;
        if (a) {
          if (a.type === 'huff') playSound('soplo', soundOn);
          else if (a.captures.length > 0) playSound('capture', soundOn);
          else if (a.promotes) playSound('crown', soundOn);
          else playSound('move', soundOn);
        }
      }
      // Oferta de tablas del rival → aceptar/declinar.
      const offeredToMe = amHostRef.current ? row.draw_offer_guest : row.draw_offer_host;
      if (offeredToMe && !lastSeenDrawOffer.current) {
        drawOfferDialogRef.current = true;
        setDrawOfferDialog(true);
      }
      lastSeenDrawOffer.current = offeredToMe;
      if (!offeredToMe) setDrawOfferDialog(false);
    });
    return () => unsub();
  }, [isOnline, room?.code, soundOn]);

  const [drawOfferDialog, setDrawOfferDialog] = useState(false);
  const drawOfferDialogRef = useRef(drawOfferDialog);
  drawOfferDialogRef.current = drawOfferDialog;

  // Revancha online: cuando ambos marcaron, el host reinicia la sala con colores invertidos.
  useEffect(() => {
    if (!isOnline || !room || !amHost) return;
    if (room.rematch_host && room.rematch_guest) {
      const fresh = initialState(setup.size, { leyMayoria: setup.leyMayoria });
      void resetRoomForRematch(room.code, {
        state: fresh,
        last: null,
        history: [],
        clocks: { white: CLOCK_MS[setup.clock], black: CLOCK_MS[setup.clock] },
      }, room.host_color === 'white' ? 'black' : 'white');
      setRematchAsked(false);
    }
  }, [isOnline, amHost, room?.rematch_host, room?.rematch_guest, setup.leyMayoria, setup.size, setup.clock]);

  // ——— Reloj ———
  useEffect(() => {
    if (setup.clock === 'none' || state.result) return;
    const interval = setInterval(() => {
      const cur = stateRef.current;
      if (cur.result) return;
      setClocks((prev) => {
        const side = cur.turn;
        const rest = Math.max(0, prev[side] - 200);
        if (rest < 30000 && rest > 0 && !lowTimeWarned.current) {
          lowTimeWarned.current = true;
          playSound('lowTime', soundOn);
        }
        if (rest === 0 && !timeoutHandled.current) {
          timeoutHandled.current = true;
          setState((s) => timeoutLoss(s, side));
        }
        return { ...prev, [side]: rest };
      });
    }, 200);
    return () => clearInterval(interval);
  }, [setup.clock, state.result, soundOn]);

  // ——— Aplicar acción (modo local/bot; online lo publica el jugador que mueve) ———
  const applyAction = useCallback(
    (action: GameAction) => {
      const prev = stateRef.current;
      const next = action.type === 'huff' ? applyHuff(prev, action) : applyMove(prev, action);
      if (next === prev) return;
      const notation =
        action.type === 'huff'
          ? soploNotation(action.target, prev.size)
          : moveNotation(action.from, action.path, action.captures, prev.size);
      const newHistory = [...historyRef.current, notation];
      const newClocks =
        setup.clock !== 'none'
          ? { ...clocksRef.current, [prev.turn]: clocksRef.current[prev.turn] + CLOCK_INCREMENT[setup.clock] }
          : clocksRef.current;
      setState(next);
      setHistory(newHistory);
      setClocks(newClocks);
      setSnapshots((s) => [...s, prev]);
      setLastAction(action);
      setHint(null);
      setSoploWaived(false);
      setDrawDeclinedMsg(false);
      lowTimeWarned.current = false;
      if (action.type === 'huff') playSound('soplo', soundOn);
      else if (action.captures.length > 0) playSound('capture', soundOn);
      else if (
        !prev.board[action.from]?.king &&
        next.board[action.path[action.path.length - 1]]?.king
      )
        playSound('crown', soundOn);
      else playSound('move', soundOn);
      // Logros de la jugada (soplo y cadenas de captura).
      if (action.type === 'huff') {
        grantPlayAchievement(prev.turn, 'soplero');
      } else if (action.captures.length >= 2) {
        grantPlayAchievement(prev.turn, 'doble');
      }
      if (action.type === 'move' && action.captures.length >= 3) {
        grantPlayAchievement(prev.turn, 'triple');
      }
      if (isOnline && roomRef.current && prev.turn === myColorRef.current) {
        void sendSnapshot(roomRef.current.code, {
          state: next,
          last: action,
          history: newHistory,
          clocks: newClocks,
        });
      }
    },
    [setup.clock, soundOn, isOnline],
  );

  // ——— Bot ———
  useEffect(() => {
    if (setup.mode !== 'bot' || state.result) return;
    const botColor = other(setup.myColor ?? 'white');
    if (state.turn !== botColor) return;
    let cancelled = false;
    setBotThinking(true);
    requestBotMove(state, setup.level ?? 3)
      .then((action) => {
        if (cancelled) return;
        setBotThinking(false);
        if (action) applyAction(action);
      })
      .catch(() => setBotThinking(false));
    return () => {
      cancelled = true;
      cancelBotRequests();
    };
  }, [state, setup.mode, setup.myColor, setup.level, applyAction]);

  // ——— Resultado: sonidos, estadísticas y estado online ———
  useEffect(() => {
    if (!state.result) return;
    if (isOnline && roomRef.current && roomRef.current.status !== 'finished') {
      void setRoomStatus(roomRef.current.code, 'finished');
    }
    const r = state.result;
    const outcome: 'win' | 'loss' | 'draw' | null =
      r.winner === null ? 'draw' : r.winner === myColorRef.current ? 'win' : 'loss';
    if (setup.mode === 'bot') {
      if (resultRecorded.current) return;
      resultRecorded.current = true;
      if (r.winner === null) playSound('draw', soundOn);
      else if (r.winner === myColorRef.current) playSound('win', soundOn);
      else playSound('lose', soundOn);
      if (outcome) recordBotResult(setup.level ?? 3, outcome, !assisted);
    }

    // Logros de fin de partida (no en local, ni con ayudas contra el bot).
    if (setup.mode === 'local') return;
    if (setup.mode === 'bot' && assisted) return;
    if (outcome === 'win') {
      grant('primer-triunfo');
      if (setup.mode === 'online') grant('online-win');
      if (setup.mode === 'bot' && (setup.level ?? 3) === 10) grant('granmaestro');
      const initial = setup.size === 8 ? 12 : 20;
      const mine = state.board.filter((c) => c?.player === myColorRef.current).length;
      if (initial - mine === 0) grant('inmune');
    }
    if (outcome === 'draw' && r.reason === 'equal-forces') {
      const pieces = state.board.filter((c): c is NonNullable<typeof c> => !!c);
      if (pieces.length === 2 && pieces.every((p) => p.king)) grant('tablas-dama');
    }
  }, [state.result]);

  // ——— Controles ———
  const undo = () => {
    if (snapshots.length === 0) return;
    setAssisted(true);
    cancelBotRequests();
    if (setup.mode === 'local') {
      setState(snapshots[snapshots.length - 1]);
      setHistory((h) => h.slice(0, -1));
      setSnapshots((s) => s.slice(0, -1));
    } else {
      let snapIdx = snapshots.length - 1;
      while (snapIdx > 0 && snapshots[snapIdx].turn !== myColorRef.current) snapIdx -= 1;
      setHistory((h) => h.slice(0, Math.max(0, h.length - (snapshots.length - snapIdx))));
      setSnapshots((s) => s.slice(0, snapIdx));
      setState(snapshots[snapIdx]);
    }
    setLastAction(null);
    resultRecorded.current = false;
    timeoutHandled.current = false;
  };

  const doHint = async () => {
    if (state.result || setup.mode !== 'bot' || state.turn !== myColor) return;
    setAssisted(true);
    const action = await requestHint(state);
    if (action && action.type === 'move') {
      setHint({ from: action.from, to: action.path[action.path.length - 1] });
    }
  };

  const offerDraw = () => {
    if (setup.mode === 'local') {
      setState(agreeDraw(stateRef.current));
    } else if (setup.mode === 'bot') {
      // El bot acepta si no está claramente ganando.
      void import('@/lib/engine/bot').then(({ evaluate }) => {
        const ev = evaluate(stateRef.current); // desde la perspectiva de quien mueve (yo)
        if (ev < 150) {
          setState(agreeDraw(stateRef.current));
        } else {
          setDrawDeclinedMsg(true);
        }
      });
    } else if (isOnline && roomRef.current) {
      void setDrawOffer(roomRef.current.code, amHost ? 'host' : 'guest', true);
    }
  };

  const acceptDrawOnline = async () => {
    const r = roomRef.current;
    if (!r) return;
    await setDrawOffer(r.code, amHost ? 'host' : 'guest', false);
    setState(agreeDraw(stateRef.current));
  };

  const declineDrawOnline = async () => {
    const r = roomRef.current;
    if (!r) return;
    await setDrawOffer(r.code, amHost ? 'host' : 'guest', false);
    setDrawOfferDialog(false);
  };

  const rematchLocal = () => {
    setState(initialState(setup.size, { leyMayoria: setup.leyMayoria }));
    setHistory([]);
    setSnapshots([]);
    setLastAction(null);
    setAssisted(false);
    setHint(null);
    resultRecorded.current = false;
    timeoutHandled.current = false;
    lowTimeWarned.current = false;
    setClocks({ white: CLOCK_MS[setup.clock], black: CLOCK_MS[setup.clock] });
    if (setup.mode === 'bot') {
      const nc = other(setup.myColor ?? 'white');
      setup.myColor = nc;
      setFlipped(nc === 'black');
    }
  };

  const askRematchOnline = async () => {
    const r = roomRef.current;
    if (!r) return;
    setRematchAsked(true);
    await setRematch(r.code, amHost ? 'host' : 'guest');
  };

  const sendChatMsg = async () => {
    const text = chatInput.trim();
    const r = roomRef.current;
    if (!text || !r) return;
    setChatInput('');
    const by = myColorRef.current === 'white' ? names.white : names.black;
    await sendChat(r.code, { by, text, at: Date.now() });
  };

  // Banners de soplo
  const mySoplo = !state.result && state.soplo && state.soplo.player === selectable && !soploWaived;
  const rivalSoplo =
    !state.result && state.soplo && selectable !== null && state.soplo.player !== selectable;

  // Historial por pares
  const pairs: { n: number; white?: string; black?: string }[] = [];
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({ n: i / 2 + 1, white: history[i], black: history[i + 1] });
  }

  const blackLost = (setup.size === 8 ? 12 : 20) - state.board.filter((c) => c?.player === 'black').length;
  const whiteLost = (setup.size === 8 ? 12 : 20) - state.board.filter((c) => c?.player === 'white').length;

  const resultText = useMemo(() => {
    const r = state.result;
    if (!r) return null;
    const reason: Record<string, string> = {
      'no-pieces': 'El rival se quedó sin fichas.',
      blocked: 'El rival se quedó sin jugadas.',
      resign: 'Hubo abandono.',
      time: 'Se acabó el tiempo.',
      agree: 'Tablas por acuerdo mutuo.',
      'equal-forces': 'Quedaron fuerzas iguales.',
    };
    if (r.winner === null) return { title: 'Tablas', detail: reason[r.reason] ?? '' };
    const winnerName = r.winner === 'white' ? names.white : names.black;
    const isMe = setup.mode !== 'local' && r.winner === myColorRef.current;
    return { title: isMe ? '¡Ganaste!' : `Ganó ${winnerName}`, detail: reason[r.reason] ?? '' };
  }, [state.result, names, setup.mode]);

  const orientation: Player = flipped ? 'black' : 'white';
  const topColor: Player = other(orientation);
  const bottomColor = orientation;

  const playerCard = (color: Player) => {
    const isTurn = state.turn === color && !state.result;
    const clockMs = clocks[color];
    const low = clockMs > 0 && clockMs < 30000;
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 transition-colors ${
          isTurn ? 'border-emerald-600/60 bg-emerald-950/30' : 'border-border bg-card'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-block h-4 w-4 shrink-0 rounded-full border"
            style={{
              background:
                color === 'white'
                  ? 'radial-gradient(circle at 35% 30%, #fdf6e3, #d9cf9f)'
                  : 'radial-gradient(circle at 35% 30%, #56565a, #17171b)',
            }}
          />
          <span className="truncate text-sm font-medium">
            {names[color]}
            {setup.mode === 'bot' && (setup.myColor ?? 'white') !== color && (
              <span className="ml-1 text-xs text-muted-foreground">({levelName(setup.level ?? 3)})</span>
            )}
            {isTurn && botThinking && setup.mode === 'bot' && (setup.myColor ?? 'white') !== color && (
              <span className="ml-2 animate-pulse text-xs text-muted-foreground">pensando…</span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {color === 'white' ? blackLost : whiteLost} capt.
          </span>
          {setup.clock !== 'none' && (
            <span
              className={`rounded px-2 py-1 font-mono text-sm font-semibold ${
                low ? 'bg-red-950 text-red-400' : 'bg-secondary text-secondary-foreground'
              } ${isTurn ? 'ring-1 ring-emerald-500/50' : ''}`}
            >
              {fmtClock(clockMs)}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-2 py-4 sm:px-4 lg:flex-row">
      {/* Columna del tablero */}
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-2">
        {playerCard(topColor)}
        <Board
          state={state}
          orientation={orientation}
          theme={boardTheme}
          showCoords={showCoords}
          selectable={selectable}
          lastMove={
            lastAction && lastAction.type === 'move'
              ? { from: lastAction.from, to: lastAction.path[lastAction.path.length - 1] }
              : null
          }
          hint={hint}
          onMove={(a: MoveAction) => applyAction(a)}
          onHuff={(t) => applyAction({ type: 'huff', target: t })}
        />
        {playerCard(bottomColor)}

        {mySoplo && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-red-800/70 bg-red-950/40 px-3 py-2 text-sm">
            <span className="text-red-300">
              <b>¡Podés soplar!</b> Tocá la ficha roja del rival o mové normalmente.
            </span>
            <Button size="sm" variant="outline" onClick={() => setSoploWaived(true)}>
              No soplar
            </Button>
          </div>
        )}
        {rivalSoplo && (
          <div className="rounded-md border border-amber-800/70 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">
            Atención: el rival puede soplar una de tus fichas.
          </div>
        )}
        {drawDeclinedMsg && (
          <div className="rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
            El bot rechazó las tablas: cree que va ganando.
          </div>
        )}
      </div>

      {/* Panel lateral */}
      <div className="flex w-full flex-col gap-3 lg:w-[340px]">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onExit}>
            <LogOut className="mr-1 h-4 w-4" /> Salir
          </Button>
          {setup.mode !== 'online' && (
            <Button variant="outline" size="sm" onClick={undo} disabled={snapshots.length === 0}>
              <Undo2 className="mr-1 h-4 w-4" /> Deshacer
            </Button>
          )}
          {setup.mode === 'bot' && (
            <Button variant="outline" size="sm" onClick={() => void doHint()} disabled={!!state.result || state.turn !== myColor}>
              <Lightbulb className="mr-1 h-4 w-4" /> Pista
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setFlipped((f) => !f)}>
            <RotateCcw className="mr-1 h-4 w-4" /> Girar
          </Button>
          {!state.result && (
            <>
              <Button variant="outline" size="sm" onClick={offerDraw}>
                <Handshake className="mr-1 h-4 w-4" /> Tablas
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (isOnline && roomRef.current) {
                    setState(resign(stateRef.current, myColor ?? 'white'));
                    void setRoomStatus(roomRef.current.code, 'finished');
                  } else if (setup.mode === 'bot') {
                    setState(resign(stateRef.current, myColor ?? 'white'));
                  } else {
                    setState(resign(stateRef.current, stateRef.current.turn));
                  }
                }}
              >
                <Flag className="mr-1 h-4 w-4" /> Rendirse
              </Button>
            </>
          )}
          {state.result && setup.mode !== 'online' && (
            <Button size="sm" onClick={rematchLocal}>
              <ArrowLeftRight className="mr-1 h-4 w-4" /> Revancha
            </Button>
          )}
          {state.result && isOnline && (
            <Button size="sm" onClick={() => void askRematchOnline()} disabled={rematchAsked}>
              <ArrowLeftRight className="mr-1 h-4 w-4" />
              {rematchAsked ? 'Pedida…' : 'Revancha'}
            </Button>
          )}
        </div>

        {/* Historial */}
        <div className="rounded-md border border-border bg-card">
          <div className="border-b border-border px-3 py-2 text-sm font-medium">Jugadas</div>
          <ScrollArea className="max-h-56 overflow-y-auto">
            <div className="px-3 py-2 text-sm">
              {pairs.length === 0 && <p className="text-muted-foreground">Todavía no hay jugadas.</p>}
              {pairs.map((p) => (
                <div key={p.n} className="flex gap-2 py-0.5">
                  <span className="w-6 shrink-0 text-right text-xs text-muted-foreground">{p.n}.</span>
                  <span className="w-20 shrink-0 font-mono text-xs">{p.white}</span>
                  <span className="w-20 shrink-0 font-mono text-xs text-muted-foreground">{p.black ?? ''}</span>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Chat online */}
        {isOnline && (
          <div className="rounded-md border border-border bg-card">
            <div className="border-b border-border px-3 py-2 text-sm font-medium">Chat</div>
            <ScrollArea className="max-h-40 overflow-y-auto">
              <div className="flex flex-col gap-1 px-3 py-2 text-sm">
                {chatMsgs.length === 0 && <p className="text-xs text-muted-foreground">Sin mensajes.</p>}
                {chatMsgs.map((m, i) => (
                  <div key={i}>
                    <span className="font-medium">{m.by}:</span>{' '}
                    <span className="text-muted-foreground">{m.text}</span>
                  </div>
                ))}
              </div>
            </ScrollArea>
            <div className="flex gap-2 p-2">
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void sendChatMsg()}
                placeholder="Escribí un mensaje…"
                className="h-9"
              />
              <Button size="sm" variant="secondary" onClick={() => void sendChatMsg()}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={() => useStore.getState().setSoundOn(!soundOn)}
          className="self-start"
        >
          {soundOn ? <Volume2 className="mr-1 h-4 w-4" /> : <VolumeX className="mr-1 h-4 w-4" />}
          {soundOn ? 'Sonido activado' : 'Sonido desactivado'}
        </Button>
      </div>

      {/* Resultado */}
      <Dialog open={!!state.result}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              {resultText?.title === '¡Ganaste!' && <Crown className="h-6 w-6 text-amber-400" />}
              {resultText?.title ?? 'Fin de la partida'}
            </DialogTitle>
            <DialogDescription>{resultText?.detail}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {setup.mode !== 'online' && <Button onClick={rematchLocal}>Revancha</Button>}
            {isOnline && (
              <Button onClick={() => void askRematchOnline()} disabled={rematchAsked}>
                {rematchAsked ? 'Pedida…' : 'Pedir revancha'}
              </Button>
            )}
            <Button variant="outline" onClick={onExit}>
              Volver al inicio
            </Button>
          </div>
          {setup.mode === 'bot' && state.result?.winner === myColor && assisted && (
            <p className="text-xs text-muted-foreground">
              Usaste pista o deshacer: la victoria no cuenta para el logro del nivel.
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Oferta de tablas del rival (online) */}
      <Dialog open={drawOfferDialog}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Tablas propuestas</DialogTitle>
            <DialogDescription>Tu rival ofrece terminar en tablas.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button onClick={() => void acceptDrawOnline()}>Aceptar</Button>
            <Button variant="outline" onClick={() => void declineDrawOnline()}>
              Seguir jugando
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
