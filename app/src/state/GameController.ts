/**
 * GameController: owns the World, Simulation and TickSystem for the running
 * match (port of core/game_manager.gd). Drives the clock from
 * requestAnimationFrame while a turn resolves, autosaves every turn, and
 * exposes a version counter the UI subscribes to. UI never mutates the world:
 * it calls submitOrder() / endTurn().
 *
 * EXTENSION POINT (multiplayer): instead of resolving locally in endTurn(),
 * submit 'end_turn' to Supabase turn_actions and resolve once every seat has ended.
 */
import { Emitter } from '../sim/events';
import {
  Hex, HexOnLayer, Layer, MoveResult, Simulation, TickMode, TickSystem, TurnReport, World,
  executeInstantOrder, groupAt, groupMP, moveOrder, newMatch, reachable,
} from '../sim';
import { loadLocal, saveAll, saveLocal } from '../net/saveService';

export type GameEvents = {
  changed: [version: number];
  turnEnded: [report: TurnReport];
  victory: [colonyId: string];
};

export const MAP_RADIUS = 7;
export const TICK_RATE = 6; // phases per second while a turn resolves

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

  static async boot(): Promise<GameController> {
    const g = new GameController();
    const saved = await loadLocal();
    g.start(saved ?? newMatch(1337, MAP_RADIUS));
    return g;
  }

  start(world: World): void {
    this.stopLoop();
    this.world = world;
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
    this.bump();
  }

  newGame(seed = (Date.now() % 100000) + 1): void {
    this.start(newMatch(seed, MAP_RADIUS));
    saveLocal(this.world).catch(() => {});
  }

  get localColony() {
    return this.world.colonies[this.localColonyId];
  }

  get resolving(): boolean {
    return this.tick.isResolving();
  }

  /** Queue an order for the local colony; applied in the next COLONY phase. */
  submitOrder(type: string, payload: Record<string, unknown> = {}): void {
    this.sim.submitOrder({ colony: this.localColonyId, type, payload });
    this.bump();
  }

  /** Local colony's group on a hex (empty array if none). */
  localGroupAt(at: HexOnLayer) {
    return groupAt(this.localColony, at);
  }

  /** Hexes (any layer) the local group at `at` can still reach this turn. */
  reachableFrom(at: HexOnLayer): HexOnLayer[] {
    const g = this.localGroupAt(at);
    const mp = groupMP(g);
    if (!g.length || mp <= 0) return [];
    return [...reachable(this.world, this.localColony, at, mp).values()].map((v) => v.at);
  }

  /** Instant order: move the local group now (plain-data order, replayable via ORDER_HANDLERS). */
  moveGroup(from: HexOnLayer, to: HexOnLayer): MoveResult {
    if (this.resolving) return { ok: false, error: 'turn resolving' };
    const res = executeInstantOrder(this.world, moveOrder(this.localColonyId, from, to));
    // TODO(MP): also submitAction(gameId, turn, seq, order) to Supabase turn_actions.
    if (res.ok) this.bump();
    return res;
  }

  endTurn(): void {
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
    return saveLocal(this.world);
  }

  /** Units of every colony on one hex/layer (for the selection panel). */
  unitsAt(h: Hex, layer: Layer) {
    return this.world.colonyList().flatMap((c) =>
      c.living().filter((m) => m.q === h.q && m.r === h.r && m.layer === layer).map((m) => ({ colony: c, member: m })),
    );
  }

  private stopLoop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  private bump() {
    this.version += 1;
    this.events.emit('changed', this.version);
  }
}
