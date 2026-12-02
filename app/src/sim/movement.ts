/**
 * Unit movement (M1 slice).
 *
 * A "group" is one colony's living members on one hex + layer (drawn as one
 * formation). Movement points (MP) per turn = caste `speed` (+ tech bonuses);
 * a group moves at its slowest member's pace. The queen (speed 0) never moves,
 * so selecting the Royal Chamber moves everyone else.
 *
 * Rules:
 *  - Surface: any tile with biome move_cost < 99 (puddles only with Living Structures).
 *  - Underground: only dug tiles (tunnel/chamber), any colony's.
 *  - Entrance tiles link the layers (switching costs 1 MP).
 *  - Hexes holding another colony's units block movement: attack them instead.
 *  - Scent trails: stepping onto your own trail (scent >= 1) discounts movement according to caste.
 *  - MP used is member.data.mp_used, reset at the end of every turn (DUSK).
 *  - A manual move sets job 'hold' (autopilots stop steering the group); groups
 *    with data.trail lay scent along the path (needs Pheromone Trails).
 *
 * Orders are plain data: { colony, type: 'move_group', payload: { from, to, castes? } }.
 */
import { biomes, casteExtra } from './defs';
import { bonus, hasEffect } from './effects';
import { Colony, ColonyMember, memberDef } from './entities';
import { jobOf } from './jobs';
import { Hex, Layer, key, neighbors } from './hex';
import { Order, OrderResult, registerOrder } from './orders';
import type { World } from './world';

export const IMPASSABLE = 99;
export const LAYER_SWITCH_COST = 1;
export const TRAIL_STRENGTH = 3;
export const TRAIL_MAX = 6;

export interface HexOnLayer extends Hex {
  layer: Layer;
}
export const hkey = (h: HexOnLayer) => `${h.layer}:${h.q},${h.r}`;
export const onLayer = (h: Hex, layer: Layer): HexOnLayer => ({ q: h.q, r: h.r, layer });

export function maxMP(m: ColonyMember, colony?: Colony): number {
  const d = memberDef(m);
  let mp = Number(casteExtra<number>(d, 'move_points', d.speed));
  if (mp <= 0 || !colony || d.role === 'worker') return mp;
  if (d.role === 'scout') mp += bonus(colony, 'worker_mp');
  if (d.role === 'soldier') mp += bonus(colony, 'soldier_mp');
  if (colony.flags.nomadic) mp += 1; // Army Ants on the march
  return mp;
}

export function mpLeft(m: ColonyMember, colony?: Colony): number {
  return Math.max(0, maxMP(m, colony) - Number(m.data.mp_used ?? 0));
}

/** One colony's living members on a hex + layer. */
export function groupAt(colony: Colony, at: HexOnLayer): ColonyMember[] {
  return colony.living().filter((m) => m.q === at.q && m.r === at.r && m.layer === at.layer);
}

/** The members that would move: mobile ones, optionally filtered by caste. */
export function moversAt(colony: Colony, at: HexOnLayer, castes?: string[], ids?: string[]): ColonyMember[] {
  return groupAt(colony, at).filter((m) => maxMP(m) > 0 && (!castes || castes.length === 0 || castes.includes(m.caste)) && (!ids || ids.includes(m.id)));
}

export function groupMP(group: ColonyMember[], colony?: Colony): number {
  const mobile = group.filter((m) => maxMP(m) > 0);
  return mobile.length ? Math.min(...mobile.map((m) => mpLeft(m, colony))) : 0;
}

export function enemyAt(world: World, colony: Colony, at: HexOnLayer): { colony: Colony; members: ColonyMember[] } | null {
  for (const c of world.colonyList()) {
    if (c.id === colony.id) continue;
    const g = groupAt(c, at);
    if (g.length) return { colony: c, members: g };
  }
  return null;
}

