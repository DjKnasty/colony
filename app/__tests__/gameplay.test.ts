/** Rules tests: combat, research, victory, nest, faction rule-bends, multi-colony setup. */
import {
  ColonyMember, Layer, World, applyTraitsDawn, broodOptions, buildableChambers, checkVictory, distance, eggsPerTurn,
  Simulation, executeInstantOrder, knowledgePerTurn, makeSeats, marchPhase, maxMP, newMatch, resolveAttack, techList,
} from '../src/sim';
import { upkeepLabel } from '../src/sim/systems/upkeep';

const order = (w: World, colony: string, type: string, payload: Record<string, unknown>) => executeInstantOrder(w, { colony, type, payload });

/** Put `n` members of `castes` from colony `id` on a surface hex. */
function place(w: World, id: string, castes: string[], at: { q: number; r: number }): ColonyMember[] {
  const c = w.colonies[id];
  const out: ColonyMember[] = [];
  for (const k of castes) {
    const m = c.addMember(k);
    m.q = at.q;
    m.r = at.r;
    m.layer = Layer.SURFACE;
    m.data = { job: 'hold' };
    out.push(m);
  }
  return out;
}

describe('upkeep label', () => {
  test('rounds to one decimal and omits a side that rounds to zero', () => {
    expect(upkeepLabel(4.25, 6.2)).toBe('Dawn eats ~4.3 sugar, ~6.2 protein');
    expect(upkeepLabel(0, 6.2)).toBe('Dawn eats ~6.2 protein');
  });
});

describe('combat', () => {
  test('preview is exact (deterministic) and matches the applied result', () => {
    const w = newMatch(7);
    place(w, 'col1', ['soldier', 'ember_swarm'], { q: 0, r: 0 });
    place(w, 'col2', ['media_cutter', 'media_cutter'], { q: 1, r: 0 });
    const from = { q: 0, r: 0, layer: Layer.SURFACE };
    const to = { q: 1, r: 0, layer: Layer.SURFACE };
    const p = resolveAttack(w, 'col1', from, to, undefined, true);
    expect(p.ok).toBe(true);
    const r = resolveAttack(w, 'col1', from, to);
    expect(r.defenderDamage).toBeCloseTo(p.defenderDamage);
    expect(r.attackerDamage).toBeCloseTo(p.attackerDamage);
    expect(r.defenderLosses.map((l) => l.id)).toEqual(p.defenderLosses.map((l) => l.id));
  });

  test('Ember Swarm stings harder with friendly groups around the target', () => {
    const w = newMatch(7);
    place(w, 'col1', ['ember_swarm'], { q: 0, r: 0 });
    place(w, 'col2', ['atta_major'], { q: 1, r: 0 });
    const args = [w, 'col1', { q: 0, r: 0, layer: 0 }, { q: 1, r: 0, layer: 0 }, undefined, true] as const;
    const alone = resolveAttack(...args).defenderDamage;
    place(w, 'col1', ['worker'], { q: 2, r: -1 });
    place(w, 'col1', ['worker'], { q: 2, r: 0 });
    expect(resolveAttack(...args).defenderDamage).toBeGreaterThan(alone);
  });

  test('Atta majors are a heavy wall: they soak before the cutters behind them', () => {
    const w = newMatch(7);
    place(w, 'col1', ['soldier', 'soldier', 'ember_swarm'], { q: 0, r: 0 });
    const wall = place(w, 'col2', ['atta_major', 'media_cutter'], { q: 1, r: 0 });
    resolveAttack(w, 'col1', { q: 0, r: 0, layer: 0 }, { q: 1, r: 0, layer: 0 });
    expect(wall[0].hp).toBeLessThan(18);
    expect(wall[1].hp).toBe(7);
  });

  test('attacking spends all movement', () => {
    const w = newMatch(7);
    const [s] = place(w, 'col1', ['soldier'], { q: 0, r: 0 });
    place(w, 'col2', ['minim'], { q: 1, r: 0 });
    resolveAttack(w, 'col1', { q: 0, r: 0, layer: 0 }, { q: 1, r: 0, layer: 0 });
    expect(Number(s.data.mp_used)).toBe(maxMP(s, w.colonies.col1));
  });
});

