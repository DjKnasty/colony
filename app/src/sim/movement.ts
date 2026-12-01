/**
 * Basic unit movement (M1 slice, kept minimal so it can be extended).
 *
 * A "group" is all of one colony's living members on one hex + layer (the same
 * grouping the map draws as one formation). Each member has movement points
 * (MP) per turn = caste `move_points` if present, else caste `speed`
 * (data/castes.json). A group moves at the pace of its slowest member.
 *
 * Rules:
 *  - Surface: enter any tile whose biome move_cost < 99; cost = destination move_cost.
 *  - Underground: only excavated tiles (tunnel/chamber); cost = destination move_cost.
 *  - Entrance tiles link the layers: switching layer on an entrance costs 1 MP.
 *  - Hexes holding another colony's units block movement (combat comes later).
 *  - MP spent is stored in member.data.mp_used and reset at the start of every turn.
 *  - Moved members get data.hold = true, so role autopilots (forage jumps, scout
 *    wander) stop teleporting them; workers on hold forage the node they stand on.
 *
 * Movement is an INSTANT order (plain data, applied immediately for feedback and
 * also registered in ORDER_HANDLERS so a replayed action log reproduces it):
 *   { colony, type: 'move_group', payload: { from: {q,r,layer}, to: {q,r,layer} } }
 * EXTENSION POINTS: zone of control, scent-trail move bonus, attack-on-move,
 * per-path animation (findPath returns the steps), fog of war.
 */
import { casteExtra } from './defs';
import { Colony, ColonyMember, MemberState, memberDef } from './entities';
import { Hex, Layer, key, neighbors } from './hex';
import { biomes } from './defs';
import { Order, registerOrder } from './orders';
import type { World } from './world';

export const IMPASSABLE = 99;
export const LAYER_SWITCH_COST = 1;

export interface HexOnLayer extends Hex {
  layer: Layer;
}
export const hkey = (h: HexOnLayer) => `${h.layer}:${h.q},${h.r}`;

export function maxMP(m: ColonyMember): number {
  const d = memberDef(m);
  return Number(casteExtra<number>(d, 'move_points', d.speed));
}

export function mpLeft(m: ColonyMember): number {
  return Math.max(0, maxMP(m) - Number(m.data.mp_used ?? 0));
}

/** One colony's living members on a hex + layer. */
export function groupAt(colony: Colony, at: HexOnLayer): ColonyMember[] {
  return colony.living().filter((m) => m.q === at.q && m.r === at.r && m.layer === at.layer);
}

export function groupMP(group: ColonyMember[]): number {
  return group.length ? Math.min(...group.map(mpLeft)) : 0;
}

/** Cost to step onto `to`, or Infinity if not enterable by `colony`. */
export function stepCost(world: World, colony: Colony, to: HexOnLayer): number {
  const t = world.map.get(to, to.layer);
  if (!t) return Infinity;
  if (to.layer === Layer.UNDERGROUND && t.f === '') return Infinity;
  const cost = biomes[t.biome]?.move_cost ?? 1;
  if (cost >= IMPASSABLE) return Infinity;
  if (occupiedByOther(world, colony, to)) return Infinity;
  return cost;
}

function occupiedByOther(world: World, colony: Colony, at: HexOnLayer): boolean {
  return world.colonyList().some((c) => c.id !== colony.id && groupAt(c, at).length > 0);
}

/** Neighbors on the same layer plus the other layer when standing on an entrance. */
function edges(world: World, from: HexOnLayer): { to: HexOnLayer; extra: number | null }[] {
  const out: { to: HexOnLayer; extra: number | null }[] = neighbors(from).map((n) => ({ to: { ...n, layer: from.layer }, extra: null }));
  if (world.map.get(from, from.layer)?.entrance) {
    const other = from.layer === Layer.SURFACE ? Layer.UNDERGROUND : Layer.SURFACE;
    out.push({ to: { q: from.q, r: from.r, layer: other }, extra: LAYER_SWITCH_COST });
  }
  return out;
}

/**
 * Dijkstra over both layers. Returns hkey -> {cost, prev} for every hex the
 * group can reach with `mp` points (the start hex is excluded).
 */
export function reachable(world: World, colony: Colony, from: HexOnLayer, mp: number): Map<string, { at: HexOnLayer; cost: number; prev: string }> {
  const best = new Map<string, { at: HexOnLayer; cost: number; prev: string }>();
  best.set(hkey(from), { at: from, cost: 0, prev: '' });
  const open: { at: HexOnLayer; cost: number }[] = [{ at: from, cost: 0 }];
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const cur = open.shift()!;
    if (cur.cost > (best.get(hkey(cur.at))?.cost ?? Infinity)) continue;
    for (const e of edges(world, cur.at)) {
      const c = e.extra ?? stepCost(world, colony, e.to);
      // layer switch: destination must still be enterable (excavated / not blocked)
      if (e.extra !== null && !Number.isFinite(stepCost(world, colony, e.to))) continue;
      const total = cur.cost + c;
      if (!Number.isFinite(total) || total > mp) continue;
      const k = hkey(e.to);
      if (total < (best.get(k)?.cost ?? Infinity)) {
        best.set(k, { at: e.to, cost: total, prev: hkey(cur.at) });
        open.push({ at: e.to, cost: total });
      }
    }
  }
  best.delete(hkey(from));
  return best;
}

export type MoveResult = { ok: true; cost: number; moved: number } | { ok: false; error: string };

/** Validate + apply a group move. Deterministic; used by the instant order and replays. */
export function moveGroup(world: World, colonyId: string, from: HexOnLayer, to: HexOnLayer): MoveResult {
  const colony = world.colonies[colonyId];
  if (!colony) return { ok: false, error: 'unknown colony' };
  const group = groupAt(colony, from);
  if (!group.length) return { ok: false, error: 'no group there' };
  const mp = groupMP(group);
  const r = reachable(world, colony, from, mp).get(hkey(to));
  if (!r) return { ok: false, error: 'out of range' };
  for (const m of group) {
    m.q = to.q;
    m.r = to.r;
    m.layer = to.layer;
    m.data.mp_used = Number(m.data.mp_used ?? 0) + r.cost;
    m.data.hold = true;
    if (m.state === MemberState.NURSING || m.state === MemberState.FORAGING || m.state === MemberState.IDLE) {
      m.state = MemberState.MOVING;
    }
  }
  return { ok: true, cost: r.cost, moved: group.length };
}

/** Called at the start of every turn (DAWN). */
export function resetMovement(world: World): void {
  for (const c of world.colonyList()) for (const m of c.members) delete m.data.mp_used;
}

export function moveOrder(colony: string, from: HexOnLayer, to: HexOnLayer): Order {
  return { colony, type: 'move_group', payload: { from: { ...from }, to: { ...to } } };
}

registerOrder('move_group', (world, colony, p) => {
  moveGroup(world, colony.id, p.from as HexOnLayer, p.to as HexOnLayer);
});

/** Instant orders run immediately (UI feedback) instead of waiting for the COLONY phase. */
export function executeInstantOrder(world: World, order: Order): MoveResult {
  if (order.type !== 'move_group') return { ok: false, error: `not an instant order: ${order.type}` };
  return moveGroup(world, order.colony, order.payload.from as HexOnLayer, order.payload.to as HexOnLayer);
}

