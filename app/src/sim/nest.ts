/**
 * Nest rules (GDD 3.4): storage caps, eggs, brood, chambers, digging, fungus
 * gardens, sieges. Chambers sit on the colony's own underground tiles;
 * workers at home (any worker-caste member underground, e.g. nurse minims) do
 * the building and digging, so it's driven from the nest panel, not unit micro.
 */
import { CasteDef, biomes, caste, casteExtra, chamber, chambers, factionHasRule } from './defs';
import { bonus, hasEffect, techSum } from './effects';
import { Colony, memberDef, memberRole } from './entities';
import { Hex, Layer, key, neighbors } from './hex';
import { LARVAE, MATERIAL, PROTEIN, SUGAR } from './ledger';
import { OrderResult, registerOrder } from './orders';
import type { HexTile } from './map';
import type { World } from './world';

export const BASE_FOOD_CAP = 50;
export const BASE_MATERIAL_CAP = 40;
export const BASE_LARVAE_CAP = 6;
export const HARD_SOIL = ['clay', 'root_tangle'];

/** Conversion is a property of each owned surface entrance, including captured nests. */
export function nestEntrances(world: World, colony: Colony) {
  return world.map.tiles(Layer.SURFACE).filter(t => t.entrance && t.owner === colony.id);
}

registerOrder('set_conversion', (world, colony, payload) => {
  const at = payload.at as Hex | undefined;
  const tile = at && world.map.get(at, Layer.SURFACE);
  if (!tile?.entrance || tile.owner !== colony.id || typeof payload.enabled !== 'boolean') {
    return { ok: false, error: 'select an owned nest' };
  }
  if (payload.enabled) tile.convertFood = true;
  else delete tile.convertFood;
  return { ok: true };
});

/** Assign shared tunnels to their closest owned entrance by walkable tunnel distance. */
export function nestDistricts(w: World, c: Colony): Map<string, HexTile> {
  const gates = nestEntrances(w, c);
  const district = new Map(gates.map(g => [key(g), g]));
  const frontier: Hex[] = [...gates];
  for (let i = 0; i < frontier.length; i++) {
    const gate = district.get(key(frontier[i]))!;
    for (const at of neighbors(frontier[i])) {
      const tile = w.map.get(at, Layer.UNDERGROUND);
      if (!tile?.f || tile.owner !== c.id || district.has(key(at))) continue;
      district.set(key(at), gate);
      frontier.push(at);
    }
  }
  return district;
}

export function localChamber(w: World, districts: Map<string, HexTile>, gate: HexTile, id: string) {
  return w.map.tiles(Layer.UNDERGROUND).find(t => t.owner === gate.owner && t.chamber === id && districts.get(key(t)) === gate);
}

export function conversionRate(world: World, districts: Map<string, HexTile>, gate: HexTile) {
  return 1 + (localChamber(world, districts, gate, 'war_chamber')
    ? Number(chamber('war_chamber').effects.conversion_slots) : 0);
}

/** All enabled nests draw from the same stock. AI can preview switching one more nest on. */
export function affordableConversions(world: World, colony: Colony, enable?: HexTile): number {
  const gates = nestEntrances(world, colony).filter(g => g.convertFood || g === enable);
  if (!gates.length) return 0;
  const districts = nestDistricts(world, colony);
  const slots = gates.reduce((sum, gate) => sum + conversionRate(world, districts, gate), 0);
  return Math.floor(Math.min(slots, colony.ledger.get(PROTEIN), colony.ledger.get(SUGAR)));
}

export function convertFood(world: World, colony: Colony) {
  const count = affordableConversions(world, colony);
  if (count > 0 && colony.ledger.spend({ protein: count, sugar: count }, 'conversion')) {
    colony.ledger.add('secretions', count, 'conversion');
  }
}

export function foodCap(c: Colony): number {
  return BASE_FOOD_CAP + bonus(c, 'food_cap');
}

export function larvaeCap(c: Colony): number {
  return BASE_LARVAE_CAP + bonus(c, 'larvae_cap');
}

/** Ledger caps follow chambers; call after building / loading. */
export function applyCaps(c: Colony): void {
  const f = foodCap(c);
  const previous = c.ledger.caps;
  c.ledger.caps = { [SUGAR]: f, [PROTEIN]: f, [MATERIAL]: BASE_MATERIAL_CAP + bonus(c, 'food_cap') / 2 };
  c.larvaeCap = larvaeCap(c);
  for (const r of [SUGAR, PROTEIN, MATERIAL]) {
    if (c.ledger.caps[r] < (previous[r] ?? Infinity)) c.ledger.amounts[r] = Math.min(c.ledger.get(r), c.ledger.caps[r]);
  }
}

