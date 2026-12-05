-- ————————————————————————————————————————————————
-- Damas: esquema del modo online (Supabase gratuito)
-- Pegá este archivo completo en SQL Editor → New query → Run.
-- Crea las tablas damas_rooms y damas_queue, su seguridad
-- (RLS pública, no hay cuentas de usuario) y la publicación
-- de tiempo real para los cambios de ambas tablas.
-- ————————————————————————————————————————————————

-- Salas de partida: una fila por sala, el estado completo viaja en `state`.
create table if not exists public.damas_rooms (
  code text primary key,
  created_at timestamptz not null default now(),
  board_size int not null default 8 check (board_size in (8, 10)),
  rules jsonb not null default '{"leyMayoria": false}'::jsonb,
  clock text not null default 'none',
  host_name text not null,
  guest_name text,
  host_color text not null default 'white' check (host_color in ('white', 'black')),
  state jsonb,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  chat jsonb not null default '[]'::jsonb,
  rematch_host boolean not null default false,
  rematch_guest boolean not null default false,
  draw_offer_host boolean not null default false,
  draw_offer_guest boolean not null default false
);

-- Cola de matchmaking: los jugadores esperan acá hasta ser emparejados.
create table if not exists public.damas_queue (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  player_name text not null,
  board_size int not null default 8 check (board_size in (8, 10)),
  room text references public.damas_rooms (code) on delete set null
);

create index if not exists damas_queue_pairing_idx
  on public.damas_queue (board_size, created_at);

-- Seguridad a nivel de fila: acceso abierto con la anon key.
-- El juego no tiene cuentas: cualquiera puede crear sala, unirse o entrar a la cola.
alter table public.damas_rooms enable row level security;
alter table public.damas_queue enable row level security;

drop policy if exists "salas acceso publico" on public.damas_rooms;
create policy "salas acceso publico"
  on public.damas_rooms
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "cola acceso publico" on public.damas_queue;
create policy "cola acceso publico"
  on public.damas_queue
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- Tiempo real: publicar ambas tablas para las suscripciones postgres_changes.
do $$
begin
  alter publication supabase_realtime add table public.damas_rooms;
exception
  when duplicate_object then null; -- ya estaba publicada
end $$;

do $$
begin
  alter publication supabase_realtime add table public.damas_queue;
exception
  when duplicate_object then null; -- ya estaba publicada
end $$;

-- Limpieza opcional: filas de la cola con más de 30 minutos (se ignora si no existe la función).
-- Las salas viejas se pueden borrar a mano desde el panel de Supabase.
