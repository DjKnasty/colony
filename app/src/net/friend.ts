/**
 * Play a friend: async turn-by-turn over a shareable 6-character invite.
 *
 * Two transports share this match code. `kvTransport` keeps the room in a
 * string store (a Map in tests, localStorage in one browser) when Supabase
 * env vars are missing. `OnlineFriendSession` (onlineFriend.ts) uses
 * LobbyService plus turn_actions when they are set. Both rebuild the world
 * from the shared seed and resolve a turn only after both seats have ended it.
 */
import { executeInstantOrder, factions, newMatch, ROSTER, type OrderResult, type World } from '../sim';

export type SeatId = 'col1' | 'col2';

/** Same alphabet as public.gen_invite_code() in 0002_lobby.sql (no 0/O/1/I/L). */
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface FriendEntry {
  rev: number;
  seat: SeatId;
  turn: number;
  kind: 'order' | 'end';
  type: string;
  payload: Record<string, unknown>;
}

export interface FriendRoom {
  code: string;
  seed: number;
  status: 'lobby' | 'active';
  hostFaction: string;
  guestFaction: string | null;
  log: FriendEntry[];
}

export interface FriendTransport {
  create(faction: string, seed?: number): string;
  join(code: string, faction?: string): FriendRoom;
  read(code: string): FriendRoom;
  submit(code: string, entry: Omit<FriendEntry, 'rev'>): { rev: number; room: FriendRoom } | Promise<{ rev: number; room: FriendRoom }>;
  /** Pull a remote log into the local cache. Local stores omit this. */
  refresh?(code: string): Promise<void>;
  /** Fired when the remote log changes. Returns an unsubscribe. */
  listen?(onChange: () => void): () => void;
}

export class FriendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FriendError';
  }
}

export interface StringStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const ROOM_PREFIX = 'colony:friend:v1:';
const SEAT_KEY = 'colony:friend:seat:v1';

export function memoryStore(): StringStore {
  const rows = new Map<string, string>();
  return {
    get: (key) => (rows.has(key) ? rows.get(key)! : null),
    set: (key, value) => { rows.set(key, value); },
    remove: (key) => { rows.delete(key); },
  };
}

export function normalizeInvite(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '');
}

function roomKey(code: string): string {
  return ROOM_PREFIX + normalizeInvite(code);
}

function assertFaction(id: string): void {
  if (!ROSTER.includes(id) || !factions[id]) throw new FriendError('unknown faction');
}

function defaultGuest(hostFaction: string): string {
  return ROSTER.find((id) => id !== hostFaction) ?? 'leafcutters';
}

function makeCode(random: () => number): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const n = Math.min(INVITE_ALPHABET.length - 1, Math.floor(random() * INVITE_ALPHABET.length));
    code += INVITE_ALPHABET[n];
  }
  return code;
}

function bothEnded(room: FriendRoom, turn: number): boolean {
  return hasEnd(room, 'col1', turn) && hasEnd(room, 'col2', turn);
}

function hasEnd(room: FriendRoom, seat: SeatId, turn: number): boolean {
  return room.log.some((e) => e.kind === 'end' && e.seat === seat && e.turn === turn);
}

function openTurn(room: FriendRoom): number {
  let turn = 1;
  while (bothEnded(room, turn)) turn += 1;
  return turn;
}

function otherSeat(seat: SeatId): SeatId {
  return seat === 'col1' ? 'col2' : 'col1';
}

