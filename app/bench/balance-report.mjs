// node bench/balance-report.mjs /tmp/bal*.json  -> markdown win-rate table
import { readFileSync } from 'fs';
const rows = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
const byN = {};
for (const r of rows) (byN[r.lineup.length] ??= []).push(r);
const F = ['red_ants', 'leafcutters', 'sugar_ants', 'army_ants', 'bullet_ants'];
console.log('| colonies | games | median turns | hit turn cap | ' + F.map((f) => f.replace('_ants', '').replace('leafcutters', 'leaf')).join(' | ') + ' |');
console.log('|' + '---|'.repeat(4 + F.length));
for (const n of Object.keys(byN).sort()) {
  const rs = byN[n];
  const t = rs.map((r) => r.turns).sort((a, b) => a - b);
  const cap = rs.filter((r) => r.turns >= 80).length;
  const cells = F.map((f) => {
    const played = rs.filter((r) => r.lineup.includes(f)).length;
    const won = rs.filter((r) => r.winner === f).length;
    return played ? `${won}/${played} (${Math.round((100 * won) / played)}%)` : '-';
  });
  console.log(`| ${n} | ${rs.length} | ${t[Math.floor(t.length / 2)]} | ${cap} | ${cells.join(' | ')} |`);
}
