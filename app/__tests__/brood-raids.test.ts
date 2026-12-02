import {
  Colony, ColonyMember, Hex, HexOnLayer, Layer, World, advanceProduction, chamberSites, executeInstantOrder,
  finishChamber, hkey, neighbors, moveGroup, mpLeft, newMatch, onLayer, pathTo, raidTargets,
  reachable, resetMovement, resolveAttack, worldFromJSONString, worldToJSONString,
} from '../src/sim';

const reload = (w: World) => worldFromJSONString(worldToJSONString(w))!;
const coords = ({ q, r }: Hex) => ({ q, r });
const order = (w: World, c: Colony, type: string, p: Record<string, unknown>) =>
  executeInstantOrder(w, { colony: c.id, type, payload: p });

function setup(faction = 'red_ants') {
  const w = newMatch(7, undefined, [{ faction, owner: 'local' }, { faction: 'bullet_ants', owner: 'local2' }]);
  const [raider, victim] = w.colonyList();
  const nursery = coords(chamberSites(w, victim)[0]);
  finishChamber(w, victim, 'nursery', nursery);
  // The nursery and entrance are undefended. Keep the enemy queen and garrison in their royal chamber.
  for (const unit of victim.members) Object.assign(unit, onLayer(victim.royal, Layer.UNDERGROUND));
  const unit = raider.addMember(raider.faction.castes.includes('worker') ? 'worker' : 'media_cutter');
  Object.assign(unit, onLayer(victim.entrance, Layer.UNDERGROUND));
  const gate = w.map.get(victim.entrance, Layer.SURFACE)!;
  const raid = (kind: string, id: number) => order(w, raider, 'raid_brood', {
    carrier: unit.id, victim: victim.id, kind, broodId: id,
  });
  const queueWorker = () => {
    const larva = victim.ledger.lay(nursery);
    expect(order(w, victim, 'queue_brood', { caste: 'worker', larva: larva.id }).ok).toBe(true);
    return larva.id;
  };
  return { w, raider, victim, unit, nursery, gate, raid, queueWorker };
}

// Keep unrelated units stationary. Every step uses the ordinary group move and its MP budget.
function march(w: World, c: Colony, unit: ColonyMember, to: HexOnLayer) {
  for (let i = 0; i < 30 && hkey(onLayer(unit, unit.layer)) !== hkey(to); i++) {
    const from = onLayer(unit, unit.layer);
    const reach = reachable(w, c, from, Infinity, [unit]);
    expect(reach.has(hkey(to))).toBe(true);
    const at = pathTo(reach, to).reverse().find(h => reach.get(hkey(h))!.cost <= mpLeft(unit, c));
    if (at) expect(moveGroup(w, c.id, from, at, undefined, { manual: true, ids: [unit.id] }).ok).toBe(true);
    else {
      resetMovement(w);
      w.turn++;
    }
  }
  expect(hkey(onLayer(unit, unit.layer))).toBe(hkey(to));
}

test('raiding requires the selected enemy brood and the acting colony’s mobile unit on that exact underground tile', () => {
  const { w, raider, victim, unit, nursery, raid } = setup();
  const l = victim.ledger.lay(nursery);
  const other = victim.ledger.larvae[0];
  expect(raid('larva', l.id).ok).toBe(false); // adjacent entrance
  march(w, raider, unit, onLayer(nursery, Layer.SURFACE));
  expect(raid('larva', l.id).ok).toBe(false); // correct coordinates, wrong layer
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid('larva', other.id).ok).toBe(false);
  const payload = { carrier: unit.id, victim: victim.id, kind: 'larva', broodId: l.id };
  expect(order(w, victim, 'raid_brood', payload).ok).toBe(false);
  expect(order(w, raider, 'raid_brood', { ...payload, victim: raider.id }).ok).toBe(false);
  const home = w.map.get(nursery, Layer.UNDERGROUND)!;
  home.owner = raider.id;
  expect(raid('larva', l.id).ok).toBe(false);
  home.owner = victim.id;
  unit.data.cargo = { resource: 'sugar', amount: 1 };
  expect(raid('larva', l.id).ok).toBe(false);
  delete unit.data.cargo;
  const before = victim.ledger.larvae.map(l => l.id);
  expect(raid('larva', l.id).ok).toBe(true);
  expect(victim.ledger.larvae.map(l => l.id)).toEqual(before.filter(id => id !== l.id));
  expect(unit.data.broodCargo).toMatchObject({ kind: 'larva', broodId: l.id, victim: victim.id });
});

