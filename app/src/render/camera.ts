/**
 * Pure map helpers for the overlay. No React. Not a simulation input.
 */
import { Hex, Layer, key } from '../sim/hex';
import type { World } from '../sim/world';

/** Underground chamber and royal hexes to light for one colony. Surface returns none. */
export function lightHexes(world: World, layer: Layer, colonyId: string): Hex[] {
  if (layer !== Layer.UNDERGROUND) return [];
  const colony = world.colonies[colonyId];
  const seen = new Set<string>();
  const out: Hex[] = [];
  const add = (h: Hex) => {
    const k = key(h);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ q: h.q, r: h.r });
  };
  if (colony) add(colony.royal);
  for (const t of world.map.tiles(layer)) {
    if (t.owner === colonyId && t.chamber) add(t);
  }
  return out;
}
