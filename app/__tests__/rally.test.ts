import {
  Hex, Layer, Phase, Simulation, World, advanceProduction, chamberSites, checkVictory, executeInstantOrder, finishChamber,
  hkey, makeSeats, maxMP, newMatch, onLayer, reachable, resetMovement, runAutopilot, worldFromJSONString, worldToJSONString,
} from '../src/sim';

const goal = { q: 0, r: -5 };
const coords = ({ q, r }: Hex) => ({ q, r });
const reload = (w: World) => worldFromJSONString(worldToJSONString(w))!;
function setup() {
  const w = newMatch(7, undefined, makeSeats('bullet_ants', 2));
  const c = w.colonies.col1;
  const chamber = coords(chamberSites(w, c)[0]);
  finishChamber(w, c, 'war_chamber', chamber);
  return { w, c, chamber };
}
const order = (w: World, type: string, payload: Record<string, unknown>, colony = 'col1') =>
  executeInstantOrder(w, { colony, type, payload });
const set = (w: World, chamber: Hex, to: Hex | null, colony?: string) => order(w, 'set_rally', { chamber, to }, colony);
function hatch(w: World, larva?: number) {
  const c = w.colonies.col1;
  const before = c.members.length;
  expect(order(w, 'queue_brood', { caste: 'bullet_striker', larva }).ok).toBe(true);
  for (let i = 0; i < 3 && c.members.length === before; i++) advanceProduction(w);
  expect(c.members.length).toBe(before + 1);
  return c.members.at(-1)!;
}

test.each(['unset', 'cleared'])('%s rally leaves a hatched Striker on Hold in the War Chamber', mode => {
  const { w, chamber } = setup();
  if (mode === 'cleared') {
    expect(set(w, chamber, goal).ok).toBe(true);
    expect(set(w, chamber, null).ok).toBe(true);
  }
  const game = reload(w);
  const unit = hatch(game);
  runAutopilot(game);
  expect(unit).toMatchObject({ ...chamber, layer: Layer.UNDERGROUND, data: { job: 'hold' } });
  expect(unit.data.rally).toBeUndefined();
});

test('a Striker hatches underground, uses the nest exit and spends normal MP to reach its saved rally', () => {
  const { w, c, chamber } = setup();
  set(w, chamber, goal);
  const unit = hatch(w);
  expect(unit).toMatchObject({ ...chamber, layer: Layer.UNDERGROUND, data: { rally: { exit: c.entrance, to: goal } } });
  // Isolate this unit's visit history to verify it went through the home exit.
  c.visitedSurface.clear();
  const other = c.living().find(m => m.caste === 'bullet_striker' && m.id !== unit.id)!;
  Object.assign(other, onLayer(chamber, Layer.UNDERGROUND));
  other.data.job = 'hold';
  runAutopilot(w);
  expect(other).toMatchObject({ ...chamber, layer: Layer.UNDERGROUND });
  expect(unit.layer).toBe(Layer.SURFACE);
  expect(Number(unit.data.mp_used)).toBeGreaterThan(0);
  expect(Number(unit.data.mp_used)).toBeLessThanOrEqual(maxMP(unit, c));
  expect(coords(unit)).not.toEqual(goal);
  expect(c.visitedSurface.has(`${c.entrance.q},${c.entrance.r}`)).toBe(true);

  const copy = reload(w);
  expect(copy.map.get(chamber, Layer.UNDERGROUND)?.rally).toEqual(goal);
  for (const game of [w, copy]) {
    const col = game.colonies.col1;
    const m = col.members.find(x => x.id === unit.id)!;
    expect(m.data.rally?.to).toEqual(goal);
    // Standing orders affect future hatches. This one keeps its destination.
    set(game, chamber, null);
    for (let i = 0; i < 12 && m.data.rally; i++) {
      game.turn++;
      resetMovement(game);
      const before = reachable(game, col, onLayer(m, m.layer), maxMP(m, col), [m]);
      runAutopilot(game);
      expect(before.get(hkey(onLayer(m, m.layer)))?.cost).toBe(m.data.mp_used);
    }
    expect(m).toMatchObject({ ...goal, layer: Layer.SURFACE, data: { job: 'hold' } });
    expect(m.data.rally).toBeUndefined();
  }
  expect(worldToJSONString(copy)).toBe(worldToJSONString(w));
});

