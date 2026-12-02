import {
  Colony, Layer, chamberSites, finishChamber, memberRole, nestEntrances, newMatch, onLayer, strength,
} from '../src/sim';
import { aiTurn } from '../src/sim/systems/ai';

const cases = [
  { faction: 'red_ants', fighters: ['ember_swarm', 'ember_swarm', 'ember_swarm', 'soldier'], guards: 2 },
  { faction: 'leafcutters', fighters: ['atta_major', 'atta_major', 'media_cutter', 'media_cutter'], guards: 3 },
  { faction: 'sugar_ants', fighters: Array(4).fill('soldier') as string[], guards: 3 },
  { faction: 'army_ants', fighters: Array(4).fill('fanged_soldier') as string[], guards: 5 },
  { faction: 'bullet_ants', fighters: ['bullet_striker', 'bullet_striker', 'soldier', 'soldier'], guards: 4 },
];

function station(c: Colony, id: string, pos = c.entrance) {
  return Object.assign(c.addMember(id), onLayer(pos, Layer.SURFACE));
}

// Same balance of forces before and after a rival moves its garrison away.
// The alternative is a healthy colony with a better target, not a famine.
function position(config: typeof cases[number], prepared: boolean) {
  const w = newMatch(37, undefined, [
    { faction: config.faction, owner: 'ai:0' }, { faction: 'red_ants', owner: 'local' },
  ]);
  const [c, foe] = w.colonyList();
  w.turn = 16; // nomadic for Army Ants, before late-game mobilization
  for (const col of [c, foe]) {
    col.members = col.members.filter(m => memberRole(m) !== 'soldier');
    for (const m of col.living()) Object.assign(m, onLayer(col.royal, Layer.UNDERGROUND));
  }
  Object.assign(c.ledger.amounts, { sugar: 100, protein: 100, material: 20, secretions: 4 });
  for (const id of config.fighters) {
    const m = station(c, !prepared && id === 'ember_swarm' ? 'soldier' : id);
    if (id === 'media_cutter') m.data.draft = 1;
  }
  const guards = Array.from({ length: config.guards }, () => station(foe, 'soldier'));
  if (config.faction === 'leafcutters' && !prepared) c.flags.blight = 2;
  if (config.faction === 'sugar_ants') {
    const spy = station(c, 'crumb_scout');
    if (prepared) Object.assign(spy, { q: foe.entrance.q, r: foe.entrance.r + 1 });
  }
  if (config.faction === 'army_ants' && !prepared) w.turn = 15;
  if (config.faction === 'bullet_ants' && prepared) finishChamber(w, c, 'war_chamber', chamberSites(w, c)[0]);
  return { w, c, foe, guards };
}

describe.each(cases)('$faction campaign decisions', config => {
  test('its preferred force and board signal justify a push against a guarded capital', () => {
    const { w, c } = position(config, true);
    aiTurn(w, c);
    expect(c.flags.attacking).toBe(1);
    expect(c.living().some(m => m.data.job === 'hold' && m.layer === Layer.SURFACE &&
      (m.q !== c.entrance.q || m.r !== c.entrance.r))).toBe(true);
  });

  test('can take an exposed capital while its preferred plan is blocked', () => {
    const guarded = position(config, false);
    aiTurn(guarded.w, guarded.c);
    expect(guarded.c.flags.attacking).toBe(0);
    const { w, c, guards } = position(config, false);
    for (const m of guards) Object.assign(m, { q: 0, r: -3 });
    aiTurn(w, c);
    expect(c.flags.attacking).toBe(1);
  });

  test('calls off a spent expedition when the colony cannot feed it', () => {
    const { w, c } = position(config, true);
    c.flags.attacking = 1;
    c.flags.attack_str = strength(c.living());
    c.ledger.amounts.protein = c.ledger.amounts.sugar = 0;
    c.starvingTurns = 1;
    aiTurn(w, c);
    expect(c.flags.attacking).toBe(0);
  });
});

test.each([
  ['red_ants', 'ember_swarm', 'brood_care', 'nursery'],
  ['leafcutters', 'atta_major', 'symbiont_bacteria', 'fungus_garden'],
  ['sugar_ants', 'crumb_scout', 'brood_care', 'pantry_satellite'],
  ['army_ants', 'fanged_soldier', 'nestmate_recognition', undefined],
  ['bullet_ants', 'soldier', 'brood_care', 'war_chamber'],
] as const)('%s directs an established food surplus into its opening', (faction, unit, tech, chamber) => {
  const w = newMatch(37, undefined, [
    { faction, owner: 'ai:0' }, { faction: 'red_ants', owner: 'local' },
  ]);
  const [c] = w.colonyList();
  w.turn = 4;
  Object.assign(c.ledger.amounts, { sugar: 45, protein: 40, material: 20, secretions: 4 });
  c.stats.food_gathered = 30;
  aiTurn(w, c);
  expect(c.brood.map(b => b.caste)).toContain(unit);
  expect(c.research.current).toBe(tech);
  const projects = nestEntrances(w, c).flatMap(g => g.projects ?? []);
  if (chamber) {
    expect(c.chamberCount(chamber) + projects.filter(p => p.chamber === chamber).length).toBeGreaterThan(0);
  } else {
    expect(projects).toHaveLength(0);
  }
});
