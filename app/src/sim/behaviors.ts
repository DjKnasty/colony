/**
 * Per-role behaviors run for every living member in each phase. Most unit
 * behavior is now job-driven (jobs.ts + autopilot.ts); this registry stays as
 * an extension point (e.g. registerBehavior('flyer', fn)).
 */
import { ColonyMember, MemberState, memberRole } from './entities';
import { jobOf } from './jobs';
import { Phase } from './phases';
import type { Colony } from './entities';
import type { World } from './world';

export interface MemberCtx {
  world: World;
  colony: Colony;
  turn: number;
}
export type Behavior = (m: ColonyMember, phase: Phase, ctx: MemberCtx) => void;

/** Keep MemberState in sync with the job (for display). */
const stateFromJob: Behavior = (m, phase) => {
  if (phase !== Phase.DUSK) return;
  const j = jobOf(m);
  m.state = j === 'guard' ? MemberState.GUARDING : j === 'nurse' ? MemberState.NURSING : j === 'forage' ? MemberState.FORAGING : j === 'hold' ? MemberState.IDLE : MemberState.MOVING;
};

export const BEHAVIORS: Record<string, Behavior> = {
  royal: () => {},
  worker: stateFromJob,
  soldier: stateFromJob,
  specialist: stateFromJob,
  scout: stateFromJob,
};

export function registerBehavior(role: string, b: Behavior): void {
  BEHAVIORS[role] = b;
}

export function runMemberPhase(m: ColonyMember, phase: Phase, ctx: MemberCtx): void {
  if (phase === Phase.DAWN) m.age += 1;
  const b = BEHAVIORS[memberRole(m)];
  if (b) b(m, phase, ctx);
}
