/**
 * LobbyService: online match lobby over Supabase (net layer only, no UI).
 * Wraps the RPCs in supabase/migrations/0002_lobby.sql (port of net/lobby_service.gd):
 *   const lobby = new LobbyService();
 *   await lobby.createLobby('red_ants');   // lobby.inviteCode -> share with a friend
 *   // friend: await lobby.joinLobby('K7PQ2M')
 *   await lobby.setReady(true); await lobby.startGame();  // host
 * Every call returns NetResult {ok, data, error} (error = server message, e.g. "lobby is full").
 */
import { Emitter } from '../sim/events';
import { NetResult, ensureSignedIn, fail, rpc, subscribeGame } from './supabase';

export interface LobbyPlayer {
  player_id?: string;
  seat: number;
  faction_id: string;
  is_ready: boolean;
  is_host: boolean;
  is_you: boolean;
  display_name?: string;
}
export interface LobbyGame {
  id: string;
  invite_code: string;
  status: 'lobby' | 'active' | string;
  max_players?: number;
  [k: string]: unknown;
}
export interface LobbyState {
  game: LobbyGame;
  players: LobbyPlayer[];
}
export interface OpenLobby {
  game_id: string;
  invite_code: string;
  host_name: string;
  players: number;
  max_players: number;
  factions: string[];
  created_at: string;
}

export type LobbyEvents = {
  changed: [state: LobbyState | null];
  started: [game: LobbyGame];
  error: [message: string];
};

export const DEFAULT_FACTION = 'red_ants';
export const POLL_MS = 3000;

/** PostgREST returns composite results as an object (or a 1-element array). */
function row<T>(data: unknown): T {
  return (Array.isArray(data) ? data[0] : data) as T;
}

export class LobbyService {
  readonly events = new Emitter<LobbyEvents>();
  gameId = '';
  inviteCode = '';
  state: LobbyState | null = null;
  private unsub: (() => void) | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;

  private async call<T>(fn: string, args: Record<string, unknown>): Promise<NetResult<T>> {
    const needsGame = !['list_open_lobbies', 'create_lobby', 'join_lobby'].includes(fn);
    if (needsGame && !this.gameId) return this.err('not in a lobby');
    const signed = await ensureSignedIn();
    if (!signed.ok) return this.err(signed.error);
    const res = await rpc<T>(fn, args);
    if (!res.ok) this.events.emit('error', res.error);
    return res;
  }

  private err<T>(msg: string): NetResult<T> {
    this.events.emit('error', msg);
    return fail(msg);
  }

  async createLobby(faction = DEFAULT_FACTION, maxPlayers = 2, isPublic = false, settings: Record<string, unknown> = {}) {
    const res = await this.call<LobbyGame>('create_lobby', { p_faction: faction, p_max_players: maxPlayers, p_is_public: isPublic, p_settings: settings });
    if (res.ok) {
      const g = row<LobbyGame>(res.data);
      this.gameId = g.id;
      this.inviteCode = g.invite_code;
      await this.refresh();
    }
    return res;
  }

  /** Join by invite code (case/space-insensitive). faction '' = first free faction. */
  async joinLobby(code: string, faction = '') {
    const args: Record<string, unknown> = { p_code: code };
    if (faction) args.p_faction = faction;
    const res = await this.call<{ game_id: string }>('join_lobby', args);
    if (res.ok) {
      this.gameId = row<{ game_id: string }>(res.data).game_id;
      this.inviteCode = code.trim().toUpperCase();
      await this.refresh();
    }
    return res;
  }

  async setReady(ready = true) {
    return this.after(await this.call('set_ready', { p_game: this.gameId, p_ready: ready }));
  }

  /** seat -1 / faction '' = keep current. Resets your ready flag server-side. */
  async pickSeatFaction(seat = -1, faction = '') {
    const args: Record<string, unknown> = { p_game: this.gameId };
    if (seat >= 0) args.p_seat = seat;
    if (faction) args.p_faction = faction;
    return this.after(await this.call('pick_seat_faction', args));
  }

  async leave() {
    const res = await this.call('leave_lobby', { p_game: this.gameId });
    if (res.ok) {
      this.unsubscribe();
      this.gameId = '';
      this.inviteCode = '';
      this.state = null;
      this.events.emit('changed', null);
    }
    return res;
  }

  /** Host only. On success the game is 'active' and colonies col1..colN exist. */
  async startGame() {
    const res = await this.call<LobbyGame>('start_game', { p_game: this.gameId });
    if (res.ok) await this.refresh();
    return res;
  }

  async listOpenLobbies(limit = 20) {
    return this.call<OpenLobby[]>('list_open_lobbies', { p_limit: limit });
  }

  /** Pull the roster; emits 'changed', and 'started' once the game turns active. */
  async refresh(): Promise<NetResult<LobbyState>> {
    if (!this.gameId) return this.err('not in a lobby');
    const res = await this.call<LobbyState>('lobby_state', { p_game: this.gameId });
    if (res.ok && res.data) {
      const wasActive = this.state?.game.status === 'active';
      this.state = res.data;
      this.inviteCode = res.data.game.invite_code ?? this.inviteCode;
      this.events.emit('changed', this.state);
      if (!wasActive && res.data.game.status === 'active') this.events.emit('started', res.data.game);
    }
    return res;
  }

  players(): LobbyPlayer[] {
    return this.state?.players ?? [];
  }
  me(): LobbyPlayer | undefined {
    return this.players().find((p) => p.is_you);
  }
  isHost(): boolean {
    return !!this.me()?.is_host;
  }
  allReady(): boolean {
    const ps = this.players();
    return ps.length >= 2 && ps.every((p) => p.is_ready || p.is_host);
  }

  /** Realtime (games/game_players changes) + polling fallback every POLL_MS. */
  subscribe(): void {
    if (!this.gameId || this.unsub) return;
    this.unsub = subscribeGame(this.gameId, () => void this.refresh());
    this.poll = setInterval(() => void this.refresh(), POLL_MS);
  }

  unsubscribe(): void {
    this.unsub?.();
    this.unsub = null;
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }

  private async after<T>(res: NetResult<T>) {
    if (res.ok) await this.refresh();
    return res;
  }
}
