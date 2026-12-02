import type { Colony, ColonyMember } from './entities';
import { Hex, Layer, eq } from './hex';
import { TravelRoute, hkey, maxMP, moveGroup, mpLeft, onLayer, pathTo, reachable, terrainCost } from './movement';
import { registerOrder } from './orders';
import type { World } from './world';

function validHex(value: unknown): value is Hex {
  const h = value as Partial<Hex> | null;
  return !!h && Number.isInteger(h.q) && Number.isInteger(h.r);
}

registerOrder('set_rally', (world, colony, { chamber, to }) => {
  const trainer = validHex(chamber) && world.map.get(chamber, Layer.UNDERGROUND);
  if (!trainer || trainer.chamber !== 'war_chamber' || trainer.owner !== colony.id) {
    return { ok: false, error: 'Choose an owned War Chamber' };
  }
  if (to === null) {
    delete trainer.rally;
    return { ok: true };
  }
  if (!validHex(to) || ('layer' in to && to.layer !== Layer.SURFACE) ||
      !Number.isFinite(terrainCost(world, colony, onLayer(to, Layer.SURFACE)))) {
    return { ok: false, error: 'Choose a passable surface hex' };
  }
  trainer.rally = { q: to.q, r: to.r };
  return { ok: true };
});

/** Verify the whole route before spending this turn's MP. Losing a route hands the unit back on Hold. */
export function advanceRally(w: World, c: Colony, m: ColonyMember, rally: NonNullable<ColonyMember['data']['rally']>) {
  const from = onLayer(m, m.layer);
  const goal = onLayer(rally.to, Layer.SURFACE);
  if (hkey(from) === hkey(goal)) {
    delete m.data.rally;
    return;
  }
  const gate = w.map.get(rally.exit, Layer.SURFACE);
  const speed = maxMP(m, c);
  const route: TravelRoute = { goal, allows: (a, b, cost) => {
    if (cost > speed) return false;
    if (a.layer === Layer.SURFACE) return b.layer === Layer.SURFACE;
    if (b.layer === Layer.SURFACE) return eq(b, rally.exit);
    return w.map.get(b, b.layer)?.owner === c.id;
  } };
  const reach = gate?.entrance && gate.owner === c.id ? reachable(w, c, from, Infinity, [m], route) : undefined;
  if (!reach?.has(hkey(goal))) {
    delete m.data.rally;
    m.data.job = 'hold';
    w.logEvent({ kind: 'info', colonies: [c.id], text: `Rally blocked. ${m.id} is holding at (${m.q}, ${m.r}).` });
    return;
  }
  const budget = mpLeft(m, c);
  const step = pathTo(reach, goal).reverse().find(at => reach.get(hkey(at))!.cost <= budget + 1e-9);
  if (!step) return; // The next legal step needs fresh movement points.
  const moved = moveGroup(w, c.id, from, step, undefined, { manual: false, ids: [m.id], route: { ...route, goal: step } });
  if (moved.ok && hkey(step) === hkey(goal)) delete m.data.rally;
}
