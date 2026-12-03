// Worker del bot: ejecuta la búsqueda fuera del hilo de la UI.
import { pickBotMove, bestHint } from './bot';
import { BOT_LEVELS } from './levels';
import type { GameAction, GameState } from './types';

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

const post = (msg: BotResponse): void => {
  (self as unknown as Worker).postMessage(msg);
};

self.onmessage = (e: MessageEvent<BotRequest>) => {
  const { id, cmd, state, level } = e.data;
  try {
    const action = cmd === 'bot' && level !== undefined
      ? pickBotMove(state, BOT_LEVELS[level])
      : bestHint(state);
    post({ id, action });
  } catch (err) {
    post({ id, action: null, error: err instanceof Error ? err.message : String(err) });
  }
};
