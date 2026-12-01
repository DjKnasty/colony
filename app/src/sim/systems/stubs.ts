/**
 * Gameplay systems that are intentionally stubs in the port. Each is called
 * from the matching phase in simulation.ts; fill them in (or add more with
 * Simulation.addPhaseHook) without touching the UI.
 */
import type { World } from '../world';

/** CONFLICT (GDD 6): columns sharing a hex fight; bite/sting/spray vs armor; sieges down to the Royal Chamber. */
export function resolveConflict(_world: World): void {}

/** COLONY (GDD 8): ~10 Founding/Expansion techs, knowledge income, colony.research.current progress. */
export function advanceResearch(_world: World): void {}

/** DAWN (GDD 10): rain wipes scent, floods (Red Ants' Raft Chamber immunity), parasitic flies vs Leafcutter carriers. */
export function rollWorldEvents(_world: World): void {}

/** DUSK: Domination victory = capture the rival Royal Chamber; return the winning colony id or null. */
export function checkVictory(_world: World): string | null {
  return null;
}
