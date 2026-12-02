import legacySave from './fixtures/m1-duel-turn-2.json';
import {
  Layer, Phase, Simulation, chamberSites, finishChamber, convertFood, executeInstantOrder, makeNode, makeSeats, moveGroup, newMatch, onLayer,
  resetMovement, runAutopilot, worldFromJSONString, worldToJSONString,
} from '../src/sim';

function trip(caste = 'worker', resource = 'protein') {
  const w = newMatch(4);
  const c = w.colonies.col1;
  for (const colony of w.colonyList()) for (const m of colony.members) m.data.job = 'hold';
  const gate = onLayer(c.entrance, Layer.SURFACE);
  const at = { ...gate, q: gate.q + 1 };
  const m = c.addMember(caste);
  Object.assign(m, gate);
  m.data.job = 'forage';
  const node = makeNode('trip', resource, 12, 0, at);
  w.nodes = { trip: node };
  return { w, c, m, gate, at, node };
}

test.each([['worker', 'protein', 2], ['replete', 'sugar', 6]] as const)(
  '%s takes one full turn to load and delivers exactly once after reload', (caste, res, capacity) => {
    const { w, c, m, node, at } = trip(caste, res);
    const before = c.ledger.get(res);
    runAutopilot(w);
    expect(m).toMatchObject(at);
    expect(node.amount).toBe(12);
    expect(m.data.cargo).toBeUndefined();
    resetMovement(w);
    const outbound = worldFromJSONString(worldToJSONString(w))!;
    runAutopilot(w);
    runAutopilot(outbound);
    expect(worldToJSONString(outbound)).toBe(worldToJSONString(w));
    expect(m).toMatchObject(at);
    expect(m.data.cargo).toEqual({ resource: res, amount: capacity });
    expect(node.amount).toBe(12 - capacity);
    expect(c.ledger.get(res)).toBe(before);

    const returning = worldFromJSONString(worldToJSONString(w))!;
    for (const game of [w, returning]) {
      resetMovement(game);
      runAutopilot(game);
      expect(game.colonies.col1.ledger.get(res)).toBe(before + capacity);
      expect(game.colonies.col1.members.find(x => x.id === m.id)?.data.cargo).toBeUndefined();
      expect(game.nodes.trip.amount).toBe(12 - capacity);
    }
    expect(worldToJSONString(returning)).toBe(worldToJSONString(w));
  });

test('a replete ignores protein and material, and caps a load at the actual stock', () => {
  const { w, m, node, at } = trip('replete');
  Object.assign(m, at);
  for (const type of ['protein', 'material']) {
    node.type = type;
    runAutopilot(w);
    expect(m.data.cargo).toBeUndefined();
    expect(node.amount).toBe(12);
  }
  node.type = 'sugar';
  node.amount = 2.5;
  runAutopilot(w);
  expect(m.data.cargo).toEqual({ resource: 'sugar', amount: 2.5 });
  expect(node.amount).toBe(0);
});

test('only owned entrances can receive a load or enable conversion', () => {
  const { w, c, m, at } = trip();
  Object.assign(m, at);
  m.data.job = 'hold';
  m.data.cargo = { resource: 'protein', amount: 2 };
  const tile = w.map.get(at, Layer.SURFACE)!;
  tile.entrance = true;
  tile.owner = 'col2';
  const order = (enabled: boolean) => executeInstantOrder(w, { colony: c.id, type: 'set_conversion', payload: { at, enabled } });
  expect(order(true).ok).toBe(false);
  runAutopilot(w);
  expect(m.data.cargo?.amount).toBe(2);
  tile.owner = c.id;
  runAutopilot(w);
  expect(m.data.cargo).toBeUndefined();

  convertFood(w, c);
  expect(c.ledger.get('secretions')).toBe(0);
  expect(order(true).ok).toBe(true);
  const reloaded = worldFromJSONString(worldToJSONString(w))!;
  expect(reloaded.map.get(at, Layer.SURFACE)?.convertFood).toBe(true);
  for (const [protein, sugar] of [[0.99999, 1], [1, 0.99999], [2, 3]]) {
    c.ledger.amounts.protein = protein;
    c.ledger.amounts.sugar = sugar;
    convertFood(w, c);
    const count = protein >= 1 && sugar >= 1 ? 1 : 0;
    expect(c.ledger.get('protein')).toBe(protein - count);
    expect(c.ledger.get('sugar')).toBe(sugar - count);
    expect(c.ledger.get('secretions')).toBe(count);
  }
  expect(order(false).ok).toBe(true);
  convertFood(w, c);
  expect(c.ledger.get('secretions')).toBe(1);
});

