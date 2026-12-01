import { Simulation, newMatch, score, TURN_LIMIT } from '../src/sim';

/** Headless AI vs AI: both seats driven by the same basic AI. */
function playOut(seed: number, log = false) {
  const world = newMatch(seed, 7, [
    { faction: 'red_ants', owner: 'ai:0' },
    { faction: 'leafcutters', owner: 'ai:1' },
  ]);
  const sim = new Simulation(world);
  const trace: string[] = [];
  while (!world.winner && world.turn <= TURN_LIMIT + 1) {
    sim.runTurn();
    if (log) {
      const s = world.colonyList().map((c) => `${c.factionId[0]} pop${c.living().length} s${Math.floor(c.ledger.get('sugar'))} p${Math.floor(c.ledger.get('protein'))} m${Math.floor(c.ledger.get('material'))} k${c.research.known.length} ch${c.chambers.length} ${JSON.stringify(c.countByCaste())} atk${c.flags.attacking ?? 0}`).join(' | ');
      trace.push(`T${world.turn - 1}: ${s} ${sim.report.log.map((e) => e.text).join(' / ')}`);
    }
  }
  return { world, trace, turns: world.turn - 1, winner: world.winner, reason: world.winReason };
}

describe('[ai vs ai]', () => {
  test('debug one match', () => {
    const r = playOut(Number(process.env.SEED ?? 1337), true);
    if (process.env.TRACE) console.log(r.trace.join('\n'));
    console.log(`seed ${process.env.SEED ?? 1337}: winner ${r.winner} (${r.reason}) in ${r.turns} turns; scores ${r.world.colonyList().map((c) => score(r.world, c.id)).join('/')}`);
    expect(r.winner).not.toBeNull();
  });
});
