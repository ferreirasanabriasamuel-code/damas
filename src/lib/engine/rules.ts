// Motor de reglas: damas criollas (base española + soplo).
// Peón: avanza 1 casilla en diagonal hacia adelante; captura solo hacia adelante (salto de 1 casilla).
// Dama (voladora): se desplaza por las diagonales cualquier cantidad de casillas; captura volando
//   sobre una pieza rival y aterrizando en cualquier casilla libre posterior; puede seguir capturando
//   con giros, sin revertir 180° en un mismo salto y sin saltar dos veces la misma pieza.
// Las piezas capturadas permanecen en el tablero hasta el fin de la jugada (no se pueden saltar
//   de nuevo ni usar como aterrizaje).
// Coronación: el peón que llega a la última fila corona y finaliza la jugada.
// Captura obligatoria SOLO vía soplo: las jugadas sin captura son legales, pero el rival puede
//   soplar la ficha infractora (no consume su turno). Con ley de mayoría, también se soplable
//   quien comiendo no come el máximo, o no prefiriendo damas a igual cantidad.
// Tablas: ficha contra ficha (todos peones), dama contra dama, o acuerdo mutuo.

import type {
  Board,
  BoardSize,
  Cell,
  GameAction,
  GameState,
  HuffAction,
  MoveAction,
  Piece,
  Player,
  Rules,
  SoploRights,
} from './types';

export const other = (p: Player): Player => (p === 'white' ? 'black' : 'white');

const DIRS: Array<[number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export const isPlayable = (size: BoardSize, idx: number): boolean => {
  const row = Math.floor(idx / size);
  const col = idx % size;
  return (row + col) % 2 === 1;
};

const inBounds = (size: BoardSize, r: number, c: number): boolean =>
  r >= 0 && r < size && c >= 0 && c < size;

export const lastRow = (size: BoardSize, player: Player): number =>
  player === 'white' ? 0 : size - 1;

/** Fila de origen de los peones (para bonos de defensa en el bot). */
export const firstRow = (size: BoardSize, player: Player): number =>
  player === 'white' ? size - 1 : 0;

/** Crea el estado inicial: 8x8 → 12 fichas por lado (3 filas); 10x10 → 20 por lado (4 filas). */
export function initialState(size: BoardSize, rules: Rules = { leyMayoria: false }): GameState {
  const board: Board = new Array(size * size).fill(null);
  const rows = size === 8 ? 3 : 4;
  for (let idx = 0; idx < size * size; idx++) {
    if (!isPlayable(size, idx)) continue;
    const row = Math.floor(idx / size);
    if (row < rows) {
      board[idx] = { player: 'black', king: false };
    } else if (row >= size - rows) {
      board[idx] = { player: 'white', king: false };
    }
  }
  return { size, board, turn: 'white', soplo: null, result: null, rules: { ...rules } };
}

const cloneState = (state: GameState): GameState => ({
  size: state.size,
  board: state.board.map((cell) => (cell ? { ...cell } : null)),
  turn: state.turn,
  soplo: state.soplo ? { ...state.soplo, pieces: [...state.soplo.pieces] } : null,
  result: state.result ? { ...state.result } : null,
  rules: { ...state.rules },
});

/** Jugadas simples (sin captura) para la pieza en `idx`. */
function quietMoves(state: GameState, idx: number): MoveAction[] {
  const { size, board } = state;
  const piece = board[idx];
  if (!piece) return [];
  const r0 = Math.floor(idx / size);
  const c0 = idx % size;
  const moves: MoveAction[] = [];
  if (!piece.king) {
    const dr = piece.player === 'white' ? -1 : 1;
    for (const dc of [-1, 1]) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (!inBounds(size, r, c)) continue;
      const to = r * size + c;
      if (board[to]) continue;
      moves.push({
        type: 'move',
        from: idx,
        path: [to],
        captures: [],
        promotes: r === lastRow(size, piece.player),
      });
    }
  } else {
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr;
      let c = c0 + dc;
      while (inBounds(size, r, c) && !board[r * size + c]) {
        moves.push({ type: 'move', from: idx, path: [r * size + c], captures: [], promotes: false });
        r += dr;
        c += dc;
      }
    }
  }
  return moves;
}