/** Terrain cost of entering `to` (ignores units), or Infinity. */
export function terrainCost(world: World, colony: Colony | null, to: HexOnLayer, trailRate?: number): number {
  const t = world.map.get(to, to.layer);
  if (!t) return Infinity;
  if (to.layer === Layer.UNDERGROUND && t.f === '') return Infinity;
  let cost = biomes[t.biome]?.move_cost ?? 1;
  if (cost >= IMPASSABLE) {
    if (colony && t.biome === 'puddle' && hasEffect(colony, 'cross_water')) cost = 2;
    else return Infinity;
  }
  if (colony && (t.scent[colony.id] ?? 0) >= 1) cost *= trailRate ?? (hasEffect(colony, 'trails') ? 0.5 : 1);
  return cost;
}

/** Cost to step onto `to`, or Infinity if not enterable by `colony` (enemy units block). */
export function stepCost(world: World, colony: Colony, to: HexOnLayer, trailRate?: number): number {
  const c = terrainCost(world, colony, to, trailRate);
  if (!Number.isFinite(c)) return c;
  if (enemyAt(world, colony, to)) return Infinity;
  return c;
}

/** Neighbors on the same layer plus the other layer when standing on an entrance. */
export function edges(world: World, from: HexOnLayer): { to: HexOnLayer; extra: number | null }[] {
  const out: { to: HexOnLayer; extra: number | null }[] = neighbors(from).map((n) => ({ to: { ...n, layer: from.layer }, extra: null }));
  if (world.map.get(from, from.layer)?.entrance) {
    const other = from.layer === Layer.SURFACE ? Layer.UNDERGROUND : Layer.SURFACE;
    out.push({ to: { q: from.q, r: from.r, layer: other }, extra: LAYER_SWITCH_COST });
  }
  return out;
}

/** Optional edge restrictions for orders with a specific exit or destination. */
export type TravelRoute = {
  goal: HexOnLayer;
  allows: (from: HexOnLayer, to: HexOnLayer, cost: number) => boolean;
};

export type Reach = Map<string, { at: HexOnLayer; cost: number; prev: string }>;

/** Repletes alternate one and two trail steps to maintain half a worker's trail speed. */
export function trailRate(m: ColonyMember, colony: Colony, turn: number): number {
  if (memberDef(m).role !== 'worker') return hasEffect(colony, 'trails') ? 0.5 : 1;
  return m.caste === 'replete' ? (turn % 2 ? 1 : 0.5) : 2 / 3;
}

/**
 * Dijkstra over both layers. Returns hkey -> {cost, prev} for every hex the
 * group can reach with `mp` points (the start hex is excluded).
 */
export function reachable(world: World, colony: Colony, from: HexOnLayer, mp: number, group = moversAt(colony, from), route?: TravelRoute): Reach {
  const rates = group.map(m => trailRate(m, colony, world.turn));
  const groupRate = rates.length ? Math.max(...rates) : 1;
  const best: Reach = new Map();
  best.set(hkey(from), { at: from, cost: 0, prev: '' });
  const open: { at: HexOnLayer; cost: number }[] = [{ at: from, cost: 0 }];
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const cur = open.shift()!;
    if (cur.cost > (best.get(hkey(cur.at))?.cost ?? Infinity)) continue;
    if (route && hkey(cur.at) === hkey(route.goal)) break;
    for (const e of edges(world, cur.at)) {
      const sc = stepCost(world, colony, e.to, groupRate);
      if (!Number.isFinite(sc)) continue;
      const cost = e.extra ?? sc;
      if (route && !route.allows(cur.at, e.to, cost)) continue;
      const total = cur.cost + cost;
      if (total > mp + 1e-9) continue;
      const k = hkey(e.to);
      if (total < (best.get(k)?.cost ?? Infinity) - 1e-9) {
        best.set(k, { at: e.to, cost: total, prev: hkey(cur.at) });
        open.push({ at: e.to, cost: total });
      }
    }
  }
  best.delete(hkey(from));
  return best;
}

/** Path (excluding start) to a hex in a reach map. */
export function pathTo(r: Reach, to: HexOnLayer): HexOnLayer[] {
  const out: HexOnLayer[] = [];
  let k = hkey(to);
  while (r.has(k)) {
    const e = r.get(k)!;
    out.unshift(e.at);
    k = e.prev;
  }
  return out;
}