test('capturing a nest requires its new owner to opt in to conversion', () => {
  const w = newMatch(1337, undefined, makeSeats('red_ants', 3));
  const [victor, defender, survivor] = w.colonyList();
  const sim = new Simulation(w);
  const gate = defender.entrance;
  finishChamber(w, defender, 'war_chamber', chamberSites(w, defender)[0]);
  const enable = (colony: string) => executeInstantOrder(w, {
    colony, type: 'set_conversion', payload: { at: gate, enabled: true },
  });
  expect(enable(defender.id).ok).toBe(true);

  const from = onLayer(gate, Layer.UNDERGROUND);
  const to = onLayer(defender.royal, Layer.UNDERGROUND);
  // Stage a breached nest with its wounded queen alone in the Royal Chamber.
  for (const m of defender.members) {
    if (m !== defender.queen()) Object.assign(m, onLayer(gate, Layer.SURFACE));
  }
  defender.queen()!.hp = 1;
  Object.assign(victor.addMember('soldier'), from);
  for (const m of victor.members) m.data.job = 'hold';
  sim.submitOrder({ colony: victor.id, type: 'attack', payload: { from, to } });

  const advanceToForage = () => {
    while (w.phase !== Phase.FORAGE) sim.onTick(w.tick + 1);
  };
  advanceToForage();
  expect(defender.eliminated).toBe(true);
  expect(w.map.get(gate, Layer.SURFACE)?.owner).toBe(victor.id);
  expect(survivor.queen()).toBeDefined();
  expect(w.winner).toBeNull();

  const checkConversion = (spent: number) => {
    const before = victor.ledger.totals();
    expect(Math.min(before.sugar, before.protein)).toBeGreaterThanOrEqual(1);
    sim.onTick(w.tick + 1);
    expect(victor.ledger.get('sugar')).toBe(before.sugar - spent);
    expect(victor.ledger.get('protein')).toBe(before.protein - spent);
    expect(victor.ledger.get('secretions')).toBe(before.secretions + spent);
  };
  checkConversion(0);
  expect(enable(victor.id).ok).toBe(true);
  advanceToForage();
  checkConversion(2);
});

test('worker travel covers two grass hexes or three own-trail hexes; repletes move at half speed', () => {
  for (const caste of ['worker', 'replete']) {
    const { w, c, m, gate } = trip(caste);
    const target = (steps: number) => ({ ...gate, q: gate.q - steps });
    const move = (steps: number) => moveGroup(w, c.id, gate, target(steps), undefined, { ids: [m.id] }).ok;
    for (const tile of w.map.tiles(Layer.SURFACE)) tile.biome = 'grass';
    const speed = caste === 'worker' ? 2 : 1;
    expect(move(speed + 1)).toBe(false);
    expect(move(speed)).toBe(true);
    for (const tile of w.map.tiles(Layer.SURFACE)) tile.scent.col1 = 3;
    for (const turn of [1, 2]) {
      Object.assign(m, gate);
      resetMovement(w);
      w.turn = turn;
      const onTrail = caste === 'worker' ? 3 : turn;
      expect(move(onTrail + 1)).toBe(false);
      expect(move(onTrail)).toBe(true);
    }
  }
});

test('old saves load with empty carriers and conversion off', () => {
  const w = worldFromJSONString(JSON.stringify(legacySave))!;
  expect(w.colonyList().flatMap(c => c.members).every(m => !m.data.cargo)).toBe(true);
  expect(w.map.tiles(Layer.SURFACE).every(t => !t.convertFood)).toBe(true);
  new Simulation(w).runTurn();
  expect(w.turn).toBe(3);
});

const cpuStarts = [
  [2, 1], [2, 7], [2, 19], [2, 42], [2, 1337],
  [3, 1], [3, 1337], [4, 1], [4, 1337], [5, 1], [5, 1337],
];
test.each(cpuStarts)('%i CPU colonies avoid starvation deaths through turn 20 at seed %i', (players, seed) => {
  const seats = makeSeats('red_ants', players).map((s, i) => ({ ...s, owner: 'ai:' + i }));
  const w = newMatch(seed, undefined, seats);
  const sim = new Simulation(w);
  const starvationDeaths: string[] = [];
  sim.events.on('memberDied', (id, _caste, cause) => {
    if (cause === 'starvation') starvationDeaths.push(id);
  });
  for (let i = 0; i < 20; i++) {
    sim.runTurn();
    for (const c of w.colonyList()) {
      expect(c.queen()).toBeDefined();
      if (players === 2 && i < 12) expect(c.starvingTurns).toBe(0);
    }
  }
  expect(starvationDeaths).toHaveLength(0);
  for (const c of w.colonyList()) expect(c.stats.food_gathered).toBeGreaterThan(0);
});

test('conversion runs once per enabled nest each turn, including after reload', () => {
  const { w, c, gate, at } = trip();
  const captured = w.map.get(at, Layer.SURFACE)!;
  captured.owner = c.id;
  captured.entrance = true;
  for (const nest of [gate, at]) {
    expect(executeInstantOrder(w, { colony: c.id, type: 'set_conversion', payload: { at: nest, enabled: true } }).ok).toBe(true);
  }
  new Simulation(w).runTurn();
  expect(c.ledger.get('secretions')).toBe(2);
  const saved = worldFromJSONString(worldToJSONString(w))!;
  expect(executeInstantOrder(saved, { colony: c.id, type: 'set_conversion', payload: { at, enabled: false } }).ok).toBe(true);
  new Simulation(saved).runTurn();
  expect(saved.colonies.col1.ledger.get('secretions')).toBe(3);
  expect(saved.colonies.col2.ledger.get('secretions')).toBe(0);
});

test('a delivery keeps the remainder aboard when nest storage fills', () => {
  const { w, c, m } = trip();
  c.ledger.caps.protein = 5;
  c.ledger.amounts.protein = 4;
  m.data.cargo = { resource: 'protein', amount: 2 };
  runAutopilot(w);
  expect(c.ledger.get('protein')).toBe(5);
  expect(m.data.cargo.amount).toBe(1);
  c.ledger.spend({ protein: 1 });
  runAutopilot(w);
  expect(c.ledger.get('protein')).toBe(5);
  expect(m.data.cargo).toBeUndefined();
});
