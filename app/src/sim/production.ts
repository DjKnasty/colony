import rules from '../data/production.json';
import { caste, chamber, chambers, factionHasRule } from './defs';
import { Colony, memberRole } from './entities';
import { Hex, Layer, eq, key } from './hex';
import { Larva, SUGAR } from './ledger';
import { Phase } from './phases';
import { jobOf } from './jobs';
import type { HexTile, NestProject } from './map';
import { broodOptions, chamberCost, chamberSites, finishChamber, localChamber, nestDistricts, nestEntrances, raiseBrood } from './nest';
import { registerOrder } from './orders';
import type { World } from './world';

export const productionRules = rules;

export function nestLabor(c: Colony, gate: HexTile, districts: Map<string, HexTile>): number {
  let labor = 0;
  for (const m of c.living()) {
    if (m.layer !== Layer.UNDERGROUND || districts.get(key(m)) !== gate) continue;
    if (memberRole(m) === 'royal') labor += rules.queen_labor;
    if (memberRole(m) === 'worker' && jobOf(m) === 'tend' && !m.data.cargo) labor += rules.tend_labor;
  }
  return labor;
}

/** Modifiers apply once per source to new Labor, including the paid boost. */
export function productionLabor(w: World, c: Colony, gate: HexTile, districts: Map<string, HexTile>) {
  const fed = gate.broodFeed?.turn === w.turn && gate.broodFeed.colony === c.id;
  const base = nestLabor(c, gate, districts) + (fed ? rules.feed_labor : 0);
  let tunnels = false;
  let royal = false;
  let tree = false;
  for (const other of w.colonyList()) {
    if (other.id === c.id || other.eliminated) continue;
    for (const unit of other.living()) {
      if (unit.layer === Layer.SURFACE) {
        if (w.map.get(unit, Layer.SURFACE)?.biome === 'great_tree') tree = true;
      } else if (districts.get(key(unit)) === gate) {
        if (w.map.get(unit, Layer.UNDERGROUND)?.chamber === 'royal_chamber') royal = true;
        else tunnels = true;
      }
    }
  }
  const local = royal ? rules.royal_chamber_multiplier : tunnels ? rules.tunnel_multiplier : 1;
  const multiplier = local * (tree ? rules.great_tree_multiplier : 1);
  return { amount: base * multiplier, multiplier, tunnels, royal, tree };
}

export function layingSite(w: World, c: Colony): Hex {
  if (!c.chamberCount('nursery')) return c.royal;
  const districts = nestDistricts(w, c);
  const gate = districts.get(key(c.royal));
  return (gate && localChamber(w, districts, gate, 'nursery')) ?? c.royal;
}

export function projectDef(p: NestProject) {
  return p.cocoon ? caste(p.cocoon.caste) : chamber(p.chamber);
}

export function projectCost(c: Colony, p: NestProject): Record<string, number> {
  if (!p.cocoon) return chamberCost(c, p.chamber);
  // The selected larva is already reserved in this slot. Pay the remaining stock on activation.
  const { larvae: _reserved, ...food } = caste(p.cocoon.caste).cost;
  return food as Record<string, number>;
}

export const projectRef = (p: NestProject) => p.cocoon?.larva.id ?? p.site;
function matches(p: NestProject, ref: unknown) {
  return p.cocoon ? p.cocoon.larva.id === ref : !!ref && typeof ref === 'object' && eq(p.site, ref as Hex);
}

export function projectProgress(p: NestProject, turn: number): number {
  return p.expiresAt !== undefined && turn >= p.expiresAt ? 0 : p.progress;
}

function activate(w: World, c: Colony, p: NestProject): boolean {
  p.progress = projectProgress(p, w.turn);
  delete p.expiresAt;
  if (p.paid) return true;
  const cost = projectCost(c, p);
  if (Object.entries(cost).some(([res, amount]) => c.ledger.get(res) < amount)) return false;
  c.ledger.spend(cost, 'start project');
  p.paid = cost;
  return true;
}

function ownedNest(w: World, c: Colony, at: unknown) {
  if (!at) return undefined;
  const gate = w.map.get(at as Hex, Layer.SURFACE);
  return gate?.entrance && gate.owner === c.id ? gate : undefined;
}

export function feedBroodReason(w: World, c: Colony, gate: HexTile): string {
  if (gate.broodFeed?.turn === w.turn) return 'Used this turn';
  if (w.phase > Phase.COLONY) return 'Production resolved this turn';
  if (c.ledger.get(SUGAR) < rules.feed_honeydew) return 'Insufficient honeydew';
  return '';
}

