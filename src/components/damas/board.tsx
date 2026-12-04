'use client';

// Tablero de damas: clic para mover, resaltados, coordenadas sutiles y soplo visual.

import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { generateMoves } from '@/lib/engine/rules';
import { idxToCoord } from '@/lib/engine/notation';
import type { BoardTheme } from '@/lib/store';
import type { GameState, MoveAction, Player } from '@/lib/engine/types';

const THEMES: Record<BoardTheme, { light: string; dark: string; frame: string; highlight: string }> = {
  verde: { light: '#ebecd0', dark: '#739552', frame: '#3d8a3f', highlight: 'rgba(255,213,79,0.45)' },
  madera: { light: '#f0d9b5', dark: '#b58863', frame: '#8a5a34', highlight: 'rgba(255,213,79,0.45)' },
  neon: { light: '#3a3f55', dark: '#25a55f', frame: '#173f28', highlight: 'rgba(122,255,163,0.4)' },
  clasico: { light: '#e6e6e6', dark: '#8c8c8c', frame: '#4d4d4d', highlight: 'rgba(255,213,79,0.45)' },
};

function Crown({ player }: { player: Player }) {
  const fill = player === 'white' ? '#8a6d3b' : '#e8c766';
  return (
    <svg viewBox="0 0 24 24" className="h-[46%] w-[46%] drop-shadow-sm" aria-hidden="true">
      <path
        d="M3 8.5 L6.5 12 L12 5.5 L17.5 12 L21 8.5 L19.2 17 Q12 19.4 4.8 17 Z"
        fill={fill}
        stroke="rgba(0,0,0,0.25)"
        strokeWidth="0.8"
      />
    </svg>
  );
}

