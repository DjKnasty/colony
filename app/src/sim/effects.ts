/**
 * Effect lookups: sums/flags from a colony's known techs (data/techs.json) and
 * built chambers (data/chambers.json). Every bonus in the rules reads through
 * here, so balancing is a data edit.
 */
import { chambers, techs } from './defs';
import type { Colony } from './entities';

export function techSum(c: Colony, key: string): number {
  let v = 0;
  for (const id of c.research.known) {
    const e = techs[id]?.effects[key];
    if (typeof e === 'number') v += e;
  }
  return v;
}

export function techHas(c: Colony, key: string): boolean {
  return c.research.known.some((id) => !!techs[id]?.effects[key]);
}

export function chamberSum(c: Colony, key: string): number {
  let v = 0;
  for (const id of c.chambers) {
    const e = chambers[id]?.effects[key];
    if (typeof e === 'number') v += e;
  }
  return v;
}

export function chamberHas(c: Colony, key: string): boolean {
  return c.chambers.some((id) => !!chambers[id]?.effects[key]);
}

/** techs + chambers */
export const bonus = (c: Colony, key: string) => techSum(c, key) + chamberSum(c, key);
export const hasEffect = (c: Colony, key: string) => techHas(c, key) || chamberHas(c, key);