test('the stolen active cocoon restarts with normal costs and hatches once for the receiver across saves', () => {
  const { w, victim, raider, nursery, unit, gate, raid, queueWorker } = setup();
  const target = queueWorker(), next = queueWorker();
  advanceProduction(w);
  expect(gate.projects![0]).toMatchObject({ progress: 1.5, worked: true, paid: { sugar: 1 } });
  const before = victim.ledger.get('sugar');
  const startVictim = victim.countByCaste().worker, startRaider = raider.countByCaste().worker;
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid('cocoon', target).ok).toBe(true);
  expect(gate.projects).toHaveLength(1);
  expect(gate.projects![0]).toMatchObject({ cocoon: { larva: { id: next } }, progress: 0, paid: { sugar: 1 } });
  expect(victim.ledger.get('sugar')).toBe(before - 1);
  expect(order(w, raider, 'deliver_brood', { carrier: unit.id }).ok).toBe(false);

  const copy = reload(w);
  const c = copy.colonies[raider.id], m = c.members.find(item => item.id === unit.id)!;
  expect(m.data.broodCargo).toEqual(unit.data.broodCargo);
  march(copy, c, m, onLayer(c.royal, Layer.UNDERGROUND));
  const free = c.ledger.larvae.map(l => l.id);
  c.ledger.amounts.sugar = 0;
  const deliver = () => order(copy, c, 'deliver_brood', { carrier: m.id });
  const unpaid = worldToJSONString(copy);
  expect(deliver().ok).toBe(false);
  expect(worldToJSONString(copy)).toBe(unpaid);
  c.ledger.add('sugar', 5);
  expect(deliver().ok).toBe(true);
  expect(deliver().ok).toBe(false);
  expect(c.ledger.get('sugar')).toBe(4);
  expect(c.ledger.larvae.map(l => l.id)).toEqual(free);
  const receiving = copy.map.get(c.entrance, Layer.SURFACE)!.projects!;
  expect(receiving[0]).toMatchObject({ progress: 0, site: c.royal, cocoon: { caste: 'worker' } });
  const resumed = reload(copy);
  for (let i = 0; i < 6; i++) advanceProduction(resumed);
  expect(resumed.colonies[c.id].countByCaste().worker).toBe(startRaider + 1);
  expect(resumed.colonies[victim.id].countByCaste().worker).toBe(startVictim + 1); // only the untouched second project
  expect(resumed.colonies[c.id].members.at(-1)).toMatchObject({ ...c.royal, layer: Layer.UNDERGROUND });
  expect(resumed.colonies[c.id].ledger.get('sugar')).toBe(4);
});

test('taking an unpaid queued cocoon preserves the head and its ledger; abandoning cannot bypass the per-turn limit', () => {
  const { w, victim, raider, nursery, unit, gate, raid, queueWorker } = setup();
  queueWorker();
  const waiting = queueWorker();
  advanceProduction(w);
  const active = JSON.stringify(gate.projects![0]);
  const stock = victim.ledger.toJSON();
  const l = victim.ledger.lay(nursery);
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid('cocoon', waiting).ok).toBe(true);
  expect(gate.projects).toHaveLength(1);
  expect(JSON.stringify(gate.projects![0])).toBe(active);
  expect(victim.ledger.toJSON().amounts).toEqual(stock.amounts);
  expect(order(w, raider, 'abandon_brood', { carrier: unit.id }).ok).toBe(true);
  const copy = reload(w), c = copy.colonies[raider.id], m = c.members.find(x => x.id === unit.id)!;
  const payload = { carrier: m.id, victim: victim.id, kind: 'larva', broodId: l.id };
  expect(order(copy, c, 'raid_brood', payload).ok).toBe(false);
  copy.turn++;
  expect(order(copy, c, 'raid_brood', payload).ok).toBe(true);
  expect(m.data.broodCargo?.kind).toBe('larva');
  expect(order(copy, c, 'deliver_brood', { carrier: m.id }).ok).toBe(false);
});

