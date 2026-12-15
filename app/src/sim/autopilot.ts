/**
 * FORAGE-phase autopilot (both colonies, deterministic): groups follow their
 * job with whatever MP they have left after the player/AI acted, then every
 * gatherer standing on (or, for Media Cutters, next to) a food node harvests.
 */
import { casteExtra, factionHasRule } from './defs';
import { techSum } from './effects';
import { Colony, ColonyMember, memberDef, memberRole } from './entities';
import { Hex, Layer, distance, neighbors } from './hex';
import { jobOf } from './jobs';
import { MATERIAL, PROTEIN, SUGAR } from './ledger';
import {
  HexOnLayer, distanceField, enemyAt, groupMP, hkey, moveGroup, mpLeft, onLayer, reachable,
} from './movement';
import { isBesieged } from './nest';
import { hashString } from './rng';
import type { ResourceNode } from './entities';
import type { World } from './world';

/** gatherers per foraging party */
export const PARTY = 4;

type FieldCache = Map<string, Map<string, number>>;

function fieldTo(world: World, colony: Colony, target: HexOnLayer, cache: FieldCache) {
  const k = `${colony.id}|${hkey(target)}`;
  if (!cache.has(k)) cache.set(k, distanceField(world, colony, target));
  return cache.get(k)!;
}

/** Move the members of `group` (all on `from`) as far toward `target` as MP allows. Returns where they ended. */
export function stepToward(world: World, colony: Colony, from: HexOnLayer, members: ColonyMember[], target: HexOnLayer, cache: FieldCache, stopAdjacent = false): HexOnLayer {
  const mp = groupMP(members, colony);
  if (mp <= 0) return from;
  const field = fieldTo(world, colony, target, cache);
  const here = field.get(hkey(from)) ?? Infinity;
  let best: HexOnLayer | null = null;
  let bestD = here;
  let bestCost = 0;
  for (const { at, cost } of reachable(world, colony, from, mp).values()) {
    if (stopAdjacent && hkey(at) === hkey(target)) continue;
    const d = field.get(hkey(at)) ?? Infinity;
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) < 1e-9 && best && cost < bestCost)) {
      best = at;
      bestD = d;
      bestCost = cost;
    }
  }
  if (!best) return from;
  const r = moveGroup(world, colony.id, from, best, undefined, { manual: false, ids: members.map((m) => m.id) });
  return r.ok ? best : from;
}

/** Food nodes a gatherer at `at` can harvest (Media Cutters reach adjacent hexes). */
export function nodesInReach(world: World, m: ColonyMember, at: Hex): ResourceNode[] {
  const range = casteExtra<number>(memberDef(m), 'harvest_range', 0);
  const out = world.nodesAt(at, Layer.SURFACE).filter((n) => n.amount > 0);
  if (range > 0) for (const n of neighbors(at)) out.push(...world.nodesAt(n, Layer.SURFACE).filter((x) => x.amount > 0));
  return out;
}