registerOrder('feed_brood', (w, c, p) => {
  const gate = ownedNest(w, c, p.nest);
  if (!gate) return { ok: false, error: 'Choose an owned nest' };
  const reason = feedBroodReason(w, c, gate);
  if (reason) return { ok: false, error: reason };
  c.ledger.spend({ [SUGAR]: rules.feed_honeydew }, 'feed brood');
  gate.broodFeed = { turn: w.turn, colony: c.id };
  return { ok: true };
});

/** Use the same placement and chamber limits for the Nest screen and orders. */
export function projectOption(w: World, c: Colony, gate: HexTile, id: string, site?: Hex): { reason: string; site?: Hex } {
  const def = chambers[id];
  if (!def?.labor || def.buildable === false || (def.faction && def.faction !== c.factionId) || factionHasRule(c.faction, 'no_chambers')) {
    return { reason: 'Unavailable project' };
  }
  if ((gate.projects?.length ?? 0) >= rules.queue_limit) return { reason: 'Queue full' };
  const districts = nestDistricts(w, c);
  const gates = def.per_nest ? [gate] : nestEntrances(w, c);
  const built = def.per_nest ? Number(!!localChamber(w, districts, gate, id)) : c.chamberCount(id);
  const pending = gates.reduce((n, g) => n + (g.projects ?? []).filter(p => !p.cocoon && p.chamber === id).length, 0);
  if (built + pending >= def.max) return { reason: 'Already built or queued' };
  const free = chamberSites(w, c).find(t => districts.get(key(t)) === gate && (!site || eq(t, site)));
  return free ? { reason: '', site: { q: free.q, r: free.r } } : { reason: 'Dig a free tunnel in this nest' };
}

export function queueProject(w: World, c: Colony, at: Hex, id: string, site?: Hex) {
  const gate = ownedNest(w, c, at);
  if (!gate) return { ok: false, error: 'Choose an owned nest' };
  const option = projectOption(w, c, gate, id, site);
  if (!option.site) return { ok: false, error: option.reason };
  const queue = gate.projects ?? [];
  const p: NestProject = { chamber: id, site: option.site, progress: 0 };
  queue.push(p);
  gate.projects = queue;
  if (queue.length === 1) activate(w, c, p);
  return { ok: true };
}

export function nestBroodOptions(w: World, c: Colony, site?: Hex, carriedLarva = false) {
  const districts = nestDistricts(w, c);
  const gate = site && districts.get(key(site));
  return broodOptions(c, id => !!gate && !!localChamber(w, districts, gate, id), carriedLarva).map(option => {
    if (!option.caste.labor || !option.ok) return option;
    const why = !gate ? 'Choose a larva in an owned nest'
      : (gate.projects?.length ?? 0) >= rules.queue_limit ? 'Queue full' : '';
    return { ...option, ok: !why, why };
  });
}

/** Reserve a local larva, or register a delivered cocoon with a fresh owner-local ID after validation. */
export function queueCocoon(w: World, c: Colony, id: string, source: { stock: Larva } | { delivery: Hex }) {
  const at = 'stock' in source ? source.stock : source.delivery;
  const opt = nestBroodOptions(w, c, at, 'delivery' in source).find(o => o.caste.id === id);
  if (!opt?.ok) return { ok: false, error: opt?.why || 'Unavailable caste' };
  const districts = nestDistricts(w, c);
  const gate = districts.get(key(at));
  if (!gate) return { ok: false, error: 'Choose a larva in an owned nest' };
  const queue = gate.projects ?? [];
  if (!opt.caste.labor) return { ok: false, error: 'This caste does not use a cocoon' };
  const trainer = opt.caste.training_chamber;
  const tile = trainer ? localChamber(w, districts, gate, trainer) : w.map.get(at, Layer.UNDERGROUND);
  if (!tile?.chamber) return { ok: false, error: trainer ? `Needs ${chamber(trainer).name} in this nest` : 'Larva needs a brood chamber' };
  const site = { q: tile.q, r: tile.r };
  const idInStock = 'stock' in source ? source.stock.id : c.ledger.lay(at).id;
  const larva = c.ledger.takeLarva(idInStock);
  if (!larva) return { ok: false, error: 'No available larva' };
  const project: NestProject = { chamber: tile.chamber, site, progress: 0, cocoon: { larva, caste: id } };
  queue.push(project);
  gate.projects = queue;
  if (queue.length === 1) activate(w, c, project);
  return { ok: true };
}

registerOrder('queue_brood', (w, c, payload) => {
  const id = String(payload.caste);
  const selected = payload.larva;
  const larva = selected === undefined ? c.ledger.larvae[0] : c.ledger.larvae.find(l => l.id === selected);
  if (!larva) return { ok: false, error: 'No available larva' };
  // Legacy castes keep their paid timer and have no trainer or Labor slot to find.
  if (!c.faction.castes.includes(id) || !caste(id).labor) return raiseBrood(c, id, larva.id);
  return queueCocoon(w, c, id, { stock: larva });
});

