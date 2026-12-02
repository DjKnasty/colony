/**
 * Basic AI (M1): runs in the COLONY phase for every "ai:*" colony and only
 * acts through orders (the same handlers the player uses), so it's
 * deterministic and replayable.
 * Faction identity is a preference, not a script. Research, chambers, brood,
 * and battle priorities express the opening. Supplies, threats, and exposed
 * rival nests can justify another legal order on any planning turn.
 * Workers are handled by the shared forage autopilot.
 */
import { caste, casteExtra, chambers, hasTag, ResourceMap } from '../defs';
import { attackTargets, resolveAttack, strength } from '../combat';
import { Colony, ColonyMember, memberDef, memberRole } from '../entities';
import { jobOf } from '../jobs';
import { Layer, distance, neighbors } from '../hex';
import { stepToward } from '../autopilot';
import { HexOnLayer, hkey, mpLeft, onLayer, reachable, enemyAt, stepCost } from '../movement';
import { affordableConversions, broodOptions, nestEntrances, buildableChambers, chamberSites, eggsPerTurn, diggable, isBesieged } from '../nest';
import { executeInstantOrder } from '../orders';
import { upkeepMultiplier } from './upkeep';
import { projectRef } from '../production';
import { marchPhase, atPantry } from './traits';
import { techList } from '../research';
import type { World } from '../world';

/** No early rush unless overwhelmingly stronger; from LATE_GAME roughly even is enough. */
export const AI_EARLIEST_ATTACK = 14;
export const AI_LATE_GAME = 28;
/** Endgame: with several colonies left, break stalemates by attacking at worse odds. */
export const AI_ENDGAME = 45;

/** AI aggression ("difficulty"): world.flags.ai_level 0 easy / 1 normal (default) / 2 hard. */
export const AI_LEVELS = ['easy', 'normal', 'hard'] as const;
export type AILevel = (typeof AI_LEVELS)[number];
const AGGRESSION = {
  easy: { earliest: 22, late: 36, endgame: 55, ratio: 1.25, rushFrom: 14 },
  normal: { earliest: AI_EARLIEST_ATTACK, late: AI_LATE_GAME, endgame: AI_ENDGAME, ratio: 1, rushFrom: 0 },
  hard: { earliest: 10, late: 22, endgame: 38, ratio: 0.85, rushFrom: 0 },
};
export function aiLevel(world: World): AILevel {
  return AI_LEVELS[world.flags.ai_level ?? 1] ?? 'normal';
}

export function planAI(world: World): void {
  for (const c of world.colonyList()) {
    if (c.eliminated || world.winner) continue;
    if (c.isAI) aiTurn(world, c);
    // player's advisor (nest panel toggle): keep the brood queue fed
    else if (c.flags.auto_brood) brood(world, c);
  }
}

function run(world: World, c: Colony, type: string, payload: Record<string, unknown>) {
  return executeInstantOrder(world, { colony: c.id, type, payload });
}

/** Military strength the AI weighs a colony by (army + a share of its gatherers). */
export function armyStrength(c: Colony): number {
  return strength(c.living().filter((m) => memberRole(m) === 'soldier' || memberRole(m) === 'specialist')) +
    0.4 * strength(c.living().filter((m) => memberRole(m) === 'worker'));
}

/**
 * Pick which rival to fight: the best ratio of my strength to theirs, discounted
 * by distance. Favor an ongoing campaign, especially once the field army reaches the nest.
 */
