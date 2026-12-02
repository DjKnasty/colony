import { broodMarkers, hitBrood } from '../src/render/brood';
import {
  Hex, HexLayout, Layer, Simulation, World, advanceProduction, caste, chamberSites, executeInstantOrder, finishChamber,
  layEggs, layingSite, makeSeats, newMatch, projectRef, worldFromJSONString, worldToJSONString,
} from '../src/sim';

const brood = (w: World, larva?: number, unit = 'worker') =>
  executeInstantOrder(w, { colony: 'col1', type: 'queue_brood', payload: { caste: unit, larva } });
const gate = (w: World) => w.map.get(w.colonies.col1.entrance, Layer.SURFACE)!;
const reload = (w: World) => worldFromJSONString(worldToJSONString(w))!;
const coords = ({ q, r }: Hex) => ({ q, r });

test('the selected larva becomes one paid Worker and hatches once in its own chamber across reload', () => {
  const w = newMatch(23);
  const c = w.colonies.col1;
  const workers = c.countByCaste().worker;
  const old = [...c.ledger.larvae];
  const larva = old[1];
  expect(coords(larva)).toEqual(c.royal);
  const food = c.ledger.get('sugar');
  expect(brood(w, larva.id).ok).toBe(true);
  expect(brood(w, larva.id).ok).toBe(false);
  expect(c.ledger.larvae).toEqual(old.filter(l => l.id !== larva.id));
  expect(c.ledger.get('sugar')).toBe(food - caste('worker').cost.sugar!);
  expect(c.brood).toHaveLength(0);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(2);
  const saved = reload(w);
  for (const game of [w, saved]) {
    advanceProduction(game);
    advanceProduction(game);
    const col = game.colonies.col1;
    expect(gate(game).projects).toBeUndefined();
    expect(col.countByCaste().worker).toBe(workers + 1);
    expect(col.members.at(-1)).toMatchObject({ caste: 'worker', layer: Layer.UNDERGROUND, ...col.royal });
    expect(col.ledger.get('sugar')).toBe(food - 1);
  }
  expect(worldToJSONString(saved)).toBe(worldToJSONString(w));
});

test('Nursery lays new larvae in place and contributes one Labor to unit work only at that nest', () => {
  const w = newMatch(23);
  const c = w.colonies.col1;
  const nursery = coords(chamberSites(w, c)[0]);
  finishChamber(w, c, 'nursery', nursery);
  expect(layEggs(c, layingSite(w, c))).toBeGreaterThan(0);
  const larva = c.ledger.larvae.at(-1)!;
  expect(coords(larva)).toEqual(nursery);
  expect(brood(w, larva.id).ok).toBe(true);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(3);
  advanceProduction(w);
  expect(c.members.at(-1)).toMatchObject({ ...nursery, caste: 'worker', layer: Layer.UNDERGROUND });

  const remote = newMatch(23);
  const colony = remote.colonies.col1;
  remote.map.setEntrance({ q: 0, r: 2 }, colony.id);
  finishChamber(remote, colony, 'nursery', { q: 0, r: 3 });
  expect(coords(layingSite(remote, colony))).toEqual(colony.royal);
  brood(remote);
  advanceProduction(remote);
  expect(gate(remote).projects![0].progress).toBe(2);
});

test('same-chamber cocoons reserve distinct larvae, swap by identity, and refund only unworked stock', () => {
  const w = newMatch(23);
  const c = w.colonies.col1;
  const [a, b] = c.ledger.larvae;
  const sugar = c.ledger.get('sugar');
  brood(w, a.id);
  brood(w, b.id);
  const queue = gate(w).projects!;
  const order = (type: string, payload: object) => executeInstantOrder(w, { colony: c.id, type, payload: { nest: c.entrance, ...payload } });
  expect(queue.map(projectRef)).toEqual([a.id, b.id]);
  expect(c.ledger.get('sugar')).toBe(sugar - 1);
  advanceProduction(w);
  expect(order('swap_projects', { first: a.id, second: b.id }).ok).toBe(true);
  expect(c.ledger.get('sugar')).toBe(sugar - 2);
  expect(order('cancel_project', { site: b.id }).ok).toBe(true);
  expect(c.ledger.larvae).toContainEqual(b);
  expect(c.ledger.get('sugar')).toBe(sugar - 1);
  expect(order('cancel_project', { site: a.id }).ok).toBe(true);
  expect(c.ledger.larvae).not.toContainEqual(a);
  expect(c.ledger.get('sugar')).toBe(sugar - 1);
});

test('legacy available stock and already-paid pending Workers survive consecutive migrations independently', () => {
  const raw = JSON.parse(worldToJSONString(newMatch(23)));
  const col = raw.colonies[0];
  delete col.ledger.larvae;
  delete col.ledger.larva_seq;
  col.ledger.amounts.larvae = 3;
  col.brood_queue = [{ caste: 'worker', turns_left: 1 }];
  const w = reload(worldFromJSONString(JSON.stringify(raw))!);
  const c = w.colonies.col1;
  const before = c.countByCaste().worker;
  const sugar = c.ledger.get('sugar');
  expect(c.ledger.larvae.map(coords)).toEqual([c.royal, c.royal, c.royal]);
  expect(c.matureBrood()).toEqual(['worker']);
  expect(c.matureBrood()).toEqual([]);
  expect(c.countByCaste().worker).toBe(before + 1);
  expect(c.ledger.get('larvae')).toBe(3);
  expect(c.ledger.get('sugar')).toBe(sugar);
  expect(gate(w).projects).toBeUndefined();
});

test('CPU raises Workers through production during the opening', () => {
  const seats = makeSeats('red_ants', 5).map((s, i) => ({ ...s, owner: 'ai:' + i }));
  const w = newMatch(106, undefined, seats);
  const sim = new Simulation(w);
  let queued = false;
  const pendingAtHatch = () => gate(w).projects?.some(p => p.cocoon?.caste === 'worker');
  sim.events.on('memberHatched', (id: string, unit: string) => {
    if (id === 'col1' && unit === 'worker') queued ||= !!pendingAtHatch();
  });
  let hatched = false;
  for (let turn = 0; turn < 20; turn++) {
    sim.runTurn();
    queued ||= !!gate(w).projects?.some(p => p.cocoon?.caste === 'worker');
    hatched ||= sim.report.colonies.col1.hatched.includes('worker');
  }
  expect([queued, hatched]).toEqual([true, true]);
});

test('each underground larva has its own touch target and a cocoon displays saved progress', () => {
  const w = newMatch(23);
  const layout = new HexLayout(48);
  const c = w.colonies.col1;
  for (const m of broodMarkers(w, layout).filter(m => m.colony === c.id)) {
    expect(hitBrood(w, layout, c.id, m.x, m.y)?.id).toBe(m.id);
    expect(hitBrood(w, layout, 'col2', m.x, m.y)).toBeUndefined();
  }
  const id = c.ledger.larvae[0].id;
  brood(w, id);
  advanceProduction(w);
  const marker = broodMarkers(reload(w), layout).find(m => m.colony === c.id && m.id === id);
  expect(marker).toMatchObject({ site: c.royal, progress: 0.5 });
});
