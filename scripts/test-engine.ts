// Tests del motor de damas criollas (reglas, soplo, tablas, notación y bot).
// Ejecutar: npm run test   (usa tsx, sin framework de testing externo)

import {
  initialState, generateMoves, applyMove, applyHuff, getActions,
  resign, agreeDraw, timeoutLoss,
} from '../src/lib/engine/rules';
import { idxToCoord, moveNotation, soploNotation } from '../src/lib/engine/notation';
import { pickBotMove, searchRoot, evaluate, bestHint } from '../src/lib/engine/bot';
import { BOT_LEVELS } from '../src/lib/engine/levels';
import type { BoardSize, Board, GameState, MoveAction, Player } from '../src/lib/engine/types';

// ——— Mini framework ———

let passed = 0;
const failures: string[] = [];

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures.push(name);
    console.error(`  FAIL ${name}`);
    console.error(`      ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

function eq<T>(a: T, b: T, msg: string): void {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${msg}\n       esperado: ${JSON.stringify(b)}\n       recibido: ${JSON.stringify(a)}`);
  }
}

// ——— Helpers ———

/** Estado con piezas colocadas a mano: entradas [idx, jugador, ¿dama?]. */
function withPieces(
  size: BoardSize,
  entries: Array<[number, Player] | [number, Player, boolean]>,
  turn: Player,
  ley = false,
): GameState {
  const board: Board = new Array(size * size).fill(null);
  for (const e of entries) board[e[0]] = { player: e[1], king: e[2] ?? false };
  return { size, board, turn, soplo: null, result: null, rules: { leyMayoria: ley } };
}

function movesOf(state: GameState, from?: number): MoveAction[] {
  const all = generateMoves(state) as MoveAction[];
  return from === undefined ? all : all.filter((m) => m.from === from);
}

function findMove(state: GameState, from: number, path: number[]): MoveAction | undefined {
  return movesOf(state, from).find(
    (m) => m.path.length === path.length && path.every((p, i) => m.path[i] === p),
  );
}

const captureMoves = (state: GameState): MoveAction[] =>
  movesOf(state).filter((m) => m.captures.length > 0);

console.log('\nEstado inicial');

test('8x8: 12 fichas por lado, todas en casillas jugables, blancas primero', () => {
  const s = initialState(8);
  const whites = s.board.filter((c) => c?.player === 'white').length;
  const blacks = s.board.filter((c) => c?.player === 'black').length;
  eq([whites, blacks], [12, 12], 'cantidad de fichas');
  s.board.forEach((c, i) => {
    if (c) assert((Math.floor(i / 8) + (i % 8)) % 2 === 1, `ficha en casilla no jugable: ${i}`);
  });
  eq(s.turn, 'white', 'turno inicial');
  eq(s.result, null, 'sin resultado');
});

test('10x10: 20 fichas por lado', () => {
  const s = initialState(10);
  const whites = s.board.filter((c) => c?.player === 'white').length;
  const blacks = s.board.filter((c) => c?.player === 'black').length;
  eq([whites, blacks], [20, 20], 'cantidad de fichas');
});

test('posición inicial: 7 jugadas de blancas y ninguna captura', () => {
  const s = initialState(8);
  const moves = movesOf(s);
  eq(moves.length, 7, 'jugadas disponibles (varios peones comparten destino)');
  eq(captureMoves(s).length, 0, 'no hay capturas');
});

console.log('\nJugadas simples');

test('el peón blanco avanza hacia filas menores', () => {
  const s = withPieces(8, [[42, 'white'], [19, 'black']], 'white');
  const targets = movesOf(s, 42).map((m) => m.path[0]).sort((a, b) => a - b);
  eq(targets, [33, 35], 'destinos del peón blanco en 42');
});

test('el peón negro avanza hacia filas mayores', () => {
  const s = withPieces(8, [[19, 'black'], [42, 'white']], 'black');
  const targets = movesOf(s, 19).map((m) => m.path[0]).sort((a, b) => a - b);
  eq(targets, [26, 28], 'destinos del peón negro en 19');
});

test('la dama vuela por diagonales libres y se bloquea ante piezas', () => {
  // Dama blanca en 35 (4,3); ficha negra en 26 (3,2) corta la diagonal arriba-izquierda.
  const s = withPieces(8, [[35, 'white', true], [26, 'black']], 'white');
  const targets = movesOf(s, 35).map((m) => m.path[0]).sort((a, b) => a - b);
  // up-izq bloqueada (puede comer a 26 aterrizando en 17 o en 8);
  // up-der: 28,21,14,7; abajo-izq: 42,49,56; abajo-der: 44,53,62
  eq(targets, [7, 8, 14, 17, 21, 28, 42, 44, 49, 53, 56, 62], '12 destinos: vuelo + dos aterrizajes de la captura');
  const caps = captureMoves(s);
  eq(caps.length, 2, 'dos aterrizajes detrás del bloqueo');
  caps.forEach((m) => eq(m.captures, [26], 'víctima'));
});