export function pickTarget(world: World, c: Colony): Colony | undefined {
  const alive = world.colonyList().filter((o) => o.id !== c.id && !o.eliminated);
  if (!alive.length) return undefined;
  const sticky = c.flags.target ? world.colonies[`col${c.flags.target}`] : undefined;
  const mine = Math.max(1, strength(c.living().filter(isSoldier)));
  // skip nests someone else's army is already at (unless that's all that's left)
  const open = alive.filter((o) => !(besiegedByOther(world, c, o) && !closeTo(c, o)));
  const pool = open.length ? open : alive;
  let best = pool[0];
  let bestScore = -Infinity;
  for (const o of pool) {
    const defenders = o.living().filter(m => isSoldier(m) && nearNest(world, m, o));
    const ratio = mine / Math.max(1, (armyStrength(o) + strength(defenders)) / 2);
    const continuity = c.flags.attacking && o === sticky ? (closeTo(c, o) ? 3 : 1.5) : 1;

    // don't all dogpile the same victim: rival armies would grind each other down at its door
    const piled = alive.filter((x) => x.id !== o.id && x.flags.attacking && `col${x.flags.target}` === o.id).length;
    const score = continuity * ratio / (1 + distance(c.entrance, o.entrance) / 6) / (1 + 0.75 * piled);
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  c.flags.target = Number(best.id.replace(/\D/g, '')) || 0;
  return best;
}

/** Another colony's army (3+ fighters) is already at this nest's door or in its tunnels. */
export function besiegedByOther(world: World, me: Colony, target: Colony): boolean {
  for (const o of world.colonyList()) {
    if (o.id === me.id || o.id === target.id || o.eliminated) continue;
    const n = o.living().filter((m) => isSoldier(m) && nearNest(world, m, target)).length;
    if (n >= 3) return true;
  }
  return false;
}

const nearNest = (world: World, m: ColonyMember, target: Colony) =>
  m.layer === Layer.SURFACE ? distance(m, target.entrance) <= 2 : world.map.get(m, Layer.UNDERGROUND)?.owner === target.id;

/** a good part of my field army is already there */
function closeTo(c: Colony, target: Colony): boolean {
  const sol = c.living().filter(isSoldier);
  return sol.length > 0 && sol.filter((m) => distance(m, target.entrance) <= 3).length * 3 >= sol.length;
}

/** kept for callers that only need "an" opponent */
export function rival(world: World, c: Colony): Colony | undefined {
  return pickTarget(world, c);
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
  const foe = pickTarget(world, c);
  research(world, c);
  nest(world, c);
  brood(world, c);
  // Use idle nurses for cocoons and their trainer without recalling food carriers.
  if (nestEntrances(world, c).some(g => {
    const head = g.projects?.[0];
    return head && (head.cocoon || chambers[head.chamber]?.effects.military_labor);
  })) {
    for (const m of c.living()) {
      if (m.layer === Layer.UNDERGROUND && hasTag(memberDef(m), 'nurse') && jobOf(m) === 'nurse') {
        run(world, c, 'set_job', { at: onLayer(m, m.layer), castes: [m.caste], job: 'tend' });
      }
    }
  }
  if (foe) {
    army(world, c, foe);
    infiltrate(world, c, foe);
  }
}

function research(world: World, c: Colony) {
  if (c.research.current) return;
  const avail = new Set(techList(c).filter((t) => t.status === 'available').map((t) => t.tech.id));
  const pick = (c.faction.ai?.tech_priority ?? []).find((id) => avail.has(id)) ?? [...avail][0];
  if (pick) run(world, c, 'set_research', { tech: pick });
}

function nest(world: World, c: Colony) {
  const sites = chamberSites(world, c);
  const opts = buildableChambers(c);
  const counts: Record<string, number> = {};
  const projects = world.map.get(c.entrance, Layer.SURFACE)?.projects ?? [];
  const priorities = c.faction.ai?.chamber_priority ?? [];
  // Stock the trainer for a playable army caste before spending its material on other chambers.
  const trainers = c.faction.ai?.army.map(id => caste(id).training_chamber) ?? [];
  const ordered = [...priorities.filter(id => trainers.includes(id)), ...priorities.filter(id => !trainers.includes(id))];
  for (const id of ordered) {
    counts[id] = (counts[id] ?? 0) + 1;
    if (c.chamberCount(id) + projects.filter(p => !p.cocoon && p.chamber === id).length >= counts[id]) continue;
    if (chambers[id].labor) {
      const cost = chambers[id].cost;
      if (cost.secretions) {
        // Supply this project with the existing conversion order while keeping the opening food reserve.
        const gate = world.map.get(c.entrance, Layer.SURFACE)!;
        const upkeep = c.upkeepPerTurn();
        const dailyFood = (upkeep.protein ?? 0) + (upkeep.sugar ?? 0) + eggsPerTurn(c);
        const reserveTurns = c.stats.food_gathered >= 4 * dailyFood ? 2 : 4;
        const convert = c.ledger.get('secretions') < cost.secretions &&
          c.ledger.foodTotal() - 2 * affordableConversions(world, c, gate) >= reserveTurns * dailyFood;
        if (convert !== !!gate.convertFood) run(world, c, 'set_conversion', { at: c.entrance, enabled: convert });
      }
      if (c.ledger.canAfford(cost)) run(world, c, 'queue_project', { nest: c.entrance, project: id });
      break;
    }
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

/** Next army unit type from the faction's AI playbook (cycled), if it can be raised now. */
function soldierCaste(c: Colony, n: number): string {
  const ai = c.faction.ai;
  const list = ai?.army?.length ? ai.army : c.faction.castes.filter((id) => caste(id).role === 'soldier');
  const pick = list[n % list.length] ?? ai?.gatherer ?? 'worker';
  const opt = broodOptions(c).find((o) => o.caste.id === pick);
  if (opt && !opt.ok && /needs/.test(opt.why) && ai?.army_fallback) return ai.army_fallback;
  return pick;
}

// For a new trainer or immediate defense, budget food that can unload this Forage.
// Keep one full upkeep in stock even if those loads are interrupted.
function militaryFoodReserve(world: World, c: Colony, daily: number, turns: number, larvae: number, reserve: number): number {
  const home = onLayer(c.entrance, Layer.SURFACE);
  const besieged = isBesieged(world, c);
  const upkeep = daily * upkeepMultiplier(c, besieged);
  let returning = 0;
  if (!besieged) {
    for (const m of c.living()) {
      const load = m.data.cargo;
      if (!load || !['sugar', 'protein'].includes(load.resource) || m.data.shipment || jobOf(m) !== 'forage') continue;
      const at = onLayer(m, m.layer);
      if (hkey(at) === hkey(home) || reachable(world, c, at, mpLeft(m, c), [m]).has(hkey(home))) returning += load.amount;
    }
  }
  if (!returning) return reserve;
  const room = Math.max(0, c.larvaeCap - c.ledger.get('larvae') + larvae);
  const egg = casteExtra<ResourceMap>(caste('queen'), 'egg_cost', {});
  const laying = Math.min(room, turns * eggsPerTurn(c)) * ((egg.sugar ?? 0) + (egg.protein ?? 0));
  return Math.max(upkeep, turns * upkeep + laying - returning);
}

function brood(world: World, c: Colony) {
  const ai = c.faction.ai;
  const gatherer = ai?.gatherer ?? c.faction.castes.find((id) => caste(id).role === 'worker') ?? 'worker';
  const nurse = c.faction.castes.find((id) => hasTag(caste(id), 'nurse'));
  const scout = c.faction.castes.find((id) => caste(id).role === 'scout' && !hasTag(caste(id), 'infiltrator'));
  for (let i = 0; i < 3; i++) {
    const pending = [...c.brood, ...nestEntrances(world, c).flatMap(g =>
      (g.projects ?? []).flatMap(p => p.cocoon ? [p.cocoon] : []))];
    if (pending.length >= 4) break;
    // Budget the full return trip, including the hatchlings already in the queue.
    const upkeep = c.upkeepPerTurn();
    const hatchlingUpkeep = pending.reduce((sum, item) => {
      const u = caste(item.caste).upkeep;
      return sum + (u.sugar ?? 0) + (u.protein ?? 0);
    }, 0);
    const dailyFood = (upkeep.sugar ?? 0) + (upkeep.protein ?? 0) + hatchlingUpkeep;
    const incoming = c.living().reduce((sum, m) => {
      const load = m.data.cargo;
      return sum + (load && !m.data.shipment && load.resource !== 'material' ? load.amount : 0);
    }, 0);
    // Before the first trips finish, even laden workers may be several turns out.
    const turnsToCover = c.stats.food_gathered < 4 * dailyFood ? 4 : 2;
    const reserve = Math.max(2 * dailyFood, turnsToCover * (dailyFood + eggsPerTurn(c)) - incoming);
    const counts = c.countByCaste();
    const queued = (id: string) => pending.filter((b) => b.caste === id).length;
    const n = (id: string) => (counts[id] ?? 0) + queued(id);
    const soldiers = c.living().filter(isSoldier).length + pending.filter((b) => caste(b.caste).role === 'soldier').length;
    const gatherers = n(gatherer);
    const nearby = threats(world, c);
    const threat = strength(nearby);
    const myArmy = strength(c.living().filter(isSoldier));
    const trained = ai?.army.find(id => {
      const trainer = caste(id).training_chamber;
      return trainer && c.chamberCount(trainer) > 0 && n(id) <= (c.faction.start_members[id] ?? 0);
    });
    let pick: string;
    if (nurse && n(nurse) < 2) pick = nurse;
    else if (n('replete') < Math.min(4, Math.ceil(gatherers / 3))) pick = 'replete';
    else if (threat > myArmy) pick = soldierCaste(c, soldiers);
    else if (trained && gatherers >= (c.faction.start_members[gatherer] ?? 0)) pick = trained;
    // Commit extra brood to the opening once the first food trips prove their return.
    else if (ai && c.isAI && !trained && c.stats.food_gathered >= dailyFood * 2 &&
             n(ai.plan.opening_unit) < ai.plan.muster &&
             gatherers >= (c.faction.start_members[gatherer] ?? 0) &&
             broodOptions(c).some(o => o.caste.id === ai.plan.opening_unit && o.ok)) pick = ai.plan.opening_unit;
    else if (gatherers < Math.min(AI_KEEP_GATHERERS + 2, 6 + Math.floor(world.turn / 3))) pick = gatherer;
    else if (ai?.infiltrator && n(ai.infiltrator) < (world.turn > 6 ? ai.infiltrators ?? 1 : 1)) pick = ai.infiltrator;
    else if (scout && n(scout) < (world.turn > 12 ? 2 : 1)) pick = scout;
    else pick = soldierCaste(c, soldiers);
    // Conversion runs after brood orders. Budget only this turn's debit so gathering
    // capacity can grow between deliveries.
    const conversionFood = 2 * affordableConversions(world, c);
    const stock = c.ledger.foodTotal() - conversionFood;
    const foodAfter = (id: string) => stock - (caste(id).cost.sugar ?? 0) - (caste(id).cost.protein ?? 0);
    if (foodAfter(pick) < reserve) {
      // The normal build order cannot proceed. During the opening, fund an
      // available trainer or a defense against a stronger party at the nest.
      if (world.turn >= AGGRESSION[aiLevel(world)].late) break;
      if (trained && gatherers >= (c.faction.start_members[gatherer] ?? 0)) pick = trained;
      else if (strength(nearby.filter(m => isSoldier(m) && nearNest(world, m, c))) > myArmy) pick = soldierCaste(c, soldiers);
      else break;
      if (!c.ledger.canAfford(caste(pick).cost) ||
          foodAfter(pick) < militaryFoodReserve(world, c, dailyFood, turnsToCover, caste(pick).cost.larvae ?? 0, reserve)) break;
    }
    const larva = c.ledger.larvae[0];
    let r = run(world, c, 'queue_brood', { caste: pick, larva: larva?.id });
    if (r.ok && larva && pick === trained) {
      // Pay while the inputs are in stock. Keep paid projects in place.
      for (const gate of nestEntrances(world, c)) {
        const queue = gate.projects ?? [];
        const last = queue.at(-1);
        if (queue.length > 1 && !queue[0].paid && last?.cocoon?.larva.id === larva.id) {
          run(world, c, 'swap_projects', { nest: gate, first: projectRef(queue[0]), second: projectRef(last) });
        }
      }
    }
    if (!r.ok && pick !== gatherer && pick !== nurse && foodAfter(gatherer) >= reserve) {
      r = run(world, c, 'queue_brood', { caste: gatherer });
    }
    if (!r.ok) break;
  }
}

/** Spies (Crumb Scouts): park next to the target's entrance and raid its pantry. */
function infiltrate(world: World, c: Colony, foe: Colony) {
  const spies = c.living().filter((m) => hasTag(memberDef(m), 'infiltrator'));
  if (!spies.length) return;
  const cache = new Map<string, Map<string, number>>();
  const gate = onLayer(foe.entrance, Layer.SURFACE);
  for (const m of spies) {
    m.data.job = 'hold';
    if (m.layer === Layer.SURFACE && distance(m, foe.entrance) <= 1) continue;
    if (mpLeft(m, c) <= 0) continue;
    stepToward(world, c, { q: m.q, r: m.r, layer: m.layer }, [m], gate, cache);
  }
}

function soldierGroups(c: Colony): { at: HexOnLayer; members: ColonyMember[] }[] {
  const by = new Map<string, { at: HexOnLayer; members: ColonyMember[] }>();
  for (const m of c.living()) {
    if (!isSoldier(m) || m.data.rally) continue;
    const at = { q: m.q, r: m.r, layer: m.layer };
    if (!by.has(hkey(at))) by.set(hkey(at), { at, members: [] });
    by.get(hkey(at))!.members.push(m);
  }
  return [...by.values()].sort((a, b) => (hkey(a.at) < hkey(b.at) ? -1 : 1));
}

function tryAttack(world: World, c: Colony, at: HexOnLayer, members: ColonyMember[], aggressive: boolean, foe?: Colony, commit?: (to: HexOnLayer, result: ReturnType<typeof resolveAttack>) => boolean): boolean {
  const castes = [...new Set(members.map((m) => m.caste))];
  const targets = attackTargets(world, c, at, castes);
  let best: { to: HexOnLayer; score: number } | null = null;
  for (const to of targets) {
    const p = resolveAttack(world, c.id, at, to, castes, true);
    if (!p.ok) continue;
    const thirdParty = aggressive && foe && p.defender !== foe.id;
    const acceptable = p.queenKilled || p.odds === 'decisive' || p.odds === 'favorable' ||
      (!thirdParty && (p.odds === 'even' || (aggressive && p.odds === 'risky')));
    if (!acceptable) continue;
    if (commit && !commit(to, p)) continue;
    let score = p.defenderDamage - p.attackerDamage + (p.queenKilled ? 1000 : 0) + p.defenderLosses.length * 3;
    const foeTile = world.map.get(to, to.layer);
    if (foeTile?.chamber === 'royal_chamber') score += 20;
    const emphasis = c.faction.ai?.plan.battle;
    if (emphasis === 'plunder') score += 3 * p.defenderLosses.length;
    if (emphasis === 'preserve') score -= 3 * p.attackerLosses.length;
    if (emphasis === 'advance' && foe && p.advanced) score += 2 * (distance(at, foe.royal) - distance(to, foe.royal));
    if (emphasis === 'capital' && foeTile?.owner === foe?.id && (foeTile?.entrance || to.layer === Layer.UNDERGROUND)) score += 5;
    if (emphasis === 'cargo' && p.defenderLosses.some(loss => world.colonies[p.defender!].members.find(m => m.id === loss.id)?.data.cargo)) score += 4;
    if (!best || score > best.score) best = { to, score };
  }
  if (!best) return false;
  return run(world, c, 'attack', { from: at, to: best.to, castes }).ok;
}

function campaignSignal(world: World, c: Colony, foe: Colony): boolean {
  const plan = c.faction.ai?.plan;
  if (!plan) return false;
  switch (plan.signal) {
    case 'mass': return true;
    case 'garden': return c.chamberCount('fungus_garden') > 0 && !c.flags.blight &&
      c.ledger.get('material') >= Number(chambers.fungus_garden.effects.leaves_per_turn);
    case 'infiltration': return c.living().some(m => m.caste === plan.opening_unit && atPantry(world, m, foe));
    case 'march': return marchPhase(world.turn) === 'nomadic';
    case 'trainer': return c.chamberCount(caste(plan.opening_unit).training_chamber!) > 0;
  }
}

/** Defend an exposed economic asset while the entrance and queen are secure. */
function guardSite(world: World, c: Colony, raiders: ColonyMember[]): HexOnLayer {
  const gate = onLayer(c.entrance, Layer.SURFACE);
  const royal = onLayer(c.royal, Layer.UNDERGROUND);
  if (raiders.some(m => hkey(m) === hkey(gate) || (m.layer === royal.layer && distance(m, royal) <= 1))) return royal;
  if (raiders.some(m => m.layer === gate.layer && distance(m, gate) <= 1)) return gate;
  const asset = c.faction.ai?.plan.protect;
  if (asset === 'food_routes') {
    const carrier = c.living().find(m => m.layer === Layer.SURFACE &&
      (m.data.cargo?.resource === 'sugar' || m.data.cargo?.resource === 'protein') &&
      distance(m, c.entrance) <= 3 && raiders.some(enemy => enemy.layer === m.layer && distance(m, enemy) === 1));
    if (carrier) return onLayer(carrier, carrier.layer);
  }
  if (asset && asset !== 'gate') {
    const chamber = asset === 'food_routes' ? 'pantry_satellite' : asset;
    const site = world.map.tiles(Layer.UNDERGROUND).find(t => t.owner === c.id && t.chamber === chamber &&
      raiders.some(enemy => enemy.layer === t.layer && distance(enemy, t) <= 1));
    if (site) return onLayer(site, site.layer);
  }
  return raiders.some(m => m.layer === royal.layer && world.map.get(m, m.layer)?.owner === c.id) ? royal : gate;
}

/** Screen the food route from a gate-adjacent tile while there is only one approach to cover. */
function interceptSite(world: World, c: Colony, gate: HexOnLayer, raiders: ColonyMember[]): HexOnLayer | undefined {
  const lead = raiders[0];
  if (!lead || lead.layer !== gate.layer || distance(lead, gate) !== 2 ||
      !raiders.every(m => hkey(m) === hkey(lead))) return;
  return neighbors(gate).map(h => onLayer(h, gate.layer)).find(h => distance(h, lead) === 1 &&
    Number.isFinite(stepCost(world, c, h)));
}

function army(world: World, c: Colony, foe: Colony) {
  const cache = new Map<string, Map<string, number>>();
  let mine = c.living().filter(isSoldier);
  let myStr = strength(mine);
  const foeStr = armyStrength(foe);
  const near = threats(world, c).filter(isSoldier);
  const nearbyStrength = strength(near);
  let attacking = (c.flags.attacking ?? 0) > 0;
  // draft surplus gatherers that fight (Media Cutters, Foragers with attack >= 1)
  const gatherers = c.living().filter((m) => memberRole(m) === 'worker' && m.caste !== 'replete' && memberDef(m).attack >= 1 && !m.data.draft);
  for (const m of gatherers.slice(AI_KEEP_GATHERERS)) {
    if (m.data.cargo) continue; // finish the last delivery before mobilizing
    m.data.draft = 1;
    m.data.job = 'muster';
  }
  // With several rivals alive, keep a small garrison home so nobody walks in behind us.
  const rivalsAlive = world.colonyList().filter((o) => o.id !== c.id && !o.eliminated).length;
  const all = c.living().filter(isSoldier).sort((a, b) => (a.id < b.id ? -1 : 1));
  const garrisonN = rivalsAlive > 1 && world.turn < AGGRESSION[aiLevel(world)].endgame ? Math.min(2, Math.floor(all.length / 4)) : 0;
  for (const m of all) delete m.data.garrison;
  for (const m of all.slice(0, garrisonN)) m.data.garrison = 1;
  mine = all.slice(garrisonN);
  myStr = strength(mine);
  const foeSoldiers = foe.living().filter((m) => memberRole(m) === 'soldier').length;
  const g = AGGRESSION[aiLevel(world)];
  const upkeep = c.upkeepPerTurn();
  const foodDays = c.ledger.turnsOfFood((upkeep.protein ?? 0) + (upkeep.sugar ?? 0));
  const plan = c.faction.ai?.plan;
  const supplied = foodDays >= (plan?.food_turns ?? 2);
  const mustered = !!plan && (c.countByCaste()[plan.opening_unit] ?? 0) >= plan.muster;
  const prepared = supplied && mustered && campaignSignal(world, c, foe);
  const enemyArmy = foe.living().filter(isSoldier);
  const defenders = enemyArmy.filter(m => nearNest(world, m, foe));
  const vs = foeStr * g.ratio;
  const clearlyStronger = myStr >= vs * 1.5;
  // Compare the guard at the objective and the force approaching our gate
  // separately. Distant foragers cannot defend either entrance this turn.
  const incoming = enemyArmy.filter(m => m.layer === Layer.SURFACE && distance(m, c.entrance) < distance(m, foe.entrance));
  const defendingStrength = g.ratio * strength(defenders);
  const canOverrun = myStr >= defendingStrength * 1.5;
  const exposed = !defenders.length || (defenders.length < enemyArmy.length && canOverrun);
  const safeToLeave = myStr > g.ratio * Math.max(nearbyStrength, strength(incoming));
  const underPressure = c.starvingTurns > 0 || isBesieged(world, c);
  const opportunity = safeToLeave && (
    (mine.length >= 4 && world.turn >= g.earliest && (exposed || (mustered && clearlyStronger))) ||
    (underPressure && mine.length >= 3 && (exposed || clearlyStronger))
  );
  // A planned opening against a larger garrison on Guard needs the same
  // strength advantage as an ordinary early attack.
  const guards = defenders.filter(m => jobOf(m) === 'guard');
  const ready =
    opportunity ||
    (prepared && world.turn >= g.earliest && mine.length >= 3 && myStr >= defendingStrength &&
      (mine.length >= guards.length || clearlyStronger) && myStr >= vs * 0.85) ||
    (foeSoldiers === 0 && mine.length >= 3 && clearlyStronger && world.turn >= g.rushFrom) ||
    (world.turn >= g.earliest && mine.length >= 6 && clearlyStronger) ||
    (world.turn >= g.late && mine.length >= 5 && myStr >= vs * 0.95) ||
    (world.turn >= g.endgame && mine.length >= 4 && myStr >= vs * 0.7) ||
    (mine.length >= 4 && myStr >= vs * 3 && world.turn >= g.rushFrom);
  if (!attacking && ready) {
    attacking = true;
    c.flags.attack_str = Math.round(myStr);
  }
  const hungryRetreat = c.starvingTurns > 0 && foodDays < 1 && !canOverrun && !clearlyStronger && !closeTo(c, foe);
  if (myStr < (c.flags.attack_str ?? 0) * 0.35 || hungryRetreat) attacking = false;
  c.flags.attacking = attacking ? 1 : 0;
  if (!attacking) delete c.flags.attack_str;
  // only real raids pull the field army home; lone spies/scouts are the garrison's job
  const defending = near.length > 0 && nearbyStrength > (rivalsAlive > 1 ? 0 : Math.max(4, 0.2 * myStr));
  const gate = onLayer(c.entrance, Layer.SURFACE);
  const foeRoyal = onLayer(foe.royal, Layer.UNDERGROUND);

  const home = defending ? guardSite(world, c, near) : gate;
  const screen = defending && hkey(home) === hkey(gate) ? interceptSite(world, c, gate, near) : undefined;
  const parties = soldierGroups(c);
  // Individually losing parties at a defended entrance can combine on one approach.
  const enemyGate = onLayer(foe.entrance, Layer.SURFACE);
  const approaches = attacking && enemyAt(world, c, enemyGate) ? parties.filter(p =>
    p.at.layer === enemyGate.layer && distance(p.at, enemyGate) === 1 && p.members.some(m => !m.data.garrison)
  ) : [];
  const staging = approaches.length > 1 ? approaches.sort((a, b) => strength(b.members) - strength(a.members))[0].at : undefined;
  for (const { at, members: grp } of parties) {
    // A party already at the target nest can exploit an opening there. Rally
    // other parties together when an enemy army threatens our own capital.
    const defendHere = defending && !(attacking && nearNest(world, grp[0], foe));
    if (defendHere) {
      const defensiveTile = screen && strength(grp) >= strength(near) ? screen : home;
      const end = stepToward(world, c, at, grp, defensiveTile, cache);
      for (const m of grp) m.data.job = 'guard';
      // A guard can thin the attacking force while keeping its defended hex.
      if (hkey(end) !== hkey(home)) tryAttack(world, c, end, grp, false);
      else {
        tryAttack(world, c, end, grp, false, foe, (to, p) =>
          p.defenderLosses.length > p.attackerLosses.length &&
          (!p.advanced || near.every(m => distance(m, home) > 1 || hkey(m) === hkey(to))));
      }
      continue;
    }
    const keep = grp.filter((m) => m.data.garrison);
    const members = grp.filter((m) => !m.data.garrison);
    if (keep.length) garrison(world, c, at, keep, cache);
    if (!members.length) continue;
    const target = attacking ? foeRoyal : gate;
    for (const m of members) m.data.job = attacking ? 'hold' : 'muster';
    if (members.every((m) => mpLeft(m, c) <= 0)) continue;
    // Advance through the target's blocking party when the preview shows a clear path.
    if (attacking && tryAttack(world, c, at, members, true, foe, (to, p) =>
      p.defender === foe.id && p.advanced && distance(to, foe.royal) < distance(at, foe.royal))) continue;
    const end = stepToward(world, c, at, members, target, cache);
    const struck = tryAttack(world, c, end, members, attacking, foe);
    if (!struck && staging && hkey(at) === hkey(end) && at.layer === enemyGate.layer && distance(at, enemyGate) === 1) {
      stepToward(world, c, end, members, staging, cache);
    }
    if (!attacking && hkey(end) === hkey(gate)) for (const m of members) m.data.job = 'guard';
  }
}

/** Garrison: hold the gate, hit anything that walks up to it. */
function garrison(world: World, c: Colony, at: HexOnLayer, members: ColonyMember[], cache: Map<string, Map<string, number>>) {
  const gate = onLayer(c.entrance, Layer.SURFACE);
  if (tryAttack(world, c, at, members, false)) return;
  if (hkey(at) !== hkey(gate) && members.some((m) => mpLeft(m, c) > 0)) stepToward(world, c, at, members, gate, cache);
  for (const m of members) m.data.job = 'guard';
}

export { hasTag, memberDef };
