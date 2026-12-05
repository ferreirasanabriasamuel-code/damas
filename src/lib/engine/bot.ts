// Bot: negamax con poda alpha-beta, profundidad iterativa y presupuesto de tiempo.
// El soplo está integrado en la búsqueda: cuando hay soplo pendiente, el rival puede
// soplar (quita la ficha y sigue en su turno) además de sus jugadas normales.

import { applyHuff, applyMove, generateMoves } from './rules';
import type { GameAction, GameState, HuffAction, MoveAction } from './types';

const INF = 1_000_000;
const PIECE_VAL = 100;
const KING_VAL = 265;

interface SearchCtx {
  deadline: number;
  nodes: number;
  aborted: boolean;
}

/** Evaluación estática desde la perspectiva del jugador en turno. */
export function evaluate(state: GameState): number {
  const size = state.size;
  let score = 0; // positivo = bueno para blancas
  for (let idx = 0; idx < state.board.length; idx++) {
    const cell = state.board[idx];
    if (!cell) continue;
    const row = Math.floor(idx / size);
    const col = idx % size;
    let v = cell.king ? KING_VAL : PIECE_VAL;
    if (!cell.king) {
      const progress = cell.player === 'white' ? size - 1 - row : row;
      v += progress * 5;
      // Defensa de la fila de origen
      if ((cell.player === 'white' && row === size - 1) || (cell.player === 'black' && row === 0)) {
        v += 10;
      }
    }
    // Ligera preferencia por el centro
    if (col >= 2 && col <= size - 3) v += 4;
    score += cell.player === 'white' ? v : -v;
  }
  return state.turn === 'white' ? score : -score;
}

function terminalScore(state: GameState, ply: number): number | null {
  if (!state.result) return null;
  if (state.result.winner === null) return 0;
  const sign = state.result.winner === state.turn ? 1 : -1;
  return sign * (INF - ply);
}

function orderMoves(moves: MoveAction[]): MoveAction[] {
  return [...moves].sort((a, b) => b.captures.length - a.captures.length);
}

function negamax(state: GameState, depth: number, ply: number, alpha: number, beta: number, ctx: SearchCtx): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
    ctx.aborted = true;
    return evaluate(state);
  }
  const term = terminalScore(state, ply);
  if (term !== null) return term;

  const moves = generateMoves(state);
  if (moves.length === 0 && !(state.soplo && state.soplo.player === state.turn)) {
    // Sin jugadas: pierde quien no puede mover (el rival gana).
    return -(INF - ply);
  }
  if (depth <= 0) return quiescence(state, ply, alpha, beta, ctx);

  // Soplo pendiente a favor del que mueve: puede soplar (mismo turno) además de mover.
  // Tras soplar el turno NO cambia: el score viene de la misma perspectiva (sin negar).
  if (state.soplo && state.soplo.player === state.turn) {
    for (const target of state.soplo.pieces) {
      const after = applyHuff(state, { type: 'huff', target });
      const score = negamax(after, depth - 1, ply + 1, alpha, beta, ctx);
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
      if (ctx.aborted) return alpha;
    }
  }

  let best = -INF;
  for (const move of orderMoves(moves)) {
    const after = applyMove(state, move);
    const score = -negamax(after, depth - 1, ply + 1, -beta, -alpha, ctx);
    if (score > best) best = score;
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
    if (ctx.aborted) return best;
  }
  return best;
}

/** Búsqueda de quietud: extiende solo capturas. */
function quiescence(state: GameState, ply: number, alpha: number, beta: number, ctx: SearchCtx): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
    ctx.aborted = true;
    return evaluate(state);
  }
  const term = terminalScore(state, ply);
  if (term !== null) return term;

  const standPat = evaluate(state);
  if (standPat >= beta) return standPat;
  if (standPat > alpha) alpha = standPat;
  if (ply > 24) return standPat;

  const captures = orderMoves(generateMoves(state).filter((m) => m.captures.length > 0));
  for (const move of captures) {
    const after = applyMove(state, move);
    const score = -quiescence(after, ply + 1, -beta, -alpha, ctx);
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
    if (ctx.aborted) return alpha;
  }
  return alpha;
}

interface RootEntry {
  action: GameAction;
  score: number;
}

/** Búsqueda de raíz con profundidad iterativa; devuelve TODAS las jugadas raíz puntuadas. */
export function searchRoot(state: GameState, maxDepth: number, timeMs: number): RootEntry[] {
  const ctx: SearchCtx = { deadline: Date.now() + Math.max(50, timeMs), nodes: 0, aborted: false };
  const rootActions: GameAction[] = [];
  // Soplo pendiente a favor del bot: el soplo también es una acción de raíz.
  if (state.soplo && state.soplo.player === state.turn) {
    for (const target of state.soplo.pieces) rootActions.push({ type: 'huff', target });
  }
  rootActions.push(...generateMoves(state));
  if (rootActions.length === 0) return [];

  let scored: RootEntry[] = rootActions.map((action) => ({ action, score: -INF }));

  for (let depth = 1; depth <= maxDepth && !ctx.aborted; depth++) {
    const current: RootEntry[] = [];
    let alpha = -INF;
    for (const entry of scored) {
      const after = entry.action.type === 'huff'
        ? applyHuff(state, entry.action as HuffAction)
        : applyMove(state, entry.action as MoveAction);
      // Tras el soplo el turno sigue en el mismo jugador: sin negación y ventana abierta arriba.
      const score = entry.action.type === 'huff'
        ? negamax(after, depth - 1, 1, alpha, INF, ctx)
        : -negamax(after, depth - 1, 1, -INF, -alpha, ctx);
      current.push({ action: entry.action, score });
      if (score > alpha) alpha = score;
      if (ctx.aborted) break;
    }
    if (!ctx.aborted) {
      scored = current;
    }
    // Ordenar para la siguiente iteración (mejora la poda).
    scored.sort((a, b) => b.score - a.score);
  }
  return scored;
}

/** Elige la jugada del bot según el nivel. */
export function pickBotMove(state: GameState, level: { depth: number; timeMs: number; blunder: number; topK: number }): GameAction | null {
  const scored = searchRoot(state, level.depth, level.timeMs);
  if (scored.length === 0) return null;

  const normalMoves = scored.filter((e) => e.action.type === 'move');
  const best = scored[0];

  // Error deliberado: jugada al azar entre las normales (el soplo casi siempre conviene, se excluye).
  if (level.blunder > 0 && normalMoves.length > 0 && Math.random() < level.blunder) {
    const pool = normalMoves;
    return pool[Math.floor(Math.random() * pool.length)].action;
  }
  // Variedad entre las mejores jugadas cercanas.
  if (level.topK > 1) {
    const window = scored.filter((e) => e.score >= best.score - 35).slice(0, level.topK);
    return window[Math.floor(Math.random() * window.length)].action;
  }
  return best.action;
}

/** Pista para el jugador humano: búsqueda profunda sin errores. */
export function bestHint(state: GameState): GameAction | null {
  const scored = searchRoot(state, 12, 1500);
  return scored.length > 0 ? scored[0].action : null;
}