/**
 * Travel-cost field to `target` over both layers, ignoring units (for AI and
 * autopilot long-range steering). Underground counts only dug tiles.
 */
export function distanceField(world: World, colony: Colony | null, target: HexOnLayer): Map<string, number> {
  const dist = new Map<string, number>();
  dist.set(hkey(target), 0);
  const open: { at: HexOnLayer; cost: number }[] = [{ at: target, cost: 0 }];
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const cur = open.shift()!;
    if (cur.cost > (dist.get(hkey(cur.at)) ?? Infinity)) continue;
    // cost of entering cur from a neighbor = terrain cost of cur
    const enter = hkey(cur.at) === hkey(target) ? 1 : terrainCost(world, colony, cur.at);
    for (const e of edges(world, cur.at)) {
      if (!Number.isFinite(terrainCost(world, colony, e.to))) continue;
      const total = cur.cost + (e.extra ?? enter);
      const k = hkey(e.to);
      if (total < (dist.get(k) ?? Infinity) - 1e-9) {
        dist.set(k, total);
        open.push({ at: e.to, cost: total });
      }
    }
  }
  return dist;
}

export function layTrail(world: World, colony: Colony, path: HexOnLayer[]): void {
  if (!hasEffect(colony, 'trails')) return;
  for (const h of path) {
    if (h.layer !== Layer.SURFACE) continue;
    const t = world.map.get(h, h.layer);
    if (t) t.scent[colony.id] = Math.min(TRAIL_MAX, (t.scent[colony.id] ?? 0) + TRAIL_STRENGTH);
  }
}

export type MoveResult = OrderResult & { cost?: number; moved?: number };

/** Validate + apply a group move. Deterministic; used by the instant order and replays. */
export function moveGroup(world: World, colonyId: string, from: HexOnLayer, to: HexOnLayer, castes?: string[], opts: { manual?: boolean; ids?: string[]; route?: TravelRoute } = { manual: true }): MoveResult {
  const colony = world.colonies[colonyId];
  if (!colony) return { ok: false, error: 'unknown colony' };
  const group = moversAt(colony, from, castes, opts.ids);
  if (!group.length) return { ok: false, error: 'no group there' };
  const mp = groupMP(group, colony);
  const r = reachable(world, colony, from, mp, group, opts.route);
  const dest = r.get(hkey(to));
  if (!dest) return { ok: false, error: 'out of range' };
  const path = [from, ...pathTo(r, to)];
  for (const h of path) colony.visit(h, h.layer);
  for (const m of group) {
    m.q = to.q;
    m.r = to.r;
    m.layer = to.layer;
    m.data.mp_used = Number(m.data.mp_used ?? 0) + dest.cost;
    if (opts.manual) delete m.data.rally;
    if (opts.manual && m.data.job !== 'guard') m.data.job = 'hold';
  }
  // Trails: groups with the Trail toggle, and auto-foragers once the tech is known.
  if (group.some((m) => m.data.trail) || (!opts.manual && group.some((m) => jobOf(m) === 'forage'))) layTrail(world, colony, path);
  return { ok: true, cost: dest.cost, moved: group.length };
}

/** Called at the end of every turn (DUSK), so each planning phase starts with full MP. */
export function resetMovement(world: World): void {
  for (const c of world.colonyList()) {
    for (const m of c.members) delete m.data.mp_used;
    delete c.flags.digs_used;
  }
}

export function moveOrder(colony: string, from: HexOnLayer, to: HexOnLayer, castes?: string[]): Order {
  const payload: Record<string, unknown> = { from: { ...from }, to: { ...to } };
  if (castes && castes.length) payload.castes = [...castes];
  return { colony, type: 'move_group', payload };
}

registerOrder('move_group', (world, colony, p) =>
  moveGroup(world, colony.id, p.from as HexOnLayer, p.to as HexOnLayer, p.castes as string[] | undefined, { manual: p.auto !== true, ids: p.ids as string[] | undefined }),
);

export { key };