/** One shared log. Pass the same store to two transports to simulate two clients. */
export function kvTransport(store: StringStore, random: () => number = Math.random): FriendTransport {
  const read = (code: string): FriendRoom => {
    const raw = store.get(roomKey(code));
    if (!raw) throw new FriendError('invalid invite code');
    try {
      const room = JSON.parse(raw) as FriendRoom;
      if (!room || typeof room.code !== 'string' || !Array.isArray(room.log)) throw new Error('bad room');
      return room;
    } catch (err) {
      if (err instanceof FriendError) throw err;
      throw new FriendError('invalid invite code');
    }
  };
  const save = (room: FriendRoom) => {
    store.set(roomKey(room.code), JSON.stringify(room));
  };
  return {
    create(faction, seed) {
      assertFaction(faction);
      const chosen = Number.isFinite(seed) ? Math.floor(seed as number) : (Date.now() % 100000) + 1;
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = makeCode(random);
        if (store.get(roomKey(code))) continue;
        save({ code, seed: chosen, status: 'lobby', hostFaction: faction, guestFaction: null, log: [] });
        return code;
      }
      throw new FriendError('could not make an invite code');
    },
    join(code, faction) {
      const room = read(code);
      if (room.status !== 'lobby' || room.guestFaction) throw new FriendError('lobby is full');
      const guest = faction && faction.trim() ? faction.trim() : defaultGuest(room.hostFaction);
      assertFaction(guest);
      if (guest === room.hostFaction) throw new FriendError(`faction ${guest} already taken`);
      room.guestFaction = guest;
      room.status = 'active';
      save(room);
      return room;
    },
    read,
    submit(code, entry) {
      const room = read(code);
      if (room.status !== 'active' || !room.guestFaction) throw new FriendError('match has not started');
      if (entry.seat !== 'col1' && entry.seat !== 'col2') throw new FriendError('not in this lobby');
      const turn = openTurn(room);
      if (entry.turn !== turn) throw new FriendError('turn closed');
      if (hasEnd(room, entry.seat, turn)) {
        throw new FriendError(entry.kind === 'end' ? 'already ended' : 'waiting for friend');
      }
      const rev = room.log.length ? room.log[room.log.length - 1].rev + 1 : 1;
      const payload = JSON.parse(JSON.stringify(entry.payload ?? {})) as Record<string, unknown>;
      room.log.push({ rev, seat: entry.seat, turn: entry.turn, kind: entry.kind, type: entry.type ?? '', payload });
      save(room);
      return { rev, room };
    },
  };
}

let shared: FriendTransport | null | undefined;

/** Browser transport, or null on a phone (no shared localStorage). Cached per page. */
export function sharedFriendTransport(): FriendTransport | null {
  if (shared !== undefined) return shared;
  if (typeof localStorage === 'undefined') {
    shared = null;
    return shared;
  }
  try {
    localStorage.setItem('colony:friend:probe', '1');
    localStorage.removeItem('colony:friend:probe');
  } catch {
    shared = null;
    return shared;
  }
  shared = kvTransport({
    get: (key) => localStorage.getItem(key),
    set: (key, value) => localStorage.setItem(key, value),
    remove: (key) => localStorage.removeItem(key),
  });
  return shared;
}

export interface RememberedSeat {
  code: string;
  seat: SeatId;
  /** Set for a Supabase match so a phone can resume the same game id. */
  gameId?: string;
  online?: boolean;
}

/** Per tab, not per browser. Two tabs must be able to sit in different seats. */
function seatBin(): Storage | null {
  if (typeof sessionStorage === 'undefined') return null;
  return sessionStorage;
}

export function rememberSeat(seat: RememberedSeat | null): void {
  const bin = seatBin();
  if (!bin) return;
  if (!seat) bin.removeItem(SEAT_KEY);
  else bin.setItem(SEAT_KEY, JSON.stringify(seat));
}

export function loadRememberedSeat(): RememberedSeat | null {
  const bin = seatBin();
  if (!bin) return null;
  try {
    const raw = JSON.parse(bin.getItem(SEAT_KEY) || 'null') as Partial<RememberedSeat> | null;
    if (!raw || typeof raw.code !== 'string') return null;
    if (raw.seat !== 'col1' && raw.seat !== 'col2') return null;
    return {
      code: raw.code,
      seat: raw.seat,
      gameId: typeof raw.gameId === 'string' ? raw.gameId : undefined,
      online: raw.online === true,
    };
  } catch {
    return null;
  }
}

