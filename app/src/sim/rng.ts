/**
 * Deterministic randomness. Every random choice in the simulation goes through
 * these helpers so a seed (plus the order log) fully reproduces a match:
 * a requirement for lockstep multiplayer via Supabase turn_actions.
 */

/** 32-bit FNV-1a string hash (stable across platforms, unlike Godot's hash()). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small, fast seeded PRNG (mulberry32). State is a single uint32 so it can be persisted. */
export class Rng {
  state: number;
  constructor(seed: number) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }
  /** uint32 */
  nextU32(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }
  /** [0, 1) */
  next(): number {
    return this.nextU32() / 4294967296;
  }
  /** integer in [0, n) */
  int(n: number): number {
    return n <= 0 ? 0 : this.nextU32() % n;
  }
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }
}
