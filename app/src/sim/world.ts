/**
 * World: the complete, serializable state of one match (port of entities/world.gd).
 * Save/load and multiplayer sync are just world.toJSON() / World.fromJSON().
 */
import { Colony, ResourceNode } from './entities';
import { Hex, Layer, distance, eq } from './hex';
import { PROTEIN, SUGAR } from './ledger';
import { HexMap } from './map';
import { Order } from './orders';
import { Phase } from './phases';

export const SCHEMA_VERSION = 1;

export class World {
  /** Supabase games.id once synced ("" = local only) */
  gameId = '';
  seed = 0;
  turn = 1;
  phase: Phase = Phase.DAWN;
  tick = 0;
  /** bumps every resolved turn (optimistic concurrency for cloud saves) */
  stateVersion = 0;
  map = new HexMap();
  colonies: Record<string, Colony> = {};
  nodes: Record<string, ResourceNode> = {};
  /** Orders queued by players/AI this turn, applied in the COLONY phase. Same shape as Supabase turn_actions.payload. */
  pendingOrders: Order[] = [];
  /** Set by the victory check (extension point); null while the match is running. */
  winner: string | null = null;

  colonyList(): Colony[] {
    return Object.values(this.colonies);
  }

  nodesAt(c: Hex, layer: Layer): ResourceNode[] {
    return Object.values(this.nodes).filter((n) => n.q === c.q && n.r === c.r && n.layer === layer);
  }

  colonyAtEntrance(c: Hex): Colony | undefined {
    return this.colonyList().find((col) => eq(col.entrance, c));
  }

  /** Worker targeting stub: nearest non-empty node, preferring the food type the colony is shortest on. */
  findNodeFor(colony: Colony): ResourceNode | undefined {
    const want = colony.ledger.get(PROTEIN) < colony.ledger.get(SUGAR) ? PROTEIN : SUGAR;
    let best: ResourceNode | undefined;
    let bestScore = Infinity;
    for (const n of Object.values(this.nodes)) {
      if (n.amount <= 0) continue;
      let score = distance(colony.entrance, n);
      if (n.type !== want) score += 3;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  toJSON() {
    return {
      schema_version: SCHEMA_VERSION, game_id: this.gameId, seed: this.seed,
      turn: this.turn, phase: this.phase, tick: this.tick, state_version: this.stateVersion,
      map: this.map.toJSON(),
      colonies: this.colonyList().map((c) => c.toJSON()),
      resource_nodes: Object.values(this.nodes).map((n) => ({ ...n })),
      pending_orders: JSON.parse(JSON.stringify(this.pendingOrders)),
      winner: this.winner,
    };
  }

  static fromJSON(d: WorldJSON): World {
    // TODO: migrate older schema_version payloads here.
    const w = new World();
    w.gameId = d.game_id ?? '';
    w.seed = d.seed ?? 0;
    w.turn = d.turn ?? 1;
    w.phase = d.phase ?? Phase.DAWN;
    w.tick = d.tick ?? 0;
    w.stateVersion = d.state_version ?? 0;
    w.map = HexMap.fromJSON(d.map);
    for (const cd of d.colonies ?? []) {
      const c = Colony.fromJSON(cd);
      w.colonies[c.id] = c;
    }
    w.pendingOrders = JSON.parse(JSON.stringify(d.pending_orders ?? []));
    for (const n of d.resource_nodes ?? []) w.nodes[n.id] = { ...n };
    w.winner = d.winner ?? null;
    return w;
  }
}

export type WorldJSON = ReturnType<World['toJSON']>;
