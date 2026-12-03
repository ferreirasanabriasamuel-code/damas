// Cliente del bot: Web Worker con fallback al hilo principal si el worker no está disponible.
import { pickBotMove, bestHint } from './engine/bot';
import { BOT_LEVELS } from './engine/levels';
import type { GameAction, GameState } from './engine/types';

interface BotRequest {
  id: number;
  cmd: 'bot' | 'hint';
  state: GameState;
  level?: number;
}

interface BotResponse {
  id: number;
  action: GameAction | null;
  error?: string;
}

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const pending = new Map<number, { resolve: (a: GameAction | null) => void }>();

function ensureWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  if (typeof Worker === 'undefined') {
    workerBroken = true;
    return null;
  }
  try {
    const w = new Worker(new URL('./engine/bot.worker.ts', import.meta.url));
    w.onmessage = (e: MessageEvent<BotResponse>) => {
      const entry = pending.get(e.data.id);
      if (entry) {
        pending.delete(e.data.id);
        entry.resolve(e.data.action);
      }
    };
    w.onerror = () => {
      // Worker roto: resolver pendientes con null y usar el hilo principal en adelante.
      workerBroken = true;
      worker = null;
      for (const [, entry] of pending) entry.resolve(null);
      pending.clear();
    };
    worker = w;
    return w;
  } catch {
    workerBroken = true;
    return null;
  }
}

/** Pide una jugada al bot (por nivel). Devuelve null si no hay jugada o hubo error. */
export async function requestBotMove(state: GameState, levelId: number): Promise<GameAction | null> {
  const w = ensureWorker();
  if (!w) {
    await new Promise((r) => setTimeout(r, 30));
    try {
      return pickBotMove(state, BOT_LEVELS[levelId]);
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, { resolve });
    w.postMessage({ id, cmd: 'bot', state, level: levelId } satisfies BotRequest);
  });
}

/** Pide una pista (búsqueda profunda sin errores). */
export async function requestHint(state: GameState): Promise<GameAction | null> {
  const w = ensureWorker();
  if (!w) {
    await new Promise((r) => setTimeout(r, 30));
    try {
      return bestHint(state);
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, { resolve });
    w.postMessage({ id, cmd: 'hint', state } satisfies BotRequest);
  });
}

/** Descarta respuestas pendientes (por ejemplo, al deshacer o salir de la partida). */
export function cancelBotRequests(): void {
  pending.clear();
}
