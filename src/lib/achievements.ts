// Logros del jugador. No se otorgan en modo entrenamiento (con pista o
// deshacer) ni en partidas locales de a dos (no hay un "yo" personal).

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'primer-triunfo', title: 'Primer triunfo', desc: 'Ganá tu primera partida contra el bot o online, sin ayudas.' },
  { id: 'doble', title: 'Doble salto', desc: 'Comé dos fichas en una misma jugada.' },
  { id: 'triple', title: 'Cadena infernal', desc: 'Comé tres o más fichas en una misma jugada.' },
  { id: 'soplero', title: 'Soplador de primera', desc: 'Aplicale un soplo a tu rival.' },
  { id: 'inmune', title: 'Intocable', desc: 'Ganá una partida sin perder ni una ficha.' },
  { id: 'online-win', title: 'Campeón online', desc: 'Ganá una partida por sala o matchmaking.' },
  { id: 'granmaestro', title: 'Cazador de gran maestros', desc: 'Vencé al nivel Gran maestro sin pista ni deshacer.' },
  { id: 'tablas-dama', title: 'Paz de damas', desc: 'Llegá a tablas de dama contra dama.' },
];

export const achievementById = (id: string): AchievementDef | undefined =>
  ACHIEVEMENTS.find((a) => a.id === id);
