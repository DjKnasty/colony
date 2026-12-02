/**
 * Simulation: pure game-rules driver. One onTick() resolves ONE turn phase
 * (GDD 3.1) and advances world.phase; after DUSK the turn number bumps.
 * No React / platform deps, so it runs in jest (incl. headless AI-vs-AI).
 *
 * Turn = the player's planning (instant orders, full MP) + End Turn, which runs:
 *  DAWN     upkeep, brood hatch, eggs, healing, gardens, scent decay, events
 *  COLONY   queued orders, AI planning (orders), research
 *  FORAGE   haul, muster, explore, then convert food at enabled nests
 *  CONFLICT siege status, victory check
 *  DUSK     report, victory, MP reset
 */
import { advanceProduction, layingSite } from './production';
import { runAutopilot } from './autopilot';
import { runMemberPhase } from './behaviors';
import { Colony, regenNode } from './entities';
import { Emitter } from './events';
import { techSum } from './effects';
import { Amounts, LARVAE, TurnFlow } from './ledger';
import { resetMovement } from './movement';
import { convertFood, healMembers, isBesieged, layEggs, tendGardens } from './nest';
import { applyPendingOrders } from './orders';
import { Phase } from './phases';
import { advanceResearch } from './research';
import { planAI } from './systems/ai';
import { rollWorldEvents } from './systems/events';
import { applyTraitsDawn } from './systems/traits';
import { spreadAndDecayScent } from './systems/scent';
import { applyUpkeep } from './systems/upkeep';
import { checkVictory } from './systems/victory';
import type { LogEntry, World } from './world';
import { spawnNodes } from './worldFactory';

export interface ColonyReport {
  hatched: string[];
  died: string[];
  laid: number;
  research: string[];
  gathered: number;
  garden: number;
  besieged: boolean;
  totals?: Amounts;
  flow?: TurnFlow;
  population?: number;
  castes?: Record<string, number>;
}
export interface TurnReport {
  turn: number;
  /** Older mid-turn saves omitted prior phase counters and ledger flow. */
  partial?: boolean;
  colonies: Record<string, ColonyReport>;
  log: LogEntry[];
  winner: string | null;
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
  report: TurnReport = { turn: 0, colonies: {}, log: [], winner: null };

  constructor(public world: World) {
    if (world.activeReport) {
      this.report = world.activeReport;
      for (const c of world.colonyList()) {
        const flow = this.report.colonies[c.id]?.flow;
        if (flow) c.ledger.turnFlow = flow;
      }
    } else if (world.phase !== Phase.DAWN) {
      this.prepareTurn();
      this.report.partial = true;
      for (const c of world.colonyList()) this.initColonyReport(c);
    }
  }

  /** Also records an End Turn accepted just before the phone backgrounds at Dawn. */
  prepareTurn(): void {
    this.report = { turn: this.world.turn, colonies: {}, log: [], winner: null };
    this.world.activeReport = this.report;
  }

  private initColonyReport(c: Colony): void {
    this.report.colonies[c.id] = {
      hatched: [], died: [], laid: 0, research: [], gathered: 0, garden: 0,
      besieged: false, flow: c.ledger.turnFlow,
    };
  }

  addPhaseHook(phase: Phase, hook: PhaseHook): void {
    this.hooks[phase].push(hook);
  }

