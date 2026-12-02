import { Layer, Simulation, makeSeats, newMatch } from '../src/sim';

test.each([[510, 3], [1, 5]])('CPU funds a trainer and hatches a new Striker on seed %i with %i seats', (seed, n) => {
  const seats = makeSeats('bullet_ants', n).map((seat, i) => ({ ...seat, owner: `ai:${i}` }));
  const world = newMatch(seed, undefined, seats);
  const sim = new Simulation(world);
  const colony = world.colonies.col1;
  const gate = world.map.get(colony.entrance, Layer.SURFACE)!;
  let payment, completed, firstHatch;
  let openingDeaths = 0;
  sim.events.on('memberDied', (_id, _caste, cause) => {
    if (world.turn <= 20 && cause === 'starvation') openingDeaths++;
  });
  for (let turn = 1; turn <= 45 && !world.winner; turn++) {
    sim.runTurn();
    payment ??= gate.projects?.find(p => !p.cocoon && p.chamber === 'war_chamber')?.paid;
    if (colony.chamberCount('war_chamber')) completed ??= turn;
    if (sim.report.colonies[colony.id].hatched.includes('bullet_striker')) firstHatch ??= turn;
  }
  expect(payment).toEqual({ material: 10, secretions: 4 });
  expect(completed).toBeLessThanOrEqual(30);
  expect(firstHatch).toBeLessThanOrEqual(45);
  expect(openingDeaths).toBe(0);
});
