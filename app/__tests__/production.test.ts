import {
  Hex, Layer, Phase, Simulation, advanceProduction, broodSpeed, chamber, chambers, eggsPerTurn,
  executeInstantOrder, jobOf, key, makeSeats, nestDistricts, nestLabor, newMatch, onLayer, productionLabor, worldFromJSONString, worldToJSONString,
} from '../src/sim';

// A repeatable, one-Labor chamber exercises the generic queue while Nursery is the only shipped project.
const sample = 'test_chamber';
beforeAll(() => { chambers[sample] = { ...chamber('nursery'), id: sample, max: 5, labor: 1, cost: { material: 3 }, effects: {} }; });
afterAll(() => { delete chambers[sample]; });

function setup() {
  const w = newMatch(12);
  const c = w.colonies.col1;
  const gate = w.map.get(c.entrance, Layer.SURFACE)!;
  c.ledger.amounts.material = 32;
  const order = (type: string, payload: Record<string, unknown>) => executeInstantOrder(w, {
    colony: c.id, type, payload: { nest: c.entrance, ...payload },
  });
  const enqueue = (project = 'nursery', nest = c.entrance) => order('queue_project', { project, nest });
  const cancel = (site: Hex) => order('cancel_project', { site });
  const swap = () => order('swap_projects', { first: gate.projects![0].site, second: gate.projects![1].site });
  return { w, c, gate, order, enqueue, cancel, swap };
}

test('Nursery is built through the saved queue and all its existing effects apply once', () => {
  const { w, c, gate, enqueue, order } = setup();
  const before = [eggsPerTurn(c), c.larvaeCap, broodSpeed(c), c.stats.chambers_built];
  expect(enqueue().ok).toBe(true);
  expect(enqueue().ok).toBe(false);
  const site = gate.projects![0].site;
  expect(order('build_chamber', { chamber: 'nursery', at: site }).ok).toBe(false);
  expect(order('build_chamber', { chamber: 'granary', at: site }).ok).toBe(false);
  expect(c.ledger.get('material')).toBe(24);
  const sim = new Simulation(w);
  for (let i = 0; i < 7; i++) sim.runTurn();
  expect(gate.projects![0].progress).toBe(14);
  expect(c.chamberCount('nursery')).toBe(0);
  const copy = worldFromJSONString(worldToJSONString(w))!;
  for (let i = 0; i < 2; i++) {
    sim.runTurn();
    new Simulation(copy).runTurn();
    expect(worldToJSONString(copy)).toBe(worldToJSONString(w));
  }
  expect(w.map.get(site, Layer.UNDERGROUND)?.chamber).toBe('nursery');
  expect(gate.projects).toBeUndefined();
  expect(c.chamberCount('nursery')).toBe(1);
  expect([eggsPerTurn(c), c.larvaeCap, broodSpeed(c), c.stats.chambers_built])
    .toEqual([before[0] + 1, before[1] + 4, before[2] + 1, before[3] + 1]);
  expect(enqueue().ok).toBe(false);
});

test('each nest has its own queue, living queen and underground Tend workforce', () => {
  const { w, c, gate, enqueue, order } = setup();
  const satellite = { q: 0, r: 2 };
  w.map.setEntrance(satellite, c.id);
  w.map.excavate({ q: 0, r: 3 }, c.id, 'tunnel');
  const second = w.map.get(satellite, Layer.SURFACE)!;
  expect(enqueue().ok).toBe(true);
  expect(enqueue('nursery', satellite).ok).toBe(false);
  expect(enqueue(sample, satellite).ok).toBe(true);
  expect(c.ledger.get('material')).toBe(21);
  const both = worldFromJSONString(worldToJSONString(w))!;
  expect(both.map.get(satellite, Layer.SURFACE)?.projects).toEqual(second.projects);
  expect(both.map.get(gate, Layer.SURFACE)?.projects).toEqual(gate.projects);
  const worker = c.addMember('worker');
  Object.assign(worker, onLayer(satellite, Layer.UNDERGROUND));
  const job = (name: string) => order('set_job', { job: name, at: onLayer(satellite, Layer.UNDERGROUND), castes: ['worker'] });
  expect(job('tend').ok).toBe(true);
  expect(jobOf(worker)).toBe('tend');
  advanceProduction(w);
  expect(gate.projects![0].progress).toBe(2);
  expect(second.projects).toBeUndefined();
  expect(w.map.get({ q: 0, r: 3 }, Layer.UNDERGROUND)?.chamber).toBe(sample);
  expect(job('forage').ok).toBe(true);
  c.queen()!.hp = 0;
  advanceProduction(w);
  expect(gate.projects![0].progress).toBe(2);
  expect(nestLabor(c, second, nestDistricts(w, c))).toBe(0);
  expect(job('tend').ok).toBe(true);
  worker.layer = Layer.SURFACE;
  expect(nestLabor(c, second, nestDistricts(w, c))).toBe(0);

});