describe('research', () => {
  test('knowledge income grows with scouts', () => {
    const w = newMatch(7);
    const c = w.colonies.col1;
    const k = knowledgePerTurn(c);
    c.addMember('scout');
    expect(knowledgePerTurn(c)).toBeGreaterThan(k);
  });
  test('prerequisites gate techs; picking pours banked knowledge', () => {
    const w = newMatch(7);
    const c = w.colonies.col1;
    expect(techList(c).find((t) => t.tech.id === 'caste_polyethism')!.status).toBe('locked');
    expect(order(w, 'col1', 'set_research', { tech: 'caste_polyethism' }).ok).toBe(false);
    c.ledger.add('knowledge', 50);
    expect(order(w, 'col1', 'set_research', { tech: 'brood_care' }).ok).toBe(true);
    expect(c.knows('brood_care')).toBe(true);
    expect(techList(c).find((t) => t.tech.id === 'caste_polyethism')!.status).not.toBe('locked');
  });
});

describe('advisor', () => {
  test('a human auto-brood queue is logged and AI colonies are not', () => {
    const world = newMatch(7, undefined, makeSeats('red_ants', 2));
    const human = world.colonies.col1;
    expect(human.flags.auto_brood).toBe(1);
    const sim = new Simulation(world);
    sim.runTurn();
    const notes = sim.report.log.filter((e) => e.text.startsWith('Advisor queued'));
    expect(human.flags.auto_brood).toBe(1);
    if (human.brood.length === 0) {
      expect(notes).toHaveLength(0);
      return;
    }
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((e) => e.colonies.length === 1 && e.colonies[0] === human.id)).toBe(true);
  });
});

describe('victory', () => {
  test("a dead queen eliminates her colony; the killer's side wins a duel", () => {
    const w = newMatch(7);
    w.colonies.col2.queen()!.hp = 0;
    expect(checkVictory(w)).toBe('col1');
    expect(w.colonies.col2.eliminated).toBe(true);
    expect(w.winReason).toBe('domination');
  });
  test('with 4 colonies the game goes on until one is left; losing your queen ends it for you', () => {
    const w = newMatch(7, undefined, makeSeats('red_ants', 4));
    w.colonies.col2.queen()!.hp = 0;
    expect(checkVictory(w)).toBeFalsy();
    w.colonies.col3.queen()!.hp = 0;
    w.colonies.col4.queen()!.hp = 0;
    expect(checkVictory(w)).toBe('col1');
    const v = newMatch(8, undefined, makeSeats('red_ants', 4));
    v.colonies.col1.queen()!.hp = 0;
    const winner = checkVictory(v);
    expect(winner).toBeTruthy();
    expect(winner).not.toBe('col1');
  });
  test('turn limit falls back to score', () => {
    const w = newMatch(7);
    w.turn = 80;
    expect(checkVictory(w)).toBeTruthy();
    expect(w.winReason).toBe('score');
  });
});

describe('nest', () => {
  test('raise brood pays the cost; dig then build a chamber', () => {
    const w = newMatch(7);
    const c = w.colonies.col1;
    const larvae = c.ledger.get('larvae');
    expect(order(w, 'col1', 'queue_brood', { caste: 'worker' }).ok).toBe(true);
    expect(c.ledger.get('larvae')).toBe(larvae - 1);
    c.ledger.add('material', 20);
    const r = order(w, 'col1', 'build_chamber', { chamber: 'granary', at: (() => {
      const t = w.map.tiles(Layer.UNDERGROUND).find((x) => x.owner === 'col1' && x.f === 'tunnel' && !x.entrance && !x.chamber)!;
      return { q: t.q, r: t.r };
    })() });
    expect(r.ok).toBe(true);
    expect(c.chamberCount('granary')).toBe(1);
  });
});

