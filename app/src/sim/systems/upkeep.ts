/**
 * Dawn upkeep: every living member eats (GDD 3.1, 3.3). Typed upkeep is paid in
 * kind, any shortfall from generic food. Two hungry turns in a row -> the weakest
 * non-royal member starves each turn (placeholder rule, tune in M1).
 */
import { Colony, MemberState, memberRole } from '../entities';

export const STARVE_AFTER_TURNS = 2;

export function applyUpkeep(c: Colony): string[] {
  const dead: string[] = [];
  const need = c.upkeepPerTurn();
  let short = 0;
  for (const res in need) short += c.ledger.drain(res, need[res]);
  if (short > 0) short = c.ledger.consumeFood(short);
  c.starvingTurns = short > 0.001 ? c.starvingTurns + 1 : 0;
  if (c.starvingTurns >= STARVE_AFTER_TURNS) {
    // TODO: workers cannibalize brood first (real behavior).
    const victims = c.living().filter((m) => memberRole(m) !== 'royal');
    if (victims.length) {
      victims.sort((a, b) => a.hp - b.hp);
      const v = victims[0];
      v.state = MemberState.DEAD;
      v.hp = 0;
      dead.push(v.caste);
    }
  }
  return dead;
}
