/**
 * Scent / pheromone system (GDD 3.3). Minimal decay so saved scent can't grow unbounded.
 * TODO(gameplay): trails laid by foragers/scouts, spread to neighbors before decay,
 * rain wipes trails, move bonus on trails, territory borders.
 */
import { LAYERS } from '../hex';
import { snap } from '../ledger';
import type { World } from '../world';

export const SCENT_DECAY = 0.8;

export function spreadAndDecayScent(world: World): void {
  for (const layer of LAYERS) {
    for (const t of world.map.tiles(layer)) {
      for (const cid of Object.keys(t.scent)) {
        t.scent[cid] = snap(t.scent[cid] * SCENT_DECAY);
        if (t.scent[cid] < 0.01) delete t.scent[cid];
      }
    }
  }
}