test('five slots per nest, distinct sites, no payment for waiting or rejected orders', () => {
  const { w, c, gate, enqueue, cancel, order } = setup();
  for (let r = 1; r <= 5; r++) w.map.excavate({ q: 3, r }, c.id, 'tunnel');
  w.map.excavate({ q: 3, r: 0 }, c.id, 'tunnel');
  for (let i = 0; i < 5; i++) expect(enqueue(sample).ok).toBe(true);
  expect(enqueue().ok).toBe(false);
  expect(new Set(gate.projects!.map(p => key(p.site))).size).toBe(5);
  expect(c.ledger.get('material')).toBe(29);
  expect(order('cancel_project', { nest: w.colonies.col2.entrance, site: gate.projects![0].site }).ok).toBe(false);
  expect(cancel(gate.projects![4].site).ok).toBe(true);
  expect(c.ledger.get('material')).toBe(29);
});

test('overflow starts and pays the next project in the same turn; unaffordable heads wait', () => {
  const { w, c, gate, enqueue } = setup();
  c.ledger.amounts.material = 0;
  expect(enqueue(sample).ok).toBe(true);
  expect(enqueue().ok).toBe(true);
  advanceProduction(w);
  expect(gate.projects![0]).toMatchObject({ progress: 0 });
  expect(gate.projects![0].paid).toBeUndefined();
  c.ledger.add('material', 11);
  advanceProduction(w);
  expect(gate.projects).toHaveLength(1);
  expect(gate.projects![0]).toMatchObject({ chamber: 'nursery', progress: 1, paid: { material: 8 } });
  expect(c.ledger.get('material')).toBe(0);
  expect(c.chamberCount(sample)).toBe(1);
});

test('full start-cost refund before work, including when storage filled; no repeat refund', () => {
  const { c, gate, enqueue, cancel } = setup();
  expect(enqueue().ok).toBe(true);
  const site = gate.projects![0].site;
  c.ledger.amounts.material = c.ledger.caps.material;
  expect(cancel(site).ok).toBe(true);
  expect(c.ledger.get('material')).toBe(c.ledger.caps.material + 8);
  expect(cancel(site).ok).toBe(false);
});

test.each([9, 10])('resume a project after %i paused turns without charging twice', elapsed => {
  const { w, c, gate, enqueue, swap } = setup();
  expect(enqueue().ok).toBe(true);
  expect(enqueue(sample).ok).toBe(true);
  advanceProduction(w);
  expect(swap().ok).toBe(true);
  expect(c.ledger.get('material')).toBe(21);
  const saved = worldFromJSONString(worldToJSONString(w))!;
  // Keep the second project active without producing Labor while the first is paused.
  saved.colonies.col1.queen()!.layer = Layer.SURFACE;
  for (let i = 0; i < elapsed; i++) {
    saved.turn++;
    advanceProduction(saved);
  }
  const q = saved.map.get(gate, Layer.SURFACE)!.projects!;
  const command = (type: string, payload: Record<string, unknown>) => executeInstantOrder(saved, {
    type, colony: c.id, payload: { nest: c.entrance, ...payload },
  });
  expect(command('swap_projects', { first: q[0].site, second: q[1].site }).ok).toBe(true);
  expect(q[0].progress).toBe(elapsed === 9 ? 2 : 0);
  expect(saved.colonies.col1.ledger.get('material')).toBe(21);
  expect(command('cancel_project', { site: q[0].site }).ok).toBe(true);
  expect(saved.colonies.col1.ledger.get('material')).toBe(21);
});