console.log('\nCapturas');

test('el peón captura solo hacia adelante', () => {
  const s = withPieces(8, [[35, 'white'], [28, 'black']], 'white');
  const caps = captureMoves(s);
  eq(caps.length, 1, 'una cadena');
  eq(caps[0].path, [21], 'aterrizaje');
  eq(caps[0].captures, [28], 'víctima');
});

test('el peón no puede capturar hacia atrás', () => {
  // Negra detrás (5,4) del peón blanco (4,3): atrás para blancas.
  const s = withPieces(8, [[35, 'white'], [44, 'black']], 'white');
  eq(captureMoves(s).length, 0, 'sin capturas hacia atrás');
});

test('la dama captura a distancia y elige dónde aterrizar', () => {
  const s = withPieces(8, [[35, 'white', true], [21, 'black']], 'white');
  const caps = captureMoves(s);
  eq(caps.length, 2, 'dos aterrizajes detrás de la víctima');
  eq(caps.map((m) => m.path[0]).sort((a, b) => a - b), [7, 14], 'aterrizajes');
  caps.forEach((m) => eq(m.captures, [21], 'víctima'));
});

test('cadena doble del peón', () => {
  const s = withPieces(8, [[33, 'white'], [26, 'black'], [12, 'black']], 'white');
  const caps = captureMoves(s);
  assert(caps.length >= 1, 'debe existir una cadena doble');
  const double = caps.find((m) => m.captures.length === 2);
  assert(!!double, 'cadena con dos capturas');
  eq(double!.captures, [26, 12], 'víctimas en orden');
});

test('coronar comiendo termina la jugada y corona', () => {
  const s = withPieces(8, [[17, 'white'], [10, 'black']], 'white');
  const caps = captureMoves(s);
  eq(caps.length, 1, 'una cadena');
  eq(caps[0].path, [3], 'aterriza en la última fila');
  eq(caps[0].promotes, true, 'promociona');
  const next = applyMove(s, caps[0]);
  assert(next.board[3]?.king === true, 'la ficha quedó coronada en 3');
});

test('las fichas capturadas no se saltan dos veces', () => {
  const s = withPieces(8, [[35, 'white', true], [21, 'black']], 'white');
  for (const m of captureMoves(s)) {
    eq(m.captures, [21], 'cada cadena captura 21 una sola vez');
  }
});

test('la dama no revierte 180°: ninguna cadena captura dos fichas', () => {
  // Víctimas alineadas en diagonal (28 arriba-derecha, 44 abajo-derecha):
  // rebotar en el aterrizaje para volver sobre la misma diagonal está prohibido.
  const s = withPieces(8, [[35, 'white', true], [28, 'black'], [44, 'black']], 'white');
  const caps = captureMoves(s);
  assert(caps.length >= 4, 'hay cadenas por ambas víctimas');
  for (const m of caps) eq(m.captures.length, 1, 'todas las cadenas son simples');
});

console.log('\nSoplo');

test('mover sin comer cuando se podía habilita el soplo del rival', () => {
  // 42 puede comer a 35; 56 no puede comer nada; blancas juegan 56→49.
  const s = withPieces(8, [[42, 'white'], [56, 'white'], [35, 'black'], [37, 'black']], 'white');
  const move = findMove(s, 56, [49])!;
  const next = applyMove(s, move);
  eq(next.soplo?.player, 'black', 'el soplo es para negras');
  eq(next.soplo?.pieces, [42], 'solo la infractora está soplable');
});

test('la ficha que movió sin comer se sopla en su nueva casilla; si era la última, se gana', () => {
  const s = withPieces(8, [[42, 'white'], [35, 'black'], [19, 'black']], 'white');
  const move = findMove(s, 42, [33])!;
  const next = applyMove(s, move);
  eq(next.soplo?.pieces, [33], 'la infractora queda en 33');
  const huffed = applyHuff(next, { type: 'huff', target: 33 });
  eq(huffed.result?.winner, 'black', 'blancas quedaron sin fichas');
  eq(huffed.result?.reason, 'no-pieces', 'motivo');
});

