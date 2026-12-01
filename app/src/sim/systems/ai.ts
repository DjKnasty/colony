/**
 * Placeholder AI / autopilot: keeps every colony's brood queue fed so the sim
 * grows on its own (applies to ALL colonies until the brood UI exists).
 * EXTENSION POINT (M1 basic AI): per-faction priorities, expansion, chamber
 * building, attacks when stronger. Emit orders; never mutate state directly.
 */
import { caste } from '../defs';
import { LARVAE } from '../ledger';
import type { World } from '../world';

export function planAI(world: World): void {
  for (const c of world.colonyList()) {
    if (c.brood.length > 0 || c.ledger.get(LARVAE) < 1) continue;
    const counts = c.countByCaste();
    const f = c.faction;
    let pick = 'worker';
    const soldiers = (counts.soldier ?? 0) + (counts[f.unique_unit] ?? 0);
    if (soldiers * 4 < c.living().length) {
      pick = caste(f.unique_unit).role === 'soldier' ? f.unique_unit : 'soldier';
    } else if (f.unique_unit && caste(f.unique_unit).role === 'worker') {
      pick = f.unique_unit;
    }
    world.pendingOrders.push({ colony: c.id, type: 'queue_brood', payload: { caste: pick } });
  }
}
