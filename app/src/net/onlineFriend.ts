/**
 * Online Play a friend.
 *
 * When EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set,
 * supabaseOnlineClient() signs in anonymously and drives LobbyService
 * (create / join / ready / start) plus the turn_actions log. Realtime on
 * games, game_players and turn_actions wakes the other phone.
 *
 * Tests use mockOnlineHub() instead of the network. The anon key never
 * belongs in source.
 */
import { FriendError, FriendMatch, FriendRoom, FriendTransport, INVITE_ALPHABET, normalizeInvite, type SeatId } from './friend';
import { LobbyService, type LobbyPlayer, type LobbyState } from './lobby';
import { ensureSignedIn, getSupabase, subscribeGame } from './supabase';

export interface OnlineAction {
  id: number;
  player_id: string;
  turn: number;
  seq: number;
  action_type: string;
  payload: Record<string, unknown>;
}

export interface OnlineClient {
  userId: string;
  /** Point this signed-in client at a game it already belongs to. */
  bind(gameId: string): void;
  createLobby(faction: string): Promise<{ gameId: string; code: string; state: LobbyState }>;
  joinLobby(code: string, faction?: string): Promise<{ gameId: string; code: string; state: LobbyState }>;
  setReady(ready?: boolean): Promise<LobbyState>;
  startGame(): Promise<LobbyState>;
  lobbyState(): Promise<LobbyState>;
  listActions(gameId: string): Promise<OnlineAction[]>;
  addAction(input: { gameId: string; turn: number; seq: number; actionType: string; payload: Record<string, unknown> }): Promise<OnlineAction>;
  subscribe(gameId: string, onChange: () => void): () => void;
}

function seatId(seat: number): SeatId {
  if (seat === 0) return 'col1';
  if (seat === 1) return 'col2';
  throw new FriendError('seat out of range');
}

function readSeed(state: LobbyState): number {
  const raw = state.game.map_seed;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(n)) throw new FriendError('match has no seed');
  return n;
}

export function roomFromLobby(state: LobbyState, actions: OnlineAction[]): FriendRoom {
  const players = [...state.players].sort((a, b) => a.seat - b.seat);
  const host = players.find((p) => p.seat === 0);
  const guest = players.find((p) => p.seat === 1);
  const byPlayer = new Map<string, SeatId>();
  for (const p of players) {
    if (p.player_id) byPlayer.set(p.player_id, seatId(p.seat));
  }
  const log = actions.flatMap((a) => {
    const seat = byPlayer.get(a.player_id);
    if (!seat) return [];
    const end = a.action_type === 'end_turn';
    return [{
      rev: a.id,
      seat,
      turn: a.turn,
      kind: end ? 'end' as const : 'order' as const,
      type: end ? 'end' : a.action_type,
      payload: a.payload ?? {},
    }];
  }).sort((a, b) => a.rev - b.rev);
  return {
    code: state.game.invite_code,
    seed: readSeed(state),
    status: state.game.status === 'active' ? 'active' : 'lobby',
    hostFaction: host?.faction_id ?? 'red_ants',
    guestFaction: guest?.faction_id ?? null,
    log,
  };
}

function mySeat(state: LobbyState): SeatId {
  const me = state.players.find((p) => p.is_you);
  if (!me) throw new FriendError('not in this lobby');
  return seatId(me.seat);
}

/** Anonymous sign-in, then the real LobbyService and turn_actions table. */
export async function supabaseOnlineClient(): Promise<OnlineClient> {
  const signed = await ensureSignedIn();
  if (!signed.ok || !signed.data) throw new FriendError(signed.error || 'sign-in failed');
  const sb = getSupabase();
  if (!sb) throw new FriendError('Supabase not configured');
  const lobby = new LobbyService();
  const userId = signed.data;
  const requireState = (label: string): LobbyState => {
    if (!lobby.state) throw new FriendError(label);
    return lobby.state;
  };
  return {
    userId,
    bind(gameId: string) {
      lobby.gameId = gameId;
    },
    async createLobby(faction: string) {
      const res = await lobby.createLobby(faction, 2, false, {});
      if (!res.ok) throw new FriendError(res.error || 'could not create a lobby');
      const state = requireState('lobby did not load');
      return { gameId: lobby.gameId, code: lobby.inviteCode, state };
    },
    async joinLobby(code: string, faction?: string) {
      const res = await lobby.joinLobby(code, faction ?? '');
      if (!res.ok) throw new FriendError(res.error || 'could not join');
      const state = requireState('lobby did not load');
      return { gameId: lobby.gameId, code: lobby.inviteCode || state.game.invite_code, state };
    },
    async setReady(ready = true) {
      const res = await lobby.setReady(ready);
      if (!res.ok) throw new FriendError(res.error || 'could not ready');
      return requireState('lobby did not load');
    },
    async startGame() {
      const res = await lobby.startGame();
      if (!res.ok) throw new FriendError(res.error || 'could not start');
      return requireState('lobby did not load');
    },
    async lobbyState() {
      const res = await lobby.refresh();
      if (!res.ok || !res.data) throw new FriendError(res.error || 'lobby did not load');
      return res.data;
    },
    async listActions(gameId: string) {
      const { data, error } = await sb.from('turn_actions')
        .select('id, player_id, turn, seq, action_type, payload')
        .eq('game_id', gameId)
        .order('id');
      if (error) throw new FriendError(error.message);
      return (data ?? []).map(asAction);
    },
    async addAction(input) {
      const { data, error } = await sb.from('turn_actions')
        .insert({
          game_id: input.gameId,
          turn: input.turn,
          seq: input.seq,
          action_type: input.actionType,
          payload: input.payload,
        })
        .select('id, player_id, turn, seq, action_type, payload')
        .single();
      if (error || !data) throw new FriendError(error?.message || 'could not save the order');
      return asAction(data);
    },
    subscribe(gameId: string, onChange: () => void) {
      return subscribeGame(gameId, () => onChange());
    },
  };
}

