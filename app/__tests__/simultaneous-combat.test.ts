import {
  Layer, MilitaryRole, caste, militaryRoleOf, newMatch, onLayer, resolveAttack, strikeMultiplier, worldToJSONString,
} from '../src/sim';

const west = { q: 0, r: 0, layer: Layer.SURFACE };
const east = { q: 1, r: 0, layer: Layer.SURFACE };

function fight(westCastes: string[], eastCastes: string[]) {
  const w = newMatch(7);
  const [a, b] = w.colonyList();
  for (const colony of [a, b]) {
    for (const m of colony.living()) Object.assign(m, onLayer(colony.royal, Layer.UNDERGROUND));
  }
  const place = (castes: string[], colony: typeof a, at: typeof west) => castes.map(id => {
    const m = colony.addMember(id);
    Object.assign(m, at);
    m.data.job = 'hold';
    return m;
  });
  const left = place(westCastes, a, west);
  const right = place(eastCastes, b, east);
  const attack = (fromWest: boolean, preview = false) => resolveAttack(w,
    fromWest ? a.id : b.id, fromWest ? west : east, fromWest ? east : west, undefined, preview);
  return { w, left, right, attack };
}

test('only caste-linked military tiers have roles, including Raider as Striker', () => {
  expect(militaryRoleOf('ember_swarm')).toBe('swarm');
  expect(militaryRoleOf('bullet_striker')).toBe('striker');
  expect(militaryRoleOf('fanged_soldier')).toBe('striker');
  for (const id of ['worker', 'queen', 'soldier', 'atta_major', 'media_cutter', 'crumb_scout']) {
    expect(militaryRoleOf(id)).toBeUndefined();
  }
});

test('role table covers both directions of every edge, even pairs and unknown roles', () => {
  const wins: [MilitaryRole, MilitaryRole][] = [
    ['swarm', 'heavy'], ['heavy', 'striker'], ['striker', 'swarm'], ['ranged', 'heavy'], ['striker', 'ranged'],
  ];
  for (const [a, b] of wins) {
    expect(strikeMultiplier(a, b)).toBe(1.25);
    expect(strikeMultiplier(b, a)).toBe(0.75);
  }
  for (const role of ['swarm', 'heavy', 'striker', 'ranged'] as const) {
    expect(strikeMultiplier(role, role)).toBe(1);
    expect(strikeMultiplier(role, undefined)).toBe(1);
    expect(strikeMultiplier(undefined, role)).toBe(1);
  }
  expect(strikeMultiplier('swarm', 'ranged')).toBe(1);
  expect(strikeMultiplier('ranged', 'swarm')).toBe(1);
});

test.each([true, false])('neutral soldiers deal the same full strike, west attacks = %s', fromWest => {
  const { attack, left, right } = fight(['soldier'], ['soldier']);
  const r = attack(fromWest);
  expect(r.ok).toBe(true);
  expect(r.attackerDamage).toBeCloseTo(4 / 1.25);
  expect(r.defenderDamage).toBeCloseTo(r.attackerDamage);
  expect(left[0].hp).toBe(right[0].hp);
});

test.each([true, false])('real Raider/Swarm matchup applies one edge per direction, west attacks = %s', fromWest => {
  const { attack, left, right } = fight(['fanged_soldier'], ['ember_swarm']);
  expect(attack(fromWest).ok).toBe(true);
  expect(13 - left[0].hp).toBeCloseTo(3 * 0.75 / 1.25);
  expect(8 - right[0].hp).toBeCloseTo(5 * 1.25 / 1.125);
});

test('both stacks commit full strikes before losses, with exact, side-effect-free previews', () => {
  const { w, left, right, attack } = fight(['soldier'], ['soldier']);
  left[0].hp = right[0].hp = 3;
  const before = worldToJSONString(w);
  const p = attack(true, true);
  expect(attack(true, true)).toEqual(p);
  expect(worldToJSONString(w)).toBe(before);
  expect(p).toMatchObject({ attackerDamage: 3, defenderDamage: 3, advanced: false,
    attackerLosses: [{ id: left[0].id }], defenderLosses: [{ id: right[0].id }] });
  expect(attack(true)).toEqual(p);
  expect([left[0].hp, right[0].hp]).toEqual([0, 0]);
});

test('a mixed strike spends each contributor proportionally and reprices the remainder against the next fighter', () => {
  const { left, right, attack } = fight(['fanged_soldier', 'soldier'], ['ember_swarm', 'worker']);
  right[0].hp = 4;
  const result = attack(true);
  const spent = 4 * 1.125 / (5 * 1.25 + 4);
  expect(right[0].hp).toBe(0);
  expect(right[1].hp).toBeCloseTo(caste('worker').hp - (1 - spent) * (5 + 4) / 1.125);
  expect(result.defenderLosses.map(f => f.id)).toEqual([right[0].id]);
  // The fallen Swarmer and neutral Worker both hit the front Raider.
  expect(13 - left[0].hp).toBeCloseTo((3 * 0.75 + 1) / 1.25);
  expect(left[1].hp).toBe(12);
});

test('a Bullet Striker applies its edge through two Swarmers on the same tile', () => {
  const { attack } = fight(['bullet_striker'], ['ember_swarm', 'ember_swarm']);
  expect(attack(true).defenderDamage).toBeCloseTo(9 * 1.25 / 1.125);
});

test('guard armor and the underground defender strike bonus survive the symmetric exchange', () => {
  const { w, left, right } = fight(['soldier'], ['soldier']);
  const from = onLayer(west, Layer.UNDERGROUND);
  const to = onLayer(east, Layer.UNDERGROUND);
  w.map.excavate(from, '', 'tunnel');
  w.map.excavate(to, '', 'tunnel');
  Object.assign(left[0], from);
  Object.assign(right[0], to);
  right[0].data.job = 'guard';
  const p = resolveAttack(w, 'col1', from, to, undefined, true);
  expect(p.ok).toBe(true);
  expect(p.defenderDamage).toBeCloseTo(4 / (1 + 3 / 8));
  expect(p.attackerDamage).toBeCloseTo(4 * 1.1 / 1.25);
});