test('only completion overflow survives an unfunded queue head and reload', () => {
  const { w, c, gate, enqueue } = setup();
  c.ledger.amounts.material = 3;
  expect(enqueue(sample).ok).toBe(true);
  expect(enqueue().ok).toBe(true);
  advanceProduction(w);
  expect(gate.laborOverflow).toBe(1);
  const copy = worldFromJSONString(worldToJSONString(w))!;
  advanceProduction(copy);
  const savedGate = copy.map.get(gate, Layer.SURFACE)!;
  expect(savedGate.laborOverflow).toBe(1);
  copy.colonies.col1.ledger.add('material', 8);
  advanceProduction(copy);
  expect(savedGate.projects![0].progress).toBe(3);
  expect(savedGate.laborOverflow).toBeUndefined();
});

test('Feed the Brood spends exactly two honeydew once per owned nest and turn', () => {
  const { w, c, gate, order } = setup();
  const satellite = { q: 0, r: 2 };
  w.map.setEntrance(satellite, c.id);
  const second = w.map.get(satellite, Layer.SURFACE)!;
  const districts = nestDistricts(w, c);
  const labor = () => [gate, second].map(g => productionLabor(w, c, g, districts).amount);
  const feed = (nest: Hex) => order('feed_brood', { nest });
  c.ledger.amounts.sugar = 3.99999;
  expect(feed(w.colonies.col2.entrance).ok).toBe(false);
  expect(feed(c.royal).ok).toBe(false);
  expect(feed(gate).ok).toBe(true);
  expect(feed(gate).ok).toBe(false);
  expect(feed(second).ok).toBe(false);
  expect(c.ledger.get('sugar')).toBeCloseTo(1.99999, 6);
  expect(second.broodFeed).toBeUndefined();
  expect(labor()).toEqual([3, 0]);

  c.ledger.amounts.sugar = 2;
  expect(feed(second).ok).toBe(true);
  expect(feed(second).ok).toBe(false);
  expect(c.ledger.get('sugar')).toBe(0);
  expect(labor()).toEqual([3, 1]);

  w.turn++;
  c.ledger.add('sugar', 2);
  expect(labor()).toEqual([2, 0]);
  expect(feed(second).ok).toBe(true);
  expect(labor()).toEqual([2, 1]);
  w.phase = Phase.FORAGE;
  c.ledger.add('sugar', 2);
  expect(feed(gate).ok).toBe(false);
  expect(c.ledger.get('sugar')).toBe(2);
});

test('a save after feeding resumes the paid turn with the same balance and exactly one boost', () => {
  const { w, c, gate, enqueue, order } = setup();
  expect(enqueue().ok).toBe(true);
  const initial = c.ledger.get('sugar');
  expect(order('feed_brood', {}).ok).toBe(true);
  const restored = worldFromJSONString(worldToJSONString(w))!;
  const copyGate = restored.map.get(gate, Layer.SURFACE)!;
  const feed = { colony: c.id, type: 'feed_brood', payload: { nest: c.entrance } };
  expect(executeInstantOrder(restored, feed).ok).toBe(false);
  expect(restored.colonies.col1.ledger.get('sugar')).toBe(initial - 2);
  const sim = new Simulation(restored);
  // The same order replayed from the pending queue must also be harmless.
  sim.submitOrder(feed);
  sim.runTurn();
  new Simulation(w).runTurn();
  expect(worldToJSONString(restored)).toBe(worldToJSONString(w));
  expect(copyGate.projects![0].progress).toBe(3);
  sim.runTurn();
  expect(copyGate.projects![0].progress).toBe(5);
});