function asAction(row: { id: number | string; player_id: string; turn: number; seq: number; action_type: string; payload: unknown }): OnlineAction {
  const payload = row.payload && typeof row.payload === 'object' ? row.payload as Record<string, unknown> : {};
  return {
    id: Number(row.id),
    player_id: row.player_id,
    turn: row.turn,
    seq: row.seq,
    action_type: row.action_type,
    payload,
  };
}

interface MockPlayer { userId: string; seat: number; faction: string; ready: boolean }
interface MockGame { id: string; code: string; hostId: string; status: 'lobby' | 'active'; seed: number; players: MockPlayer[] }
interface MockRow extends OnlineAction { gameId: string }

function inviteCode(random: () => number): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const n = Math.min(INVITE_ALPHABET.length - 1, Math.floor(random() * INVITE_ALPHABET.length));
    code += INVITE_ALPHABET[n];
  }
  return code;
}

function firstFreeFaction(taken: string[]): string {
  return ['red_ants', 'leafcutters'].find((id) => !taken.includes(id)) ?? 'red_ants';
}

/**
 * In-memory stand-in for two signed-in Supabase clients. Lobby rules match
 * the 0002 RPCs closely enough to create, join, ready, start and append turns.
 */
export function mockOnlineHub(random: () => number = Math.random) {
  let userN = 1;
  let gameN = 1;
  let actionN = 1;
  const games = new Map<string, MockGame>();
  const actions: MockRow[] = [];
  const listeners = new Set<(gameId: string) => void>();
  const notify = (gameId: string) => {
    for (const fn of [...listeners]) fn(gameId);
  };
  const findCode = (code: string) => [...games.values()].find((g) => g.code === normalizeInvite(code));

  function view(game: MockGame, userId: string): LobbyState {
    const players: LobbyPlayer[] = game.players
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({
        player_id: p.userId,
        seat: p.seat,
        faction_id: p.faction,
        is_ready: p.ready,
        is_host: p.userId === game.hostId,
        is_you: p.userId === userId,
        display_name: 'Queen',
      }));
    return {
      game: { id: game.id, invite_code: game.code, status: game.status, map_seed: game.seed, max_players: 2 },
      players,
    };
  }

  function client(): OnlineClient {
    const userId = `user-${userN++}`;
    let gameId = '';
    const game = () => {
      const g = games.get(gameId);
      if (!g || !g.players.some((p) => p.userId === userId)) throw new FriendError('not a member');
      return g;
    };
    return {
      userId,
      bind(id: string) {
        gameId = id;
        game();
      },
      async createLobby(faction: string) {
        let code = '';
        for (let i = 0; i < 8; i++) {
          code = inviteCode(random);
          if (!findCode(code)) break;
          code = '';
        }
        if (!code) {
          code = INVITE_ALPHABET[gameN % INVITE_ALPHABET.length] + inviteCode(random).slice(1);
          if (findCode(code)) throw new FriendError('could not make an invite code');
        }
        const id = `game-${gameN++}`;
        const row: MockGame = {
          id, code, hostId: userId, status: 'lobby',
          seed: Math.floor(random() * 100000) + 1,
          players: [{ userId, seat: 0, faction, ready: false }],
        };
        games.set(id, row);
        gameId = id;
        notify(id);
        return { gameId: id, code, state: view(row, userId) };
      },
      async joinLobby(code: string, faction?: string) {
        const row = findCode(code);
        if (!row) throw new FriendError('invalid invite code');
        if (row.status !== 'lobby') throw new FriendError('game is not in lobby');
        const existing = row.players.find((p) => p.userId === userId);
        if (!existing) {
          if (row.players.length >= 2) throw new FriendError('lobby is full');
          const fac = faction && faction.trim() ? faction.trim() : firstFreeFaction(row.players.map((p) => p.faction));
          if (row.players.some((p) => p.faction === fac)) throw new FriendError(`faction ${fac} already taken`);
          row.players.push({ userId, seat: 1, faction: fac, ready: false });
        }
        gameId = row.id;
        notify(row.id);
        return { gameId: row.id, code: row.code, state: view(row, userId) };
      },
      async setReady(ready = true) {
        const row = game();
        if (row.status !== 'lobby') throw new FriendError('game is not in lobby');
        const me = row.players.find((p) => p.userId === userId)!;
        me.ready = ready;
        notify(row.id);
        return view(row, userId);
      },
      async startGame() {
        const row = game();
        if (row.hostId !== userId) throw new FriendError('only the host can start');
        if (row.status !== 'lobby') throw new FriendError('game is not in lobby');
        if (row.players.length < 2) throw new FriendError('need at least 2 players');
        if (row.players.some((p) => p.userId !== row.hostId && !p.ready)) throw new FriendError('not everyone is ready');
        row.status = 'active';
        notify(row.id);
        return view(row, userId);
      },
      async lobbyState() {
        return view(game(), userId);
      },
      async listActions(id: string) {
        return actions.filter((a) => a.gameId === id).sort((a, b) => a.id - b.id);
      },
      async addAction(input) {
        const row = game();
        if (row.status !== 'active') throw new FriendError('match has not started');
        if (actions.some((a) => a.gameId === input.gameId && a.player_id === userId && a.turn === input.turn && a.seq === input.seq)) {
          throw new FriendError('already saved');
        }
        const saved: MockRow = {
          id: actionN++,
          gameId: input.gameId,
          player_id: userId,
          turn: input.turn,
          seq: input.seq,
          action_type: input.actionType,
          payload: JSON.parse(JSON.stringify(input.payload ?? {})) as Record<string, unknown>,
        };
        actions.push(saved);
        notify(input.gameId);
        return saved;
      },
      subscribe(id: string, onChange: () => void) {
        const fn = (changed: string) => { if (changed === id) onChange(); };
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }

  return { client };
}

/**
 * One phone in an online lobby. `poll` readies nothing by itself: the guest
 * session readies on join, and the host starts once that ready flag is in.
 */
export class OnlineFriendSession {
  match: FriendMatch | null = null;
  readonly transport: FriendTransport;
  private cache: FriendRoom;

  private constructor(
    private client: OnlineClient,
    readonly gameId: string,
    readonly code: string,
    readonly seat: SeatId,
    state: LobbyState,
  ) {
    this.cache = roomFromLobby(state, []);
    const session = this;
    this.transport = {
      create() { throw new FriendError('already in a match'); },
      join() { throw new FriendError('already in a match'); },
      read() { return session.cache; },
      async refresh() { await session.reload(); },
      async submit(_code, entry) {
        const stateNow = await session.client.lobbyState();
        const me = stateNow.players.find((p) => p.is_you);
        if (!me?.player_id) throw new FriendError('not in this lobby');
        const existing = await session.client.listActions(session.gameId);
        const seq = existing.filter((a) => a.player_id === me.player_id && a.turn === entry.turn).length;
        const saved = await session.client.addAction({
          gameId: session.gameId,
          turn: entry.turn,
          seq,
          actionType: entry.kind === 'end' ? 'end_turn' : entry.type,
          payload: entry.payload ?? {},
        });
        await session.reload();
        return { rev: saved.id, room: session.cache };
      },
      listen(onChange: () => void) {
        return session.client.subscribe(session.gameId, () => onChange());
      },
    };
  }

  static async host(client: OnlineClient, faction: string): Promise<OnlineFriendSession> {
    const created = await client.createLobby(faction);
    return new OnlineFriendSession(client, created.gameId, created.code, 'col1', created.state);
  }

  static async guest(client: OnlineClient, code: string, faction?: string): Promise<OnlineFriendSession> {
    const joined = await client.joinLobby(code, faction);
    await client.setReady(true);
    const state = await client.lobbyState();
    return new OnlineFriendSession(client, joined.gameId, state.game.invite_code, mySeat(state), state);
  }

  /** Resume a game this signed-in user already belongs to. */
  static async resume(client: OnlineClient, gameId: string, code: string): Promise<OnlineFriendSession> {
    client.bind(gameId);
    const state = await client.lobbyState();
    return new OnlineFriendSession(client, gameId, code || state.game.invite_code, mySeat(state), state);
  }

  /** Host starts the match once the guest is ready. Returns the sim once it is active. */
  async poll(): Promise<FriendMatch | null> {
    await this.reload();
    if (this.cache.status !== 'active' || !this.cache.guestFaction) return null;
    if (!this.match) this.match = FriendMatch.connect(this.transport, this.cache.code, this.seat);
    return this.match;
  }

  private async reload(): Promise<void> {
    let state = await this.client.lobbyState();
    const me = state.players.find((p) => p.is_you);
    const guest = state.players.find((p) => !p.is_host);
    if (me?.is_host && state.game.status === 'lobby' && state.players.length >= 2 && guest?.is_ready) {
      state = await this.client.startGame();
    }
    const actions = state.game.status === 'active' ? await this.client.listActions(this.gameId) : [];
    this.cache = roomFromLobby(state, actions);
  }
}
