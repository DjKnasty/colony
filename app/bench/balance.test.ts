/**
 * Balance sweep (not part of `npm test`): AI-vs-AI over every faction line-up
 * for N colonies, rotated seat order, several seeds. Writes JSON to OUT.
 *   N=3 SEEDS=4 OUT=/tmp/bal3.json npx jest --testPathIgnorePatterns /node_modules/ bench/balance
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { writeFileSync } = require('fs');
import { ROSTER, Simulation, TURN_LIMIT, newMatch } from '../src/sim';

function combos<T>(xs: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (xs.length < k) return [];
  const [h, ...t] = xs;
  return [...combos(t, k - 1).map((c) => [h, ...c]), ...combos(t, k)];
}

test('balance sweep', () => {
  const n = Number(process.env.N ?? 3);
  const seeds = Number(process.env.SEEDS ?? 4);
  const part = process.env.PART ? process.env.PART.split('/').map(Number) : [0, 1];
  const rows: { lineup: string[]; seed: number; winner: string; turns: number; reason: string }[] = [];
  let i = 0;
  for (const lineup of combos(ROSTER, n)) {
    for (let s = 0; s < seeds; s++) {
      if (i++ % part[1] !== part[0]) continue;
      const order = lineup.map((_, j) => lineup[(j + s) % n]); // rotate seats
      const seed = 7000 + s * 131 + n * 17 + i;
      const world = newMatch(seed, undefined, order.map((faction, k) => ({ faction, owner: `ai:${k}` })));
      const sim = new Simulation(world);
      while (!world.winner && world.turn <= TURN_LIMIT + 1) sim.runTurn();
      rows.push({ lineup: order, seed, winner: world.colonies[world.winner!]?.factionId ?? String(world.winner), turns: world.turn - 1, reason: String(world.winReason) });
    }
  }
  writeFileSync(process.env.OUT ?? `/tmp/bal${n}.json`, JSON.stringify(rows));
});