test('multiple intruders halve only their underground district; the Great Tree stacks once on each opposing nest', () => {
  const { w, c, gate, order, enqueue } = setup();
  const satellite = { q: 0, r: 2 };
  w.map.setEntrance(satellite, c.id);
  const tunnel = { q: 0, r: 3 };
  w.map.excavate(tunnel, c.id, 'tunnel');
  const second = w.map.get(satellite, Layer.SURFACE)!;
  const districts = nestDistricts(w, c);
  const labor = () => [gate, second].map(g => productionLabor(w, c, g, districts).amount);
  expect(enqueue('nursery', satellite).ok).toBe(true);
  const foe = w.colonies.col2;
  for (let i = 0; i < 2; i++) Object.assign(foe.addMember('soldier'), onLayer(tunnel, Layer.UNDERGROUND));
  expect(order('feed_brood', { nest: satellite }).ok).toBe(true);
  expect(labor()).toEqual([2, 0.5]);
  for (let i = 0; i < 2; i++) Object.assign(foe.addMember('soldier'), onLayer({ q: 0, r: 0 }, Layer.SURFACE));
  expect(labor()).toEqual([1.5, 0.375]);
  advanceProduction(w);
  expect(second.projects![0].progress).toBe(0.375);
  const royal = { q: 1, r: 2 };
  w.map.excavate(royal, c.id, 'chamber', 'royal_chamber');
  Object.assign(foe.addMember('soldier'), onLayer(royal, Layer.UNDERGROUND));
  advanceProduction(w);
  expect(second.projects![0].progress).toBe(0.375);
  expect(productionLabor(w, c, second, nestDistricts(w, c))).toMatchObject({ amount: 0, royal: true, tree: true });
});

test('Royal Chamber occupation preserves overflow; clearing it releases the full overflow and reduced new Labor', () => {
  const { w, c, gate, enqueue } = setup();
  c.ledger.amounts.material = 3;
  expect(enqueue(sample).ok).toBe(true);
  expect(enqueue().ok).toBe(true);
  advanceProduction(w);
  expect(gate.laborOverflow).toBe(1);
  c.ledger.add('material', 8);
  const invader = w.colonies.col2.addMember('soldier');
  Object.assign(invader, onLayer(c.royal, Layer.UNDERGROUND));
  w.turn++;
  advanceProduction(w);
  expect(gate.projects![0].progress).toBe(0);
  expect(gate.laborOverflow).toBe(1);
  expect(c.ledger.get('material')).toBe(8);
  const resumed = worldFromJSONString(worldToJSONString(w))!;
  const savedGate = resumed.map.get(c.entrance, Layer.SURFACE)!;
  const soldier = resumed.colonies.col2.members.find(m => m.id === invader.id)!;
  Object.assign(soldier, onLayer(gate.projects![0].site, Layer.UNDERGROUND));
  resumed.turn++;
  advanceProduction(resumed);
  expect(savedGate.projects![0].progress).toBe(2); // 1 saved + (2 new × 0.5)
  expect(savedGate.laborOverflow).toBeUndefined();
  Object.assign(soldier, onLayer(c.entrance, Layer.SURFACE));
  resumed.turn++;
  advanceProduction(resumed);
  expect(savedGate.projects![0].progress).toBe(4);
});

test('friendly units, fallen intruders and the center of a map without a Great Tree do not reduce Labor', () => {
  for (const seats of [2, 3]) {
    const w = newMatch(12, undefined, makeSeats('red_ants', seats));
    const c = w.colonies.col1;
    const gate = w.map.get(c.entrance, Layer.SURFACE)!;
    const foe = w.colonies.col2;
    const center = onLayer({ q: 0, r: 0 }, Layer.SURFACE);
    const tree = w.map.get(center, Layer.SURFACE)?.biome === 'great_tree';
    expect(tree).toBe(seats === 2);
    Object.assign(c.addMember('soldier'), center);
    Object.assign(foe.addMember('soldier'), onLayer(c.royal, Layer.UNDERGROUND), { hp: 0 });
    Object.assign(foe.addMember('soldier'), center, { hp: tree ? 0 : 1 });
    expect(productionLabor(w, c, gate, nestDistricts(w, c))).toMatchObject({ amount: 2, tree: false, royal: false });
  }
});