test('two owned trainers keep separate settings and each hatch uses its own exit', () => {
  const { w, c, chamber } = setup();
  const exit = { q: -1, r: 4 }, second = { q: -1, r: 3 }, otherGoal = { q: 0, r: 6 };
  w.map.setEntrance(exit, c.id);
  finishChamber(w, c, 'war_chamber', second);
  c.ledger.lay(second);
  const larva = c.ledger.larvae.at(-1)!;
  expect(set(w, chamber, goal, 'col2').ok).toBe(false);
  expect(set(w, c.royal, goal).ok).toBe(false);
  expect(set(w, chamber, { q: 99, r: 99 }).ok).toBe(false);
  expect(set(w, chamber, goal).ok).toBe(true);
  expect(set(w, second, otherGoal).ok).toBe(true);
  expect(set(w, second, null, 'col2').ok).toBe(false);
  const a = hatch(w);
  const b = hatch(w, larva.id);
  expect([coords(a), coords(b)]).toEqual([chamber, second]);
  expect(a.data.rally).toEqual({ exit: c.entrance, to: goal });
  expect(b.data.rally).toEqual({ exit, to: otherGoal });
  expect(set(w, second, null).ok).toBe(true);
  expect(w.map.get(chamber, Layer.UNDERGROUND)?.rally).toEqual(goal);
  c.queen()!.hp = 0;
  checkVictory(w);
  expect(w.map.get(chamber, Layer.UNDERGROUND)?.rally).toBeUndefined();
});

test.each(['exit', 'destination'])('blocked %s cancels the entire march at the current tile and returns control', obstacle => {
  const { w, c, chamber } = setup();
  set(w, chamber, goal);
  const unit = hatch(w);
  const foe = w.colonies.col2.addMember('soldier');
  if (obstacle === 'destination') {
    runAutopilot(w);
    resetMovement(w);
  }
  Object.assign(foe, onLayer(obstacle === 'exit' ? c.entrance : goal, Layer.SURFACE));
  const before = onLayer(unit, unit.layer);
  runAutopilot(w);
  expect(onLayer(unit, unit.layer)).toEqual(before);
  expect(unit.data.job).toBe('hold');
  expect(unit.data.rally).toBeUndefined();
  expect(unit.data.mp_used).toBeUndefined();
  expect(w.log.some(e => /Rally blocked/.test(e.text))).toBe(true);
  expect(order(w, 'set_job', { at: before, castes: ['bullet_striker'], job: 'guard' }).ok).toBe(true);
  expect(unit.data.job).toBe('guard');
});

test('a successful manual move or job order supersedes the hatchling’s march', () => {
  for (const command of ['move_group', 'set_job']) {
    const { w, c, chamber } = setup();
    set(w, chamber, goal);
    const unit = hatch(w);
    const from = onLayer(unit, unit.layer);
    const result = command === 'move_group'
      ? order(w, command, { from, to: onLayer(c.entrance, Layer.UNDERGROUND), ids: [unit.id] })
      : order(w, command, { at: from, castes: [unit.caste], job: 'hold' });
    expect(result.ok).toBe(true);
    expect(unit.data.rally).toBeUndefined();
    const at = onLayer(unit, unit.layer);
    runAutopilot(w);
    expect(onLayer(unit, unit.layer)).toEqual(at);
  }
});

test('turn resolution hatches in the chamber before moving and resumes the march next turn after load', () => {
  const { w, c, chamber } = setup();
  delete c.flags.auto_brood;
  const sim = new Simulation(w);
  set(w, chamber, goal);
  expect(order(w, 'queue_brood', { caste: 'bullet_striker' }).ok).toBe(true);
  let id = '';
  sim.addPhaseHook(Phase.COLONY, () => {
    if (!sim.report.colonies[c.id].hatched.includes('bullet_striker')) return;
    const unit = c.members.at(-1)!;
    id = unit.id;
    expect(unit).toMatchObject({ ...chamber, layer: Layer.UNDERGROUND, caste: 'bullet_striker' });
  });
  sim.runTurn();
  sim.runTurn();
  expect(id).not.toBe('');
  const unit = c.members.find(m => m.id === id)!;
  expect(unit.layer).toBe(Layer.SURFACE);
  expect(unit.data.rally?.to).toEqual(goal);
  const copy = reload(w), resumed = new Simulation(copy);
  for (let i = 0; i < 12 && unit.data.rally; i++) {
    sim.runTurn();
    resumed.runTurn();
    expect(worldToJSONString(copy)).toBe(worldToJSONString(w));
  }
  expect(coords(unit)).toEqual(goal);
  expect(unit.data.rally).toBeUndefined();
});
