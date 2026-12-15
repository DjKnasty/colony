/**
 * Dawn upkeep (GDD 3.1, 3.3): every living member eats. Typed upkeep is paid
 * in kind, any shortfall from generic food. Trophallaxis trims upkeep; a
 * Granary halves it while besieged (stored food = siege endurance). Two hungry
 * turns in a row -> the weakest non-royal member starves each turn; with
 * nobody left to starve, the queen does.
 */
import { chamberSum, techSum } from '../effects';
import { Colony, MemberState, memberRole } from '../entities';

export const STARVE_AFTER_TURNS = 2;

/** Display string only. Does not drain a ledger. Omits a side that rounds to 0.0. */
export function upkeepLabel(sugar: number, protein: number): string {
  const parts: string[] = [];
  const s = Math.round(sugar * 10) / 10;
  const p = Math.round(protein * 10) / 10;
  if (s !== 0) parts.push(`~${s.toFixed(1)} sugar`);
  if (p !== 0) parts.push(`~${p.toFixed(1)} protein`);
  return parts.length ? `Dawn eats ${parts.join(', ')}` : 'Dawn eats nothing';
}

export function upkeepMultiplier(c: Colony, besieged: boolean): number {
  let mult = 1 - Math.max(0, 1 - (techSum(c, 'upkeep_mult') || 1));
  if (besieged && c.chamberCount('granary') > 0) mult *= Math.min(1, chamberSum(c, 'siege_upkeep') / c.chamberCount('granary'));
  return mult;
}

export function applyUpkeep(c: Colony, besieged = false): string[] {
  const dead: string[] = [];
  const need = c.upkeepPerTurn();
  const mult = upkeepMultiplier(c, besieged);
  let short = 0;
  for (const res in need) short += c.ledger.drain(res, need[res] * mult);
  if (short > 0) short = c.ledger.consumeFood(short);
  c.starvingTurns = short > 0.001 ? c.starvingTurns + 1 : 0;
  if (c.starvingTurns >= STARVE_AFTER_TURNS) {
    const victims = c.living().filter((m) => memberRole(m) !== 'royal');
    const pool = victims.length ? victims : c.starvingTurns >= STARVE_AFTER_TURNS + 3 ? c.living() : [];
    if (pool.length) {
      pool.sort((a, b) => a.hp - b.hp || (a.id < b.id ? -1 : 1));
      const v = pool[0];
      v.state = MemberState.DEAD;
      v.hp = 0;
      dead.push(v.caste);
      c.stats.losses += 1;
    }
  }
  return dead;
}
