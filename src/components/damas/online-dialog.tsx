'use client';

// Modo online: configuración de Supabase, salas por código y matchmaking.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Globe, Copy, Users, RefreshCw, KeyRound, Loader2 } from 'lucide-react';
import { useStore, isSupabaseConfigured, type GameSetup, type ClockFormat } from '@/lib/store';
import {
  createRoom, joinRoom, fetchRoom, subscribeRoom, queueJoin, queueLeave, tryPair,
  subscribeQueueRow, makeRoomCode, type RoomRow, type QueueRow,
} from '@/lib/online';
import type { BoardSize, Player } from '@/lib/engine/types';

const CLOCK_OPTIONS: ClockFormat[] = ['none', '3+2', '5+3', '10+0'];
const CLOCK_LABEL: Record<ClockFormat, string> = {
  none: 'Sin reloj',
  '3+2': '3 min + 2 s',
  '5+3': '5 min + 3 s',
  '10+0': '10 min',
};

type Phase = 'menu' | 'config' | 'create-wait' | 'join' | 'queue' | 'queue-found';

export function OnlineDialog({
  open,
  onOpenChange,
  onStart,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onStart: (setup: GameSetup, room: RoomRow) => void;
}) {
  const nickname = useStore((s) => s.nickname);
  const supabaseUrl = useStore((s) => s.supabaseUrl);
  const supabaseKey = useStore((s) => s.supabaseKey);
  const setSupabase = useStore((s) => s.setSupabase);

  const [phase, setPhase] = useState<Phase>('menu');
  const [error, setError] = useState('');
  const configured = isSupabaseConfigured();

  // crear sala
  const [hostColor, setHostColor] = useState<'white' | 'black'>('white');
  const [size, setSize] = useState<BoardSize>(8);
  const [clock, setClock] = useState<ClockFormat>('none');
  const [ley, setLey] = useState(false);
  const [room, setRoom] = useState<RoomRow | null>(null);

  // unirse
  const [joinCode, setJoinCode] = useState('');

  // matchmaking
  const [queueRow, setQueueRow] = useState<QueueRow | null>(null);
  const myRoomCode = useRef('');
  const unsubQueue = useRef<(() => void) | null>(null);
  const unsubRoomWait = useRef<(() => void) | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupQueue = useCallback(() => {
    if (unsubQueue.current) {
      unsubQueue.current();
      unsubQueue.current = null;
    }
    if (unsubRoomWait.current) {
      unsubRoomWait.current();
      unsubRoomWait.current = null;
    }
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      cleanupQueue();
    },
    [cleanupQueue],
  );

  const startWithRoom = (row: RoomRow, role: 'host' | 'guest') => {
    cleanupQueue();
    const hostIsWhite = row.host_color === 'white';
    const setup: GameSetup = {
      mode: 'online',
      size: (row.board_size as BoardSize) ?? 8,
      clock: (row.clock as ClockFormat) ?? 'none',
      leyMayoria: row.rules?.leyMayoria ?? false,
      myColor: role === 'host' ? (hostIsWhite ? 'white' : 'black') : (hostIsWhite ? 'black' : 'white'),
      onlineRole: role,
      names: { white: '', black: '' },
    };
    onStart(setup, row);
  };

  const doCreate = async () => {
    setError('');
    try {
      const myName = nickname || 'Jugador';
      const row = await createRoom({ size, leyMayoria: ley, clock, hostName: myName, hostColor });
      setRoom(row);
      setPhase('create-wait');
      unsubRoomWait.current = subscribeRoom(row.code, (updated) => {
        if (updated.guest_name && updated.status === 'playing') {
          setRoom(updated);
          startWithRoom(updated, 'host');
        }
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const doJoin = async () => {
    setError('');
    try {
      const myName = nickname || 'Jugador';
      const existing = await fetchRoom(joinCode.trim().toUpperCase());
      if (!existing) {
        setError('No encontré esa sala: revisá el código.');
        return;
      }
      const row = await joinRoom(joinCode.trim().toUpperCase(), myName);
      startWithRoom(row, 'guest');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const enterQueue = async () => {
    setError('');
    try {
      const myName = nickname || 'Jugador';
      myRoomCode.current = '';
      const row = await queueJoin(myName, size);
      setQueueRow(row);
      setPhase('queue');
      // Si alguien me reclama (yo soy el jugador más viejo), veo la sala en mi fila.
      unsubQueue.current = subscribeQueueRow(row.id, (updated) => {
        if (updated.room) void joinClaimed(updated.room);
      });
      // Yo intento reclamar a alguien más viejo.
      pollTimer.current = setInterval(() => {
        void (async () => {
          try {
            if (!myRoomCode.current) myRoomCode.current = makeRoomCode();
            const found = await tryPair(queueRowRef.current!, myRoomCode.current);
            if (found) {
              const created = await createRoom({
                size,
                leyMayoria: ley,
                clock,
                hostName: nickname || 'Jugador',
                hostColor,
              });
              cleanupQueue();
              startWithRoom(created, 'host');
            }
          } catch {
            // sigue esperando
          }
        })();
      }, 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const queueRowRef = useRef<QueueRow | null>(null);
  useEffect(() => {
    queueRowRef.current = queueRow;
  }, [queueRow]);

  const joinClaimed = async (code: string) => {
    try {
      cleanupQueue();
      setPhase('queue-found');
      // Esperar a que el creador publique la sala (hasta ~20 s).
      for (let i = 0; i < 10; i++) {
        const row = await fetchRoom(code);
        if (row) {
          const joined = await joinRoom(code, nickname || 'Jugador');
          startWithRoom(joined, 'guest');
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      setError('La sala del rival no apareció. Probá de nuevo.');
      setPhase('menu');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('menu');
    }
  };

  const leaveQueue = async () => {
    cleanupQueue();
    if (queueRow) await queueLeave(queueRow.id);
    setQueueRow(null);
    setPhase('menu');
  };

  const saveConfig = () => {
    setSupabase(supabaseUrl.trim(), supabaseKey.trim());
    if (isSupabaseConfigured()) setPhase('menu');
  };

  const copyCode = () => {
    if (room) void navigator.clipboard?.writeText(room.code).catch(() => undefined);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) cleanupQueue(); onOpenChange(v); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" /> Modo online
          </DialogTitle>
          <DialogDescription>
            Jugá con amigos por código de sala o buscá un rival al azar.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md border border-red-800/70 bg-red-950/40 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        {phase === 'menu' && !configured && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Para jugar online necesitás un proyecto gratuito de Supabase (5 minutos):
              crealo en <b>supabase.com</b>, pegá el esquema SQL que viene en el README
              (tablas <code>damas_rooms</code> y <code>damas_queue</code>) y cargá acá la URL y la anon key.
            </p>
            <Button onClick={() => setPhase('config')} variant="outline">
              <KeyRound className="mr-1 h-4 w-4" /> Configurar Supabase
            </Button>
          </div>
        )}

        {phase === 'menu' && configured && (
          <div className="flex flex-col gap-3">
            <Button
              onClick={() => {
                setRoom(null);
                setPhase('create-wait');
                void doCreate();
              }}
              className="bg-emerald-600 text-white hover:bg-emerald-500"
            >
              <Users className="mr-1 h-4 w-4" /> Crear sala (compartí el código)
            </Button>
            <Button variant="outline" onClick={() => setPhase('join')}>
              Unirme con código
            </Button>
            <Button variant="outline" onClick={() => void enterQueue()}>
              <RefreshCw className="mr-1 h-4 w-4" /> Buscar rival al azar
            </Button>
            <div className="rounded-md border border-border p-3">
              <p className="mb-2 text-sm font-medium">Preferencias para buscar rival</p>
              <div className="mb-2 flex gap-2">
                {([8, 10] as BoardSize[]).map((s) => (
                  <Button key={s} size="sm" variant={size === s ? 'default' : 'outline'} onClick={() => setSize(s)}>
                    {s}x{s}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {CLOCK_OPTIONS.map((c) => (
                  <Button key={c} size="sm" variant={clock === c ? 'default' : 'outline'} onClick={() => setClock(c)}>
                    {CLOCK_LABEL[c]}
                  </Button>
                ))}
              </div>
            </div>
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setPhase('config')}>
              Configuración de Supabase
            </Button>
          </div>
        )}

        {phase === 'config' && (
          <div className="flex flex-col gap-3">
            <div>
              <Label htmlFor="sburl">URL del proyecto</Label>
              <Input
                id="sburl"
                value={supabaseUrl}
                onChange={(e) => useStore.getState().setSupabase(e.target.value, supabaseKey)}
                placeholder="https://xxxx.supabase.co"
              />
            </div>
            <div>
              <Label htmlFor="sbkey">Anon key (pública)</Label>
              <Input
                id="sbkey"
                type="password"
                value={supabaseKey}
                onChange={(e) => useStore.getState().setSupabase(supabaseUrl, e.target.value)}
                placeholder="eyJhbGciOi…"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              La anon key es pública y segura de exponer (las reglas de seguridad las pone el esquema SQL).
              Se guarda solo en este navegador.
            </p>
            <Button onClick={saveConfig}>Guardar</Button>
            <Button variant="ghost" onClick={() => setPhase('menu')}>Volver</Button>
          </div>
        )}

        {phase === 'create-wait' && room && (
          <div className="flex flex-col items-center gap-4 py-4">
            <p className="text-sm text-muted-foreground">Compartí este código con tu amigo:</p>
            <div className="flex items-center gap-3">
              <span className="rounded-md border border-border bg-secondary px-6 py-3 font-mono text-3xl font-bold tracking-widest">
                {room.code}
              </span>
              <Button size="icon" variant="outline" onClick={copyCode} aria-label="Copiar código">
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Esperando al rival…
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                cleanupQueue();
                setRoom(null);
                setPhase('menu');
              }}
            >
              Cancelar
            </Button>
          </div>
        )}

        {phase === 'join' && (
          <div className="flex flex-col gap-3">
            <div>
              <Label htmlFor="code">Código de la sala</Label>
              <Input
                id="code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="font-mono text-lg tracking-widest"
                maxLength={6}
              />
            </div>
            <Button onClick={() => void doJoin()} className="bg-emerald-600 text-white hover:bg-emerald-500">
              Entrar a la sala
            </Button>
            <Button variant="ghost" onClick={() => setPhase('menu')}>Volver</Button>
          </div>
        )}

        {phase === 'queue' && (
          <div className="flex flex-col items-center gap-4 py-4">
            <p className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Buscando rival para tablero {size}x{size}…
            </p>
            <p className="text-xs text-muted-foreground">
              Se empareja en cuanto alguien más entre en la cola (necesitás al menos 2 jugadores).
            </p>
            <Button variant="outline" size="sm" onClick={() => void leaveQueue()}>
              Cancelar
            </Button>
          </div>
        )}

        {phase === 'queue-found' && (
          <div className="flex flex-col items-center gap-4 py-4">
            <p className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> ¡Rival encontrado! Entrando a la sala…
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
