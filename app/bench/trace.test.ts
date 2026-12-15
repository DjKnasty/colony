import { Simulation, TURN_LIMIT, newMatch } from '../src/sim';
import { memberRole } from '../src/sim/entities';
import { strength } from '../src/sim/combat';
import { distance } from '../src/sim/hex';
test('trace', () => {
  const order = (process.env.LINEUP ?? '').split(',');
  const world = newMatch(Number(process.env.SEED), undefined, order.map((faction: string, k: number) => ({ faction, owner: `ai:${k}` })));
  const sim = new Simulation(world);
  const out: string[] = [];
  while (!world.winner && world.turn <= TURN_LIMIT + 1) {
    sim.runTurn();
    const t = world.turn - 1;
    const ev = sim.report.log.filter((e) => /eliminat|captur|Royal|queen/i.test(e.text)).map((e) => e.text);
    if (t % Number(process.env.EVERY ?? 5) === 0 || ev.length) out.push(`T${t}: ` + world.colonyList().map((c) => {
      const sol = c.living().filter((m) => ['soldier', 'specialist'].includes(memberRole(m)) || m.data.draft);
      return `${c.factionId.slice(0, 5)}${c.eliminated ? '†' : ''} pop${c.living().length} sol${sol.length} str${Math.round(strength(sol))} s${Math.floor(c.ledger.get('sugar'))} p${Math.floor(c.ledger.get('protein'))} atk${c.flags.attacking ?? 0}>${c.flags.target ?? ''} d${(() => { const tg = world.colonies[`col${c.flags.target}`]; if (!tg || !sol.length) return '-'; const ds = sol.map((m) => distance(m, tg.entrance)).sort((a, b) => a - b); return ds[0] + '/' + ds[Math.floor(ds.length / 2)] + ' u' + sol.filter((m) => m.layer === 1).length; })()}`;
    }).join(' | ') + (ev.length ? '  ** ' + ev.join(' / ') : ''));
  }
  require('fs').writeFileSync('/tmp/dbg/trace.txt', out.join('\n') + `\nwinner ${world.winner} ${world.winReason}`);
});
