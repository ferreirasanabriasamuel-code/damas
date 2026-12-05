// Estado global persistente: preferencias, estadísticas contra bots y configuración online.
'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BoardSize } from './engine/types';

export type BoardTheme = 'verde' | 'madera' | 'neon' | 'clasico';

export interface LevelStats {
  wins: number;
  losses: number;
  draws: number;
  beaten: boolean; // victoria sin pista ni deshacer
}

interface PersistedState {
  nickname: string;
  boardTheme: BoardTheme;
  showCoords: boolean;
  soundOn: boolean;
  darkMode: boolean;
  stats: Record<number, LevelStats>;
  /** logros otorgados: id → fecha ISO en que se desbloqueó */
  achievements: Record<string, string>;
  supabaseUrl: string;
  supabaseKey: string;
  setNickname: (n: string) => void;
  setBoardTheme: (t: BoardTheme) => void;
  setShowCoords: (v: boolean) => void;
  setSoundOn: (v: boolean) => void;
  setDarkMode: (v: boolean) => void;
  setSupabase: (url: string, key: string) => void;
  recordBotResult: (level: number, result: 'win' | 'loss' | 'draw', clean: boolean) => void;
  /** Otorga un logro si es nuevo; devuelve true si acaba de desbloquearse */
  grantAchievement: (id: string) => boolean;
  resetStats: () => void;
}

const emptyStats: Record<number, LevelStats> = {};

export const useStore = create<PersistedState>()(
  persist(
    (set, get) => ({
      nickname: '',
      boardTheme: 'verde',
      showCoords: true,
      soundOn: true,
      darkMode: true,
      stats: emptyStats,
      achievements: {},
      supabaseUrl: '',
      supabaseKey: '',
      setNickname: (n) => set({ nickname: n }),
      setBoardTheme: (t) => set({ boardTheme: t }),
      setShowCoords: (v) => set({ showCoords: v }),
      setSoundOn: (v) => set({ soundOn: v }),
      setDarkMode: (v) => set({ darkMode: v }),
      setSupabase: (url, key) => set({ supabaseUrl: url, supabaseKey: key }),
      recordBotResult: (level, result, clean) =>
        set((s) => {
          const prev = s.stats[level] ?? { wins: 0, losses: 0, draws: 0, beaten: false };
          const next: LevelStats = {
            wins: prev.wins + (result === 'win' ? 1 : 0),
            losses: prev.losses + (result === 'loss' ? 1 : 0),
            draws: prev.draws + (result === 'draw' ? 1 : 0),
            beaten: prev.beaten || (result === 'win' && clean),
          };
          return { stats: { ...s.stats, [level]: next } };
        }),
      grantAchievement: (id) => {
        if (get().achievements[id]) return false;
        set((s) => ({ achievements: { ...s.achievements, [id]: new Date().toISOString() } }));
        return true;
      },
      resetStats: () => set({ stats: emptyStats, achievements: {} }),
    }),
    { name: 'damas-preferencias' },
  ),
);

export function isSupabaseConfigured(): boolean {
  const url = useStore.getState().supabaseUrl;
  const key = useStore.getState().supabaseKey;
  return /^https:\/\/.+\.supabase\.co/.test(url.trim()) && key.trim().length > 20;
}

export type ClockFormat = 'none' | '3+2' | '5+3' | '10+0';

export const CLOCK_MS: Record<ClockFormat, number> = {
  none: 0,
  '3+2': 180_000,
  '5+3': 300_000,
  '10+0': 600_000,
};

export const CLOCK_INCREMENT: Record<ClockFormat, number> = {
  none: 0,
  '3+2': 2_000,
  '5+3': 3_000,
  '10+0': 0,
};

export interface GameSetup {
  mode: 'bot' | 'local' | 'online';
  size: BoardSize;
  clock: ClockFormat;
  leyMayoria: boolean;
  /** Contra la máquina */
  level?: number;
  myColor?: 'white' | 'black';
  /** Rol en partida online: quién creó la sala */
  onlineRole?: 'host' | 'guest';
  /** Nombres para mostrar */
  names: { white: string; black: string };
}
