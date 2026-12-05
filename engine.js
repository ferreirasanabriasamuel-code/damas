"use strict";
var DamasEngine = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // scripts/pages-engine-entry.ts
  var pages_engine_entry_exports = {};
  __export(pages_engine_entry_exports, {
    BOT_LEVELS: () => BOT_LEVELS,
    agreeDraw: () => agreeDraw,
    applyHuff: () => applyHuff,
    applyMove: () => applyMove,
    bestHint: () => bestHint,
    evaluate: () => evaluate,
    firstRow: () => firstRow,
    generateMoves: () => generateMoves,
    getActions: () => getActions,
    hasCapture: () => hasCapture,
    idxToCoord: () => idxToCoord,
    initialState: () => initialState,
    isPlayable: () => isPlayable,
    lastRow: () => lastRow,
    levelName: () => levelName,
    moveNotation: () => moveNotation,
    other: () => other,
    pickBotMove: () => pickBotMove,
    resign: () => resign,
    searchRoot: () => searchRoot,
    soploNotation: () => soploNotation,
    timeoutLoss: () => timeoutLoss
  });

  // src/lib/engine/rules.ts
  var other = (p) => p === "white" ? "black" : "white";
  var DIRS = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
  ];
  var isPlayable = (size, idx) => {
    const row = Math.floor(idx / size);
    const col = idx % size;
    return (row + col) % 2 === 1;
  };
  var inBounds = (size, r, c) => r >= 0 && r < size && c >= 0 && c < size;
  var lastRow = (size, player) => player === "white" ? 0 : size - 1;
  var firstRow = (size, player) => player === "white" ? size - 1 : 0;
  function initialState(size, rules = { leyMayoria: false }) {
    const board = new Array(size * size).fill(null);
    const rows = size === 8 ? 3 : 4;
    for (let idx = 0; idx < size * size; idx++) {
      if (!isPlayable(size, idx)) continue;
      const row = Math.floor(idx / size);
      if (row < rows) {
        board[idx] = { player: "black", king: false };
      } else if (row >= size - rows) {
        board[idx] = { player: "white", king: false };
      }
    }
    return { size, board, turn: "white", soplo: null, result: null, rules: { ...rules } };
  }
  var cloneState = (state) => ({
    size: state.size,
    board: state.board.map((cell) => cell ? { ...cell } : null),
    turn: state.turn,
    soplo: state.soplo ? { ...state.soplo, pieces: [...state.soplo.pieces] } : null,
    result: state.result ? { ...state.result } : null,
    rules: { ...state.rules }
  });
  function quietMoves(state, idx) {
    const { size, board } = state;
    const piece = board[idx];
    if (!piece) return [];
    const r0 = Math.floor(idx / size);
    const c0 = idx % size;
    const moves = [];
    if (!piece.king) {
      const dr = piece.player === "white" ? -1 : 1;
      for (const dc of [-1, 1]) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (!inBounds(size, r, c)) continue;
        const to = r * size + c;
        if (board[to]) continue;
        moves.push({
          type: "move",
          from: idx,
          path: [to],
          captures: [],
          promotes: r === lastRow(size, piece.player)
        });
      }
    } else {
      for (const [dr, dc] of DIRS) {
        let r = r0 + dr;
        let c = c0 + dc;
        while (inBounds(size, r, c) && !board[r * size + c]) {
          moves.push({ type: "move", from: idx, path: [r * size + c], captures: [], promotes: false });
          r += dr;
          c += dc;
        }
      }
    }
    return moves;
  }
  function captureChains(state, idx) {
    const { size, board } = state;
    const piece = board[idx];
    if (!piece) return [];
    const results = [];
    const work = board.map((cell) => cell ? { ...cell } : null);
    work[idx] = null;
    const capturedSet = /* @__PURE__ */ new Set();
    const dirs = piece.king ? DIRS : piece.player === "white" ? [
      [-1, -1],
      [-1, 1]
    ] : [
      [1, -1],
      [1, 1]
    ];
    const dfs = (pos, lastDir, path, captures) => {
      const pr = Math.floor(pos / size);
      const pc = pos % size;
      let found = false;
      if (!piece.king) {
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
            results.push({
              type: "move",
              from: idx,
              path: [...path],
              captures: [...captures],
              promotes: true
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
        for (const dir of dirs) {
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
          type: "move",
          from: idx,
          path: [...path],
          captures: [...captures],
          promotes: false
        });
      }
    };
    dfs(idx, null, [], []);
    return results;
  }
  function hasCapture(state, idx) {
    return captureChains(state, idx).length > 0;
  }
  function generateMoves(state) {
    if (state.result) return [];
    const moves = [];
    for (let idx = 0; idx < state.board.length; idx++) {
      const cell = state.board[idx];
      if (!cell || cell.player !== state.turn) continue;
      moves.push(...quietMoves(state, idx), ...captureChains(state, idx));
    }
    return moves;
  }
  function bestCaptureStats(state, player) {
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
  function computeSoplo(state, mover, action) {
    if (action.type !== "move") return null;
    const rules = state.rules;
    const destino = action.path[action.path.length - 1];
    const hadCaptures = bestCaptureStats(state, mover).count > 0;
    if (action.captures.length === 0) {
      if (!hadCaptures) return null;
      const pieces = [];
      for (let idx = 0; idx < state.board.length; idx++) {
        const cell = state.board[idx];
        if (cell && cell.player === mover && hasCapture(state, idx)) {
          pieces.push(idx === action.from ? destino : idx);
        }
      }
      return pieces.length > 0 ? pieces : null;
    }
    if (!rules.leyMayoria) return null;
    const best = bestCaptureStats(state, mover);
    const eatenKings = action.captures.filter((ci) => state.board[ci]?.king).length;
    if (action.captures.length < best.count || best.count > 0 && eatenKings < best.kings) {
      return [destino];
    }
    return null;
  }
  function checkEnd(state, justMoved) {
    let white = 0;
    let black = 0;
    let whiteHasKing = false;
    let blackHasKing = false;
    let whiteHasPeon = false;
    let blackHasPeon = false;
    for (const cell of state.board) {
      if (!cell) continue;
      if (cell.player === "white") {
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
      state.result = { winner: "black", reason: "no-pieces" };
      return;
    }
    if (black === 0) {
      state.result = { winner: "white", reason: "no-pieces" };
      return;
    }
    if (white === 1 && black === 1 && whiteHasPeon && blackHasPeon) {
      state.result = { winner: null, reason: "equal-forces" };
      return;
    }
    if (white === 1 && black === 1 && whiteHasKing && blackHasKing) {
      state.result = { winner: null, reason: "equal-forces" };
      return;
    }
    void justMoved;
  }
  function applyMove(state, action) {
    const next = cloneState(state);
    const mover = state.turn;
    const piece = next.board[action.from];
    if (!piece) return next;
    const soplabile = computeSoplo(state, mover, action);
    next.board[action.from] = null;
    for (const ci of action.captures) next.board[ci] = null;
    const landIdx = action.path[action.path.length - 1];
    const promoted = action.promotes || !piece.king && Math.floor(landIdx / next.size) === lastRow(next.size, piece.player);
    next.board[landIdx] = { player: piece.player, king: piece.king || promoted };
    next.soplo = null;
    next.turn = other(mover);
    if (soplabile) next.soplo = { player: other(mover), pieces: soplabile };
    checkEnd(next, mover);
    if (!next.result) {
      const moves = generateMoves(next);
      if (moves.length === 0 && !(next.soplo && next.soplo.player === next.turn)) {
        next.result = { winner: mover, reason: "blocked" };
      }
    }
    return next;
  }
  function applyHuff(state, action) {
    const next = cloneState(state);
    if (!state.soplo || state.soplo.player !== state.turn || !state.soplo.pieces.includes(action.target)) {
      return next;
    }
    next.board[action.target] = null;
    next.soplo = null;
    const soplador = state.turn;
    const victim = other(soplador);
    checkEnd(next, soplador);
    if (!next.result) {
      const moves = generateMoves(next);
      if (moves.length === 0) {
        next.result = { winner: victim, reason: "blocked" };
      }
    }
    return next;
  }
  function getActions(state) {
    if (state.result) return [];
    const actions = [];
    if (state.soplo && state.soplo.player === state.turn) {
      for (const target of state.soplo.pieces) actions.push({ type: "huff", target });
    }
    actions.push(...generateMoves(state));
    return actions;
  }
  function resign(state, player) {
    const next = cloneState(state);
    next.result = { winner: other(player), reason: "resign" };
    return next;
  }
  function agreeDraw(state) {
    const next = cloneState(state);
    next.result = { winner: null, reason: "agree" };
    return next;
  }
  function timeoutLoss(state, player) {
    const next = cloneState(state);
    next.result = { winner: other(player), reason: "time" };
    return next;
  }

  // src/lib/engine/bot.ts
  var INF = 1e6;
  var PIECE_VAL = 100;
  var KING_VAL = 265;
  function evaluate(state) {
    const size = state.size;
    let score = 0;
    for (let idx = 0; idx < state.board.length; idx++) {
      const cell = state.board[idx];
      if (!cell) continue;
      const row = Math.floor(idx / size);
      const col = idx % size;
      let v = cell.king ? KING_VAL : PIECE_VAL;
      if (!cell.king) {
        const progress = cell.player === "white" ? size - 1 - row : row;
        v += progress * 5;
        if (cell.player === "white" && row === size - 1 || cell.player === "black" && row === 0) {
          v += 10;
        }
      }
      if (col >= 2 && col <= size - 3) v += 4;
      score += cell.player === "white" ? v : -v;
    }
    return state.turn === "white" ? score : -score;
  }
  function terminalScore(state, ply) {
    if (!state.result) return null;
    if (state.result.winner === null) return 0;
    const sign = state.result.winner === state.turn ? 1 : -1;
    return sign * (INF - ply);
  }
  function orderMoves(moves) {
    return [...moves].sort((a, b) => b.captures.length - a.captures.length);
  }
  function negamax(state, depth, ply, alpha, beta, ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
      ctx.aborted = true;
      return evaluate(state);
    }
    const term = terminalScore(state, ply);
    if (term !== null) return term;
    const moves = generateMoves(state);
    if (moves.length === 0 && !(state.soplo && state.soplo.player === state.turn)) {
      return -(INF - ply);
    }
    if (depth <= 0) return quiescence(state, ply, alpha, beta, ctx);
    if (state.soplo && state.soplo.player === state.turn) {
      for (const target of state.soplo.pieces) {
        const after = applyHuff(state, { type: "huff", target });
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
  function quiescence(state, ply, alpha, beta, ctx) {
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
  function searchRoot(state, maxDepth, timeMs) {
    const ctx = { deadline: Date.now() + Math.max(50, timeMs), nodes: 0, aborted: false };
    const rootActions = [];
    if (state.soplo && state.soplo.player === state.turn) {
      for (const target of state.soplo.pieces) rootActions.push({ type: "huff", target });
    }
    rootActions.push(...generateMoves(state));
    if (rootActions.length === 0) return [];
    let scored = rootActions.map((action) => ({ action, score: -INF }));
    for (let depth = 1; depth <= maxDepth && !ctx.aborted; depth++) {
      const current = [];
      let alpha = -INF;
      for (const entry of scored) {
        const after = entry.action.type === "huff" ? applyHuff(state, entry.action) : applyMove(state, entry.action);
        const score = entry.action.type === "huff" ? negamax(after, depth - 1, 1, alpha, INF, ctx) : -negamax(after, depth - 1, 1, -INF, -alpha, ctx);
        current.push({ action: entry.action, score });
        if (score > alpha) alpha = score;
        if (ctx.aborted) break;
      }
      if (!ctx.aborted) {
        scored = current;
      }
      scored.sort((a, b) => b.score - a.score);
    }
    return scored;
  }
  function pickBotMove(state, level) {
    const scored = searchRoot(state, level.depth, level.timeMs);
    if (scored.length === 0) return null;
    const normalMoves = scored.filter((e) => e.action.type === "move");
    const best = scored[0];
    if (level.blunder > 0 && normalMoves.length > 0 && Math.random() < level.blunder) {
      const pool = normalMoves;
      return pool[Math.floor(Math.random() * pool.length)].action;
    }
    if (level.topK > 1) {
      const window = scored.filter((e) => e.score >= best.score - 35).slice(0, level.topK);
      return window[Math.floor(Math.random() * window.length)].action;
    }
    return best.action;
  }
  function bestHint(state) {
    const scored = searchRoot(state, 12, 1500);
    return scored.length > 0 ? scored[0].action : null;
  }

  // src/lib/engine/levels.ts
  var BOT_LEVELS = [
    { id: 0, name: "Principiante", depth: 1, timeMs: 200, blunder: 0.85, topK: 4 },
    { id: 1, name: "Muy fácil", depth: 1, timeMs: 250, blunder: 0.65, topK: 3 },
    { id: 2, name: "Fácil", depth: 2, timeMs: 350, blunder: 0.45, topK: 3 },
    { id: 3, name: "Medio", depth: 3, timeMs: 500, blunder: 0.3, topK: 2 },
    { id: 4, name: "Difícil", depth: 4, timeMs: 700, blunder: 0.18, topK: 2 },
    { id: 5, name: "Muy difícil", depth: 5, timeMs: 900, blunder: 0.1, topK: 2 },
    { id: 6, name: "Avanzado", depth: 7, timeMs: 1200, blunder: 0.05, topK: 1 },
    { id: 7, name: "Experto", depth: 9, timeMs: 1500, blunder: 0.025, topK: 1 },
    { id: 8, name: "Candidato a maestro", depth: 10, timeMs: 2e3, blunder: 0.01, topK: 1 },
    { id: 9, name: "Maestro", depth: 12, timeMs: 2500, blunder: 4e-3, topK: 1 },
    { id: 10, name: "Gran maestro", depth: 14, timeMs: 3e3, blunder: 0, topK: 1 }
  ];
  var levelName = (id) => BOT_LEVELS[id]?.name ?? "Medio";

  // src/lib/engine/notation.ts
  var LETTERS = "abcdefghijkl";
  function idxToCoord(idx, size) {
    const row = Math.floor(idx / size);
    const col = idx % size;
    return `${LETTERS[col]}${size - row}`;
  }
  function moveNotation(from, path, captures, size) {
    const sep = captures.length > 0 ? "x" : "-";
    const squares = [from, ...path];
    return squares.map((sq) => idxToCoord(sq, size)).join(sep);
  }
  function soploNotation(target, size) {
    return `soplo ${idxToCoord(target, size)}`;
  }
  return __toCommonJS(pages_engine_entry_exports);
})();