/**
 * One seat in a match. `catchUp` replays the log onto `world` and calls
 * `resolve` once both seats have ended the current turn.
 */
export class FriendMatch {
  private applied = new Set<number>();
  private resolvedTurn = 0;

  private constructor(
    readonly transport: FriendTransport,
    readonly code: string,
    readonly seat: SeatId,
    readonly world: World,
    private room: FriendRoom,
  ) {}

  static connect(transport: FriendTransport, rawCode: string, seat: SeatId): FriendMatch | null {
    let room: FriendRoom;
    try {
      room = transport.read(rawCode);
    } catch {
      return null;
    }
    if (room.status !== 'active' || !room.guestFaction) return null;
    const world = newMatch(room.seed, undefined, [
      { faction: room.hostFaction, owner: 'friend:col1' },
      { faction: room.guestFaction, owner: 'friend:col2' },
    ]);
    return new FriendMatch(transport, room.code, seat, world, room);
  }

  static join(transport: FriendTransport, rawCode: string, faction?: string): FriendMatch {
    transport.join(rawCode, faction);
    const match = FriendMatch.connect(transport, rawCode, 'col2');
    if (!match) throw new FriendError('match has not started');
    return match;
  }

  get waiting(): boolean {
    if (!this.world || this.world.winner) return false;
    const turn = this.world.turn;
    return hasEnd(this.room, this.seat, turn) && !hasEnd(this.room, otherSeat(this.seat), turn);
  }

  async order(type: string, payload: Record<string, unknown>, resolve: () => void): Promise<OrderResult> {
    if (this.world.winner) return { ok: false, error: 'match over' };
    if (this.waiting) return { ok: false, error: 'waiting for friend' };
    try {
      const sent = await Promise.resolve(this.transport.submit(this.code, {
        seat: this.seat, turn: this.world.turn, kind: 'order', type, payload,
      }));
      this.room = sent.room;
      const { results } = this.catchUp(resolve);
      return results.get(sent.rev) ?? { ok: false, error: 'order was not applied' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'order failed' };
    }
  }

  async end(resolve: () => void): Promise<void> {
    if (this.world.winner) return;
    if (!hasEnd(this.room, this.seat, this.world.turn)) {
      try {
        const sent = await Promise.resolve(this.transport.submit(this.code, {
          seat: this.seat, turn: this.world.turn, kind: 'end', type: 'end', payload: {},
        }));
        this.room = sent.room;
      } catch (err) {
        if (!(err instanceof FriendError) || err.message !== 'already ended') throw err;
      }
    }
    this.catchUp(resolve);
  }

  /**
   * Apply log entries we have not applied yet, in rev order. A turn resolves
   * only after both seats have an end entry for it. Safe if a lower rev arrives
   * after a higher one (two phones inserting at once).
   */
  catchUp(resolve: () => void): { changed: boolean; results: Map<number, OrderResult> } {
    const before = this.applied.size;
    const startTurn = this.world.turn;
    const results = new Map<number, OrderResult>();
    for (let guard = 0; guard < 100; guard++) {
      this.room = this.transport.read(this.code);
      const log = [...this.room.log].sort((a, b) => a.rev - b.rev);
      let progressed = false;
      for (const entry of log) {
        if (this.applied.has(entry.rev)) continue;
        if (entry.turn > this.world.turn) break;
        if (entry.turn < this.world.turn) {
          this.applied.add(entry.rev);
          continue;
        }
        if (entry.kind === 'order') {
          results.set(entry.rev, executeInstantOrder(this.world, {
            colony: entry.seat, type: entry.type, payload: entry.payload ?? {},
          }));
        }
        this.applied.add(entry.rev);
        progressed = true;
      }
      const turn = this.world.turn;
      if (this.resolvedTurn < turn && bothEnded(this.room, turn)) {
        resolve();
        this.resolvedTurn = turn;
        progressed = true;
        continue;
      }
      if (!progressed) break;
    }
    return { changed: this.applied.size !== before || this.world.turn !== startTurn, results };
  }
}
