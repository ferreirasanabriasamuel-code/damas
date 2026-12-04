'use client';

// Pantalla de inicio con los tres modos de juego.

import { Bot, Users, Globe, BookOpen, Trophy, Settings } from 'lucide-react';

export function Home({
  onBot,
  onLocal,
  onOnline,
  onRules,
  onStats,
  onSettings,
}: {
  onBot: () => void;
  onLocal: () => void;
  onOnline: () => void;
  onRules: () => void;
  onStats: () => void;
  onSettings: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-8 px-4 py-8">
      <div className="text-center">
        <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl">
          Damas
        </h1>
        <p className="mt-2 text-muted-foreground">
          Damas criollas: base española con soplo, contra bots o con amigos.
        </p>
      </div>

      <div className="grid w-full gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={onBot}
          className="group flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-6 text-center transition-all hover:-translate-y-0.5 hover:border-emerald-600/60 hover:shadow-lg"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-950/60 text-emerald-400">
            <Bot className="h-7 w-7" />
          </span>
          <span className="text-lg font-semibold">Contra la máquina</span>
          <span className="text-sm text-muted-foreground">
            11 niveles, de principiante a gran maestro.
          </span>
        </button>

        <button
          type="button"
          onClick={onLocal}
          className="group flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-6 text-center transition-all hover:-translate-y-0.5 hover:border-emerald-600/60 hover:shadow-lg"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-950/60 text-emerald-400">
            <Users className="h-7 w-7" />
          </span>
          <span className="text-lg font-semibold">Dos jugadores</span>
          <span className="text-sm text-muted-foreground">
            En persona: nombres, color y a jugar.
          </span>
        </button>

        <button
          type="button"
          onClick={onOnline}
          className="group flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-6 text-center transition-all hover:-translate-y-0.5 hover:border-emerald-600/60 hover:shadow-lg"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-950/60 text-emerald-400">
            <Globe className="h-7 w-7" />
          </span>
          <span className="text-lg font-semibold">Online</span>
          <span className="text-sm text-muted-foreground">
            Salas con código o rival al azar.
          </span>
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onRules}
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
        >
          <BookOpen className="h-4 w-4" /> Reglas y soplo
        </button>
        <button
          type="button"
          onClick={onStats}
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
        >
          <Trophy className="h-4 w-4" /> Estadísticas
        </button>
        <button
          type="button"
          onClick={onSettings}
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
        >
          <Settings className="h-4 w-4" /> Ajustes
        </button>
      </div>
    </div>
  );
}