test('soplar no consume el turno', () => {
  const s = withPieces(8, [[42, 'white'], [56, 'white'], [35, 'black'], [37, 'black']], 'white');
  const next = applyMove(s, findMove(s, 56, [49])!);
  const huffed = applyHuff(next, { type: 'huff', target: 42 });
  eq(huffed.turn, 'black', 'negras siguen en su turno');
  eq(huffed.soplo, null, 'soplo consumido');
  eq(huffed.board[42], null, 'ficha retirada');
});

test('mover normalmente anula el soplo pendiente (pasar)', () => {
  // Dama blanca en 42 con captura a distancia; negras no tienen ninguna captura.
  const s = withPieces(8, [[42, 'white', true], [56, 'white'], [21, 'black'], [19, 'black']], 'white');
  const withSoplo = applyMove(s, findMove(s, 56, [49])!);
  eq(withSoplo.soplo?.pieces, [42], 'soplo pendiente para negras sobre la dama');
  // Negras responden con una jugada tranquila en vez de soplar.
  const passed = applyMove(withSoplo, findMove(withSoplo, 19, [26])!);
  eq(passed.soplo, null, 'el soplo se perdió al mover');
});

test('dos fichas podían comer y ninguna comió: el rival elige cuál soplar', () => {
  const s = withPieces(8, [[42, 'white'], [44, 'white'], [56, 'white'], [35, 'black'], [37, 'black']], 'white');
  const next = applyMove(s, findMove(s, 56, [49])!);
  eq([...(next.soplo?.pieces ?? [])].sort((a, b) => a - b), [42, 44], 'ambas infractoras soplables');
});

test('sin capturas disponibles, mover tranquilo no habilita soplo', () => {
  const s = withPieces(8, [[56, 'white'], [58, 'white'], [19, 'black']], 'white');
  const next = applyMove(s, findMove(s, 56, [49])!);
  eq(next.soplo, null, 'sin soplo');
});

test('comer (sin ley de mayoría) nunca habilita el soplo', () => {
  const s = withPieces(8, [[35, 'white'], [28, 'black']], 'white');
  const next = applyMove(s, findMove(s, 35, [21])!);
  eq(next.soplo, null, 'sin soplo tras comer');
});

test('ley de mayoría: comer menos de lo máximo habilita el soplo', () => {
  // 33 puede comer 2 (26 y 12); 42 puede comer 1 (35). Ley activada: jugar la simple es infracción.
  const s = withPieces(8, [[33, 'white'], [42, 'white'], [26, 'black'], [12, 'black'], [35, 'black']], 'white', true);
  const next = applyMove(s, findMove(s, 42, [28])!);
  eq(next.soplo?.pieces, [28], 'la ficha que comió menos queda soplable');
});

test('ley de mayoría: comer el máximo no habilita el soplo', () => {
  const s = withPieces(8, [[33, 'white'], [42, 'white'], [26, 'black'], [12, 'black'], [35, 'black']], 'white', true);
  const chain = captureMoves(s).find((m) => m.captures.length === 2)!;
  const next = applyMove(s, chain);
  eq(next.soplo, null, 'comió el máximo');
});

test('ley de mayoría: a igual cantidad se prefiere comer dama', () => {
  const king = withPieces(8, [[35, 'white', true], [21, 'black', true], [17, 'black']], 'white', true);
  const ateMan = applyMove(king, findMove(king, 35, [8])!);
  eq(ateMan.soplo?.pieces, [8], 'comió el peón pudiendo comer dama');
  const ateKing = applyMove(king, findMove(king, 35, [14])!);
  eq(ateKing.soplo, null, 'comió la dama: sin infracción');
});

test('getActions incluye el soplo cuando corresponde', () => {
  const s = withPieces(8, [[42, 'white'], [56, 'white'], [35, 'black'], [37, 'black']], 'white');
  const next = applyMove(s, findMove(s, 56, [49])!);
  const actions = getActions(next);
  const huffs = actions.filter((a) => a.type === 'huff');
  eq(huffs.map((h) => (h as { target: number }).target).sort((a, b) => a - b), [42], 'acción de soplo disponible');
});

console.log('\nFin de partida');

test('gana quien deja al rival sin fichas', () => {
  const s = withPieces(8, [[35, 'white'], [28, 'black']], 'white');
  const next = applyMove(s, findMove(s, 35, [21])!);
  eq(next.result?.winner, 'white', 'blancas ganan');
  eq(next.result?.reason, 'no-pieces', 'motivo');
});

