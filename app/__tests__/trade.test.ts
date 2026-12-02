import legacySave from './fixtures/m1-duel-turn-2.json';
import {
  Colony, Layer, World, checkVictory, executeInstantOrder, key, makeSeats, moveGroup, newMatch, onLayer,
  resetMovement, resolveAttack, runAutopilot, shipmentIssue, worldFromJSONString, worldToJSONString,
} from '../src/sim';

const surface = (q: number) => ({ q, r: 0, layer: Layer.SURFACE });

function setup(caste = 'worker', gap?: number) {
  const w = newMatch(11);
  const [sender, receiver] = w.colonyList();
  for (const c of w.colonyList()) {
    for (const m of c.living()) Object.assign(m, onLayer(c.royal, Layer.UNDERGROUND));
    for (const m of c.living()) m.data.job = 'hold';
    c.visitedSurface.clear();
  }
  for (let q = -4; q <= 4; q++) {
    w.map.get(surface(q), Layer.SURFACE)!.biome = 'grass';
    if (q !== gap) sender.visit(surface(q), Layer.SURFACE);
  }
  const m = sender.addMember(caste);
  Object.assign(m, surface(4));
  m.data.job = 'hold';
  const payload = { from: sender.entrance, to: receiver.entrance, recipient: receiver.id,
    carrier: m.id, resource: 'material', amount: 2 };
  const ship = () => executeInstantOrder(w, { colony: sender.id, type: 'ship_stock', payload });
  const turn = () => { resetMovement(w); w.turn++; runAutopilot(w); };
  return { w, sender, receiver, m, ship, turn, payload };
}

const ledgers = (a: Colony, b: Colony) => [a.ledger.totals(), b.ledger.totals()];

test('only the sender’s visits connect the route, including intermediate movement hexes', () => {
  const { w, sender, receiver, m, ship } = setup('worker', 0);
  receiver.visit(surface(0), Layer.SURFACE);
  const before = ledgers(sender, receiver);
  expect(ship()).toMatchObject({ ok: false, error: expect.stringMatching(/nvisited/) });
  expect(m.data.cargo).toBeUndefined();
  expect(ledgers(sender, receiver)).toEqual(before);
  const scout = sender.addMember('scout');
  Object.assign(scout, surface(1));
  expect(moveGroup(w, sender.id, surface(1), surface(-1), ['scout']).ok).toBe(true);
  expect(sender.visitedSurface.has(key(surface(0)))).toBe(true);
  const saved = worldFromJSONString(worldToJSONString(w))!;
  expect([...saved.colonies.col1.visitedSurface].sort()).toEqual([...sender.visitedSurface].sort());
  expect([...saved.colonies.col2.visitedSurface]).toEqual([key(surface(0))]);
  expect(ship().ok).toBe(true);
});

test('legacy visits come from owned entrances and current living surface positions only', () => {
  const w = worldFromJSONString(JSON.stringify(legacySave))!;
  for (const c of w.colonyList()) {
    const expected = new Set([key(c.entrance), ...c.living().filter(m => m.layer === Layer.SURFACE).map(key)]);
    expect(c.visitedSurface).toEqual(expected);
    expect(c.living().some(m => m.data.shipment)).toBe(false);
  }
});

test('a loaded shipment resumes on its exact surface route and settles once', () => {
  const { w, sender, receiver, m, ship, turn } = setup();
  const [s, r] = ledgers(sender, receiver);
  expect(ship().ok).toBe(true);
  expect(ship().ok).toBe(false);
  runAutopilot(w);
  expect(m.q).toBe(4);
  turn();
  expect(m.q).toBe(2);
  expect(m.data.cargo).toEqual({ resource: 'material', amount: 2 });
  expect(ledgers(sender, receiver)).toEqual([{ ...s, material: s.material - 2 }, r]);
  const copy = worldFromJSONString(worldToJSONString(w))!;
  expect(worldToJSONString(copy)).toBe(worldToJSONString(w));
  for (let i = 0; i < 4; i++) {
    turn();
    resetMovement(copy); copy.turn++; runAutopilot(copy);
    expect(worldToJSONString(copy)).toBe(worldToJSONString(w));
  }
  expect(m).toMatchObject(surface(-3));
  expect(m.data.cargo).toBeUndefined();
  expect(m.data.shipment).toBeUndefined();
  expect(ledgers(sender, receiver)).toEqual([{ ...s, material: s.material - 2 }, { ...r, material: r.material + 2 }]);
});

