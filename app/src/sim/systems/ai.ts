/**
 * Basic AI (M1): runs in the COLONY phase for every "ai:*" colony and only
 * acts through orders (the same handlers the player uses), so it's
 * deterministic and replayable.
 *  - research: faction priority list
 *  - nest: dig room, build chambers in priority order
 *  - brood: nurses -> gatherers -> soldiers by turn, more soldiers under threat
 *  - army: muster at the entrance; defend when enemies come close; once it
 *    clearly outguns the rival (or late game and roughly even) it marches on
 *    the rival entrance, descends and fights to the Royal Chamber; retreats if
 *    the attack collapses.
 * Workers are handled by the shared forage autopilot.
 */
import { caste, casteExtra, hasTag } from '../defs';
import { attackTargets, resolveAttack, strength } from '../combat';
import { Colony, ColonyMember, memberDef, memberRole } from '../entities';
import { Layer, distance } from '../hex';
import { stepToward } from '../autopilot';
import { HexOnLayer, hkey, mpLeft, onLayer } from '../movement';
import { buildableChambers, chamberSites, diggable } from '../nest';
import { executeInstantOrder } from '../orders';
import { techList } from '../research';
import type { World } from '../world';

/** No early rush unless overwhelmingly stronger; from LATE_GAME roughly even is enough. */
export const AI_EARLIEST_ATTACK = 14;
export const AI_LATE_GAME = 28;

const TECH_PRIORITY: Record<string, string[]> = {
  red_ants: ['brood_care', 'pheromone_trails', 'excavation', 'nestmate_recognition', 'caste_polyethism', 'alarm_pheromones', 'trophallaxis', 'tandem_running', 'living_structures', 'aphid_herding', 'nuptial_flight'],
  leafcutters: ['symbiont_bacteria', 'brood_care', 'excavation', 'nestmate_recognition', 'pheromone_trails', 'trophallaxis', 'alarm_pheromones', 'nuptial_flight', 'aphid_herding', 'caste_polyethism', 'tandem_running'],
};
const CHAMBER_PRIORITY: Record<string, string[]> = {
  red_ants: ['nursery', 'granary', 'raft_chamber', 'guard_post', 'granary', 'guard_post'],
  leafcutters: ['nursery', 'fungus_garden', 'granary', 'guard_post', 'granary', 'guard_post'],
};

export function planAI(world: World): void {
  for (const c of world.colonyList()) {
    if (c.eliminated || world.winner) continue;
    if (c.isAI) aiTurn(world, c);
    // player's advisor (nest panel toggle): keep the brood queue fed
    else if (c.flags.auto_brood) brood(world, c, rival(world, c));
  }
}

function run(world: World, c: Colony, type: string, payload: Record<string, unknown>) {
  return executeInstantOrder(world, { colony: c.id, type, payload });
}

export function rival(world: World, c: Colony): Colony | undefined {
  return world.colonyList().find((o) => o.id !== c.id && !o.eliminated);
}

const isSoldier = (m: ColonyMember) => memberRole(m) === 'soldier' || memberRole(m) === 'specialist' || !!m.data.draft;
/** surplus gatherers beyond this many get drafted into the army (Total Mobilization, GDD 2.1) */
export const AI_KEEP_GATHERERS = 10;

/** Enemy members close to (or inside) this colony's nest. */
export function threats(world: World, c: Colony): ColonyMember[] {
  const out: ColonyMember[] = [];
  for (const o of world.colonyList()) {
    if (o.id === c.id || o.eliminated) continue;
    for (const m of o.living()) {
      if (memberRole(m) === 'royal') continue;
      const t = world.map.get(m, m.layer);
      if (distance(m, c.entrance) <= 3 || (m.layer === Layer.UNDERGROUND && t?.owner === c.id)) out.push(m);
    }
  }
  return out;
}

export function aiTurn(world: World, c: Colony): void {
  const foe = rival(world, c);
  research(world, c);
  nest(world, c);
  brood(world, c, foe);
  if (foe) army(world, c, foe);
}

