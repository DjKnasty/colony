import { ROSTER, Simulation, TURN_LIMIT, World, newMatch, score } from '../src/sim';

/** Headless AI-only match: every seat driven by the same basic AI. */
export function playOut(seed: number, colonies = 2, log = false) {
  const seats = ROSTER.slice(0, colonies).map((faction, i) => ({ faction, owner: `ai:${i}` }));
  const world: World = newMatch(seed, undefined, seats);
  const sim = new Simulation(world);
  const trace: string[] = [];
  while (!world.winner && world.turn <= TURN_LIMIT + 1) {
    sim.runTurn();
    if (log) {
      const s = world.colonyList().map((c) => `${c.factionId.slice(0, 4)}${c.eliminated ? '†' : ''} pop${c.living().length} s${Math.floor(c.ledger.get('sugar'))} p${Math.floor(c.ledger.get('protein'))} m${Math.floor(c.ledger.get('material'))} atk${c.flags.attacking ?? 0}→${c.flags.target ?? ''}`).join(' | ');
      trace.push(`T${world.turn - 1}: ${s} ${sim.report.log.map((e) => e.text).join(' / ')}`);
    }
  }
  return { world, trace, turns: world.turn - 1, winner: world.winner, reason: world.winReason };
}

const SEEDS = [1, 2, 3, 4, 5, 6];

describe('[ai vs ai] match length and fairness', () => {
  if (process.env.SEED) {
    test('debug one match', () => {
      const r = playOut(Number(process.env.SEED), Number(process.env.N ?? 2), true);
      if (process.env.TRACE) console.log(r.trace.join('\n'));
      console.log(`winner ${r.winner} (${r.reason}) in ${r.turns}; scores ${r.world.colonyList().map((c) => score(r.world, c.id)).join('/')}`);
    });
    return;
  }
  const winnersAll = new Set<string>();
  for (const n of [2, 3, 4, 5]) {
    test(`${n} colonies: every match ends with a winner`, () => {
      const results = SEEDS.map((s) => playOut(s * 101 + n, n));
      const turns = results.map((r) => r.turns).sort((a, b) => a - b);
      const winners = results.map((r) => r.world.colonies[r.winner!]?.factionId ?? String(r.winner));
      winners.forEach((w) => winnersAll.add(w));
      if (process.env.VERBOSE) console.log(`${n} colonies: turns ${turns.join(',')} winners ${winners.join(',')}`);
      for (const r of results) expect(r.winner).toBeTruthy();
      const median = turns[Math.floor(turns.length / 2)];
      if (n === 2) {
        // the classic duel: ~30-45 turns and both sides can win
        expect(median).toBeGreaterThanOrEqual(25);
        expect(median).toBeLessThanOrEqual(50);
        expect(new Set(winners).size).toBe(2);
      } else {
        expect(median).toBeGreaterThanOrEqual(25);
        // big free-for-alls must be decided by conquest, not stall into the turn cap
        expect(median).toBeLessThanOrEqual(TURN_LIMIT - 8);
        expect(turns.filter((t) => t >= TURN_LIMIT).length).toBeLessThanOrEqual(2);
      }
    });
  }
  test('different factions can win', () => {
    expect(winnersAll.size).toBeGreaterThanOrEqual(3);
  });
});
