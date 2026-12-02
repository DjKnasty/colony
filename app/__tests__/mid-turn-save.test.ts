import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameController } from '../src/state/GameController';
import { Layer, Phase, Simulation, advanceProduction, executeInstantOrder, newMatch, onLayer } from '../src/sim';

function scenario() {
  const world = newMatch(7);
  const c = world.colonies.col1;
  for (const colony of world.colonyList()) {
    colony.owner = 'local';
    for (const m of colony.living()) m.data.job = 'hold';
  }
  const worker = c.living().find(m => m.caste === 'worker')!;
  Object.assign(worker, onLayer(c.entrance, Layer.SURFACE));
  worker.data.cargo = { resource: 'material', amount: 2 };
  for (const [type, payload] of [
    ['queue_brood', { caste: 'worker' }],
    ['set_conversion', { at: c.entrance, enabled: true }],
  ] as const) {
    expect(executeInstantOrder(world, { colony: c.id, type, payload }).ok).toBe(true);
  }
  advanceProduction(world); // One more Colony phase hatches the paid Worker.
  return world;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

describe.each([false, true])('local Continue with legacy format = %s', legacy => {
  test.each([Phase.COLONY, Phase.FORAGE, Phase.CONFLICT, Phase.DUSK])('resumes at phase %i', async phase => {
    const uninterrupted = new Simulation(scenario());
    uninterrupted.runTurn();
    const expected = uninterrupted.report.colonies.col1;
    expect(expected.hatched).toContain('worker');
    expect(expected.gathered).toBe(2);
    expect(expected.flow!.income.secretions).toBe(1);
    expect(expected.flow!.expense.sugar).toBeGreaterThan(1);

    const before = new GameController();
    before.start(scenario());
    before.endTurn();
    while (before.world.phase !== phase) before.tick.step();
    expect(await before.saveNow()).toBe(true);
    before.stop();
    if (legacy) {
      const key = 'colony:save:autosave';
      const snapshot = JSON.parse((await AsyncStorage.getItem(key))!);
      delete snapshot.active_report; // #17 wrote phase, tick and world, without the report.
      await AsyncStorage.setItem(key, JSON.stringify(snapshot));
    }
    const game = new GameController();
    game.start((await GameController.loadSaved())!);
    expect(game.resolving).toBe(true);
    expect(game.order('queue_brood', { caste: 'worker' }).ok).toBe(false);
    const phases: Phase[] = [];
    game.sim.events.on('phaseResolved', (_turn, p) => phases.push(p));
    jest.advanceTimersByTime(1000);
    expect(phases).toEqual([Phase.COLONY, Phase.FORAGE, Phase.CONFLICT, Phase.DUSK].filter(p => p >= phase));
    expect(game.resolving).toBe(false);
    expect(game.world.toJSON()).toEqual(uninterrupted.world.toJSON());
    if (legacy) {
      expect(game.lastReport?.partial).toBe(true);
      const r = game.lastReport!.colonies.col1;
      expect(r.totals).toEqual(expected.totals);
      expect(r.hatched).toEqual(phase <= Phase.COLONY ? expected.hatched : []);
      expect(r.gathered).toBe(phase <= Phase.FORAGE ? 2 : 0);
      expect(game.lastReport?.log).toEqual(uninterrupted.report.log);
    } else expect(game.lastReport).toEqual(uninterrupted.report);
  });
});

test('Dawn saves distinguish planning from an accepted End Turn before its first tick', async () => {
  const g = new GameController();
  g.start(scenario());
  await g.saveNow();
  const planning = new GameController();
  planning.start((await GameController.loadSaved())!);
  jest.advanceTimersByTime(1000);
  expect(planning.resolving).toBe(false);
  expect(planning.world.toJSON()).toEqual(g.world.toJSON());
  planning.endTurn();
  await planning.saveNow();
  planning.stop();
  const resumed = new GameController();
  resumed.start((await GameController.loadSaved())!);
  expect(resumed.resolving).toBe(true);
  jest.advanceTimersByTime(1000);
  g.sim.runTurn();
  expect(resumed.lastReport).toEqual(g.sim.report);
  expect(resumed.world.toJSON()).toEqual(g.world.toJSON());
  expect(resumed.world.toJSON().active_report).toBeUndefined();
});

test('a decided match saved before Dusk can still finish its winning turn', async () => {
  const world = scenario();
  world.colonies.col2.living().find(m => m.caste === 'queen')!.hp = 0;
  const before = new GameController();
  before.start(world);
  before.endTurn();
  before.tick.step();
  expect(world.winner).toBe('col1');
  await before.saveNow();
  before.stop();
  const loaded = (await GameController.loadSaved())!;
  expect(loaded.turnInProgress).toBe(true);
  const game = new GameController();
  game.start(loaded);
  jest.advanceTimersByTime(1000);
  expect(game.lastReport?.winner).toBe('col1');
  expect(loaded.turnInProgress).toBe(false);
  expect(loaded.turn).toBe(2);
});
