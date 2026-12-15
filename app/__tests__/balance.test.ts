/** Balance-critical rules (tuned with bench/balance.sh; see docs/PLAYTEST.md). */
import {
  ColonyMember, Layer, PANTRY_FLOOR, PANTRY_RAID, SPOILS_SHARE, World, applyTraitsDawn, besiegedByOther, caste,
  Simulation, aiLevel, checkVictory, makeSeats, newMatch, pickTarget, strength,
} from '../src/sim';

function place(w: World, id: string, castes: string[], at: { q: number; r: number }): ColonyMember[] {
  const c = w.colonies[id];
  return castes.map((k) => {
    const m = c.addMember(k);
    m.q = at.q;
    m.r = at.r;
    m.layer = Layer.SURFACE;
    m.data = { job: 'hold' };
    return m;
  });
}

describe('conquest', () => {
  test('the conqueror carries off most of the fallen colony stores', () => {
    const w = newMatch(5, undefined, makeSeats('red_ants', 3));
    const [a, b] = [w.colonies.col1, w.colonies.col2];
    b.ledger.add('sugar', 40);
    b.ledger.add('protein', 20);
    const loot = Math.floor(b.ledger.get('sugar') * SPOILS_SHARE);
    const s0 = a.ledger.get('sugar');
    b.flags.killed_by = 1;
    b.queen()!.hp = 0;
    checkVictory(w);
    expect(b.eliminated).toBe(true);
    expect(a.ledger.get('sugar')).toBeGreaterThanOrEqual(Math.min(s0 + loot, a.ledger.caps.sugar ?? Infinity));
    expect(a.ledger.get('sugar')).toBeGreaterThan(s0);
  });
});

describe('Sugar Ants pantry raid', () => {
  function setup(foeSugar: number) {
    const w = newMatch(3, undefined, makeSeats('sugar_ants', 2));
    const foe = w.colonies.col2;
    const spy = w.colonies.col1.living().find((m) => m.caste === 'crumb_scout')!;
    Object.assign(spy, { q: foe.entrance.q, r: foe.entrance.r, layer: Layer.SURFACE });
    foe.ledger.drain('sugar', foe.ledger.get('sugar'));
    foe.ledger.add('sugar', foeSugar);
    return { w, foe };
  }
  test(`each Crumb Scout skims ${PANTRY_RAID} sugar of surplus a turn`, () => {
    const { w, foe } = setup(PANTRY_FLOOR + 5);
    applyTraitsDawn(w);
    expect(foe.ledger.get('sugar')).toBeCloseTo(PANTRY_FLOOR + 5 - PANTRY_RAID);
  });
  test(`the last ${PANTRY_FLOOR} sugar can't be stolen`, () => {
    const { w, foe } = setup(PANTRY_FLOOR);
    applyTraitsDawn(w);
    expect(foe.ledger.get('sugar')).toBeCloseTo(PANTRY_FLOOR);
  });
});

describe('AI targeting', () => {
  test("armies don't dogpile a nest another colony is already besieging", () => {
    const w = newMatch(11, undefined, makeSeats('red_ants', 4));
    const [me, b, c] = [w.colonies.col1, w.colonies.col2, w.colonies.col3];
    const first = pickTarget(w, me)!;
    // someone else (not me, not the target) parks an army on that nest's doorstep
    const other = [b, c, w.colonies.col4].find((o) => o.id !== first.id)!;
    place(w, other.id, ['soldier', 'soldier', 'soldier'], first.entrance);
    expect(besiegedByOther(w, me, first)).toBe(true);
    me.flags.attacking = 0;
    expect(pickTarget(w, me)!.id).not.toBe(first.id);
  });
});

describe('unit costs (glass cannon stays affordable)', () => {
  test('a Bullet Striker hits harder than any line soldier but costs no more than an Atta major', () => {
    const s = caste('bullet_striker');
    expect(s.attack).toBeGreaterThan(caste('fanged_soldier').attack);
    const total = (id: string) => Object.entries(caste(id).cost ?? {}).filter(([k]) => k !== 'larvae').reduce((t, [, v]) => t + Number(v), 0);
    expect(total('bullet_striker')).toBeLessThanOrEqual(total('atta_major'));
  });
  test('strength() rates a soldier above a worker', () => {
    const w = newMatch(2);
    const [sol] = place(w, 'col1', ['soldier'], { q: 0, r: 0 });
    const [wk] = place(w, 'col1', ['worker'], { q: 0, r: 0 });
    expect(strength([sol])).toBeGreaterThan(strength([wk]));
  });
});

describe('AI aggression setting', () => {
  function firstAttack(level: number, seed: number) {
    const w = newMatch(seed, undefined, makeSeats('red_ants', 4).map((s, i) => ({ ...s, owner: `ai:${i}` })));
    w.flags.ai_level = level;
    const sim = new Simulation(w);
    while (!w.winner && w.turn <= 60) {
      sim.runTurn();
      if (w.colonyList().some((c) => c.flags.attacking)) return w.turn - 1;
    }
    return 99;
  }
  test('easy AIs go to war later than hard ones', () => {
    const seeds = [3, 4, 5, 6];
    const avg = (l: number) => seeds.reduce((t, s) => t + firstAttack(l, s), 0) / seeds.length;
    const [easy, normal, hard] = [avg(0), avg(1), avg(2)];
    expect(easy).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThanOrEqual(hard);
    expect(aiLevelName(0)).toBe('easy');
  });
});

function aiLevelName(n: number) {
  const w = newMatch(1);
  w.flags.ai_level = n;
  return aiLevel(w);
}
