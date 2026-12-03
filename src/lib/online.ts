// Servicio de modo online sobre Supabase (tablas damas_rooms y damas_queue + tiempo real).
// La configuración (URL y anon key) vive en el store persistente y puede pegarse desde la app.
'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GameAction, GameState } from './engine/types';
import { useStore } from './store';

export interface ChatMsg {
  by: string;
  text: string;
  at: number;
}

/** Contenido sincronizado de la partida. */
export interface RoomSnapshot {
  state: GameState;
  last: GameAction | null;
  history: string[];
  clocks?: { white: number; black: number };
}

export interface RoomRow {
  code: string;
  created_at: string;
  board_size: number;
  rules: { leyMayoria: boolean };
  clock: string;
  host_name: string;
  guest_name: string | null;
  host_color: 'white' | 'black';
  state: RoomSnapshot | null;
  status: 'waiting' | 'playing' | 'finished';
  chat: ChatMsg[];
  rematch_host: boolean;
  rematch_guest: boolean;
  draw_offer_host: boolean;
  draw_offer_guest: boolean;
}

export interface QueueRow {
  id: string;
  created_at: string;
  player_name: string;
  board_size: number;
  room: string | null;
}

let client: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (client) return client;
  const { supabaseUrl, supabaseKey } = useStore.getState();
  client = createClient(supabaseUrl.trim(), supabaseKey.trim(), {
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return client;
}

export function makeRoomCode(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += abc[Math.floor(Math.random() * abc.length)];
  return code;
}

export async function createRoom(params: {
  size: number;
  leyMayoria: boolean;
  clock: string;
  hostName: string;
  hostColor: 'white' | 'black';
}): Promise<RoomRow> {
  const sb = getClient();
  const row: Partial<RoomRow> = {
    code: makeRoomCode(),
    board_size: params.size,
    rules: { leyMayoria: params.leyMayoria },
    clock: params.clock,
    host_name: params.hostName,
    host_color: params.hostColor,
    status: 'waiting',
    chat: [],
    rematch_host: false,
    rematch_guest: false,
    draw_offer_host: false,
    draw_offer_guest: false,
    state: null,
  };
  const { data, error } = await sb.from('damas_rooms').insert(row).select().single();
  if (error) throw new Error(friendly(error.message));
  return data as RoomRow;
}

export async function joinRoom(code: string, guestName: string): Promise<RoomRow> {
  const sb = getClient();
  const { data, error } = await sb
    .from('damas_rooms')
    .update({ guest_name: guestName, status: 'playing' })
    .eq('code', code.trim().toUpperCase())
    .select()
    .single();
  if (error) throw new Error(friendly(error.message));
  return data as RoomRow;
}

export async function fetchRoom(code: string): Promise<RoomRow | null> {
  const sb = getClient();
  const { data, error } = await sb.from('damas_rooms').select().eq('code', code.trim().toUpperCase()).single();
  if (error) return null;
  return data as RoomRow;
}

/** Suscripción a los cambios de una sala. Devuelve la función para desuscribirse. */
export function subscribeRoom(code: string, onUpdate: (row: RoomRow) => void): () => void {
  const sb = getClient();
  const channel = sb
    .channel(`sala-${code}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'damas_rooms', filter: `code=eq.${code}` },
      (payload: { new: Record<string, unknown> }) => {
        if (payload.new && payload.new.code) onUpdate(payload.new as unknown as RoomRow);
      },
    )
    .subscribe();
  return () => {
    void sb.removeChannel(channel);
  };
}

/** Publica el nuevo estado de la partida (lo llama quien mueve). */
export async function sendSnapshot(code: string, snapshot: RoomSnapshot): Promise<void> {
  const sb = getClient();
  await sb.from('damas_rooms').update({ state: snapshot }).eq('code', code);
}

export async function sendChat(code: string, msg: ChatMsg): Promise<void> {
  const sb = getClient();
  const room = await fetchRoom(code);
  if (!room) return;
  const chat = [...(room.chat ?? []), msg].slice(-50);
  await sb.from('damas_rooms').update({ chat }).eq('code', code);
}

export async function setRematch(code: string, side: 'host' | 'guest'): Promise<void> {
  const sb = getClient();
  await sb.from('damas_rooms').update(side === 'host' ? { rematch_host: true } : { rematch_guest: true }).eq('code', code);
}

export async function setDrawOffer(code: string, side: 'host' | 'guest', value: boolean): Promise<void> {
  const sb = getClient();
  await sb.from('damas_rooms').update(side === 'host' ? { draw_offer_host: value } : { draw_offer_guest: value }).eq('code', code);
}

/** Reinicia la sala para la revancha, con colores invertidos. */
export async function resetRoomForRematch(code: string, snapshot: RoomSnapshot, newHostColor: 'white' | 'black'): Promise<void> {
  const sb = getClient();
  await sb
    .from('damas_rooms')
    .update({
      state: snapshot,
      status: 'playing',
      rematch_host: false,
      rematch_guest: false,
      draw_offer_host: false,
      draw_offer_guest: false,
      host_color: newHostColor,
      chat: [],
    })
    .eq('code', code);
}

export async function setRoomStatus(code: string, status: 'finished'): Promise<void> {
  const sb = getClient();
  await sb.from('damas_rooms').update({ status }).eq('code', code);
}

export async function leaveRoomClose(code: string): Promise<void> {
  const sb = getClient();
  await sb.from('damas_rooms').delete().eq('code', code);
}

// ————— Matchmaking —————

export async function queueJoin(playerName: string, boardSize: number): Promise<QueueRow> {
  const sb = getClient();
  const { data, error } = await sb
    .from('damas_queue')
    .insert({ player_name: playerName, board_size: boardSize })
    .select()
    .single();
  if (error) throw new Error(friendly(error.message));
  return data as QueueRow;
}

export async function queueLeave(id: string): Promise<void> {
  const sb = getClient();
  await sb.from('damas_queue').delete().eq('id', id);
}

/**
 * Intento de emparejar: busca una fila anterior sin sala del mismo tamaño y la reclama
 * de forma atómica. Si la reclama, crea la sala; el otro jugador la ve en su fila.
 * Devuelve el código de sala si logró emparejar, o null si debe seguir esperando.
 */
export async function tryPair(myRow: QueueRow, myRoomCode: string): Promise<string | null> {
  const sb = getClient();
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data } = await sb
    .from('damas_queue')
    .select()
    .neq('id', myRow.id)
    .is('room', null)
    .eq('board_size', myRow.board_size)
    .lt('created_at', myRow.created_at)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(1);
  const other = (data ?? [])[0] as QueueRow | undefined;
  if (!other) return null;
  const { data: claimed, error } = await sb
    .from('damas_queue')
    .update({ room: myRoomCode })
    .eq('id', other.id)
    .is('room', null)
    .select();
  if (error || !claimed || claimed.length === 0) return null;
  await sb.from('damas_queue').update({ room: myRoomCode }).eq('id', myRow.id);
  return myRoomCode;
}

/** Se suscribe a mi propia fila de la cola (para ver si alguien me asignó sala). */
export function subscribeQueueRow(id: string, onUpdate: (row: QueueRow) => void): () => void {
  const sb = getClient();
  const channel = sb
    .channel(`cola-${id}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'damas_queue', filter: `id=eq.${id}` },
      (payload: { new: Record<string, unknown> }) => {
        if (payload.new && payload.new.id) onUpdate(payload.new as unknown as QueueRow);
      },
    )
    .subscribe();
  return () => {
    void sb.removeChannel(channel);
  };
}

function friendly(msg: string): string {
  if (/relation .* does not exist/i.test(msg)) {
    return 'Las tablas de Supabase no están creadas: pegá el esquema SQL (ver README) en tu proyecto.';
  }
  if (/JWT|apikey|Invalid API key/i.test(msg)) return 'Clave de Supabase inválida: revisá la anon key.';
  if (/Failed to fetch|fetch failed/i.test(msg)) return 'No se pudo conectar a Supabase: revisá la URL.';
  return msg;
}