test('replete loads only affordable honeydew, then retries destination capacity with the remainder aboard', () => {
  const { sender, receiver, m, ship, payload, turn } = setup('replete');
  receiver.ledger.caps.sugar = receiver.ledger.get('sugar');
  const [s, r] = ledgers(sender, receiver);
  expect(ship().ok).toBe(false);
  payload.resource = 'sugar';
  payload.amount = 7;
  expect(ship().ok).toBe(false);
  payload.amount = 6;
  sender.ledger.amounts.sugar = 5.99999;
  expect(ship().ok).toBe(false);
  expect(sender.ledger.get('sugar')).toBe(5.99999);
  sender.ledger.amounts.sugar = s.sugar;
  expect(ship().ok).toBe(true);
  for (let i = 0; i < 9; i++) turn();
  expect(m).toMatchObject(surface(-3));
  expect(m.data.cargo).toEqual({ resource: 'sugar', amount: 6 });
  expect(ledgers(sender, receiver)).toEqual([{ ...s, sugar: s.sugar - 6 }, r]);
  receiver.ledger.caps.sugar += 2;
  turn(); turn();
  expect(m.data.cargo?.amount).toBe(4);
  expect(ledgers(sender, receiver)).toEqual([{ ...s, sugar: s.sugar - 6 }, { ...r, sugar: r.sugar + 2 }]);
  receiver.ledger.caps.sugar += 10;
  turn(); turn();
  expect(m.data.cargo).toBeUndefined();
  expect(ledgers(sender, receiver)).toEqual([{ ...s, sugar: s.sugar - 6 }, { ...r, sugar: r.sugar + 6 }]);
});

test('a hostile unit on the path pauses movement and payment until it leaves', () => {
  const { w, sender, receiver, m, ship, turn } = setup();
  expect(ship().ok).toBe(true);
  turn();
  const before = ledgers(sender, receiver);
  const guard = receiver.addMember('soldier');
  guard.data.job = 'hold';
  Object.assign(guard, surface(-1));
  expect(shipmentIssue(w, sender, m, m.data.shipment!)).toMatch(/occupied/);
  for (let i = 0; i < 5; i++) turn();
  expect(m.q).toBe(2);
  expect(m.data.cargo?.amount).toBe(2);
  expect(ledgers(sender, receiver)).toEqual(before);
  Object.assign(guard, surface(-4));
  for (let i = 0; i < 5; i++) turn();
  expect(m.data.cargo).toBeUndefined();
  expect(ledgers(sender, receiver)).toEqual([before[0], { ...before[1], material: before[1].material + 2 }]);
});

function addThirdColony(w: World) {
  const third = newMatch(11, undefined, makeSeats('red_ants', 3)).colonies.col3;
  w.colonies[third.id] = third;
  for (const unit of third.living()) {
    Object.assign(unit, onLayer(third.royal, Layer.UNDERGROUND));
    unit.data.job = 'hold';
  }
  return third;
}