  /** Connect to TickSystem 'ticked'. */
  onTick = (tickIndex: number): void => {
    const w = this.world;
    w.tick = tickIndex;
    const phase = w.phase;
    if (phase === Phase.DAWN) this.beginTurn();
    if (!w.winner) {
      switch (phase) {
        case Phase.DAWN: this.phaseDawn(); break;
        case Phase.COLONY: this.phaseColony(); break;
        case Phase.FORAGE: this.phaseForage(); break;
        case Phase.CONFLICT: this.phaseConflict(); break;
        case Phase.DUSK: break;
      }
    }
    if (phase === Phase.DUSK) this.phaseDusk();
    for (const h of this.hooks[phase]) h(this);
    const finished = w.turn;
    if (phase === Phase.DUSK) {
      delete w.activeReport;
      w.turn += 1;
      w.stateVersion += 1;
      w.phase = Phase.DAWN;
    } else {
      w.phase = (phase + 1) as Phase;
    }
    this.events.emit('phaseResolved', finished, phase);
    if (phase === Phase.DUSK) this.events.emit('turnEnded', finished, this.report);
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
    if (!this.world.activeReport) this.prepareTurn();
    for (const c of this.world.colonyList()) {
      c.ledger.quantize();
      c.ledger.resetTurnFlow();
      this.initColonyReport(c);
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
    const w = this.world;
    applyTraitsDawn(w);
    for (const c of w.colonyList()) {
      if (c.eliminated) continue;
      const r = this.report.colonies[c.id];
      // Upkeep first (stored food is siege endurance), then brood.
      for (const dead of applyUpkeep(c, isBesieged(w, c))) {
        this.events.emit('memberDied', c.id, dead, 'starvation');
        r.died.push(dead);
      }
      for (const casteId of c.matureBrood()) {
        this.events.emit('memberHatched', c.id, casteId);
        r.hatched.push(casteId);
      }
      r.laid = layEggs(c, layingSite(w, c));
      healMembers(w, c);
      const g = tendGardens(c);
      r.garden = g.protein + g.sugar;
    }
    this.membersPhase(Phase.DAWN);
    spreadAndDecayScent(w);
    rollWorldEvents(w);
    spawnNodes(w);
    for (const n of Object.values(w.nodes)) {
      regenNode(n);
      // Aphid Herding: sugar sources regrow faster for whoever herds them
      if (n.type === 'sugar') {
        const bonusRegen = Math.max(0, ...w.colonyList().map((c) => techSum(c, 'node_regen')));
        if (bonusRegen) n.amount = Math.min(n.max, n.amount + bonusRegen * 0.5);
      }
    }
    this.checkWinner();
  }

  private phaseColony(): void {
    applyPendingOrders(this.world);
    planAI(this.world);
    advanceProduction(this.world, (id, casteId) => {
      this.events.emit('memberHatched', id, casteId);
      this.report.colonies[id].hatched.push(casteId);
    });
    this.membersPhase(Phase.COLONY);
    const done = advanceResearch(this.world);
    for (const id in done) {
      this.report.colonies[id].research.push(...done[id]);
    }
    this.checkWinner();
  }

  private phaseForage(): void {
    const got = runAutopilot(this.world);
    for (const colony of this.world.colonyList()) if (!colony.eliminated) convertFood(this.world, colony);
    for (const id in got) if (this.report.colonies[id]) this.report.colonies[id].gathered = got[id];
    this.membersPhase(Phase.FORAGE);
  }

  private phaseConflict(): void {
    for (const c of this.world.colonyList()) {
      if (c.eliminated) continue;
      const b = isBesieged(this.world, c);
      this.report.colonies[c.id].besieged = b;
      if (b) this.world.logEvent({ kind: 'event', colonies: [c.id], text: `${c.faction.name}' entrance is besieged: no food gets in.` });
    }
    this.membersPhase(Phase.CONFLICT);
    this.checkWinner();
  }

  private phaseDusk(): void {
    const w = this.world;
    this.membersPhase(Phase.DUSK);
    this.checkWinner();
    for (const c of w.colonyList()) {
      this.fillReport(c);
      c.prune();
    }
    this.report.log = w.log;
    this.report.winner = w.winner;
    w.log = [];
    resetMovement(w);
  }

  private checkWinner(): void {
    const before = this.world.winner;
    const winner = checkVictory(this.world);
    if (winner && !before) this.events.emit('victory', winner);
  }

  private fillReport(c: Colony): void {
    const r = this.report.colonies[c.id] ?? (this.report.colonies[c.id] = { hatched: [], died: [], laid: 0, research: [], gathered: 0, garden: 0, besieged: false });
    r.totals = c.ledger.totals();
    r.flow = JSON.parse(JSON.stringify(c.ledger.turnFlow));
    r.population = c.living().length;
    r.castes = c.countByCaste();
    void LARVAE;
  }
}
