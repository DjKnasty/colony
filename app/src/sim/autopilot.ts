/** FORAGE resolves hauling trips and the remaining movement for muster and exploration jobs. */
import { casteExtra, factionHasRule } from './defs';
import { Colony, ColonyMember, harvestNode, memberDef, memberRole } from './entities';
import { Layer, distance, eq, neighbors } from './hex';
import { jobOf } from './jobs';
import { MATERIAL, PROTEIN, SUGAR } from './ledger';
import {
  HexOnLayer, distanceField, enemyAt, groupMP, hkey, maxMP, moveGroup, mpLeft, onLayer, reachable,
} from './movement';
import { advanceRally } from './rally';
import { advanceShipment } from './trade';
import { nestEntrances } from './nest';
import { hashString } from './rng';
import type { ResourceNode } from './entities';
import type { World } from './world';

type FieldCache = Map<string, Map<string, number>>;

function fieldTo(world: World, colony: Colony, target: HexOnLayer, cache: FieldCache) {
  const k = `${colony.id}|${hkey(target)}`;
  if (!cache.has(k)) cache.set(k, distanceField(world, colony, target));
  return cache.get(k)!;
}

/** Move the members of `group` (all on `from`) as far toward `target` as MP allows. Returns where they ended. */
export function stepToward(world: World, colony: Colony, from: HexOnLayer, members: ColonyMember[], target: HexOnLayer, cache: FieldCache, stopAdjacent = false): HexOnLayer {
  const mp = groupMP(members, colony);
  if (mp <= 0 || hkey(from) === hkey(target)) return from;
  const choices = reachable(world, colony, from, mp, members);
  if (!stopAdjacent && choices.has(hkey(target))) {
    const move = moveGroup(world, colony.id, from, target, undefined, { manual: false, ids: members.map(m => m.id) });
    return move.ok ? target : from;
  }
  const field = fieldTo(world, colony, target, cache);
  const here = field.get(hkey(from)) ?? Infinity;
  let best: HexOnLayer | null = null;
  let bestD = here;
  let bestCost = 0;
  for (const { at, cost } of choices.values()) {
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

/** Allocate the next load using stocks plus deliveries already on the way. */
function chooseNode(world: World, colony: Colony, m: ColonyMember, reserved: Map<string, number>, stocks: Record<string, number>, materialTarget: number) {
  const only = memberDef(m).cargo_resource;
  const food = stocks[PROTEIN] < stocks[SUGAR] ? PROTEIN : SUGAR;
  const needMaterial = !factionHasRule(colony.faction, 'no_chambers') && stocks[MATERIAL] < materialTarget &&
    stocks[SUGAR] + stocks[PROTEIN] > 25;
  const want = only ?? (needMaterial ? MATERIAL : food);
  let best: ResourceNode | undefined;
  let bestScore = Infinity;
  for (const n of Object.values(world.nodes)) {
    if (n.layer !== Layer.SURFACE || (only && n.type !== only) || n.amount - (reserved.get(n.id) ?? 0) < 1) continue;
    if (stocks[n.type] >= (colony.ledger.caps[n.type] ?? Infinity)) continue;
    if (enemyAt(world, colony, onLayer(n, Layer.SURFACE))) continue;
    const load = Math.min(casteExtra<number>(memberDef(m), 'carry', 2), n.amount - (reserved.get(n.id) ?? 0));
    const tripCost = 1 + (distance(m, n) + distance(colony.entrance, n)) / memberDef(m).speed;
    const score = tripCost / load +
      (n.type === want ? 0 : n.type === MATERIAL ? 12 : 4);
    if (score < bestScore) { best = n; bestScore = score; }
  }
  return best;
}

function forage(world: World, colony: Colony, cache: FieldCache): number {
  const workers = colony.living().filter(m => memberRole(m) === 'worker');
  // On generated maps the local honeydew can be on rock, beyond a replete's
  // movement until workers lay a trail. Refill at most three worker loads of
  // material before the first deliveries so the other workers can bring food.
  const openingOnGeneratedMap = colony.stats.food_gathered === 0 && world.colonyList().length > 2;
  const materialTarget = openingOnGeneratedMap ? 6 : 12;
  const gates = nestEntrances(world, colony).filter(g => !world.colonyList().some(other =>
    other.id !== colony.id && other.living().some(m => eq(m, g))));
  const reserved = new Map<string, number>();
  const stocks = colony.ledger.totals();
  for (const m of workers) {
    if (m.data.cargo && !m.data.shipment) stocks[m.data.cargo.resource] += m.data.cargo.amount;
  }
  let delivered = 0;
  for (const m of workers) {
    if (m.data.broodCargo) continue;
    const at = onLayer(m, m.layer);
    if (m.data.shipment) {
      advanceShipment(world, colony, m, m.data.shipment);
      continue;
    }
    const cargo = m.data.cargo;
    if (cargo) {
      const gate = gates.length > 1 ? gates.slice().sort((a, b) => {
        const steps = (g: typeof a) => fieldTo(world, colony, onLayer(g, Layer.SURFACE), cache).get(hkey(at)) ?? Infinity;
        return steps(a) - steps(b);
      })[0] : gates[0];
      if (!gate) continue;
      const dest = onLayer(gate, Layer.SURFACE);
      if (hkey(at) !== hkey(dest) && jobOf(m) === 'forage') stepToward(world, colony, at, [m], dest, cache);
      if (m.layer === Layer.SURFACE && eq(m, gate)) {
        const unloaded = colony.ledger.accept(cargo.resource, cargo.amount, 'delivery');
        delivered += unloaded;
        cargo.amount -= unloaded;
        if (cargo.amount <= 0) delete m.data.cargo;
      }
      continue;
    }
    if (jobOf(m) !== 'forage') { m.target = ''; continue; }
    const capacity = casteExtra<number>(memberDef(m), 'carry', 2);
    let node: ResourceNode | undefined = world.nodes[m.target];
    if (!node || node.amount < 1 || enemyAt(world, colony, onLayer(node, Layer.SURFACE))) {
      node = chooseNode(world, colony, m, reserved, stocks, materialTarget);
    }
    m.target = node?.id ?? '';
    if (!node) continue;
    stocks[node.type] += capacity;
    if (m.layer === Layer.SURFACE && eq(m, node)) {
      // Loading occupies the whole turn. A unit moved by an order must wait.
      if (Number(m.data.mp_used ?? 0) > 0) continue;
      const amount = harvestNode(node, capacity);
      m.data.cargo = { resource: node.type, amount };
      m.target = '';
      m.data.mp_used = maxMP(m, colony);
    } else {
      reserved.set(node.id, (reserved.get(node.id) ?? 0) + capacity);
      stepToward(world, colony, at, [m], onLayer(node, Layer.SURFACE), cache);
    }
  }
  colony.stats.food_gathered += delivered;
  return delivered;
}

function groupsByHex(colony: Colony, filter: (m: ColonyMember) => boolean): Map<string, { at: HexOnLayer; members: ColonyMember[] }> {
  const out = new Map<string, { at: HexOnLayer; members: ColonyMember[] }>();
  for (const m of colony.living()) {
    if (m.data.shipment || !filter(m)) continue;
    const at = { q: m.q, r: m.r, layer: m.layer };
    const k = hkey(at);
    if (!out.has(k)) out.set(k, { at, members: [] });
    out.get(k)!.members.push(m);
  }
  return out;
}

export function runAutopilot(world: World): Record<string, number> {
  const deliveries: Record<string, number> = {};
  const cache: FieldCache = new Map();
  for (const colony of world.colonyList()) {
    if (colony.eliminated) continue;
    deliveries[colony.id] = forage(world, colony, cache);
    for (const m of colony.living()) {
      if (m.data.rally) advanceRally(world, colony, m, m.data.rally);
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
  return deliveries;
}
