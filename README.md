# Damas — damas criollas con soplo

Web app para jugar **damas criollas** (base española con soplo rioplatense) con amigos: contra bots de 11 niveles, dos jugadores en persona o online por salas con código y matchmaking al azar. Tablero 8x8 o 10x10, con reloj y PWA instalable.

## Cómo se juega

- **Peón (ficha):** avanza una casilla en diagonal hacia adelante y captura solo hacia adelante, con cadenas de captura (dobles, triples…). Corona al llegar a la última fila.
- **Dama:** vuela por las diagonales cualquier cantidad de casillas; come a distancia aterrizando donde prefieras detrás de la ficha, puede seguir comiendo con giros, sin revertir 180° en la misma cadena ni saltar dos veces la misma ficha.
- **Soplo:** la captura es obligatoria pero la app no te lo impide: si tu rival mueve sin comer cuando podía, te aparece "¡Podés soplar!" y le retirás la ficha infractora (tocándola, resaltada en rojo). Soplar no consume tu turno.
  - **Caso 1:** dos fichas podían comer y ninguna comió → elegís cuál soplar.
  - **Caso 2 (opcional, "ley de mayoría"):** comió menos de lo que podía o no prefirió la dama a igual cantidad → se puede soplar la ficha infractora.
- **Tablas:** solo ficha contra ficha (peón contra peón), dama contra dama, o acuerdo mutuo.
- **Ganar:** el rival se queda sin fichas, sin jugadas posibles o sin tiempo.

## Modos

| Modo | Descripción |
| --- | --- |
| Contra la máquina | 11 niveles (Principiante → Gran maestro), negamax con poda alfa-beta en Web Worker. Pista y deshacer incluidos (anulan el logro del nivel). |
| Dos jugadores | En persona: nombres, color, tablero y reloj configurables. |
| Online | Salas con código de 6 caracteres, rival al azar (matchmaking), chat y revancha. Requiere Supabase gratuito. |

## Modo online con Supabase (5 minutos)

1. Creá un proyecto gratis en [supabase.com](https://supabase.com).
2. En **SQL Editor → New query**, pegá el contenido de [`supabase/schema.sql`](supabase/schema.sql) y ejecutálo. Crea las tablas `damas_rooms` y `damas_queue`, su seguridad a nivel de fila y la publicación de tiempo real.
3. En la app: **Online → Configurar Supabase**, pegá la **URL del proyecto** y la **anon key** (Settings → API). Se guardan solo en tu navegador.

## Desarrollo

```bash
npm install        # o bun install
npm run dev        # http://localhost:3000
npm run lint
npm run test       # 43 tests del motor (reglas, soplo, notación, bots)
```

Con Bun:

```bash
bun install
bun run dev
bun scripts/test-engine.ts
```

## Deploy

Funciona en cualquier host de Next.js (Vercel, Netlify, Docker…). El modo online no necesita variables de entorno: cada jugador carga su Supabase desde la app. Para forzarlo por entorno, podés leer la URL y la key de `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` en `src/lib/store.ts`.

Para publicar en GitHub Pages (estático, sin modo online real):

```bash
NEXT_OUTPUT=export NEXT_PUBLIC_BASE_PATH=/damas npm run build
```

## Estructura

```
src/
  lib/engine/      # motor de reglas (jugadas, soplo, fin de partida) + notación
  lib/engine/bot.ts          # negamax alfa-beta con quiescence y niveles
  lib/engine/bot.worker.ts   # Web Worker para no bloquear la UI
  lib/online.ts    # salas, cola de matchmaking y tiempo real (Supabase)
  lib/store.ts     # preferencias y estadísticas persistentes (zustand)
  components/damas/  # tablero, pantalla de partida, diálogos
  components/ui/     # componentes shadcn/ui en uso (agregá más con npx shadcn add)
supabase/schema.sql  # esquema del modo online
scripts/test-engine.ts
public/              # PWA: manifest, service worker, icono
```

## Tecnologías

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 + shadcn/ui · zustand · Supabase (tiempo real) · Web Workers · WebAudio · PWA.