/** Todas las cadenas de captura completas (maximales por recorrido) para la pieza en `idx`. */
function captureChains(state: GameState, idx: number): MoveAction[] {
  const { size, board } = state;
  const piece = board[idx];
  if (!piece) return [];
  const results: MoveAction[] = [];

  // Tablero de trabajo: la ficha que mueve sale de su origen (queda libre).
  const work: Cell[] = board.map((cell) => (cell ? { ...cell } : null));
  work[idx] = null;
  const capturedSet = new Set<number>();

  // Direcciones de captura: el peón solo adelante; la dama las cuatro.
  const dirs: Array<[number, number]> = piece.king
    ? DIRS
    : piece.player === 'white'
      ? [
          [-1, -1],
          [-1, 1],
        ]
      : [
          [1, -1],
          [1, 1],
        ];

  const dfs = (
    pos: number,
    lastDir: [number, number] | null,
    path: number[],
    captures: number[],
  ): void => {
    const pr = Math.floor(pos / size);
    const pc = pos % size;
    let found = false;

    if (!piece.king) {
      // Peón: salto corto, solo sobre la pieza ADYACENTE, aterrizando exactamente una casilla
      // más allá, y solo hacia adelante.
      for (const dir of dirs) {
        const vr = pr + dir[0];
        const vc = pc + dir[1];
        if (!inBounds(size, vr, vc)) continue;
        const victimIdx = vr * size + vc;
        const victim = work[victimIdx];
        if (!victim || victim.player === piece.player || capturedSet.has(victimIdx)) continue;
        const lr = vr + dir[0];
        const lc = vc + dir[1];
        if (!inBounds(size, lr, lc)) continue;
        const landing = lr * size + lc;
        if (work[landing] !== null) continue;
        capturedSet.add(victimIdx);
        path.push(landing);
        captures.push(victimIdx);
        if (Math.floor(landing / size) === lastRow(size, piece.player)) {
          // Corona al pisar la última fila: la jugada termina ahí.
          results.push({
            type: 'move',
            from: idx,
            path: [...path],
            captures: [...captures],
            promotes: true,
          });
        } else {
          dfs(landing, dir, path, captures);
        }
        found = true;
        path.pop();
        captures.pop();
        capturedSet.delete(victimIdx);
      }
    } else {
      // Dama voladora: recorre casillas libres hasta encontrar una víctima.
      for (const dir of dirs) {
        // Prohibido revertir 180° dentro de una misma cadena (regla española de la dama voladora).
        if (lastDir && dir[0] === -lastDir[0] && dir[1] === -lastDir[1]) continue;
        let r = pr + dir[0];
        let c = pc + dir[1];
        while (inBounds(size, r, c) && work[r * size + c] === null) {
          r += dir[0];
          c += dir[1];
        }
        if (!inBounds(size, r, c)) continue;
        const victimIdx = r * size + c;
        const victim = work[victimIdx];
        if (!victim || victim.player === piece.player || capturedSet.has(victimIdx)) continue;
        // Aterrizaje en cualquier casilla libre posterior, hasta el próximo obstáculo.
        let lr = r + dir[0];
        let lc = c + dir[1];
        let any = false;
        while (inBounds(size, lr, lc) && work[lr * size + lc] === null) {
          const landing = lr * size + lc;
          capturedSet.add(victimIdx);
          path.push(landing);
          captures.push(victimIdx);
          dfs(landing, dir, path, captures);
          any = true;
          path.pop();
          captures.pop();
          capturedSet.delete(victimIdx);
          lr += dir[0];
          lc += dir[1];
        }
        if (any) found = true;
      }
    }
    if (!found && captures.length > 0) {
      results.push({
        type: 'move',
        from: idx,
        path: [...path],
        captures: [...captures],
        promotes: false,
      });
    }
  };

  dfs(idx, null, [], []);
  return results;
}