test.each(['source', 'destination'])('capture of the %s nest pauses the original shipment', endpoint => {
  const { w, sender, receiver, m, ship, turn } = setup();
  const third = addThirdColony(w);
  expect(ship().ok).toBe(true);
  turn();
  const gate = endpoint === 'source' ? sender.entrance : receiver.entrance;
  // A colony can lose a satellite while its carrier is still alive.
  if (endpoint === 'source') w.map.get(gate, Layer.SURFACE)!.owner = third.id;
  else {
    receiver.queen()!.hp = 0;
    receiver.flags.killed_by = 3;
    checkVictory(w);
  }
  expect(w.map.get(gate, Layer.SURFACE)?.owner).toBe(third.id);
  const before = [sender, receiver, third].map(c => c.ledger.totals());
  expect(shipmentIssue(w, sender, m, m.data.shipment!)).toMatch(/changed owner/);
  for (let i = 0; i < 5; i++) turn();
  expect(m.q).toBe(2);
  expect(m.data.cargo?.amount).toBe(2);
  expect([sender, receiver, third].map(c => c.ledger.totals())).toEqual(before);
});

test.each(['attacker', 'defender'])('a carrier killed as %s surrenders its shipment exactly once, after preview', side => {
  const { w, sender, receiver, m, ship, turn } = setup();
  expect(ship().ok).toBe(true);
  turn();
  resetMovement(w);
  const raider = addThirdColony(w);
  const raiderBefore = raider.ledger.totals();
  const rival = raider.addMember('soldier');
  Object.assign(rival, surface(1));
  m.hp = 0.1;
  const carrierAttacks = side === 'attacker';
  const attack = (preview: boolean) => resolveAttack(w, carrierAttacks ? sender.id : raider.id,
    surface(carrierAttacks ? 2 : 1), surface(carrierAttacks ? 1 : 2), undefined, preview);
  const before = ledgers(sender, receiver);
  const json = worldToJSONString(w);
  expect(attack(true).ok).toBe(true);
  expect(worldToJSONString(w)).toBe(json);
  const result = attack(false);
  expect(result.ok).toBe(true);
  expect(carrierAttacks ? result.attackerLosses : result.defenderLosses).toContainEqual({ id: m.id, caste: m.caste });
  expect(m.data.cargo).toBeUndefined();
  expect(m.data.shipment).toBeUndefined();
  expect(raider.ledger.totals()).toEqual({ ...raiderBefore, material: raiderBefore.material + 2 });
  expect(attack(false).ok).toBe(false);
  for (let i = 0; i < 8; i++) turn();
  expect(ledgers(sender, receiver)).toEqual(before);
  expect(raider.ledger.totals()).toEqual({ ...raiderBefore, material: raiderBefore.material + 2 });
});

test('recalling a paused shipment brings its cargo home through the forage loop', () => {
  const { w, sender, receiver, m, ship, turn } = setup();
  const before = ledgers(sender, receiver);
  expect(ship().ok).toBe(true);
  turn();
  const block = receiver.addMember('soldier');
  Object.assign(block, surface(0));
  block.data.job = 'hold';
  const recall = { colony: sender.id, type: 'recall_shipment', payload: { carrier: m.id } };
  expect(executeInstantOrder(w, recall).ok).toBe(true);
  expect(executeInstantOrder(w, recall).ok).toBe(false);
  expect(m.data.cargo?.amount).toBe(2);
  expect(sender.ledger.get('material')).toBe(before[0].material - 2);
  turn();
  expect(m).toMatchObject(surface(4));
  expect(m.data.cargo).toBeUndefined();
  expect(ledgers(sender, receiver)).toEqual(before);
});

test.each([4, -4])('a third colony occupying the endpoint at %i blocks a loaded shipment', q => {
  const { w, sender, receiver, m, ship, turn } = setup();
  const third = addThirdColony(w);
  expect(ship().ok).toBe(true);
  turn();
  const before = ledgers(sender, receiver);
  const guard = third.addMember('soldier');
  guard.data.job = 'hold';
  Object.assign(guard, surface(q));
  for (let i = 0; i < 5; i++) turn();
  expect(m.q).toBe(2);
  expect(m.data.cargo?.amount).toBe(2);
  expect(ledgers(sender, receiver)).toEqual(before);
});
