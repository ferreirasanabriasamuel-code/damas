'use client';

// Diálogos de reglas, estadísticas y ajustes.

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Trophy, Settings, Trash2, BookOpen, Lock } from 'lucide-react';
import { BOT_LEVELS } from '@/lib/engine/levels';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { useStore, type BoardTheme } from '@/lib/store';

export function RulesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" /> Cómo se juega (damas criollas)
          </DialogTitle>
          <DialogDescription>Base española con el soplo rioplatense.</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh] overflow-y-auto pr-3">
          <div className="flex flex-col gap-4 text-sm leading-relaxed">
            <section>
              <h3 className="mb-1 font-semibold">El tablero y las fichas</h3>
              <p className="text-muted-foreground">
                Se juega sobre las casillas oscuras. Podés elegir tablero de 8x8 (12 fichas por lado)
                o 10x10 (20 fichas por lado). Mueven siempre las blancas primero.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">El peón (ficha)</h3>
              <p className="text-muted-foreground">
                Avanza una casilla en diagonal hacia adelante y captura solo hacia adelante, saltando
                sobre la ficha rival vecina. Puede hacer capturas en cadena (dobles, triples…) girando
                en cada salto. Al llegar a la última fila corona y se convierte en dama; si corona
                comiendo, la jugada termina ahí.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">La dama (coronada)</h3>
              <p className="text-muted-foreground">
                Vuela por las diagonales cualquier cantidad de casillas, hacia adelante y hacia atrás.
                Come saltando una ficha rival (a distancia) y aterrizando en la casilla libre que
                prefieras detrás de ella; puede seguir comiendo con giros, sin revertir 180° en una
                misma cadena ni saltar dos veces la misma ficha.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">El soplo</h3>
              <p className="text-muted-foreground">
                La captura es obligatoria, pero la app no te impide mover sin comer: el castigo es el
                soplo. Si tu rival mueve sin capturar cuando tenía captura, te aparece el aviso
                <b> "¡Podés soplar!"</b> y podés retirarle la ficha que debía comer tocándola (resaltada
                en rojo). Soplar <b>no consume tu turno</b>: después de soplar movés normalmente.
                También podés dejar pasar y mover.
              </p>
              <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                <li>
                  <b>Caso 1:</b> dos fichas podían comer y ninguna lo hizo → elegís cuál de las dos soplar.
                </li>
                <li>
                  <b>Caso 2 (con ley de mayoría activada):</b> comió pero menos de lo que podía, o no
                  prefirió la dama a igual cantidad → también se puede soplar la ficha infractora.
                </li>
              </ul>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Cómo se gana (y cómo se empata)</h3>
              <p className="text-muted-foreground">
                Gana quien deja al rival sin fichas o sin jugadas posibles. El reloj también define:
                quien se queda sin tiempo pierde. Hay tablas solo en tres casos: cuando queda una
                ficha contra una ficha (peón contra peón), una dama contra una dama, o por acuerdo
                mutuo de los jugadores.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Consejos</h3>
              <p className="text-muted-foreground">
                La pista y el deshacer sirven para aprender, pero una partida usada no suma el logro
                de vencer el nivel. Las estadísticas se guardan en tu navegador.
              </p>
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

export function StatsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const stats = useStore((s) => s.stats);
  const achievements = useStore((s) => s.achievements);
  const resetStats = useStore((s) => s.resetStats);
  const unlocked = ACHIEVEMENTS.filter((a) => achievements[a.id]).length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-400" /> Logros y estadísticas
          </DialogTitle>
          <DialogDescription>
            {unlocked} de {ACHIEVEMENTS.length} logros · los trofeos de nivel se ganan sin pista ni deshacer.
          </DialogDescription>
        </DialogHeader>

        <div>
          <p className="mb-2 text-sm font-medium">Logros</p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {ACHIEVEMENTS.map((a) => {
              const at = achievements[a.id];
              const date = at ? new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
              return (
                <div
                  key={a.id}
                  className={`flex items-start gap-2 rounded-md border px-2.5 py-2 ${
                    at ? 'border-amber-700/50 bg-amber-950/20' : 'border-border bg-card opacity-60'
                  }`}
                  title={a.desc}
                >
                  {at ? (
                    <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  ) : (
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{a.title}</p>
                    <p className="text-[10px] leading-snug text-muted-foreground">{date ?? a.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Los logros se ganan contra el bot (sin pista ni deshacer) o en partidas online; en partidas locales de a dos no se otorgan.
          </p>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Tu historial contra bots</p>
          <div className="flex flex-col gap-1">
            {BOT_LEVELS.map((l) => {
              const st = stats[l.id];
              return (
                <div key={l.id} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {l.name}
                    {st?.beaten && <Trophy className="h-3.5 w-3.5 text-amber-400" />}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {st ? `${st.wins}G / ${st.losses}P / ${st.draws}E` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <Button variant="outline" onClick={resetStats} className="self-start">
          <Trash2 className="mr-1 h-4 w-4" /> Borrar logros y estadísticas
        </Button>
      </DialogContent>
    </Dialog>
  );
}

const THEME_LABEL: Record<BoardTheme, string> = {
  verde: 'Verde clásico',
  madera: 'Madera',
  neon: 'Neón',
  clasico: 'Gris clásico',
};

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const {
    nickname, setNickname, boardTheme, setBoardTheme, showCoords, setShowCoords,
    soundOn, setSoundOn, darkMode, setDarkMode,
  } = useStore();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" /> Ajustes
          </DialogTitle>
          <DialogDescription>Se guardan en tu navegador.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div>
            <Label htmlFor="nick">Tu apodo (para el modo online)</Label>
            <input
              id="nick"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ej: Juan"
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
          <div>
            <Label className="mb-2 block">Tema del tablero</Label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(THEME_LABEL) as BoardTheme[]).map((t) => (
                <Button key={t} size="sm" variant={boardTheme === t ? 'default' : 'outline'} onClick={() => setBoardTheme(t)}>
                  {THEME_LABEL[t]}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label>Coordenadas sutiles en el tablero</Label>
            <Switch checked={showCoords} onCheckedChange={setShowCoords} />
          </div>
          <div className="flex items-center justify-between">
            <Label>Sonidos</Label>
            <Switch checked={soundOn} onCheckedChange={setSoundOn} />
          </div>
          <div className="flex items-center justify-between">
            <Label>Modo oscuro</Label>
            <Switch checked={darkMode} onCheckedChange={setDarkMode} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