describe('factions & multi-colony', () => {
  for (const n of [3, 4, 5]) {
    test(`${n} colonies: distinct factions, nests spread out, everyone has food nearby`, () => {
      const w = newMatch(11, undefined, makeSeats('red_ants', n));
      const cols = w.colonyList();
      expect(cols.length).toBe(n);
      expect(new Set(cols.map((c) => c.factionId)).size).toBe(n);
      for (const a of cols) for (const b of cols) if (a !== b) expect(distance(a.entrance, b.entrance)).toBeGreaterThanOrEqual(6);
      for (const c of cols) {
        const near = Object.values(w.nodes).filter((x) => distance(x, c.entrance) <= 4);
        expect(near.length).toBeGreaterThanOrEqual(2);
        expect(w.map.get(c.royal, Layer.UNDERGROUND)?.chamber).toBe('royal_chamber');
      }
    });
  }
  test('Army Ants: no chambers, march cycle gives +1 move and stops eggs', () => {
    const w = newMatch(3, undefined, makeSeats('army_ants', 3));
    const c = w.colonies.col1;
    expect(buildableChambers(c)).toEqual([]);
    expect(marchPhase(1)).toBe('statary');
    expect(marchPhase(6)).toBe('nomadic');
    const m = c.living().find((x) => x.caste === 'fanged_soldier')!;
    const base = maxMP(m, c);
    w.turn = 6;
    applyTraitsDawn(w);
    expect(maxMP(m, c)).toBe(base + 1);
    expect(eggsPerTurn(c)).toBe(0);
  });
  test('Army Ants plunder: kills feed the colony', () => {
    const w = newMatch(3, undefined, makeSeats('army_ants', 2));
    place(w, 'col1', ['fanged_soldier', 'fanged_soldier'], { q: 0, r: 0 });
    place(w, 'col2', ['minim'], { q: 1, r: 0 });
    const p0 = w.colonies.col1.ledger.get('protein');
    const r = resolveAttack(w, 'col1', { q: 0, r: 0, layer: 0 }, { q: 1, r: 0, layer: 0 });
    expect(r.defenderLosses.length).toBe(1);
    expect(w.colonies.col1.ledger.get('protein')).toBeGreaterThan(p0);
  });
  test('Sugar Ants: Crumb Scouts at a rival entrance siphon sugar', () => {
    const w = newMatch(3, undefined, makeSeats('sugar_ants', 2));
    const foe = w.colonies.col2;
    const spy = w.colonies.col1.living().find((m) => m.caste === 'crumb_scout')!;
    spy.q = foe.entrance.q;
    spy.r = foe.entrance.r;
    spy.layer = Layer.SURFACE;
    const s0 = foe.ledger.get('sugar');
    applyTraitsDawn(w);
    expect(foe.ledger.get('sugar')).toBeLessThan(s0);
  });
  test('Bullet Ants: Strikers need the Venom Gallery, hit light stacks harder and tire', () => {
    const w = newMatch(3, undefined, makeSeats('bullet_ants', 2));
    const c = w.colonies.col1;
    expect(broodOptions(c).find((o) => o.caste.id === 'bullet_striker')!.why).not.toMatch(/Venom/);
    c.chambers = c.chambers.filter((x) => x !== 'venom_gallery');
    expect(broodOptions(c).find((o) => o.caste.id === 'bullet_striker')!.why).toMatch(/Venom/);
    const [s] = place(w, 'col1', ['bullet_striker'], { q: 0, r: 0 });
    place(w, 'col2', ['minim', 'minim', 'minim', 'minim'], { q: 1, r: 0 });
    const args = [w, 'col1', { q: 0, r: 0, layer: 0 }, { q: 1, r: 0, layer: 0 }, undefined, true] as const;
    const fresh = resolveAttack(...args).defenderDamage;
    s.data.struck_turn = w.turn - 1;
    s.data.streak = 2;
    expect(resolveAttack(...args).defenderDamage).toBeLessThan(fresh);
  });
});
