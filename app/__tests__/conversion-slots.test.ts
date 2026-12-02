import {
  Layer, advanceProduction, affordableConversions, chamberSites, conversionRate, convertFood, eggsPerTurn, executeInstantOrder,
  finishChamber, makeSeats, nestDistricts, newMatch, planAI, queueProject,
} from '../src/sim';

function setup() {
  const w = newMatch(510, undefined, makeSeats('bullet_ants', 2));
  const c = w.colonies.col1;
  const home = w.map.get(c.entrance, Layer.SURFACE)!;
  const remote = { q: 0, r: 3 };
  w.map.setEntrance(remote, c.id);
  const satellite = w.map.get(remote, Layer.SURFACE)!;
  const enable = (at: typeof remote, enabled = true) =>
    executeInstantOrder(w, { colony: c.id, type: 'set_conversion', payload: { at, enabled } });
  return { w, c, home, satellite, enable };
}

test('conversion capacity is local and starts only when the owned War Chamber completes', () => {
  const { w, c, home, satellite, enable } = setup();
  Object.assign(c.ledger.amounts, { material: 10, secretions: 4 });
  expect(queueProject(w, c, home, 'war_chamber').ok).toBe(true);
  const districts = nestDistricts(w, c);
  const rates = () => [home, satellite].map(gate => conversionRate(w, districts, gate));
  expect(rates()).toEqual([1, 1]);
  enable(home);
  enable(satellite);
  expect(affordableConversions(w, c)).toBe(2);
  const site = home.projects![0].site;
  for (let i = 0; i < 10; i++) advanceProduction(w);
  expect(home.projects).toBeUndefined();
  expect(rates()).toEqual([2, 1]);
  expect(affordableConversions(w, c)).toBe(3);
  enable(home, false);
  expect(affordableConversions(w, c)).toBe(1);
  w.map.get(site, Layer.UNDERGROUND)!.owner = 'col2';
  expect(conversionRate(w, nestDistricts(w, c), home)).toBe(1);
});

test.each([[0.99, 3, 0], [3, 1.99, 1], [2.5, 4, 2]])('War Chamber with %f protein and %f honeydew makes %i', (p, h, made) => {
  const { w, c, home, enable } = setup();
  finishChamber(w, c, 'war_chamber', chamberSites(w, c)[0]);
  enable(home);
  Object.assign(c.ledger.amounts, { protein: p, sugar: h });
  convertFood(w, c);
  expect(c.ledger.totals()).toMatchObject({ protein: p - made, sugar: h - made, secretions: made });
});

test('the CPU budgets all enabled slots for brood, limited by affordable whole input pairs', () => {
  const run = (second: boolean, protein: number) => {
    const { w, c, home, satellite, enable } = setup();
    c.owner = 'ai:0';
    finishChamber(w, c, 'war_chamber', chamberSites(w, c)[0]);
    enable(home);
    enable(satellite, second);
    const upkeep = c.upkeepPerTurn();
    const reserve = 2 * (upkeep.sugar! + upkeep.protein! + eggsPerTurn(c));
    c.stats.food_gathered = 100;
    Object.assign(c.ledger.amounts, { protein, sugar: reserve + 6.5 - protein, material: 0 });
    const before = c.ledger.get('larvae');
    planAI(w);
    return before - c.ledger.get('larvae');
  };
  expect(run(false, 10)).toBeGreaterThan(0);
  expect(run(true, 10)).toBe(0);
  expect(run(true, 1)).toBeGreaterThan(0);
});
