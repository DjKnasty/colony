import {
  Layer, Simulation, applyPendingOrders, distance, executeInstantOrder, groupAt, groupMP, hkey,
  moveGroup, moveOrder, newMatch, reachable, worldFromJSONString, worldToJSONString,
} from '../src/sim';
import type { HexOnLayer } from '../src/sim';

function setup() {
  const world = newMatch(1337, 7);
  const red = world.colonies.col1;
  const worker = red.living().find((m) => m.caste === 'worker')!;
  const from: HexOnLayer = { q: worker.q, r: worker.r, layer: worker.layer };
  return { world, red, from };
}

describe('[movement]', () => {
  test('worker group gets caste movement points and a non-empty reachable set within range', () => {
    const { world, red, from } = setup();
    const group = groupAt(red, from);
    expect(group.length).toBeGreaterThan(1);
    const mp = groupMP(group);
    expect(mp).toBe(2); // worker speed in castes.json
    const r = reachable(world, red, from, mp);
    expect(r.size).toBeGreaterThan(0);
    for (const { at, cost } of r.values()) {
      expect(cost).toBeLessThanOrEqual(mp);
      if (at.layer === from.layer) expect(distance(at, from)).toBeLessThanOrEqual(mp);
    }
  });

  test('moving spends MP, moves the whole group, and rejects out-of-range targets', () => {
    const { world, red, from } = setup();
    const n = groupAt(red, from).length;
    const target = [...reachable(world, red, from, 2).values()].find((v) => v.cost === 1 && v.at.layer === Layer.SURFACE && groupAt(red, v.at).length === 0)!;
    const res = moveGroup(world, 'col1', from, target.at);
    expect(res).toMatchObject({ ok: true, cost: 1, moved: n });
    expect(groupAt(red, from).length).toBe(0);
    const moved = groupAt(red, target.at);
    expect(moved.length).toBe(n);
    expect(groupMP(moved)).toBe(1);
    expect(moveGroup(world, 'col1', target.at, { q: target.at.q + 6, r: target.at.r, layer: Layer.SURFACE }).ok).toBe(false);
  });

  test('impassable tiles (puddles) and enemy-occupied hexes are not reachable', () => {
    const { world, red, from } = setup();
    const [a, b] = [{ q: from.q + 1, r: from.r }, { q: from.q, r: from.r + 1 }];
    world.map.get(a, Layer.SURFACE)!.biome = 'puddle';
    const enemy = world.colonies.col2.living()[0];
    enemy.q = b.q; enemy.r = b.r; enemy.layer = Layer.SURFACE;
    const r = reachable(world, red, from, 2);
    expect(r.has(hkey({ ...a, layer: Layer.SURFACE }))).toBe(false);
    expect(r.has(hkey({ ...b, layer: Layer.SURFACE }))).toBe(false);
  });

  test('entrance switches layers; underground only through dug tunnels', () => {
    const { world, red } = setup();
    const queenAt: HexOnLayer = { ...red.entrance, layer: Layer.UNDERGROUND };
    const r = reachable(world, red, queenAt, 1);
    expect(r.has(hkey({ ...red.entrance, layer: Layer.SURFACE }))).toBe(true);
    for (const { at } of r.values()) {
      if (at.layer === Layer.UNDERGROUND) expect(world.map.get(at, Layer.UNDERGROUND)!.f).not.toBe('');
    }
  });

  test('MP resets each turn and moved groups stay put (no autopilot teleport)', () => {
    const { world, red, from } = setup();
    const target = [...reachable(world, red, from, 2).values()].find((v) => v.cost >= 2)!;
    expect(executeInstantOrder(world, moveOrder('col1', from, target.at)).ok).toBe(true);
    new Simulation(world).runTurn();
    const g = groupAt(red, target.at);
    expect(g.length).toBeGreaterThan(0);
    expect(groupMP(g)).toBe(2);
  });

  test('move_group replays from the order log and saves deterministically', () => {
    const a = setup();
    const b = setup();
    const target = [...reachable(a.world, a.red, a.from, 2).values()][0].at;
    moveGroup(a.world, 'col1', a.from, target);
    b.world.pendingOrders.push(moveOrder('col1', b.from, target));
    applyPendingOrders(b.world);
    expect(worldToJSONString(b.world)).toBe(worldToJSONString(a.world));
    const c = worldFromJSONString(worldToJSONString(a.world))!;
    new Simulation(a.world).runTurn();
    new Simulation(c).runTurn();
    expect(worldToJSONString(c)).toBe(worldToJSONString(a.world));
  });
});
