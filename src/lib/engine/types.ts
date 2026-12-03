// Tipos del motor de damas criollas.
// Convención del tablero: índice = fila * size + columna, fila 0 arriba.
// Casillas jugables (oscuras): (fila + col) % 2 === 1.
// Blancas abajo (avanzan hacia fila 0), negras arriba (avanzan hacia fila size-1).

export type Player = 'white' | 'black';
export type BoardSize = 8 | 10;

export interface Piece {
  player: Player;
  king: boolean;
}

export type Cell = Piece | null;
export type Board = Cell[];

export type GameActionType = 'move' | 'huff';

/** Jugada normal: incluye jugadas simples y cadenas de captura completas. */
export interface MoveAction {
  type: 'move';
  from: number;
  /** casillas de aterrizaje en orden (sin incluir el origen); para jugada simple tiene un único elemento */
  path: number[];
  /** piezas capturadas en orden, alineadas con `path` (captura i ocurre saltando de path[i-1] a path[i]) */
  captures: number[];
  /** true si al finalizar la jugada la pieza corona */
  promotes: boolean;
}

/** Soplo: retira del tablero la ficha que debió capturar. No consume el turno. */
export interface HuffAction {
  type: 'huff';
  target: number;
}

export type GameAction = MoveAction | HuffAction;

/** Derecho de soplo: `player` es quién PUEDE soplar (el rival del que violó la obligación). */
export interface SoploRights {
  player: Player;
  pieces: number[];
}

export type ResultReason =
  | 'no-pieces'     // rival se quedó sin fichas
  | 'blocked'       // rival sin jugadas legales
  | 'resign'        // abandono
  | 'time'          // se acabó el reloj
  | 'agree'         // tablas por acuerdo mutuo
  | 'equal-forces'; // ficha contra ficha o dama contra dama

export interface GameResult {
  winner: Player | null; // null = tablas
  reason: ResultReason;
}

export interface GameState {
  size: BoardSize;
  board: Board;
  turn: Player;
  /** soplo pendiente; si existe, soplo.player puede soplar una de `pieces` antes de su jugada */
  soplo: SoploRights | null;
  result: GameResult | null;
  /** reglas de la partida (viajan con el estado para bots y modo online) */
  rules: Rules;
}

/** Configuración de reglas de la partida. */
export interface Rules {
  /** Ley de mayoría: obligación de comer el máximo y preferir damas (su violación habilita el soplo) */
  leyMayoria: boolean;
}

export type ClockFormat = 'none' | '3+2' | '5+3' | '10+0';