test.each(['cocoon', 'larva'])('delivered %s becomes one local larva for a legal Leafcutter caste', kind => {
  const { w, victim, raider, nursery, unit, raid, queueWorker } = setup('leafcutters');
  const id = kind === 'cocoon' ? queueWorker() : victim.ledger.lay(nursery).id;
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid(kind, id).ok).toBe(true);
  march(w, raider, unit, onLayer(raider.royal, Layer.UNDERGROUND));
  const deliver = () => order(w, raider, 'deliver_brood', { carrier: unit.id });
  while (raider.ledger.larvae.length < raider.larvaeCap) raider.ledger.lay(raider.royal);
  expect(deliver().ok).toBe(false);
  expect(unit.data.broodCargo?.kind).toBe(kind);
  raider.ledger.takeLarva(raider.ledger.larvae[0].id);
  expect(deliver().ok).toBe(true);
  expect(deliver().ok).toBe(false);
  const larva = raider.ledger.larvae.at(-1)!;
  expect(coords(larva)).toEqual(raider.royal);
  expect(order(w, raider, 'queue_brood', { caste: 'worker', larva: larva.id }).ok).toBe(false);
  expect(order(w, raider, 'queue_brood', { caste: 'media_cutter', larva: larva.id }).ok).toBe(true);
  const before = raider.countByCaste().media_cutter;
  for (let i = 0; i < 10; i++) raider.matureBrood();
  expect(raider.countByCaste().media_cutter).toBe(before + 1);
});

test('military cocoons are excluded and killing a loaded carrier loses the brood only on resolved combat', () => {
  const { w, victim, raider, nursery, unit, raid } = setup();
  const war = neighbors(nursery).find(h => w.map.get(h, Layer.UNDERGROUND)?.f === '')!;
  w.map.excavate(war, victim.id, 'tunnel');
  finishChamber(w, victim, 'war_chamber', war);
  expect(order(w, victim, 'queue_brood', { caste: 'bullet_striker' }).ok).toBe(true);
  march(w, raider, unit, onLayer(war, Layer.UNDERGROUND));
  expect(raidTargets(w, raider, unit)).toEqual([]);
  const project = w.map.get(victim.entrance, Layer.SURFACE)!.projects![0];
  expect(raid('cocoon', project.cocoon!.larva.id).ok).toBe(false);
  const l = victim.ledger.lay(nursery);
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid('larva', l.id).ok).toBe(true);
  unit.hp = 1;
  const fighter = victim.addMember('bullet_striker');
  Object.assign(fighter, onLayer(war, Layer.UNDERGROUND));
  const from = onLayer(fighter, fighter.layer), to = onLayer(unit, unit.layer);
  const blocked = moveGroup(w, raider.id, to, from, undefined, { manual: true, ids: [unit.id] });
  expect(blocked.ok).toBe(false);
  expect(resolveAttack(w, victim.id, from, to, [fighter.caste], true).defenderLosses.map(m => m.id)).toContain(unit.id);
  expect(unit.data.broodCargo?.broodId).toBe(l.id);
  expect(resolveAttack(w, victim.id, from, to, [fighter.caste]).ok).toBe(true);
  expect(unit.data.broodCargo).toBeUndefined();
  expect(order(w, raider, 'deliver_brood', { carrier: unit.id }).ok).toBe(false);
  expect(reload(w).colonies[raider.id].members.some(m => m.id === unit.id)).toBe(false);
  expect(victim.ledger.larvae.some(egg => egg.id === l.id)).toBe(false);
});