/** Pick the node a forage group should head for. */
function pickNode(world: World, colony: Colony, from: HexOnLayer, claimed: Map<string, number>): ResourceNode | null {
  const food = colony.ledger.get(PROTEIN) < colony.ledger.get(SUGAR) ? PROTEIN : SUGAR;
  // material when the nest is short of it. The scarcer food being above 4 is the
  // usual gate; sugar at 8 or more still sends one party while protein is in the
  // opening dip, or construction stalls at the starting stock.
  const matGroups = colony.faction.ai?.material_parties ?? 1;
  const needsMat = !factionHasRule(colony.faction, 'no_chambers');
  const foodComfortable = colony.ledger.get(food) > 4 || colony.ledger.get(SUGAR) >= 8;
  const want = needsMat && colony.ledger.get(MATERIAL) < 12 && foodComfortable && (claimed.get('_mat') ?? 0) < matGroups ? MATERIAL : food;
  let best: ResourceNode | null = null;
  let bestScore = Infinity;
  for (const n of Object.values(world.nodes)) {
    if (n.amount < 1 || n.layer !== Layer.SURFACE) continue;
    if (enemyAt(world, colony, onLayer(n, Layer.SURFACE))) continue;
    let score = distance(from.layer === Layer.SURFACE ? from : colony.entrance, n) + (from.layer === Layer.UNDERGROUND ? 1 : 0);
    if (n.type !== want) score += n.type === MATERIAL ? (!needsMat ? 8 : matGroups > 1 ? 1 : 3) : 2;
    score += 3 * (claimed.get(n.id) ?? 0);
    score -= Math.min(n.amount, 30) / 10;
    // keep away from enemy nests
    for (const o of world.colonyList()) if (o.id !== colony.id && !o.eliminated && distance(o.entrance, n) <= 1) score += 6;
    if (score < bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

function groupsByHex(colony: Colony, filter: (m: ColonyMember) => boolean): Map<string, { at: HexOnLayer; members: ColonyMember[] }> {
  const out = new Map<string, { at: HexOnLayer; members: ColonyMember[] }>();
  for (const m of colony.living()) {
    if (!filter(m)) continue;
    const at = { q: m.q, r: m.r, layer: m.layer };
    const k = hkey(at);
    if (!out.has(k)) out.set(k, { at, members: [] });
    out.get(k)!.members.push(m);
  }
  return out;
}

export function runAutopilot(world: World): void {
  const cache: FieldCache = new Map();
  for (const colony of world.colonyList()) {
    if (colony.eliminated) continue;
    const claimed = new Map<string, number>();
    // forage: parties of up to PARTY gatherers spread over the food nodes
    const enoughMat = colony.ledger.get(MATERIAL) >= 20;
    for (const { at, members } of groupsByHex(colony, (m) => jobOf(m) === 'forage' && mpLeft(m, colony) > 0).values()) {
      members.sort((a, b) => (a.id < b.id ? -1 : 1));
      for (let i = 0; i < members.length; i += PARTY) {
        const party = members.slice(i, i + PARTY);
        const here = at.layer === Layer.SURFACE ? nodesInReach(world, party[0], at) : [];
        const stay = here.find((n) => n.amount >= party.length * 1.5 && (claimed.get(n.id) ?? 0) < 2 && !(n.type === MATERIAL && enoughMat));
        if (stay) {
          claimed.set(stay.id, (claimed.get(stay.id) ?? 0) + 1);
          continue;
        }
        const node = pickNode(world, colony, at, claimed);
        if (!node) continue;
        claimed.set(node.id, (claimed.get(node.id) ?? 0) + 1);
        if (node.type === MATERIAL) claimed.set('_mat', (claimed.get('_mat') ?? 0) + 1);
        stepToward(world, colony, at, party, onLayer(node, Layer.SURFACE), cache);
      }
    }
    // muster -> guard at the entrance
    const gate = onLayer(colony.entrance, Layer.SURFACE);
    for (const { at, members } of groupsByHex(colony, (m) => jobOf(m) === 'muster').values()) {
      let end = at;
      if (hkey(at) !== hkey(gate)) end = stepToward(world, colony, at, members, gate, cache);
      if (hkey(end) === hkey(gate)) for (const m of members) m.data.job = 'guard';
    }
    // explore: deterministic wander on the surface
    for (const { at, members } of groupsByHex(colony, (m) => jobOf(m) === 'explore' && mpLeft(m, colony) > 0).values()) {
      const h = hashString(`${members[0].id}:${world.turn}`);
      const ring = neighbors(colony.entrance);
      const radius = 2 + (h % 4);
      const dir = ring[h % 6];
      const target = onLayer({ q: colony.entrance.q + (dir.q - colony.entrance.q) * radius, r: colony.entrance.r + (dir.r - colony.entrance.r) * radius }, Layer.SURFACE);
      if (!world.map.has(target, Layer.SURFACE)) continue;
      stepToward(world, colony, at, members, target, cache);
    }
  }
}

/** Gatherers on/next to nodes harvest. Food can't get in while the nest is besieged. */
export function harvest(world: World): Record<string, number> {
  const got: Record<string, number> = {};
  for (const colony of world.colonyList()) {
    if (colony.eliminated) continue;
    const blocked = isBesieged(world, colony);
    got[colony.id] = 0;
    for (const m of colony.living()) {
      if (m.layer !== Layer.SURFACE || memberRole(m) !== 'worker') continue;
      const job = jobOf(m);
      if (job === 'guard' || job === 'nurse') continue;
      const nodes = nodesInReach(world, m, m);
      if (!nodes.length) continue;
      // prefer the node on our own hex, then the fullest
      nodes.sort((a, b) => (a.q === m.q && a.r === m.r ? -1 : 0) - (b.q === m.q && b.r === m.r ? -1 : 0) || b.amount - a.amount);
      const n = nodes[0];
      let want = casteExtra<number>(memberDef(m), 'gather_per_turn', 1);
      if (n.type === SUGAR) want += techSum(colony, 'sugar_gather');
      const take = Math.min(want, n.amount);
      n.amount = Math.round((n.amount - take) * 1000) / 1000;
      if (!blocked) {
        colony.ledger.add(n.type, take, 'forage');
        colony.stats.food_gathered += take;
        got[colony.id] += take;
      }
    }
  }
  return got;
}
