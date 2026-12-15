/**
 * GameController: owns the World, Simulation and TickSystem for the running
 * match. Drives the clock from requestAnimationFrame while a turn resolves,
 * autosaves every turn, and exposes a version counter the UI subscribes to.
 * UI never mutates the world: it runs orders (plain data) through order().
 *
 * Friend matches log each order through FriendMatch and resolve once both
 * seats have ended the turn. Solo matches still resolve locally.
 */
import { Emitter } from '../sim/events';
import {
  BattleResult, Hex, HexOnLayer, Layer, OrderResult, Simulation, TickMode, TickSystem, TurnReport, World,
  AILevel, AI_LEVELS, DEFAULT_COLONIES, attackTargets, checkVictory, makeSeats, executeInstantOrder, groupAt, groupMP, moversAt, newMatch, reachable, resolveAttack,
} from '../sim';
import { FriendMatch } from '../net/friend';
import { deleteLocal, loadLocal, saveAll, saveLocal } from '../net/saveService';

export interface NewGameOptions { faction?: string; colonies?: number; aiLevel?: AILevel }

export type GameEvents = {
  changed: [version: number];
  turnEnded: [report: TurnReport];
  victory: [colonyId: string];
};

export const TICK_RATE = 10; // phases per second while a turn resolves (5 phases = 0.5 s)

export class GameController {
  readonly events = new Emitter<GameEvents>();
  world!: World;
  sim!: Simulation;
  tick!: TickSystem;
  version = 0;
  /** Which colony this device controls. Friend matches set this from the seat. */
  localColonyId = 'col1';
  /** Set for Play a friend. Null in a solo match. */
  friend: FriendMatch | null = null;
  lastReport: TurnReport | null = null;
  /** Solo matches autosave. A friend match must not overwrite that save. */
  private persist = true;
  private friendUnsub: (() => void) | null = null;
  private pullQueue: Promise<void> = Promise.resolve();
  private raf: number | null = null;
  private lastT = 0;

  static async loadSaved(): Promise<World | null> {
    return loadLocal();
  }

  static fresh(): GameController {
    const g = new GameController();
    g.start(newMatch(1337));
    return g;
  }

  start(world: World): void {
    this.stopLoop();
    this.world = world;
    this.lastReport = null;
    this.sim = new Simulation(world);
    this.tick = new TickSystem();
    this.tick.configure(TickMode.TURN, TICK_RATE);
    this.tick.tickIndex = world.tick;
    this.tick.events.on('ticked', this.sim.onTick);
    this.sim.events.on('phaseResolved', () => this.bump());
    this.sim.events.on('turnEnded', (_t, report) => {
      this.lastReport = report;
      this.events.emit('turnEnded', report);
      if (this.persist) saveAll(this.world).catch(() => {});
    });
    this.sim.events.on('victory', (id) => this.events.emit('victory', id));
    this.bump();
  }

  /** Play a friend. The match already has a world built from the shared seed. */
  attachFriend(match: FriendMatch): void {
    this.friendUnsub?.();
    this.friend = match;
    this.localColonyId = match.seat;
    this.persist = false;
    this.start(match.world);
    this.friendUnsub = match.transport.listen?.(() => { void this.pullFriend(); }) ?? null;
    void this.pullFriend();
  }

  /**
   * Pull the friend's orders. Online transports refresh turn_actions first.
   * Calls are chained so a realtime ping and a poll cannot resolve the same turn twice.
   */
  pullFriend(): Promise<void> {
    const run = this.pullQueue.then(async () => {
      if (!this.friend) return;
      await this.friend.transport.refresh?.(this.friend.code);
      const { changed } = this.friend.catchUp(() => this.resolveFriendTurn());
      if (changed) this.bump();
    });
    this.pullQueue = run.catch(() => {});
    return run;
  }

  get friendWaiting(): boolean {
    return this.friend?.waiting ?? false;
  }

  /** New single-player match: you + (colonies-1) AI rivals from the roster. */
  newGame(opts: NewGameOptions = {}, seed = (Date.now() % 100000) + 1): void {
    this.friend = null;
    this.persist = true;
    const seats = makeSeats(opts.faction ?? 'red_ants', opts.colonies ?? DEFAULT_COLONIES);
    const w = newMatch(seed, undefined, seats);
    w.flags.ai_level = Math.max(0, AI_LEVELS.indexOf(opts.aiLevel ?? 'normal'));
    this.start(w);
    saveLocal(this.world).catch(() => {});
  }

