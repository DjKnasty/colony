import {
  Hex, Layer, Simulation, World, advanceProduction, caste, chamber, chamberSites, executeInstantOrder,
  finishChamber, makeSeats, newMatch, projectOption, worldFromJSONString, worldToJSONString,
} from '../src/sim';

const war = 'war_chamber';
const striker = 'bullet_striker';
const load = (w: World) => worldFromJSONString(worldToJSONString(w))!;
const gate = (w: World) => w.map.get(w.colonies.col1.entrance, Layer.SURFACE)!;
const order = (w: World, type: string, payload: Record<string, unknown>) =>
  executeInstantOrder(w, { colony: 'col1', type, payload: { nest: w.colonies.col1.entrance, ...payload } });
const train = (w: World, unit = striker, larva?: number) => order(w, 'queue_brood', { caste: unit, larva });
const setup = () => newMatch(7, undefined, makeSeats('bullet_ants', 2));
function tunnel(w: World, at: Hex, dq: number, dr: number) {
  const dest = { q: at.q + dq, r: at.r + dr };
  w.map.excavate(dest, 'col1', 'tunnel');
  return dest;
}

test('build the War Chamber, then pay, reload, and hatch one T1 signature in that chamber', () => {
  let w = setup();
  const c = w.colonies.col1;
  c.ledger.amounts.material = 12;
  c.ledger.amounts.secretions = 3;
  const stock = { ...c.ledger.totals() };
  expect(train(w).error).toMatch(/War Chamber/);
  expect(c.ledger.totals()).toEqual(stock);
  expect(order(w, 'queue_project', { project: war }).ok).toBe(true);
  const site = gate(w).projects![0].site;
  expect(order(w, 'build_chamber', { chamber: war, at: site }).ok).toBe(false);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(0);
  c.ledger.add('secretions', 1);
  advanceProduction(w);
  expect(gate(w).projects![0]).toMatchObject({ paid: { material: 10, secretions: 4 }, progress: 2 });
  expect(train(w).ok).toBe(false);
  w = load(w);
  for (let i = 0; i < 9; i++) advanceProduction(w);
  const owner = w.colonies.col1;
  expect(owner.chamberCount(war)).toBe(1);
  expect(w.map.get(site, Layer.UNDERGROUND)?.chamber).toBe(war);
  expect([owner.ledger.get('material'), owner.ledger.get('secretions')]).toEqual([2, 0]);

  const larva = owner.ledger.larvae[1];
  const protein = owner.ledger.get('protein'), honeydew = owner.ledger.get('sugar');
  expect(train(w, striker, larva.id).ok).toBe(true);
  expect(train(w, striker, larva.id).ok).toBe(false);
  expect(gate(w).projects![0]).toMatchObject({ site, cocoon: { caste: striker, larva } });
  expect(owner.brood).toHaveLength(0);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(4);
  w = load(w);
  const colony = w.colonies.col1;
  const count = colony.countByCaste()[striker] ?? 0;
  advanceProduction(w);
  advanceProduction(w);
  expect(colony.countByCaste()[striker]).toBe(count + 1);
  expect(gate(w).projects).toBeUndefined();
  expect(colony.members.at(-1)).toMatchObject({ ...site, caste: striker, layer: Layer.UNDERGROUND, data: { job: 'hold' } });
  expect([colony.ledger.get('protein'), colony.ledger.get('sugar')]).toEqual([protein - 2, honeydew - 1]);
  expect(caste(striker).labor).toBe(6);
  expect(chamber(war).labor).toBe(20);
});

test('military Labor stays local and cannot accelerate Workers or buildings', () => {
  const w = setup(), c = w.colonies.col1;
  const site = chamberSites(w, c)[0];
  finishChamber(w, c, war, site);
  expect(train(w, 'worker').ok).toBe(true);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(2);
  advanceProduction(w);

  tunnel(w, c.royal, 1, 0);
  expect(order(w, 'queue_project', { project: 'nursery' }).ok).toBe(true);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(2);
  for (let i = 0; i < 7; i++) advanceProduction(w);
  expect(train(w).ok).toBe(true);
  advanceProduction(w);
  expect(gate(w).projects![0].progress).toBe(5);
  expect(order(w, 'queue_brood', { caste: 'worker' }).ok).toBe(true);
  // Finishing the remaining 1 military Labor leaves 1 Nursery + 2 general Labor for the Worker.
  advanceProduction(w);
  expect(gate(w).projects![0]).toMatchObject({ progress: 3, cocoon: { caste: 'worker' } });

  const remote = { q: 0, r: 3 };
  w.map.setEntrance(remote, c.id);
  w.map.excavate(remote, c.id, 'chamber', 'royal_chamber');
  tunnel(w, remote, 0, 1);
  c.ledger.lay(remote);
  const larva = c.ledger.larvae.at(-1)!;
  expect(train(w, striker, larva.id).error).toMatch(/in this nest/);
  expect(c.ledger.larvae).toContainEqual(larva);
  expect(projectOption(w, c, w.map.get(remote, Layer.SURFACE)!, war).reason).toBe('');
});

test('the Army bivouac retains its signature and already-paid Strikers complete their saved timer', () => {
  const w = newMatch(7, undefined, makeSeats('army_ants', 2));
  expect(order(w, 'queue_project', { project: war }).ok).toBe(false);
  expect(train(w, 'fanged_soldier').ok).toBe(true);
  expect(w.colonies.col1.brood[0].caste).toBe('fanged_soldier');

  const old = setup();
  old.colonies.col1.brood.push({ caste: striker, turns_left: 1 });
  const copy = load(old);
  const before = copy.colonies.col1.countByCaste()[striker] ?? 0;
  const sim = new Simulation(copy);
  sim.runTurn();
  expect(sim.report.colonies.col1.hatched.filter(unit => unit === striker)).toHaveLength(1);
  expect(copy.colonies.col1.countByCaste()[striker]).toBe(before + 1);
});
