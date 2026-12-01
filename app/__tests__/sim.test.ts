/**
 * Port of tests/test_sim.gd: the same 22 checks (hex grid, ledger, tick system,
 * 20-turn Fire Ants vs Leafcutters run, save/load determinism).
 * Run: npm test
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  HexLayout, PHASE_COUNT, ResourceLedger, Simulation, TickMode, TickSystem, World,
  distance, newMatch, spiral, worldFromJSONString, worldToJSONString,
} from '../src/sim';
import { hasLocalSave, loadLocal, saveLocal } from '../src/net/saveService';

const TURNS = 20;
const approx = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('[hex_grid]', () => {
  test('pixel<->hex round-trips for 127 hexes', () => {
    const g = new HexLayout(48);
    let ok = true;
    const hexes = spiral({ q: 0, r: 0 }, 6);
    expect(hexes.length).toBe(127);
    for (const h of hexes) {
      const p = g.toPixel(h);
      const a = g.fromPixel(p.x, p.y);
      const b = g.fromPixel(p.x + 10, p.y - 12);
      if (a.q !== h.q || a.r !== h.r || b.q !== h.q || b.r !== h.r) ok = false;
    }
    expect(ok).toBe(true);
  });
  test('hex distance', () => expect(distance({ q: 0, r: 0 }, { q: 3, r: -1 })).toBe(3));
  test('spiral radius 2 = 19 hexes', () => expect(spiral({ q: 0, r: 0 }, 2).length).toBe(19));
});

describe('[ledger]', () => {
  const l = new ResourceLedger({ sugar: 5, protein: 2 });
  test('can_afford exact', () => expect(l.canAfford({ sugar: 5 })).toBe(true));
  test('spend is atomic on failure', () => expect(l.spend({ sugar: 3, protein: 9 })).toBe(false));
  test('nothing spent after failed spend', () => expect(l.get('sugar')).toBe(5));
  test('consume_food eats sugar then protein', () => {
    expect(approx(l.consumeFood(6), 0)).toBe(true);
    expect(approx(l.foodTotal(), 1)).toBe(true);
  });
});

describe('[tick_system]', () => {
  const ts = new TickSystem();
  ts.configure(TickMode.TURN, 10);
  let count = 0;
  ts.events.on('ticked', () => (count += 1));
  test('TURN mode idles until End Turn', () => expect(ts.advance(1)).toBe(0));
  test(`one End Turn = ${PHASE_COUNT} phase ticks`, () => {
    ts.requestEndTurn();
    for (let i = 0; i < 20; i++) ts.advance(0.1);
    expect(count).toBe(PHASE_COUNT);
  });
  test('AUTO mode: 0.5s at 10 tps x2 speed -> capped at 8/frame', () => {
    ts.configure(TickMode.AUTO, 10);
    ts.setSpeed(2);
    expect(ts.advance(0.5)).toBe(8);
  });
  test('paused clock fires nothing', () => {
    ts.setPaused(true);
    expect(ts.advance(1)).toBe(0);
  });
});

describe(`[simulation] Fire Ants vs. Leafcutters, ${TURNS} turns`, () => {
  const world = newMatch(1337, 7);
  const sim = new Simulation(world);
  const ts = new TickSystem();
  ts.events.on('ticked', sim.onTick);
  const startPop: Record<string, number> = {};
  for (const c of world.colonyList()) startPop[c.id] = c.living().length;
  let ended = 0;
  sim.events.on('turnEnded', () => (ended += 1));
  for (let i = 0; i < TURNS; i++) ts.resolveTurnNow();

  test(`${TURNS} turns resolved via TickSystem`, () => expect(ended).toBe(TURNS));
  test('turn counter + state_version advanced', () => {
    expect(world.turn).toBe(TURNS + 1);
    expect(world.stateVersion).toBe(TURNS);
  });
  for (const id of ['col1', 'col2']) {
    test(`${id} queen alive`, () => expect(world.colonies[id].queen()).toBeDefined());
    test(`${id} population grew`, () => {
      const c = world.colonies[id];
      // eslint-disable-next-line no-console
      console.log(`${c.faction.name}: pop ${startPop[id]} -> ${c.living().length}`, c.countByCaste());
      expect(c.living().length).toBeGreaterThan(startPop[id]);
    });
  }

  describe('[serialization]', () => {
    const a = worldToJSONString(world);
    const w2 = worldFromJSONString(a) as World;
    test('World parses back from JSON', () => expect(w2).not.toBeNull());
    test('to_dict -> from_dict -> to_dict is stable', () => expect(worldToJSONString(w2)).toBe(a));
    test('loaded save continues deterministically', () => {
      const s1 = new Simulation(world);
      const s2 = new Simulation(w2);
      for (let i = 0; i < 3; i++) {
        s1.runTurn();
        s2.runTurn();
      }
      expect(worldToJSONString(w2)).toBe(worldToJSONString(world));
    });
    test('write local save (AsyncStorage)', async () => {
      await AsyncStorage.clear();
      expect(await saveLocal(world, 'test')).toBe(true);
      expect(await hasLocalSave('test')).toBe(true);
    });
    test('read local save (AsyncStorage)', async () => {
      const back = await loadLocal('test');
      expect(back).not.toBeNull();
      expect(worldToJSONString(back as World)).toBe(worldToJSONString(world));
    });
  });
});