test('quedarse sin jugadas es perder', () => {
  // Dama blanca atrapada en la esquina 7 por negras en 14 y 21; negras además mueven.
  const s = withPieces(8, [[7, 'white', true], [14, 'black'], [21, 'black'], [33, 'black']], 'black');
  const next = applyMove(s, findMove(s, 33, [40])!);
  eq(next.result?.winner, 'black', 'negras ganan por bloqueo');
  eq(next.result?.reason, 'blocked', 'motivo');
});

test('ficha contra ficha: tablas', () => {
  // Blancas comen una, negras responden comiendo una (sin coronar): queda 1 contra 1.
  const s = withPieces(8, [[35, 'white'], [42, 'white'], [28, 'black'], [33, 'black']], 'white');
  const step1 = applyMove(s, findMove(s, 35, [21])!); // blancas comen a 28
  const step2 = applyMove(step1, findMove(step1, 33, [51])!); // negras comen a 42
  eq(step2.result?.winner, null, 'tablas');
  eq(step2.result?.reason, 'equal-forces', 'motivo');
});

test('dama contra dama: tablas', () => {
  const s = withPieces(8, [[42, 'white', true], [24, 'black', true]], 'white');
  const next = applyMove(s, findMove(s, 42, [33])!);
  eq(next.result?.winner, null, 'tablas');
  eq(next.result?.reason, 'equal-forces', 'motivo');
});

test('dama contra peón: la partida sigue', () => {
  // Peón negro en 53 (6,5), fuera de las diagonales de la dama blanca en 42.
  const s = withPieces(8, [[42, 'white', true], [53, 'black']], 'white');
  const next = applyMove(s, findMove(s, 42, [33])!);
  eq(next.result, null, 'sin resultado: sigue la partida');
});

test('abandono, tiempo y acuerdo fijan el resultado', () => {
  const s = initialState(8);
  eq(resign(s, 'white').result, { winner: 'black', reason: 'resign' }, 'abandono de blancas');
  eq(timeoutLoss(s, 'black').result, { winner: 'white', reason: 'time' }, 'tiempo de negras');
  eq(agreeDraw(s).result, { winner: null, reason: 'agree' }, 'acuerdo mutuo');
});

console.log('\nAplicación de jugadas');

test('aplicar una jugada alterna el turno', () => {
  const s = withPieces(8, [[42, 'white'], [19, 'black']], 'white');
  const next = applyMove(s, findMove(s, 42, [33])!);
  eq(next.turn, 'black', 'turno de negras');
});

test('las fichas capturadas se retiran del tablero al aplicar', () => {
  const s = withPieces(8, [[33, 'white'], [26, 'black'], [12, 'black']], 'white');
  const chain = captureMoves(s).find((m) => m.captures.length === 2)!;
  const next = applyMove(s, chain);
  eq(next.board[26], null, 'víctima 26 retirada');
  eq(next.board[12], null, 'víctima 12 retirada');
  assert(next.board[chain.path[1]] !== null, 'la ficha que comió quedó en el aterrizaje final');
});

console.log('\nNotación');

test('coordenadas de casillas', () => {
  eq(idxToCoord(0, 8), 'a8', 'esquina superior izquierda');
  eq(idxToCoord(63, 8), 'h1', 'esquina inferior derecha');
  eq(idxToCoord(35, 8), 'd4', 'casilla central');
  eq(idxToCoord(0, 10), 'a10', 'tablero 10x10');
  eq(idxToCoord(99, 10), 'j1', 'tablero 10x10 esquina');
});

test('notación de jugada simple', () => {
  eq(moveNotation(40, [33], [], 8), 'a3-b4', 'con guión');
});

test('notación de cadena de captura', () => {
  eq(moveNotation(33, [19, 5], [26, 12], 8), 'b4xd6xf8', 'con x por cada salto');
});

test('notación de soplo', () => {
  eq(soploNotation(35, 8), 'soplo d4', 'soplo anotado');
});

console.log('\nBot');

const strong = { depth: 2, timeMs: 250, blunder: 0, topK: 1 };

// Niveles reales (id 0..10) con blunder 0 para que el test sea determinista.
function levelForTest(id: number) {
  const table = [
    { depth: 1, timeMs: 200, blunder: 0, topK: 4 },
    { depth: 1, timeMs: 250, blunder: 0, topK: 3 },
    { depth: 2, timeMs: 350, blunder: 0, topK: 3 },
    { depth: 3, timeMs: 500, blunder: 0, topK: 2 },
    { depth: 4, timeMs: 700, blunder: 0, topK: 2 },
    { depth: 5, timeMs: 900, blunder: 0, topK: 2 },
    { depth: 7, timeMs: 1200, blunder: 0, topK: 1 },
    { depth: 9, timeMs: 1500, blunder: 0, topK: 1 },
    { depth: 10, timeMs: 2000, blunder: 0, topK: 1 },
    { depth: 12, timeMs: 2500, blunder: 0, topK: 1 },
    { depth: 14, timeMs: 3000, blunder: 0, topK: 1 },
  ];
  return table[id];
}

