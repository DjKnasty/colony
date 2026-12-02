/**
 * Group jobs (stored per member in data.job) drive the FORAGE-phase autopilot:
 *  forage  - walk to the best food node and gather (workers' default)
 *  muster  - walk to the nest entrance, then guard (new soldiers' default)
 *  explore - scouts wander (deterministic)
 *  guard   - stay; +armor when defending
 *  nurse   - stay home (minims, queen); nurses build/dig in the nest
 *  tend    - workers supply Labor inside their nest
 *  hold    - stay (set by a manual move)
 */
import { hasTag } from './defs';
import { ColonyMember, memberDef } from './entities';

export type Job = 'forage' | 'muster' | 'explore' | 'guard' | 'nurse' | 'tend' | 'hold';
export const JOBS: Job[] = ['forage', 'muster', 'explore', 'guard', 'nurse', 'tend', 'hold'];

export function defaultJob(m: ColonyMember): Job {
  const d = memberDef(m);
  if (d.role === 'royal') return 'nurse';
  if (d.role === 'soldier' || d.role === 'specialist') return 'muster';
  if (d.role === 'scout') return 'explore';
  if (hasTag(d, 'nurse')) return 'nurse';
  return 'forage';
}

export function jobOf(m: ColonyMember): Job {
  const j = m.data.job as Job | undefined;
  return j && JOBS.includes(j) ? j : defaultJob(m);
}