function Piece({ player, king, soplo }: { player: Player; king: boolean; soplo?: boolean }) {
  const isWhite = player === 'white';
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center rounded-full ${
        soplo ? 'animate-pulse' : ''
      }`}
      style={{
        background: isWhite
          ? 'radial-gradient(circle at 35% 30%, #fdf6e3, #e8dcc4 60%, #c9b88f)'
          : 'radial-gradient(circle at 35% 30%, #56565a, #34343a 60%, #17171b)',
        boxShadow: soplo
          ? '0 3px 8px rgba(0,0,0,0.45), inset 0 -2px 4px rgba(0,0,0,0.25), 0 0 0 3px #ef4444'
          : '0 3px 8px rgba(0,0,0,0.45), inset 0 -2px 4px rgba(0,0,0,0.25)',
        border: isWhite ? '1px solid #b9a97f' : '1px solid #0c0c0e',
      }}
    >
      {king && <Crown player={player} />}
    </div>
  );
}

export interface BoardProps {
  state: GameState;
  orientation: Player;
  theme: BoardTheme;
  showCoords: boolean;
  /** color que puede mover con clic (null = observador) */
  selectable: Player | null;
  /** color con derecho de soplo pendiente si coincide con selectable (clic para soplar) */
  lastMove: { from: number; to: number } | null;
  hint: { from: number; to: number } | null;
  onMove: (action: MoveAction) => void;
  onHuff: (target: number) => void;
}

export function Board({
  state,
  orientation,
  theme,
  showCoords,
  selectable,
  lastMove,
  hint,
  onMove,
  onHuff,
}: BoardProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const size = state.size;
  const colors = THEMES[theme];

  const squares = useMemo(() => {
    const list: number[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) list.push(r * size + c);
    }
    return orientation === 'white' ? list : list.map((idx) => size * size - 1 - idx);
  }, [size, orientation]);

  // Jugadas agrupadas por casilla final de la pieza seleccionada (prefiere la cadena más larga).
  const targetsByLanding = useMemo(() => {
    const map = new Map<number, MoveAction>();
    if (selected === null) return map;
    const all = generateMoves(state).filter((m) => m.from === selected);
    for (const m of all) {
      const landing = m.path[m.path.length - 1];
      const prev = map.get(landing);
      if (!prev || m.captures.length > prev.captures.length) map.set(landing, m);
    }
    return map;
  }, [selected, state]);

  const mySoploTargets =
    selectable && state.soplo && state.soplo.player === selectable ? state.soplo.pieces : [];

  const handleClick = (idx: number) => {
    if (state.result) return;
    // Soplar: la ficha infractora rival está resaltada en rojo.
    if (mySoploTargets.includes(idx)) {
      onHuff(idx);
      setSelected(null);
      return;
    }
    if (selected !== null && targetsByLanding.has(idx)) {
      onMove(targetsByLanding.get(idx)!);
      setSelected(null);
      return;
    }
    const piece = state.board[idx];
    if (selectable && piece && piece.player === selectable) {
      setSelected(idx === selected ? null : idx);
    } else {
      setSelected(null);
    }
  };

  const coordStyle = 'absolute text-[9px] sm:text-[10px] font-semibold opacity-40 select-none pointer-events-none';

  return (
    <div
      className="relative w-full overflow-hidden rounded-md shadow-xl"
      style={{ aspectRatio: '1 / 1', border: `6px solid ${colors.frame}` }}
      role="grid"
      aria-label={`Tablero de damas ${size}x${size}`}
    >
      <div className="grid h-full w-full" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {squares.map((idx) => {
          const row = Math.floor(idx / size);
          const col = idx % size;
          const isDark = (row + col) % 2 === 1;
          const piece = state.board[idx];
          const isTarget = targetsByLanding.has(idx);
          const isLastFrom = lastMove?.from === idx;
          const isLastTo = lastMove?.to === idx;
          const isHintFrom = hint?.from === idx;
          const isHintTo = hint?.to === idx;
          const isSoploTarget = mySoploTargets.includes(idx);
          // Coordenadas sutiles: letras abajo y números a la izquierda.
          const bottomRow = orientation === 'white' ? row === size - 1 : row === 0;
          const leftCol = orientation === 'white' ? col === 0 : col === size - 1;
          const coordText = orientation === 'white' ? idxToCoord(idx, size) : idxToCoord(size * size - 1 - idx, size);
          const isCoordLetter = isDark ? bottomRow : false;
          const isCoordNumber = isDark ? leftCol : false;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleClick(idx)}
              className="relative flex items-center justify-center outline-none"
              style={{ background: isDark ? colors.dark : colors.light, cursor: 'pointer' }}
              aria-label={`${idxToCoord(idx, size)}${piece ? `, ficha ${piece.player === 'white' ? 'blanca' : 'negra'}${piece.king ? ', dama' : ''}` : ', vacía'}`}
            >
              {(isLastFrom || isLastTo) && (
                <div className="absolute inset-0" style={{ background: colors.highlight }} />
              )}
              {isHintFrom && (
                <div className="absolute inset-0 border-[3px] border-emerald-400/90" />
              )}
              {isHintTo && <div className="absolute inset-[18%] rounded-full border-[3px] border-emerald-400/90" />}

              {piece && (
                <motion.div
                  className="absolute inset-[10%]"
                  initial={{ scale: lastMove && lastMove.to === idx ? 1.15 : 1 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                >
                  <Piece player={piece.player} king={piece.king} soplo={isSoploTarget} />
                </motion.div>
              )}

              {isTarget && (
                <div
                  className={
                    piece
                      ? 'absolute inset-[6%] rounded-full border-[4px] border-black/50'
                      : 'absolute h-[26%] w-[26%] rounded-full bg-black/35'
                  }
                />
              )}

              {showCoords && (isCoordLetter || isCoordNumber) && (
                <span
                  className={coordStyle}
                  style={
                    isCoordLetter
                      ? { bottom: 2, right: 3, color: isDark ? colors.light : colors.dark }
                      : { top: 1, left: 3, color: isDark ? colors.light : colors.dark }
                  }
                >
                  {coordText.replace(/[0-9]/g, '') || coordText.replace(/[a-z]/g, '')}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <AnimatePresence />
    </div>
  );
}