function research(world: World, c: Colony) {
  if (c.research.current) return;
  const avail = new Set(techList(c).filter((t) => t.status === 'available').map((t) => t.tech.id));
  const pick = (TECH_PRIORITY[c.factionId] ?? []).find((id) => avail.has(id)) ?? [...avail][0];
  if (pick) run(world, c, 'set_research', { tech: pick });
}

function nest(world: World, c: Colony) {
  const sites = chamberSites(world, c);
  const opts = buildableChambers(c);
  const counts: Record<string, number> = {};
  for (const id of CHAMBER_PRIORITY[c.factionId] ?? []) {
    counts[id] = (counts[id] ?? 0) + 1;
    if (c.chamberCount(id) >= counts[id]) continue;
    const o = opts.find((x) => x.id === id);
    if (!o || !o.ok) break; // save up for the next one in line
    const site = sites.sort((a, b) => distance(a, c.royal) - distance(b, c.royal))[0];
    if (site) run(world, c, 'build_chamber', { chamber: id, at: { q: site.q, r: site.r } });
    break;
  }
  // keep one spare tunnel tile to build on
  if (chamberSites(world, c).length < 2) {
    const d = diggable(world, c).sort((a, b) => distance(a, c.royal) - distance(b, c.royal))[0];
    if (d) run(world, c, 'dig', { at: { q: d.q, r: d.r } });
  }
}

function soldierCaste(c: Colony, n: number): string {
  if (c.factionId === 'leafcutters') {
    const major = caste('atta_major');
    if (c.living().length >= casteExtra<number>(major, 'min_population', 0)) return 'atta_major';
    return 'media_cutter';
  }
  return n % 3 === 2 ? 'soldier' : c.faction.castes.includes('ember_swarm') ? 'ember_swarm' : 'soldier';
}

function brood(world: World, c: Colony, foe: Colony | undefined) {
  const gatherer = c.faction.castes.includes('media_cutter') ? 'media_cutter' : 'worker';
  for (let i = 0; i < 3 && c.brood.length < 4; i++) {
    const counts = c.countByCaste();
    const queued = (id: string) => c.brood.filter((b) => b.caste === id).length;
    const n = (id: string) => (counts[id] ?? 0) + queued(id);
    const soldiers = c.living().filter(isSoldier).length + c.brood.filter((b) => caste(b.caste).role === 'soldier').length;
    const gatherers = n(gatherer);
    const threat = strength(threats(world, c));
    const myArmy = strength(c.living().filter(isSoldier));
    let pick: string;
    const fed = c.ledger.get('sugar') > 8 && c.ledger.get('protein') > 6;
    if (n('minim') < 2) pick = 'minim';
    else if (threat > myArmy) pick = soldierCaste(c, soldiers);
    else if (gatherers < Math.min(AI_KEEP_GATHERERS + 2, 6 + Math.floor(world.turn / 3))) pick = gatherer;
    else if (n('scout') < (world.turn > 12 ? 2 : 1)) pick = 'scout';
    else pick = fed ? soldierCaste(c, soldiers) : gatherer;
    let r = run(world, c, 'queue_brood', { caste: pick });
    if (!r.ok && pick !== gatherer && pick !== 'minim') r = run(world, c, 'queue_brood', { caste: gatherer });
    if (!r.ok) break;
  }
  void foe;
}

function soldierGroups(c: Colony): { at: HexOnLayer; members: ColonyMember[] }[] {
  const by = new Map<string, { at: HexOnLayer; members: ColonyMember[] }>();
  for (const m of c.living()) {
    if (!isSoldier(m)) continue;
    const at = { q: m.q, r: m.r, layer: m.layer };
    if (!by.has(hkey(at))) by.set(hkey(at), { at, members: [] });
    by.get(hkey(at))!.members.push(m);
  }
  return [...by.values()].sort((a, b) => (hkey(a.at) < hkey(b.at) ? -1 : 1));
}

