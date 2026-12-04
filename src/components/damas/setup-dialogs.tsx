'use client';

// Configuración de partida contra el bot y modo local.

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Trophy, Bot, Users } from 'lucide-react';
import { BOT_LEVELS } from '@/lib/engine/levels';
import { useStore, type GameSetup, type ClockFormat } from '@/lib/store';
import type { BoardSize } from '@/lib/engine/types';

const CLOCK_OPTIONS: ClockFormat[] = ['none', '3+2', '5+3', '10+0'];
const CLOCK_LABEL: Record<ClockFormat, string> = {
  none: 'Sin reloj',
  '3+2': '3 min + 2 s',
  '5+3': '5 min + 3 s',
  '10+0': '10 min',
};

function SizePicker({ value, onChange }: { value: BoardSize; onChange: (s: BoardSize) => void }) {
  return (
    <div className="flex gap-2">
      {([8, 10] as BoardSize[]).map((s) => (
        <Button
          key={s}
          type="button"
          size="sm"
          variant={value === s ? 'default' : 'outline'}
          onClick={() => onChange(s)}
        >
          Tablero {s}x{s}
        </Button>
      ))}
    </div>
  );
}

function ClockPicker({ value, onChange }: { value: ClockFormat; onChange: (c: ClockFormat) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CLOCK_OPTIONS.map((c) => (
        <Button
          key={c}
          type="button"
          size="sm"
          variant={value === c ? 'default' : 'outline'}
          onClick={() => onChange(c)}
        >
          {CLOCK_LABEL[c]}
        </Button>
      ))}
    </div>
  );
}

export function BotSetupDialog({
  open,
  onOpenChange,
  onStart,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onStart: (setup: GameSetup) => void;
}) {
  const nickname = useStore((s) => s.nickname);
  const stats = useStore((s) => s.stats);
  const [level, setLevel] = useState(3);
  const [color, setColor] = useState<'white' | 'black' | 'random'>('white');
  const [size, setSize] = useState<BoardSize>(8);
  const [clock, setClock] = useState<ClockFormat>('none');
  const [ley, setLey] = useState(false);

  const start = () => {
    const myColor = color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : color;
    onStart({
      mode: 'bot',
      size,
      clock,
      leyMayoria: ley,
      level,
      myColor,
      names: { white: nickname || 'Vos', black: '' },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" /> Contra la máquina
          </DialogTitle>
          <DialogDescription>Elegí nivel, color y reglas de la partida.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div>
            <Label className="mb-2 block">Nivel del bot</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BOT_LEVELS.map((l) => {
                const st = stats[l.id];
                const beaten = st?.beaten;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLevel(l.id)}
                    className={`relative flex flex-col items-start rounded-md border px-2 py-2 text-left text-xs transition-colors ${
                      level === l.id
                        ? 'border-emerald-600 bg-emerald-950/40 text-foreground'
                        : 'border-border bg-card hover:bg-accent'
                    }`}
                  >
                    {beaten && <Trophy className="absolute right-1 top-1 h-3 w-3 text-amber-400" />}
                    <span className="font-medium">{l.name}</span>
                    {st && (
                      <span className="text-[10px] text-muted-foreground">
                        {st.wins}G / {st.losses}P / {st.draws}E
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="mb-2 block">Tu color</Label>
            <div className="flex gap-2">
              {(
                [
                  { id: 'white', label: 'Blancas' },
                  { id: 'black', label: 'Negras' },
                  { id: 'random', label: 'Al azar' },
                ] as const
              ).map((c) => (
                <Button
                  key={c.id}
                  size="sm"
                  variant={color === c.id ? 'default' : 'outline'}
                  onClick={() => setColor(c.id)}
                >
                  {c.label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Label className="mb-2 block">Tablero</Label>
            <SizePicker value={size} onChange={setSize} />
          </div>

          <div>
            <Label className="mb-2 block">Reloj</Label>
            <ClockPicker value={clock} onChange={setClock} />
          </div>

          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <Label>Ley de mayoría</Label>
              <p className="text-xs text-muted-foreground">
                Obliga a comer el máximo y preferir damas; si no cumplís, te pueden soplar.
              </p>
            </div>
            <Switch checked={ley} onCheckedChange={setLey} />
          </div>

          <Button onClick={start} className="bg-emerald-600 text-white hover:bg-emerald-500">
            Jugar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function LocalSetupDialog({
  open,
  onOpenChange,
  onStart,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onStart: (setup: GameSetup) => void;
}) {
  const [white, setWhite] = useState('');
  const [black, setBlack] = useState('');
  const [size, setSize] = useState<BoardSize>(8);
  const [clock, setClock] = useState<ClockFormat>('none');
  const [ley, setLey] = useState(false);

  const start = () => {
    onStart({
      mode: 'local',
      size,
      clock,
      leyMayoria: ley,
      names: {
        white: white.trim() || 'Blancas',
        black: black.trim() || 'Negras',
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" /> Dos jugadores en persona
          </DialogTitle>
          <DialogDescription>Pongan sus nombres y configuren la partida.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="lw">Jugador blancas</Label>
              <Input id="lw" value={white} onChange={(e) => setWhite(e.target.value)} placeholder="Nombre" />
            </div>
            <div>
              <Label htmlFor="lb">Jugador negras</Label>
              <Input id="lb" value={black} onChange={(e) => setBlack(e.target.value)} placeholder="Nombre" />
            </div>
          </div>
          <div>
            <Label className="mb-2 block">Tablero</Label>
            <SizePicker value={size} onChange={setSize} />
          </div>
          <div>
            <Label className="mb-2 block">Reloj</Label>
            <ClockPicker value={clock} onChange={setClock} />
          </div>
          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <Label>Ley de mayoría</Label>
              <p className="text-xs text-muted-foreground">
                Obliga a comer el máximo y preferir damas; si no cumplís, te pueden soplar.
              </p>
            </div>
            <Switch checked={ley} onCheckedChange={setLey} />
          </div>
          <Button onClick={start} className="bg-emerald-600 text-white hover:bg-emerald-500">
            Empezar partida
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
