/**
 * GameController: owns the World, Simulation and TickSystem for the running
 * match. Drives the clock from requestAnimationFrame while a turn resolves,
 * autosaves every turn, and exposes a version counter the UI subscribes to.
 * UI never mutates the world: it runs orders (plain data) through order().
 *
 * EXTENSION POINT (multiplayer): log each order to Supabase turn_actions and
 * resolve once every seat has ended the turn.
 */
import { Emitter } from '../sim/events';
import {
  BattleResult, Hex, HexOnLayer, Layer, OrderResult, Simulation, TickMode, TickSystem, TurnReport, World,
  AILevel, AI_LEVELS, DEFAULT_COLONIES, attackTargets, checkVictory, makeSeats, executeInstantOrder, groupAt, groupMP, moversAt, newMatch, reachable, resolveAttack,
} from '../sim';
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
  /** Which colony this device controls. TODO(MP): derive from game_players seat. */
  localColonyId = 'col1';
  lastReport: TurnReport | null = null;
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
      saveAll(this.world).catch(() => {});
    });
    this.sim.events.on('victory', (id) => this.events.emit('victory', id));
    if (world.turnInProgress) {
      this.tick.requestEndTurn(world.phase);
      this.startLoop();
    }
    this.bump();
  }

  /** New single-player match: you + (colonies-1) AI rivals from the roster. */
  newGame(opts: NewGameOptions = {}, seed = (Date.now() % 100000) + 1): void {
    const seats = makeSeats(opts.faction ?? 'red_ants', opts.colonies ?? DEFAULT_COLONIES);
    const w = newMatch(seed, undefined, seats);
    w.flags.ai_level = Math.max(0, AI_LEVELS.indexOf(opts.aiLevel ?? 'normal'));
    this.start(w);
    saveLocal(this.world).catch(() => {});
  }

  /** UI-only preference stored with the match (no sim effect), e.g. hints_off */
  setUiFlag(key: string, value: number): void {
    this.world.flags[key] = value;
    saveLocal(this.world).catch(() => {});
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
  order(type: string, payload: Record<string, unknown> = {}): OrderResult {
    if (this.resolving) return { ok: false, error: 'turn resolving' };
    const res = executeInstantOrder(this.world, { colony: this.localColonyId, type, payload });
    // TODO(MP): also submitAction(gameId, turn, seq, order) to Supabase turn_actions.
    if (res.ok) {
      if (type === 'attack') {
        const before = this.world.winner;
        checkVictory(this.world);
        if (this.world.winner && !before) this.events.emit('victory', this.world.winner);
      }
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
    return [...reachable(this.world, this.localColony, at, mp, g).values()].map((v) => v.at);
  }

  targetsFrom(at: HexOnLayer, castes?: string[]): HexOnLayer[] {
    return attackTargets(this.world, this.localColony, at, castes);
  }

  preview(from: HexOnLayer, to: HexOnLayer, castes?: string[]): BattleResult {
    return resolveAttack(this.world, this.localColonyId, from, to, castes, true);
  }

  endTurn(): void {
    if (this.over || !this.tick.requestEndTurn()) return;
    this.sim.prepareTurn();
    this.startLoop();
    this.bump();
  }

  private startLoop(): void {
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
    this.stopLoop();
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
