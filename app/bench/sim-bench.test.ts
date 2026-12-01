import { Simulation, newMatch, makeSeats, worldToJSONString } from '../src/sim';
test('bench', () => {
  for (const n of [2, 4, 5]) {
    const w = newMatch(42, undefined, makeSeats('red_ants', n));
    for (const c of w.colonyList()) c.owner = 'ai:' + c.id;
    const sim = new Simulation(w);
    const times: number[] = [];
    for (let i = 0; i < 40 && !w.winner; i++) { const t = performance.now(); sim.runTurn(); times.push(performance.now() - t); }
    times.sort((a, b) => a - b);
    const t0 = performance.now(); const s = worldToJSONString(w); const ts = performance.now() - t0;
    console.log(`${n} colonies: turn median ${times[times.length >> 1].toFixed(1)}ms max ${times[times.length - 1].toFixed(1)}ms; save ${ts.toFixed(1)}ms ${s.length}B`);
  }
});