/** ¿La pieza en `idx` tiene al menos una captura disponible? (para soplabildad) */
export function hasCapture(state: GameState, idx: number): boolean {
  return captureChains(state, idx).length > 0;
}

/** Todas las jugadas mecánicamente legales del jugador en turno (sin considerar soplo). */
export function generateMoves(state: GameState): MoveAction[] {
  if (state.result) return [];
  const moves: MoveAction[] = [];
  for (let idx = 0; idx < state.board.length; idx++) {
    const cell = state.board[idx];
    if (!cell || cell.player !== state.turn) continue;
    moves.push(...quietMoves(state, idx), ...captureChains(state, idx));
  }
  return moves;
}

/** Cantidad máxima de capturas y mejor calidad (damas comidas) disponibles para `player`. */
function bestCaptureStats(state: GameState, player: Player): { count: number; kings: number } {
  let count = 0;
  let kings = 0;
  for (let idx = 0; idx < state.board.length; idx++) {
    const cell = state.board[idx];
    if (!cell || cell.player !== player) continue;
    for (const chain of captureChains(state, idx)) {
      if (chain.captures.length > count) {
        count = chain.captures.length;
        kings = chain.captures.filter((ci) => state.board[ci]?.king).length;
      } else if (chain.captures.length === count) {
        const k = chain.captures.filter((ci) => state.board[ci]?.king).length;
        if (k > kings) kings = k;
      }
    }
  }
  return { count, kings };
}

/**
 * Determina qué fichas del jugador `mover` quedan soplables tras ejecutar `action`
 * (calculado contra la posición PREVIA a la jugada). Devuelve null si no hay soplo.
 */
function computeSoplo(state: GameState, mover: Player, action: MoveAction): number[] | null {
  if (action.type !== 'move') return null;
  const rules = state.rules;
  const destino = action.path[action.path.length - 1];
  const hadCaptures = bestCaptureStats(state, mover).count > 0;
  if (action.captures.length === 0) {
    if (!hadCaptures) return null;
    // Caso 1: se pudo comer y no se comió → todas las fichas del infractor con captura disponible.
    // La ficha que movió quedó en `destino`; las demás no cambiaron de casilla.
    const pieces: number[] = [];
    for (let idx = 0; idx < state.board.length; idx++) {
      const cell = state.board[idx];
      if (cell && cell.player === mover && hasCapture(state, idx)) {
        pieces.push(idx === action.from ? destino : idx);
      }
    }
    return pieces.length > 0 ? pieces : null;
  }
  // Comió: con ley de mayoría, soplabla si no comió el máximo o no prefirió damas a igual cantidad.
  if (!rules.leyMayoria) return null;
  const best = bestCaptureStats(state, mover);
  const eatenKings = action.captures.filter((ci) => state.board[ci]?.king).length;
  if (action.captures.length < best.count || (best.count > 0 && eatenKings < best.kings)) {
    return [destino];
  }
  return null;
}

/** Comprueba fin de partida: sin fichas, fuerzas iguales (tablas). El bloqueo se evalúa aparte. */
function checkEnd(state: GameState, justMoved: Player): void {
  let white = 0;
  let black = 0;
  let whiteHasKing = false;
  let blackHasKing = false;
  let whiteHasPeon = false;
  let blackHasPeon = false;
  for (const cell of state.board) {
    if (!cell) continue;
    if (cell.player === 'white') {
      white++;
      if (cell.king) whiteHasKing = true;
      else whiteHasPeon = true;
    } else {
      black++;
      if (cell.king) blackHasKing = true;
      else blackHasPeon = true;
    }
  }
  if (white === 0) {
    state.result = { winner: 'black', reason: 'no-pieces' };
    return;
  }
  if (black === 0) {
    state.result = { winner: 'white', reason: 'no-pieces' };
    return;
  }
  // Tablas por fuerzas iguales (final): una ficha contra una ficha (peón contra peón)
  // o una dama contra una dama. Con fuerzas mayores o mixtas la partida continúa.
  if (white === 1 && black === 1 && whiteHasPeon && blackHasPeon) {
    state.result = { winner: null, reason: 'equal-forces' };
    return;
  }
  if (white === 1 && black === 1 && whiteHasKing && blackHasKing) {
    state.result = { winner: null, reason: 'equal-forces' };
    return;
  }
  void justMoved;
}