registerOrder('queue_project', (w, c, p) => queueProject(w, c, p.nest as Hex, String(p.project), p.site as Hex));

registerOrder('swap_projects', (w, c, p) => {
  const queue = ownedNest(w, c, p.nest)?.projects;
  const a = queue?.findIndex(item => matches(item, p.first)) ?? -1;
  const b = queue?.findIndex(item => matches(item, p.second)) ?? -1;
  if (!queue || a < 0 || b < 0 || a === b) return { ok: false, error: 'Choose two queued projects' };
  const old = queue[0];
  [queue[a], queue[b]] = [queue[b], queue[a]];
  if (queue[0] !== old) {
    if (old.progress > 0) old.expiresAt = w.turn + rules.pause_turns;
    activate(w, c, queue[0]);
  }
  return { ok: true };
});

/** Both theft and cancellation vacate the slot immediately. Only cancellation can refund a payment. */
export function removeNestProject(w: World, c: Colony, gate: HexTile, index: number) {
  const queue = gate.projects!;
  queue.splice(index, 1);
  if (!queue.length) {
    delete gate.projects;
    delete gate.laborOverflow;
  } else if (index === 0) activate(w, c, queue[0]);
}

registerOrder('cancel_project', (w, c, p) => {
  const gate = ownedNest(w, c, p.nest);
  const queue = gate?.projects;
  const i = queue?.findIndex(item => matches(item, p.site)) ?? -1;
  if (!gate || !queue || i < 0) return { ok: false, error: 'Choose a queued project' };
  const item = queue[i];
  if (item.cocoon && !item.worked) c.ledger.returnLarva(item.cocoon.larva);
  if (item.paid && !item.worked) c.ledger.refund(item.paid);
  removeNestProject(w, c, gate, i);
  return { ok: true };
});

/** Resolve once in the Colony phase. Only surplus from a completion can wait for the next queued project. */
export function advanceProduction(w: World, onHatch?: (colony: string, caste: string) => void) {
  for (const c of w.colonyList()) {
    if (c.eliminated) continue;
    const gates = nestEntrances(w, c).filter(t => t.projects?.length);
    if (!gates.length) continue;
    const districts = nestDistricts(w, c);
    for (const gate of gates) {
      const queue = gate.projects!;
      for (const item of queue) {
        if (item.expiresAt !== undefined && w.turn >= item.expiresAt) {
          item.progress = 0;
          delete item.expiresAt;
        }
      }
      const labor = productionLabor(w, c, gate, districts);
      if (labor.multiplier === 0) continue;
      let available = labor.amount + (gate.laborOverflow ?? 0);
      let unitBonus = localChamber(w, districts, gate, 'nursery')
        ? Number(chamber('nursery').effects.unit_labor) * labor.multiplier : 0;
      let militaryBonus = localChamber(w, districts, gate, 'war_chamber')
        ? Number(chamber('war_chamber').effects.military_labor) * labor.multiplier : 0;
      while (queue.length) {
        const head = queue[0];
        if (!activate(w, c, head)) break;
        const required = projectDef(head).labor!;
        // Spend the most restricted Labor first. Only general Labor can carry into a building.
        const remaining = required - head.progress;
        const military = head.cocoon && caste(head.cocoon.caste).training_chamber === 'war_chamber'
          ? Math.min(militaryBonus, remaining) : 0;
        const unit = head.cocoon ? Math.min(unitBonus, remaining - military) : 0;
        const applied = Math.min(available, remaining - military - unit);
        if (!(applied + military + unit)) break;
        delete gate.laborOverflow;
        militaryBonus -= military;
        unitBonus -= unit;
        head.progress += applied + military + unit;
        head.worked = true;
        available -= applied;
        if (head.progress < required) break;
        if (head.cocoon) {
          const member = c.addMember(head.cocoon.caste);
          Object.assign(member, head.site);
          if (caste(member.caste).training_chamber) {
            member.data.job = 'hold';
            const trainer = w.map.get(head.site, Layer.UNDERGROUND);
            if (trainer?.chamber === 'war_chamber' && trainer.owner === c.id && trainer.rally) {
              member.data.rally = { exit: { q: gate.q, r: gate.r }, to: { ...trainer.rally } };
            }
          }
          onHatch?.(c.id, member.caste);
        } else finishChamber(w, c, head.chamber, head.site);
        queue.shift();
        if (queue.length && available) gate.laborOverflow = available;
      }
      if (!queue.length) delete gate.projects;
    }
  }
}
