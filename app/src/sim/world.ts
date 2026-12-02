/**
 * World: the complete, serializable state of one match (port of entities/world.gd).
 * Save/load and multiplayer sync are just world.toJSON() / World.fromJSON().
 */
import { Colony, ResourceNode, structuredCloneJSON } from './entities';
import { Hex, Layer, eq } from './hex';
import { HexMap } from './map';
import { Order } from './orders';
import type { TurnReport } from './simulation';
import { Phase } from './phases';

/** 3 = M1 gameplay + 2-5 colonies. Older saves are from pre-gameplay builds and are not loaded. */
export const SCHEMA_VERSION = 3;

export interface LogEntry {
  turn: number;
  /** battle | event | victory | info */
  kind: string;
  /** colony ids involved (empty = everyone) */
  colonies: string[];
  text: string;
}

export class World {
  /** Supabase games.id once synced ("" = local only) */
  gameId = '';
  seed = 0;
  turn = 1;
  phase: Phase = Phase.DAWN;
  tick = 0;
  /** Exists from End Turn until Dusk commits. phase points to the next phase to run. */
  activeReport?: TurnReport;
  /** bumps every resolved turn (optimistic concurrency for cloud saves) */
  stateVersion = 0;
  map = new HexMap();
  colonies: Record<string, Colony> = {};
  nodes: Record<string, ResourceNode> = {};
  /** Orders queued by players/AI this turn, applied in the COLONY phase. Same shape as Supabase turn_actions.payload. */
  pendingOrders: Order[] = [];
  /** Set by the victory check (extension point); null while the match is running. */
  winner: string | null = null;
  /** 'domination' | 'score' | 'draw' */
  winReason = '';
  /** world-level counters (event cooldowns) */
  flags: Record<string, number> = {};
  /** what happened since the last turn report (battles, events); moved into the report at DUSK */
  log: LogEntry[] = [];

  get turnInProgress(): boolean {
    return this.phase !== Phase.DAWN || !!this.activeReport;
  }

  logEvent(e: Omit<LogEntry, 'turn'>): void {
    this.log.push({ turn: this.turn, ...e });
  }

  colonyList(): Colony[] {
    return Object.values(this.colonies);
  }

  nodesAt(c: Hex, layer: Layer): ResourceNode[] {
    return Object.values(this.nodes).filter((n) => n.q === c.q && n.r === c.r && n.layer === layer);
  }

  colonyAtEntrance(c: Hex): Colony | undefined {
    return this.colonyList().find((col) => eq(col.entrance, c));
  }

  toJSON() {
    return {
      schema_version: SCHEMA_VERSION, game_id: this.gameId, seed: this.seed,
      turn: this.turn, phase: this.phase, tick: this.tick, state_version: this.stateVersion,
      ...(this.activeReport && { active_report: structuredCloneJSON(this.activeReport) }),
      map: this.map.toJSON(),
      colonies: this.colonyList().map((c) => c.toJSON()),
      resource_nodes: Object.values(this.nodes).map((n) => ({ ...n })),
      pending_orders: JSON.parse(JSON.stringify(this.pendingOrders)),
      winner: this.winner, win_reason: this.winReason,
      flags: { ...this.flags }, log: this.log.map((e) => ({ ...e, colonies: [...e.colonies] })),
    };
  }

  static fromJSON(d: WorldJSON): World {
    // Older payloads come from pre-gameplay builds: refuse them (the menu then offers New Game).
    if ((d.schema_version ?? 0) < SCHEMA_VERSION) throw new Error(`save schema ${d.schema_version} is too old`);
    const w = new World();
    w.gameId = d.game_id ?? '';
    w.seed = d.seed ?? 0;
    w.turn = d.turn ?? 1;
    w.phase = d.phase ?? Phase.DAWN;
    w.tick = d.tick ?? 0;
    if (d.active_report) w.activeReport = structuredCloneJSON(d.active_report);
    w.stateVersion = d.state_version ?? 0;
    w.map = HexMap.fromJSON(d.map);
    for (const cd of d.colonies ?? []) {
      const nursery = w.map.tiles(Layer.UNDERGROUND).find(t => t.owner === cd.id && t.chamber === 'nursery');
      const c = Colony.fromJSON(cd, nursery ?? cd.royal ?? cd.entrance);
      if (!cd.visited_surface) {
        // Legacy saves can establish current occupation, but cannot reconstruct past trips.
        for (const t of w.map.tiles(Layer.SURFACE)) if (t.entrance && t.owner === c.id) c.visit(t, t.layer);
        for (const m of c.living()) c.visit(m, m.layer);
      }
      w.colonies[c.id] = c;
    }
    w.pendingOrders = JSON.parse(JSON.stringify(d.pending_orders ?? []));
    for (const n of d.resource_nodes ?? []) w.nodes[n.id] = { ...n };
    w.winner = d.winner ?? null;
    w.winReason = d.win_reason ?? '';
    w.flags = { ...(d.flags ?? {}) };
    w.log = (d.log ?? []).map((e) => ({ ...e, colonies: [...e.colonies] }));
    return w;
  }
}

export type WorldJSON = ReturnType<World['toJSON']>;