/**
 * Aplica una jugada normal. Si había soplo pendiente a favor del que mueve, queda anulado
 * ("soplar no es jugar": mover implica dejar pasar). Devuelve el nuevo estado.
 */
export function applyMove(state: GameState, action: MoveAction): GameState {
  const next = cloneState(state);
  const mover = state.turn;
  const piece = next.board[action.from];
  if (!piece) return next;
  // Información previa para el soplo.
  const soplabile = computeSoplo(state, mover, action);
  // Ejecutar: mover la pieza, retirar capturadas, coronar.
  next.board[action.from] = null;
  for (const ci of action.captures) next.board[ci] = null;
  const landIdx = action.path[action.path.length - 1];
  const promoted = action.promotes || (!piece.king && Math.floor(landIdx / next.size) === lastRow(next.size, piece.player));
  next.board[landIdx] = { player: piece.player, king: piece.king || promoted };
  next.soplo = null;
  next.turn = other(mover);
  // Soplo pendiente a favor del rival.
  if (soplabile) next.soplo = { player: other(mover), pieces: soplabile };
  checkEnd(next, mover);
  if (!next.result) {
    // Quien debe mover sin jugadas disponibles pierde (a menos que tenga soplo pendiente, que puede resolver).
    const moves = generateMoves(next);
    if (moves.length === 0 && !(next.soplo && next.soplo.player === next.turn)) {
      next.result = { winner: mover, reason: 'blocked' };
    }
  }
  return next;
}

/** Aplica el soplo: retira la ficha infractora; el que sopla conserva el turno para mover. */
export function applyHuff(state: GameState, action: HuffAction): GameState {
  const next = cloneState(state);
  if (!state.soplo || state.soplo.player !== state.turn || !state.soplo.pieces.includes(action.target)) {
    return next;
  }
  next.board[action.target] = null;
  next.soplo = null;
  const soplador = state.turn;
  const victim = other(soplador);
  // El soplo puede dejar al rival sin fichas (victoria) o igualar fuerzas (tablas).
  checkEnd(next, soplador);
  if (!next.result) {
    const moves = generateMoves(next);
    if (moves.length === 0) {
      // El que sopló sigue en su turno; si no tiene jugadas, pierde él.
      next.result = { winner: victim, reason: 'blocked' };
    }
  }
  return next;
}

/** Acciones disponibles para el jugador en turno, incluido el soplo si corresponde. */
export function getActions(state: GameState): GameAction[] {
  if (state.result) return [];
  const actions: GameAction[] = [];
  if (state.soplo && state.soplo.player === state.turn) {
    for (const target of state.soplo.pieces) actions.push({ type: 'huff', target });
  }
  actions.push(...generateMoves(state));
  return actions;
}

export function resign(state: GameState, player: Player): GameState {
  const next = cloneState(state);
  next.result = { winner: other(player), reason: 'resign' };
  return next;
}

export function agreeDraw(state: GameState): GameState {
  const next = cloneState(state);
  next.result = { winner: null, reason: 'agree' };
  return next;
}

/** Rendición por tiempo agotado. */
export function timeoutLoss(state: GameState, player: Player): GameState {
  const next = cloneState(state);
  next.result = { winner: other(player), reason: 'time' };
  return next;
}
