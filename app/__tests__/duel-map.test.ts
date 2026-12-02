import legacyDuel from './fixtures/m1-duel-turn-2.json';
import {
  Hex, Layer, Simulation, World, biomes, key, makeSeats, neighbors, newMatch,
  spawnNodes, worldFromJSONString, worldToJSONString,
} from '../src/sim';

// Shortest walking distance on the surface, ignoring units at their starting positions.
function walkingDistances(world: World, start: Hex) {
  const steps = new Map([[key(start), 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i];
    for (const next of neighbors(here)) {
      const tile = world.map.get(next, Layer.SURFACE);
      if (!tile || biomes[tile.biome].move_cost >= 99 || steps.has(key(next))) continue;
      steps.set(key(next), steps.get(key(here))! + 1);
      queue.push(next);
    }
  }
  return steps;
}

test('32 seeds share the board, starts and material sites with diverse, repeatable food pockets', () => {
  const reference = newMatch(0);
  const layouts = new Set<string>();
  for (let seed = 0; seed < 32; seed++) {
    const world = newMatch(seed);
    expect(world.map.toJSON()).toEqual(reference.map.toJSON());
    expect(world.map.get({ q: 0, r: 0 }, Layer.SURFACE)?.biome).toBe('great_tree');
    expect(world.map.tiles(Layer.SURFACE).filter(t => t.biome === 'great_tree')).toHaveLength(1);
    expect(world.colonyList().map(c => c.entrance)).toEqual([{ q: 4, r: 0 }, { q: -4, r: 0 }]);
    const nodes = Object.values(world.nodes);
    expect(nodes.filter(n => n.type === 'material').map(key).sort()).toEqual(['-2,0', '2,0']);
    expect(new Set(nodes.map(key)).size).toBe(nodes.length);
    expect(new Set(nodes.filter(n => n.kind).map(n => n.kind))).toEqual(new Set(['aphids', 'nectar', 'prey']));
    expect(newMatch(seed).nodes).toEqual(world.nodes);
    layouts.add(JSON.stringify(world.nodes));

    for (const colony of world.colonyList()) {
      const steps = walkingDistances(world, colony.entrance);
      expect(steps.get('0,0')).toBe(4);
      const near = nodes.filter(n => n.kind && (steps.get(key(n)) ?? Infinity) <= 3);
      expect(new Set(near.map(n => n.kind)).size).toBe(2);
      expect(new Set(near.map(n => n.type))).toEqual(new Set(['protein', 'sugar']));
      expect(near.reduce((sum, n) => sum + n.amount, 0)).toBe(125);
    }
  }
  expect(layouts.size).toBeGreaterThan(1);
});

test.each(Array.from({ length: 32 }, (_, seed) => seed))('both colonies forage and survive the opening, seed %i', seed => {
  const world = newMatch(seed);
  const sim = new Simulation(world);
  for (let turn = 0; turn < 10; turn++) {
    sim.runTurn();
    for (const colony of world.colonyList()) {
      expect(colony.starvingTurns).toBe(0);
      expect(colony.queen()).toBeDefined();
    }
  }
  for (const colony of world.colonyList()) expect(colony.stats.food_gathered).toBeGreaterThan(0);
  expect(worldFromJSONString(worldToJSONString(world))?.toJSON()).toEqual(world.toJSON());
});

test('a stored procedural duel retains its terrain, depleted node and legacy drops', () => {
  // Captured after one turn on PR #6 (b29506f), with seed 31.
  const saved = JSON.stringify(legacyDuel);
  const loaded = worldFromJSONString(saved)!;
  // Compare the legacy projection, including the amount of unspent brood at each nest.
  const projection = JSON.parse(JSON.stringify(loaded.toJSON()));
  for (const c of projection.colonies) {
    delete c.visited_surface;
    c.ledger.amounts.larvae = c.ledger.larvae.length;
    delete c.ledger.larvae;
    delete c.ledger.larva_seq;
  }
  expect(projection).toEqual(legacyDuel);
  const migrated = worldToJSONString(loaded);
  expect(worldToJSONString(worldFromJSONString(migrated)!)).toBe(migrated);
  const nodeCount = Object.keys(loaded.nodes).length;
  loaded.turn = 5;
  spawnNodes(loaded);
  expect(Object.keys(loaded.nodes)).toHaveLength(nodeCount + 2);

  const duel = newMatch(8);
  duel.turn = 5;
  const nodes = JSON.stringify(duel.nodes);
  spawnNodes(duel);
  expect(JSON.stringify(duel.nodes)).toBe(nodes);
});

test.each([3, 4, 5])('%i seats retain seeded procedural terrain and generic resources', seats => {
  const roster = makeSeats('red_ants', seats);
  const first = newMatch(12, undefined, roster);
  const second = newMatch(13, undefined, roster);
  expect(first.map.radius).toBe(5 + seats);
  expect(first.map.toJSON().surface).not.toEqual(second.map.toJSON().surface);
  expect(first.colonyList()).toHaveLength(seats);
  expect(first.map.tiles(Layer.SURFACE).some(t => t.biome === 'great_tree')).toBe(false);
  expect(Object.values(first.nodes).every(n => n.kind === undefined)).toBe(true);
});
