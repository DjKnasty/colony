/** Turn phases (GDD 3.1). One tick resolves one phase; a full turn = PHASE_COUNT ticks. */
export enum Phase {
  /** upkeep: food eaten, larvae mature, eggs laid, scent decays, events roll */
  DAWN = 0,
  /** management: apply queued orders (brood, chambers, research, civics) */
  COLONY = 1,
  /** move units on both layers, lay trails, gather resources */
  FORAGE = 2,
  /** raids, battles, sieges, espionage */
  CONFLICT = 3,
  /** turn summary / report, victory checks */
  DUSK = 4,
}
export const PHASE_COUNT = 5;
export const PHASE_NAMES = ['Dawn', 'Colony', 'Forage', 'Conflict', 'Dusk'] as const;
export const phaseName = (p: Phase) => PHASE_NAMES[p];
