/**
 * Scent / pheromone system (GDD 3.3): trails are laid by moving groups
 * (movement.layTrail) and decay every DAWN; rain (events.ts) washes them.
 */
import { LAYERS } from '../hex';
import { snap } from '../ledger';
import type { World } from '../world';
import { trait } from './traits';

/** Sugar Ants' Persistent Trail decays at half the rate */
export const PERSISTENT_DECAY = 0.9;

export const SCENT_DECAY = 0.8;

export function spreadAndDecayScent(world: World): void {
  for (const layer of LAYERS) {
    for (const t of world.map.tiles(layer)) {
      for (const cid of Object.keys(t.scent)) {
        const c = world.colonies[cid];
        t.scent[cid] = snap(t.scent[cid] * (c && trait(c, 'persistent_trail') ? PERSISTENT_DECAY : SCENT_DECAY));
        if (t.scent[cid] < 0.3) delete t.scent[cid];
      }
    }
  }
}
