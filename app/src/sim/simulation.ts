/**
 * Simulation: pure game-rules driver (port of systems/simulation.gd).
 * One onTick() resolves ONE turn phase (GDD 3.1) and advances world.phase;
 * after DUSK the turn number bumps. No React / platform deps, so it runs in
 * jest and could run server-side (Supabase Edge Function) for authoritative MP.
 */
import { runMemberPhase } from './behaviors';
import { Colony, regenNode } from './entities';
import { Emitter } from './events';
import { Amounts, LARVAE, TurnFlow } from './ledger';
import { resetMovement } from './movement';
import { applyPendingOrders } from './orders';
import { Phase } from './phases';
import { planAI } from './systems/ai';
import { spreadAndDecayScent } from './systems/scent';
import { advanceResearch, checkVictory, resolveConflict, rollWorldEvents } from './systems/stubs';
import { applyUpkeep } from './systems/upkeep';
import type { World } from './world';

export interface ColonyReport {
  hatched: string[];
  died: string[];
  laid: number;
  totals?: Amounts;
  flow?: TurnFlow;
  population?: number;
  castes?: Record<string, number>;
}
export interface TurnReport {
  turn: number;
  colonies: Record<string, ColonyReport>;
}

export type SimEvents = {
  phaseResolved: [turn: number, phase: Phase];
  turnStarted: [turn: number];
  turnEnded: [turn: number, report: TurnReport];
  memberHatched: [colonyId: string, casteId: string];
  memberDied: [colonyId: string, casteId: string, cause: string];
  victory: [colonyId: string];
};

export type PhaseHook = (sim: Simulation) => void;

export class Simulation {
  readonly events = new Emitter<SimEvents>();
  /** EXTENSION POINT: extra systems per phase, run after the built-ins. */
  readonly hooks: Record<Phase, PhaseHook[]> = { 0: [], 1: [], 2: [], 3: [], 4: [] };
  report: TurnReport = { turn: 0, colonies: {} };

  constructor(public world: World) {}

  addPhaseHook(phase: Phase, hook: PhaseHook): void {
    this.hooks[phase].push(hook);
  }

  /** Connect to TickSystem 'ticked'. */
  onTick = (tickIndex: number): void => {
    const w = this.world;
    w.tick = tickIndex;
    const phase = w.phase;
    if (phase === Phase.DAWN) this.beginTurn();
    switch (phase) {
      case Phase.DAWN: this.phaseDawn(); break;
      case Phase.COLONY: this.phaseColony(); break;
      case Phase.FORAGE: this.phaseForage(); break;
      case Phase.CONFLICT: this.phaseConflict(); break;
      case Phase.DUSK: this.phaseDusk(); break;
    }
    for (const h of this.hooks[phase]) h(this);
    this.events.emit('phaseResolved', w.turn, phase);
    if (phase === Phase.DUSK) {
      const finished = w.turn;
      w.turn += 1;
      w.stateVersion += 1;
      w.phase = Phase.DAWN;
      this.events.emit('turnEnded', finished, this.report);
    } else {
      w.phase = (phase + 1) as Phase;
    }
  };

  /** Resolve phases until the current turn ends (tests, AI fast-forward). */
  runTurn(): void {
    const start = this.world.turn;
    while (this.world.turn === start) this.onTick(this.world.tick + 1);
  }

  /** Queue an order (local player, AI, or replayed from Supabase turn_actions). */
  submitOrder(order: { colony: string; type: string; payload: Record<string, unknown> }): void {
    this.world.pendingOrders.push(order);
  }

  // ---------------------------------------------------------------------------
  private beginTurn(): void {
    this.report = { turn: this.world.turn, colonies: {} };
    resetMovement(this.world);
    for (const c of this.world.colonyList()) {
      c.ledger.quantize();
      c.ledger.resetTurnFlow();
      this.report.colonies[c.id] = { hatched: [], died: [], laid: 0 };
    }
    this.events.emit('turnStarted', this.world.turn);
  }

  private membersPhase(phase: Phase): void {
    for (const c of this.world.colonyList()) {
      const ctx = { world: this.world, colony: c, turn: this.world.turn };
      for (const m of c.living()) runMemberPhase(m, phase, ctx);
    }
  }

  private phaseDawn(): void {
    for (const c of this.world.colonyList()) {
      // Upkeep first (stored food is siege endurance), then brood.
      for (const dead of applyUpkeep(c)) {
        this.events.emit('memberDied', c.id, dead, 'starvation');
        this.report.colonies[c.id].died.push(dead);
      }
      for (const casteId of c.matureBrood()) {
        this.events.emit('memberHatched', c.id, casteId);
        this.report.colonies[c.id].hatched.push(casteId);
      }
    }
    this.membersPhase(Phase.DAWN); // queen lays eggs here
    for (const c of this.world.colonyList()) {
      this.report.colonies[c.id].laid = Math.trunc(c.ledger.turnFlow.income[LARVAE] ?? 0);
    }
    spreadAndDecayScent(this.world);
    rollWorldEvents(this.world);
    for (const n of Object.values(this.world.nodes)) regenNode(n);
  }

  private phaseColony(): void {
    applyPendingOrders(this.world);
    planAI(this.world); // AI + autopilot for empty brood queues
    applyPendingOrders(this.world);
    this.membersPhase(Phase.COLONY);
    advanceResearch(this.world);
  }

  private phaseForage(): void {
    this.membersPhase(Phase.FORAGE);
    // TODO(movement): unit columns move on both layers; trails laid here.
  }

  private phaseConflict(): void {
    this.membersPhase(Phase.CONFLICT);
    resolveConflict(this.world);
  }

  private phaseDusk(): void {
    this.membersPhase(Phase.DUSK);
    for (const c of this.world.colonyList()) this.fillReport(c);
    const winner = checkVictory(this.world);
    if (winner && !this.world.winner) {
      this.world.winner = winner;
      this.events.emit('victory', winner);
    }
  }

  private fillReport(c: Colony): void {
    const r = this.report.colonies[c.id];
    r.totals = c.ledger.totals();
    r.flow = JSON.parse(JSON.stringify(c.ledger.turnFlow));
    r.population = c.living().length;
    r.castes = c.countByCaste();
  }
}
