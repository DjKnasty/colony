/**
 * Role behaviors (ports of entities/members/*.gd). Called once per phase for
 * every living member. EXTENSION POINT: replace or wrap a role with
 * registerBehavior('soldier', fn) or add caste-specific logic via CasteDef tags.
 */
import { casteExtra, hasTag } from './defs';
import { Colony, ColonyMember, MemberState, harvestNode, memberDef, memberRole, placeMember } from './entities';
import { DIRECTIONS, Layer, add } from './hex';
import { LARVAE } from './ledger';
import { Phase } from './phases';
import { hashString } from './rng';
import type { World } from './world';

export interface MemberCtx {
  world: World;
  colony: Colony;
  turn: number;
}
export type Behavior = (m: ColonyMember, phase: Phase, ctx: MemberCtx) => void;

/** Queen: lays eggs each Dawn (each egg costs egg_cost, becomes 1 larva). */
export function layEggs(m: ColonyMember, colony: Colony): number {
  const def = memberDef(m);
  const perTurn = casteExtra<number>(def, 'eggs_per_turn', 1);
  const eggCost = casteExtra<Record<string, number>>(def, 'egg_cost', {});
  let laid = 0;
  for (let i = 0; i < perTurn; i++) {
    if (colony.larvaeCap > 0 && colony.ledger.get(LARVAE) >= colony.larvaeCap) break;
    if (!colony.ledger.spend(eggCost, 'eggs')) break;
    colony.ledger.add(LARVAE, 1, 'eggs');
    laid += 1;
  }
  return laid;
}

const royal: Behavior = (m, phase, ctx) => {
  // TODO(GDD 5): queen death -> nest chaos under Queen's Court; polygyne support.
  if (phase === Phase.DAWN) layEggs(m, ctx.colony);
};

/** Workers gather in FORAGE. Stub: jump to the best node and harvest (no pathing yet). */
const worker: Behavior = (m, phase, ctx) => {
  if (phase !== Phase.FORAGE) return;
  if (m.state === MemberState.NURSING || m.state === MemberState.GUARDING) return;
  if (m.data.hold) {
    // player-moved: forage only the node it stands on (no teleporting)
    const here = ctx.world.nodesAt(m, m.layer).find((n) => n.amount > 0);
    if (here) {
      m.state = MemberState.FORAGING;
      ctx.colony.ledger.add(here.type, harvestNode(here, casteExtra<number>(memberDef(m), 'gather_per_turn', 1)), 'forage');
    }
    return;
  }
  const node = ctx.world.findNodeFor(ctx.colony);
  if (!node) {
    m.state = MemberState.IDLE;
    return;
  }
  m.state = MemberState.FORAGING;
  m.target = node.id;
  placeMember(m, node, node.layer); // visual stand-in for a forage trip
  const got = harvestNode(node, casteExtra<number>(memberDef(m), 'gather_per_turn', 1));
  ctx.colony.ledger.add(node.type, got, 'forage');
};

/** Soldiers: newly hatched ones march up and guard beside the entrance. */
const soldier: Behavior = (m, phase, ctx) => {
  if (phase === Phase.COLONY && m.state === MemberState.IDLE && !m.data.hold) {
    m.state = MemberState.GUARDING;
    placeMember(m, add(ctx.colony.entrance, DIRECTIONS[1]), Layer.SURFACE);
  }
  // CONFLICT hooks go through systems/conflict.ts (swarm_sting_bonus etc.).
};

/** Scouts: deterministic wander, one hex per turn (same result on every client). */
const scout: Behavior = (m, phase, ctx) => {
  if (phase !== Phase.FORAGE || m.data.hold) return;
  m.state = MemberState.MOVING;
  const h = hashString(`${m.id}:${ctx.turn}`);
  const nxt = add(m, DIRECTIONS[h % 6]);
  const t = ctx.world.map.get(nxt, Layer.SURFACE);
  if (t && t.biome !== 'puddle') placeMember(m, nxt, Layer.SURFACE);
};

export const BEHAVIORS: Record<string, Behavior> = {
  royal,
  worker,
  soldier,
  specialist: soldier,
  scout,
};

export function registerBehavior(role: string, b: Behavior): void {
  BEHAVIORS[role] = b;
}

export function runMemberPhase(m: ColonyMember, phase: Phase, ctx: MemberCtx): void {
  if (phase === Phase.DAWN) m.age += 1;
  const b = BEHAVIORS[memberRole(m)];
  if (b) b(m, phase, ctx);
}

export { hasTag };