export function eggsPerTurn(c: Colony): number {
  const q = c.queen();
  if (!q) return 0;
  // Army Ants' march cycle: breed while camped (Statary), no eggs on the march (Nomadic)
  if (factionHasRule(c.faction, 'march_cycle')) {
    if (c.flags.nomadic) return 0;
    return casteExtra<number>(memberDef(q), 'eggs_per_turn', 1) + (c.faction.eggs_bonus ?? 0) + 1 + bonus(c, 'eggs');
  }
  return casteExtra<number>(memberDef(q), 'eggs_per_turn', 1) + (c.faction.eggs_bonus ?? 0) + bonus(c, 'eggs');
}

/** Queen lays eggs each Dawn (egg_cost each) up to the larvae cap. */
export function layEggs(c: Colony, site: Hex): number {
  const q = c.queen();
  if (!q) return 0;
  const eggCost = casteExtra<Record<string, number>>(memberDef(q), 'egg_cost', {});
  let laid = 0;
  for (let i = 0; i < eggsPerTurn(c); i++) {
    if (c.ledger.get(LARVAE) >= c.larvaeCap) break;
    if (!c.ledger.spend(eggCost, 'eggs')) break;
    c.ledger.lay(site);
    laid += 1;
  }
  return laid;
}

export function broodSpeed(c: Colony): number {
  return bonus(c, 'brood_speed');
}

export function broodTurns(c: Colony, casteId: string): number {
  return Math.max(1, caste(casteId).mature_turns - broodSpeed(c));
}

/** Castes this colony can raise right now, with the reason if not. */
export function broodOptions(c: Colony, hasTrainer: (id: string) => boolean = id => c.chamberCount(id) > 0, carriedLarva = false): { caste: CasteDef; ok: boolean; why: string; turns: number }[] {
  return c.faction.castes
    .filter((id) => caste(id).role !== 'royal')
    .map((id) => {
      const d = caste(id);
      const minPop = casteExtra<number>(d, 'min_population', 0);
      let why = '';
      const needs = casteExtra<string>(d, 'requires_chamber', '');
      if (c.living().length < minPop) why = `needs ${minPop} pop`;
      else if (needs && c.chamberCount(needs) < 1) why = `needs ${chamber(needs).name}`;
      else if (d.training_chamber && !hasTrainer(d.training_chamber)) why = `needs ${chamber(d.training_chamber).name} in this nest`;
      else if (!c.ledger.canAfford(carriedLarva ? { ...d.cost, larvae: 0 } : d.cost)) {
        why = !carriedLarva && c.ledger.get(LARVAE) < (d.cost.larvae ?? 0) ? 'no larvae' : 'too costly';
      }
      return { caste: d, ok: !why, why, turns: broodTurns(c, id) };
    });
}

export function raiseBrood(c: Colony, casteId: string, larvaId?: number): OrderResult {
  const opt = broodOptions(c).find((o) => o.caste.id === casteId);
  if (!opt) return { ok: false, error: 'not your caste' };
  if (!opt.ok) return { ok: false, error: opt.why };
  if (!c.queueBrood(casteId, broodSpeed(c), larvaId)) return { ok: false, error: 'cannot afford' };
  return { ok: true };
}

/** Any worker-caste member at home (underground) can dig and build. */
export function homeWorkers(c: Colony): number {
  return c.living().filter((m) => m.layer === Layer.UNDERGROUND && memberRole(m) === 'worker').length;
}

export function digsPerTurn(c: Colony): number {
  return 1 + (hasEffect(c, 'dig_hard') ? 1 : 0);
}

export function digsLeft(c: Colony): number {
  return Math.max(0, digsPerTurn(c) - (c.flags.digs_used ?? 0));
}

/** Undug tiles next to the colony's own tunnels that it may dig now. */
export function diggable(world: World, c: Colony): Hex[] {
  if (!homeWorkers(c) || digsLeft(c) <= 0) return [];
  const out = new Map<string, Hex>();
  for (const t of world.map.tiles(Layer.UNDERGROUND)) {
    if (t.f === '' || t.owner !== c.id) continue;
    for (const n of neighbors(t)) {
      const nt = world.map.get(n, Layer.UNDERGROUND);
      if (!nt || nt.f !== '') continue;
      if (nt.biome === 'bedrock' || nt.biome === 'groundwater') continue;
      if (HARD_SOIL.includes(nt.biome) && !hasEffect(c, 'dig_hard')) continue;
      out.set(`${n.q},${n.r}`, n);
    }
  }
  return [...out.values()];
}

export function dig(world: World, c: Colony, at: Hex): OrderResult {
  if (!diggable(world, c).some((h) => h.q === at.q && h.r === at.r)) {
    if (!homeWorkers(c)) return { ok: false, error: 'no workers at home to dig' };
    if (digsLeft(c) <= 0) return { ok: false, error: 'no digs left this turn' };
    return { ok: false, error: 'cannot dig there' };
  }
  world.map.excavate(at, c.id, 'tunnel');
  c.flags.digs_used = (c.flags.digs_used ?? 0) + 1;
  c.ledger.add(MATERIAL, 1, 'dig');
  return { ok: true };
}

