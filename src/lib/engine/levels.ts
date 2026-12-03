// Los 11 niveles de bot. Profundidad de búsqueda + tiempo + probabilidad de error deliberado.

export interface BotLevelConfig {
  id: number;
  name: string;
  depth: number;       // profundidad máxima de búsqueda (iterativa)
  timeMs: number;      // presupuesto de tiempo por jugada
  blunder: number;     // probabilidad de elegir una jugada mala a propósito
  topK: number;        // variedad: elige al azar entre las K mejores jugadas de la raíz
}

export const BOT_LEVELS: BotLevelConfig[] = [
  { id: 0,  name: 'Principiante',       depth: 1,  timeMs: 200,  blunder: 0.85,  topK: 4 },
  { id: 1,  name: 'Muy fácil',          depth: 1,  timeMs: 250,  blunder: 0.65,  topK: 3 },
  { id: 2,  name: 'Fácil',              depth: 2,  timeMs: 350,  blunder: 0.45,  topK: 3 },
  { id: 3,  name: 'Medio',              depth: 3,  timeMs: 500,  blunder: 0.30,  topK: 2 },
  { id: 4,  name: 'Difícil',            depth: 4,  timeMs: 700,  blunder: 0.18,  topK: 2 },
  { id: 5,  name: 'Muy difícil',        depth: 5,  timeMs: 900,  blunder: 0.10,  topK: 2 },
  { id: 6,  name: 'Avanzado',           depth: 7,  timeMs: 1200, blunder: 0.05,  topK: 1 },
  { id: 7,  name: 'Experto',            depth: 9,  timeMs: 1500, blunder: 0.025, topK: 1 },
  { id: 8,  name: 'Candidato a maestro', depth: 10, timeMs: 2000, blunder: 0.01, topK: 1 },
  { id: 9,  name: 'Maestro',            depth: 12, timeMs: 2500, blunder: 0.004, topK: 1 },
  { id: 10, name: 'Gran maestro',       depth: 14, timeMs: 3000, blunder: 0,     topK: 1 },
];

export const levelName = (id: number): string => BOT_LEVELS[id]?.name ?? 'Medio';
