/** Small unit orders: set a group's job, toggle trail laying. */
import { techs } from './defs';
import { memberRole } from './entities';
import { Job, JOBS } from './jobs';
import { HexOnLayer, moversAt } from './movement';
import { registerOrder } from './orders';

registerOrder('set_job', (_w, c, p) => {
  const job = String(p.job) as Job;
  if (!JOBS.includes(job)) return { ok: false, error: 'unknown job' };
  const g = moversAt(c, p.at as HexOnLayer, p.castes as string[] | undefined);
  if (!g.length) return { ok: false, error: 'no group there' };
  const assigned = job === 'tend' ? g.filter(m => memberRole(m) === 'worker' && !m.data.cargo) : g;
  if (!assigned.length) return { ok: false, error: 'Tend needs an empty worker' };
  for (const m of assigned) {
    delete m.data.rally;
    m.data.job = job;
  }
  return { ok: true };
});

registerOrder('set_trail', (_w, c, p) => {
  if (p.on && !c.knows('pheromone_trails')) return { ok: false, error: `needs ${techs.pheromone_trails.name}` };
  const g = moversAt(c, p.at as HexOnLayer, p.castes as string[] | undefined);
  if (!g.length) return { ok: false, error: 'no group there' };
  for (const m of g) {
    if (p.on) m.data.trail = true;
    else delete m.data.trail;
  }
  return { ok: true };
});