export function chamberCost(c: Colony, id: string): Record<string, number> {
  const cost: Record<string, number> = {};
  const disc = chamber(id).labor ? 0 : techSum(c, 'chamber_discount');
  for (const [k, v] of Object.entries(chamber(id).cost)) cost[k] = Math.max(1, Number(v) - (k === MATERIAL ? disc : 0));
  return cost;
}

export function buildableChambers(c: Colony): { id: string; ok: boolean; why: string; cost: Record<string, number> }[] {
  if (factionHasRule(c.faction, 'no_chambers')) return []; // Army Ants: the bivouac is made of their own bodies
  return Object.values(chambers)
    .filter((d) => d.buildable !== false && !d.labor && (!d.faction || d.faction === c.factionId))
    .map((d) => {
      const cost = chamberCost(c, d.id);
      let why = '';
      if (c.chamberCount(d.id) >= d.max) why = 'built';
      else if (!c.ledger.canAfford(cost)) why = 'needs material';
      else if (!homeWorkers(c)) why = 'no workers at home';
      return { id: d.id, ok: !why, why, cost };
    });
}

/** Own tunnel tiles a chamber can go on (not the entrance shaft). */
export function chamberSites(world: World, c: Colony): Hex[] {
  const reserved = new Set(nestEntrances(world, c).flatMap(t => (t.projects ?? []).map(p => key(p.site))));
  return world.map.tiles(Layer.UNDERGROUND).filter(t =>
    t.owner === c.id && t.f === 'tunnel' && !t.entrance && !reserved.has(key(t)));
}

export function buildChamber(world: World, c: Colony, id: string, at: Hex): OrderResult {
  if (chambers[id]?.labor) return { ok: false, error: 'Use the nest production queue' };
  const opt = buildableChambers(c).find((o) => o.id === id);
  if (!opt) return { ok: false, error: 'unknown chamber' };
  if (!opt.ok) return { ok: false, error: opt.why };
  if (!chamberSites(world, c).some((h) => h.q === at.q && h.r === at.r)) return { ok: false, error: 'build on your own tunnel' };
  c.ledger.spend(opt.cost, `chamber:${id}`);
  finishChamber(world, c, id, at);
  return { ok: true };
}

export function finishChamber(world: World, c: Colony, id: string, at: Hex): void {
  world.map.excavate(at, c.id, 'chamber', id);
  c.chambers.push(id);
  c.stats.chambers_built += 1;
  applyCaps(c);
}

/** Enemy units standing on this colony's entrance (either layer): foraged food can't get in. */
export function isBesieged(world: World, c: Colony): boolean {
  return world.colonyList().some((o) => o.id !== c.id && !o.eliminated && o.living().some((m) => m.q === c.entrance.q && m.r === c.entrance.r));
}

/** Fungus gardens eat leaves (material) and make food; blight pauses one for a few turns. */
export function tendGardens(c: Colony): { protein: number; sugar: number } {
  const out = { protein: 0, sugar: 0 };
  const n = c.chamberCount('fungus_garden');
  if (!n) return out;
  if ((c.flags.blight ?? 0) > 0) {
    c.flags.blight -= 1;
    if (c.flags.blight <= 0) delete c.flags.blight;
    return out;
  }
  const e = chamber('fungus_garden').effects;
  for (let i = 0; i < n; i++) {
    if (!c.ledger.spend({ [MATERIAL]: Number(e.leaves_per_turn) }, 'garden')) break;
    out.protein += Number(e.protein) + techSum(c, 'garden_bonus');
    out.sugar += Number(e.sugar);
  }
  c.ledger.add(PROTEIN, out.protein, 'garden');
  c.ledger.add(SUGAR, out.sugar, 'garden');
  return out;
}

/** Healing: +1/turn at home (own underground tiles / entrance), plus Trophallaxis everywhere. */
export function healMembers(world: World, c: Colony): void {
  const extra = techSum(c, 'heal');
  for (const m of c.living()) {
    const t = world.map.get(m, m.layer);
    const home = t && t.owner === c.id && (m.layer === Layer.UNDERGROUND || t.entrance);
    const h = (home ? 1 : 0) + extra;
    if (h > 0) m.hp = Math.min(memberDef(m).hp, m.hp + h);
  }
}

export const isPassableSurface = (biome: string) => (biomes[biome]?.move_cost ?? 1) < 99;

registerOrder('dig', (w, c, p) => dig(w, c, p.at as Hex));
registerOrder('build_chamber', (w, c, p) => buildChamber(w, c, String(p.chamber ?? ''), p.at as Hex));