function tryAttack(world: World, c: Colony, at: HexOnLayer, members: ColonyMember[], aggressive: boolean): boolean {
  const castes = [...new Set(members.map((m) => m.caste))];
  const targets = attackTargets(world, c, at, castes);
  let best: { to: HexOnLayer; score: number; odds: string } | null = null;
  for (const to of targets) {
    const p = resolveAttack(world, c.id, at, to, castes, true);
    if (!p.ok) continue;
    let score = p.defenderDamage - p.attackerDamage + (p.queenKilled ? 1000 : 0) + p.defenderLosses.length * 3;
    const foeTile = world.map.get(to, to.layer);
    if (foeTile?.chamber === 'royal_chamber') score += 20;
    if (!best || score > best.score) best = { to, score, odds: p.odds };
  }
  if (!best) return false;
  const okOdds = ['decisive', 'favorable', 'even'].includes(best.odds) || (aggressive && best.odds === 'risky') || best.score > 500;
  if (!okOdds) return false;
  return run(world, c, 'attack', { from: at, to: best.to, castes }).ok;
}

function army(world: World, c: Colony, foe: Colony) {
  const cache = new Map<string, Map<string, number>>();
  let mine = c.living().filter(isSoldier);
  let myStr = strength(mine);
  const foeStr = strength(foe.living().filter(isSoldier)) + 0.4 * strength(foe.living().filter((m) => memberRole(m) === 'worker'));
  const near = threats(world, c);
  let attacking = (c.flags.attacking ?? 0) > 0;
  // draft surplus gatherers that fight (Media Cutters, Foragers with attack >= 1)
  const gatherers = c.living().filter((m) => memberRole(m) === 'worker' && memberDef(m).attack >= 1 && !m.data.draft);
  for (const m of gatherers.slice(AI_KEEP_GATHERERS)) {
    m.data.draft = 1;
    m.data.job = 'muster';
  }
  mine = c.living().filter(isSoldier);
  myStr = strength(mine);
  const foeSoldiers = foe.living().filter((m) => memberRole(m) === 'soldier').length;
  const ready =
    (foeSoldiers === 0 && mine.length >= 3 && myStr >= foeStr * 1.5) ||
    (world.turn >= AI_EARLIEST_ATTACK && mine.length >= 6 && myStr >= foeStr * 1.5) ||
    (world.turn >= AI_LATE_GAME && mine.length >= 5 && myStr >= foeStr * 0.95) ||
    (mine.length >= 4 && myStr >= foeStr * 3);
  if (!attacking && ready) {
    attacking = true;
    c.flags.attack_str = Math.round(myStr);
  }
  if (attacking && myStr < (c.flags.attack_str ?? 0) * 0.35) attacking = false; // collapse: fall back and rebuild
  c.flags.attacking = attacking ? 1 : 0;
  if (!attacking) delete c.flags.attack_str;
  const defending = near.length > 0 && strength(near) > 0;
  const gate = onLayer(c.entrance, Layer.SURFACE);
  const foeRoyal = onLayer(foe.royal, Layer.UNDERGROUND);

  for (const { at, members } of soldierGroups(c)) {
    if (tryAttack(world, c, at, members, attacking)) continue;
    let target: HexOnLayer;
    if (defending) {
      const t = near.slice().sort((a, b) => distance(a, at) - distance(b, at))[0];
      target = { q: t.q, r: t.r, layer: t.layer };
    } else if (attacking) target = foeRoyal;
    else target = gate;
    for (const m of members) m.data.job = attacking || defending ? 'hold' : 'muster';
    if (members.every((m) => mpLeft(m, c) <= 0)) continue;
    const end = stepToward(world, c, at, members, target, cache);
    const moved = c.living().filter((m) => members.includes(m));
    tryAttack(world, c, end, moved, attacking);
    if (!attacking && !defending && hkey(end) === hkey(gate)) for (const m of moved) m.data.job = 'guard';
  }
}

export { hasTag, memberDef };