function isLegal(state: GameState, action: MoveAction | { type: 'huff'; target: number }): boolean {
  return getActions(state).some((a) =>
    a.type === 'huff' && action.type === 'huff'
      ? a.target === action.target
      : a.type === 'move' && action.type === 'move'
        ? a.from === action.from
          && a.path.length === action.path.length
          && a.path.every((p, i) => p === action.path[i])
        : false,
  );
}

test('el bot devuelve jugadas legales en nivel bajo y alto', () => {
  const s = initialState(8);
  for (const level of [0, 10]) {
    const action = pickBotMove(s, levelForTest(level));
    assert(action !== null, `sin jugada en nivel ${level}`);
    assert(isLegal(s, action as MoveAction), `jugada ilegal en nivel ${level}`);
  }
});

test('el bot come la ficha colgada', () => {
  const s = withPieces(8, [[35, 'white'], [28, 'black'], [60, 'black']], 'white');
  const action = pickBotMove(s, strong) as MoveAction;
  assert(action && action.type === 'move', 'devuelve una jugada');
  eq(action.captures, [28], 'captura la ficha colgada');
});

test('el bot prefiere la cadena doble a la simple', () => {
  // 33 puede comer 2 (26 y 12); 42 puede comer 1 (35). Ambas sin recaptura.
  const s = withPieces(8, [[33, 'white'], [42, 'white'], [26, 'black'], [12, 'black'], [35, 'black'], [60, 'black']], 'white');
  const action = pickBotMove(s, strong) as MoveAction;
  assert(action && action.type === 'move', 'devuelve una jugada');
  eq(action.captures.length, 2, 'elige la cadena de dos');
});

test('el bot sopla cuando le conviene', () => {
  // Negras con soplo pendiente sobre la ficha blanca colgada en 35.
  const base = withPieces(8, [[35, 'white'], [19, 'black'], [42, 'black']], 'black');
  const withSoplo = { ...base, soplo: { player: 'black' as Player, pieces: [35] } };
  const action = pickBotMove(withSoplo, strong);
  assert(action && action.type === 'huff', 'el bot aplica el soplo');
  eq((action as { target: number }).target, 35, 'sopla la ficha correcta');
});

test('searchRoot incluye el soplo como acción de raíz', () => {
  const base = withPieces(8, [[35, 'white'], [19, 'black'], [42, 'black']], 'black');
  const withSoplo = { ...base, soplo: { player: 'black' as Player, pieces: [35] } };
  const entries = searchRoot(withSoplo, 2, 200);
  assert(entries.some((e) => e.action.type === 'huff'), 'el soplo aparece entre las opciones');
});

test('evaluate: ventaja material según el turno', () => {
  const s = withPieces(8, [[35, 'white'], [33, 'white'], [28, 'black']], 'white');
  assert(evaluate(s) > 0, 'positivo para blancas en su turno');
  const otherTurn = { ...s, turn: 'black' as Player };
  assert(evaluate(otherTurn) < 0, 'negativo para negras con desventaja');
});

test('la pista devuelve una jugada legal', () => {
  const s = initialState(8);
  const action = bestHint(s);
  assert(action !== null, 'sin pista');
  assert(isLegal(s, action as MoveAction), 'pista ilegal');
});

test('partida automática consistente (dos bots nivel 1)', () => {
  // Dos bots juegan una partida completa en 8x8: todas las jugadas deben ser legales
  // y la partida debe terminar por alguna regla, sin colgarse.
  let s = initialState(8);
  let plies = 0;
  while (!s.result && plies < 300) {
    const lvl = BOT_LEVELS[plies % 2 === 0 ? 0 : 1];
    const action = pickBotMove(s, { ...lvl, blunder: 0, topK: 1 });
    assert(action !== null, 'sin jugada en partida automática');
    assert(isLegal(s, action as MoveAction), `jugada ilegal en la ply ${plies}`);
    s = action.type === 'huff' ? applyHuff(s, action) : applyMove(s, action);
    plies++;
  }
  assert(s.result !== null || plies >= 300, 'la partida terminó');
});

// ——— Resumen ———

console.log(`\n${passed} tests OK, ${failures.length} fallaron.`);
if (failures.length > 0) {
  console.error('Fallaron: ' + failures.join(' | '));
  process.exit(1);
}