test('a mobile raider can take visible stock from an undefended enemy Royal Chamber', () => {
  const { w, raider, victim, unit, raid } = setup();
  const exit = { q: 1, r: 3 }, royal = { q: 1, r: 4 };
  w.map.setEntrance(exit, victim.id);
  w.map.excavate(royal, victim.id, 'chamber', 'royal_chamber');
  const l = victim.ledger.lay(royal);
  march(w, raider, unit, onLayer(royal, Layer.UNDERGROUND));
  expect(raid('larva', l.id).ok).toBe(true);
  expect(unit.data.broodCargo).toMatchObject({ victim: victim.id, broodId: l.id });
  expect(victim.ledger.larvae).not.toContainEqual(l);
});

test('a full receiving queue keeps the cocoon aboard until a slot opens, even when all local larvae are reserved', () => {
  const { w, raider, nursery, unit, queueWorker, raid } = setup();
  const target = queueWorker();
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid('cocoon', target).ok).toBe(true);
  march(w, raider, unit, onLayer(raider.royal, Layer.UNDERGROUND));
  while (raider.ledger.larvae.length < 5) raider.ledger.lay(raider.royal);
  for (let i = 0; i < 5; i++) expect(order(w, raider, 'queue_brood', { caste: 'worker' }).ok).toBe(true);
  const deliver = () => order(w, raider, 'deliver_brood', { carrier: unit.id });
  const snapshot = worldToJSONString(w);
  expect(deliver().error).toMatch(/Queue full/);
  expect(worldToJSONString(w)).toBe(snapshot);
  advanceProduction(w);
  advanceProduction(w);
  expect(raider.ledger.larvae).toHaveLength(0);
  expect(deliver().ok).toBe(true);
  expect(raider.ledger.larvae).toHaveLength(0);
  expect(w.map.get(raider.entrance, Layer.SURFACE)!.projects!.at(-1)).toMatchObject({ progress: 0, cocoon: { caste: 'worker' } });
});

test.each([true, false])('a saved brood carrier strikes even when it dies, carrier attacks = %s', carrierAttacks => {
  const { w, victim, raider, nursery, unit, raid } = setup();
  const larva = victim.ledger.lay(nursery);
  march(w, raider, unit, onLayer(nursery, Layer.UNDERGROUND));
  expect(raid('larva', larva.id).ok).toBe(true);
  const adjacent = neighbors(nursery).find(h => w.map.get(h, Layer.UNDERGROUND)?.f === '')!;
  w.map.excavate(adjacent, victim.id, 'tunnel');
  const fighter = victim.addMember('soldier');
  Object.assign(fighter, onLayer(adjacent, Layer.UNDERGROUND));
  unit.hp = fighter.hp = 0.5;
  resetMovement(w);
  const saved = reload(w);
  const carrierAt = onLayer(nursery, Layer.UNDERGROUND);
  const fighterAt = onLayer(adjacent, Layer.UNDERGROUND);
  for (const game of [w, saved]) {
    const before = worldToJSONString(game);
    const fight = (preview: boolean) => resolveAttack(game, carrierAttacks ? raider.id : victim.id,
      carrierAttacks ? carrierAt : fighterAt, carrierAttacks ? fighterAt : carrierAt, undefined, preview);
    const p = fight(true);
    expect(worldToJSONString(game)).toBe(before);
    expect(p).toMatchObject({ attackerDamage: 0.5, defenderDamage: 0.5, advanced: false });
    expect(fight(false)).toEqual(p);
    const after = reload(game);
    expect(after.colonies[raider.id].members.some(m => m.id === unit.id)).toBe(false);
    expect(after.colonies[victim.id].members.some(m => m.id === fighter.id)).toBe(false);
    expect(order(after, after.colonies[raider.id], 'deliver_brood', { carrier: unit.id }).ok).toBe(false);
    expect(after.colonies[victim.id].ledger.larvae.some(l => l.id === larva.id)).toBe(false);
  }
  expect(worldToJSONString(saved)).toBe(worldToJSONString(w));
});
