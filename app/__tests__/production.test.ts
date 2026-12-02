import {
  Hex, Layer, Simulation, advanceProduction, broodSpeed, chamber, chambers, eggsPerTurn,
  executeInstantOrder, jobOf, key, nestDistricts, nestLabor, newMatch, onLayer, worldFromJSONString, worldToJSONString,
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
