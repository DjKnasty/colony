/**
 * Supabase client wrapper (port of net/supabase_client.gd) on @supabase/supabase-js.
 * Returns null / {ok:false} everywhere when not configured, so the game runs
 * fully offline. Session persists in AsyncStorage (anonymous sign-in by default).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { readSupabaseConfig } from './config';

export interface NetResult<T = unknown> {
  ok: boolean;
  data: T | null;
  error: string;
}
export const ok = <T>(data: T): NetResult<T> => ({ ok: true, data, error: '' });
export const fail = <T = never>(error: string): NetResult<T> => ({ ok: false, data: null, error });

let client: SupabaseClient | null | undefined;

/** Lazily created client, or null when EXPO_PUBLIC_SUPABASE_* are absent (offline mode). */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const cfg = readSupabaseConfig();
  client = cfg
    ? createClient(cfg.url, cfg.anonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;
  return client;
}

export const isConfigured = () => getSupabase() !== null;

export async function currentUserId(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Requires "Anonymous sign-ins" enabled in the Supabase dashboard. Play instantly, link email later. */
export async function ensureSignedIn(): Promise<NetResult<string>> {
  const sb = getSupabase();
  if (!sb) return fail('Supabase not configured');
  const uid = await currentUserId();
  if (uid) return ok(uid);
  const { data, error } = await sb.auth.signInAnonymously();
  if (error || !data.user) return fail(error?.message ?? 'sign-in failed');
  return ok(data.user.id);
}

export async function signInWithPassword(email: string, password: string): Promise<NetResult<string>> {
  const sb = getSupabase();
  if (!sb) return fail('Supabase not configured');
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  return error || !data.user ? fail(error?.message ?? 'sign-in failed') : ok(data.user.id);
}

export async function signOut(): Promise<void> {
  await getSupabase()?.auth.signOut();
}

/** Call a Postgres function (RPC). PostgREST error message is surfaced in `error`. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<NetResult<T>> {
  const sb = getSupabase();
  if (!sb) return fail('Supabase not configured');
  const { data, error } = await sb.rpc(fn, args);
  return error ? fail(error.message) : ok(data as T);
}

// --- Saves (table save_snapshots, unique(owner_id, slot)) ----------------------
export async function saveGameRemote(slot: string, state: Record<string, any>, gameId = ''): Promise<NetResult<unknown>> {
  const sb = getSupabase();
  const uid = await currentUserId();
  if (!sb || !uid) return fail('offline');
  const row: Record<string, unknown> = {
    owner_id: uid, slot,
    turn: state.turn ?? 0, tick: state.tick ?? 0,
    state_version: state.state_version ?? 0, schema_version: state.schema_version ?? 1,
    state,
  };
  if (gameId) row.game_id = gameId;
  const { data, error } = await sb.from('save_snapshots').upsert(row, { onConflict: 'owner_id,slot' }).select();
  return error ? fail(error.message) : ok(data);
}

export async function loadGameRemote(slot: string): Promise<NetResult<Record<string, any>>> {
  const sb = getSupabase();
  const uid = await currentUserId();
  if (!sb || !uid) return fail('offline');
  const { data, error } = await sb.from('save_snapshots').select('state').eq('owner_id', uid).eq('slot', slot).limit(1);
  if (error) return fail(error.message);
  if (!data?.length) return fail('no snapshot');
  return ok(data[0].state as Record<string, any>);
}

// --- Multiplayer action log (lockstep-style; table turn_actions) ------------------
export async function submitAction(gameId: string, turn: number, seq: number, action: { type: string } & Record<string, unknown>) {
  const sb = getSupabase();
  if (!sb) return fail('offline');
  const { data, error } = await sb.from('turn_actions')
    .insert({ game_id: gameId, turn, seq, action_type: action.type, payload: action }).select();
  return error ? fail(error.message) : ok(data);
}

export async function fetchActions(gameId: string, turn: number) {
  const sb = getSupabase();
  if (!sb) return fail('offline');
  const { data, error } = await sb.from('turn_actions').select('*')
    .eq('game_id', gameId).eq('turn', turn).order('player_id').order('seq');
  return error ? fail(error.message) : ok(data);
}

/**
 * Realtime: INSERTs on turn_actions and UPDATEs on games/game_players for one game.
 * TODO(multiplayer): map to remote orders; presence for "who's connected". Untested against a live project.
 */
export function subscribeGame(gameId: string, onChange: (table: string, payload: unknown) => void): () => void {
  const sb = getSupabase();
  if (!sb) return () => {};
  const ch: RealtimeChannel = sb
    .channel(`game:${gameId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'turn_actions', filter: `game_id=eq.${gameId}` }, (p) => onChange('turn_actions', p))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${gameId}` }, (p) => onChange('games', p))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `game_id=eq.${gameId}` }, (p) => onChange('game_players', p))
    .subscribe();
  return () => {
    sb.removeChannel(ch);
  };
}
