// Notación y coordenadas. Columnas a.. (izquierda), filas 1.. (abajo hacia arriba).

import type { BoardSize } from './types';

const LETTERS = 'abcdefghijkl';

/** Índice de casilla → coordenada tipo ajedrez ("b4"). idx 0 = esquina superior izquierda. */
export function idxToCoord(idx: number, size: BoardSize): string {
  const row = Math.floor(idx / size);
  const col = idx % size;
  return `${LETTERS[col]}${size - row}`;
}

/** Notación de una jugada: "b4-c5" o capturas "b4xd6xf4". */
export function moveNotation(from: number, path: number[], captures: number[], size: BoardSize): string {
  const sep = captures.length > 0 ? 'x' : '-';
  const squares = [from, ...path];
  return squares.map((sq) => idxToCoord(sq, size)).join(sep);
}

export function soploNotation(target: number, size: BoardSize): string {
  return `soplo ${idxToCoord(target, size)}`;
}
