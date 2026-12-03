'use client';

// App principal: pantalla de inicio + partida, diálogos y encabezado.

import { useEffect, useState } from 'react';
import { Crown, BookOpen, Trophy, Settings } from 'lucide-react';
import { Home } from '@/components/damas/home';
import { GameScreen } from '@/components/damas/game-screen';
import { BotSetupDialog, LocalSetupDialog } from '@/components/damas/setup-dialogs';
import { OnlineDialog } from '@/components/damas/online-dialog';
import { RulesDialog, StatsDialog, SettingsDialog } from '@/components/damas/info-dialogs';
import { useStore, type GameSetup } from '@/lib/store';
import type { RoomRow } from '@/lib/online';

type View = 'home' | 'game';

export default function App() {
  const [view, setView] = useState<View>('home');
  const [setup, setSetup] = useState<GameSetup | null>(null);
  const [room, setRoom] = useState<RoomRow | null>(null);
  const [botOpen, setBotOpen] = useState(false);
  const [localOpen, setLocalOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const darkMode = useStore((s) => s.darkMode);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const startGame = (s: GameSetup, r: RoomRow | null = null) => {
    setSetup(s);
    setRoom(r);
    setView('game');
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => setView('home')}
            className="flex items-center gap-2 font-bold tracking-tight"
          >
            <Crown className="h-6 w-6 text-emerald-500" />
            <span className="text-xl">Damas</span>
          </button>
          <nav className="flex items-center gap-1" aria-label="Acciones">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
            >
              <BookOpen className="h-4 w-4" /><span className="hidden sm:inline">Reglas</span>
            </button>
            <button
              type="button"
              onClick={() => setStatsOpen(true)}
              className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
            >
              <Trophy className="h-4 w-4" /><span className="hidden sm:inline">Stats</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
            >
              <Settings className="h-4 w-4" /><span className="hidden sm:inline">Ajustes</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {view === 'home' && (
          <Home
            onBot={() => setBotOpen(true)}
            onLocal={() => setLocalOpen(true)}
            onOnline={() => setOnlineOpen(true)}
            onRules={() => setRulesOpen(true)}
            onStats={() => setStatsOpen(true)}
            onSettings={() => setSettingsOpen(true)}
          />
        )}
        {view === 'game' && setup && (
          <GameScreen
            setup={setup}
            room={room}
            onExit={() => {
              setView('home');
              setSetup(null);
              setRoom(null);
            }}
          />
        )}
      </main>

      <footer className="mt-auto border-t border-border py-4 text-center text-xs text-muted-foreground">
        Damas criollas · jugá, soplá y coroná
      </footer>

      <BotSetupDialog open={botOpen} onOpenChange={setBotOpen} onStart={(s) => { setBotOpen(false); startGame(s); }} />
      <LocalSetupDialog open={localOpen} onOpenChange={setLocalOpen} onStart={(s) => { setLocalOpen(false); startGame(s); }} />
      <OnlineDialog open={onlineOpen} onOpenChange={setOnlineOpen} onStart={(s, r) => { setOnlineOpen(false); startGame(s, r); }} />
      <RulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />
      <StatsDialog open={statsOpen} onOpenChange={setStatsOpen} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