  /** UI-only preference stored with the match (no sim effect), e.g. hints_off */
  setUiFlag(key: string, value: number): void {
    this.world.flags[key] = value;
    if (this.persist) saveLocal(this.world).catch(() => {});
    this.bump();
  }

  get localColony() {
    return this.world.colonies[this.localColonyId];
  }

  /** every other colony (alive or not) */
  get rivals() {
    return this.world.colonyList().filter((c) => c.id !== this.localColonyId);
  }

  get rivalColony() {
    return this.world.colonyList().find((c) => c.id !== this.localColonyId)!;
  }

  get resolving(): boolean {
    return this.tick.isResolving();
  }

  get over(): boolean {
    return !!this.world.winner;
  }

  /** Run one order for the local colony right now (player's turn). */
  async order(type: string, payload: Record<string, unknown> = {}): Promise<OrderResult> {
    if (this.resolving) return { ok: false, error: 'turn resolving' };
    if (this.friend) {
      const res = await this.friend.order(type, payload, () => this.resolveFriendTurn());
      if (res.ok) {
        if (type === 'attack') this.noteVictory();
        this.bump();
      }
      return res;
    }
    const res = executeInstantOrder(this.world, { colony: this.localColonyId, type, payload });
    if (res.ok) {
      if (type === 'attack') this.noteVictory();
      this.bump();
    }
    return res;
  }

  /** Local colony's group on a hex (empty array if none). */
  localGroupAt(at: HexOnLayer) {
    return groupAt(this.localColony, at);
  }

  movers(at: HexOnLayer, castes?: string[]) {
    return moversAt(this.localColony, at, castes);
  }

  /** Hexes (any layer) the local group at `at` can still reach this turn. */
  reachableFrom(at: HexOnLayer, castes?: string[]): HexOnLayer[] {
    const g = this.movers(at, castes);
    const mp = groupMP(g, this.localColony);
    if (!g.length || mp <= 0) return [];
    return [...reachable(this.world, this.localColony, at, mp).values()].map((v) => v.at);
  }

  targetsFrom(at: HexOnLayer, castes?: string[]): HexOnLayer[] {
    return attackTargets(this.world, this.localColony, at, castes);
  }

  preview(from: HexOnLayer, to: HexOnLayer, castes?: string[]): BattleResult {
    return resolveAttack(this.world, this.localColonyId, from, to, castes, true);
  }

  async endTurn(): Promise<void> {
    if (this.over) return;
    if (this.friend) {
      await this.friend.end(() => this.resolveFriendTurn());
      this.bump();
      return;
    }
    if (!this.tick.requestEndTurn()) return;
    this.bump();
    this.lastT = 0;
    const loop = (t: number) => {
      const dt = this.lastT ? (t - this.lastT) / 1000 : 1 / 60;
      this.lastT = t;
      this.tick.advance(Math.min(dt, 0.25));
      if (this.tick.isResolving()) this.raf = requestAnimationFrame(loop);
      else {
        this.raf = null;
        this.bump();
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Phones kill backgrounded apps: call on AppState 'background'. */
  saveNow(): Promise<boolean> {
    if (!this.persist) return Promise.resolve(true);
    return saveLocal(this.world);
  }

  async abandon(): Promise<void> {
    this.stopLoop();
    await deleteLocal().catch(() => {});
  }

  /** Units of every colony on one hex/layer (for the selection panel). */
  unitsAt(h: Hex, layer: Layer) {
    return this.world.colonyList().flatMap((c) =>
      c.living().filter((m) => m.q === h.q && m.r === h.r && m.layer === layer).map((m) => ({ colony: c, member: m })),
    );
  }

  stop() {
    this.friendUnsub?.();
    this.friendUnsub = null;
    this.stopLoop();
  }

  private resolveFriendTurn(): void {
    this.sim.runTurn();
    this.tick.tickIndex = this.world.tick;
  }

  private noteVictory(): void {
    const before = this.world.winner;
    checkVictory(this.world);
    if (this.world.winner && !before) this.events.emit('victory', this.world.winner);
  }

  private stopLoop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  bump() {
    this.version += 1;
    this.events.emit('changed', this.version);
  }
}
