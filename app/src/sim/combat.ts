/**
 * Combat (GDD 6). A group attacks an adjacent hex (or, standing on an
 * entrance, the hex straight below/above it). One exchange per attack:
 * both sides strike at once from pre-battle strength.
 *
 *  strike pool  = sum of effective attack of the striking side
 *  damage       = pool soaks through the target stack front to back; each unit
 *                 absorbs hp x (1 + armor/8) of pool before it dies
 *  frontline    = heavy walls (Atta majors) > soldiers > workers > scouts > queen
 *  counters     each fighter adjusts its strike against the role currently absorbing it
 *  Ember Swarm  +1 attack per OTHER friendly group adjacent to the target (max 3)
 *  Queen's Court +20% attack within 2 hexes of your living queen's nest
 *  tunnels      underground only the 8 strongest on each side fight; defenders +10%
 *  armor        guard +1 (+1 Nestmate Recognition), heavy wall +2 when
 *               defending, inside own nest +Nestmate bonus
 * Attacking uses all remaining MP. If the defenders are wiped out and the
 * attackers survive, they advance into the hex. Killing the queen (she lives
 * in the Royal Chamber) eliminates her colony: Domination victory.
 *
 * Deterministic: no dice, so the preview is exact.
 */
import rules from '../data/combat.json';
import { MilitaryRole, caste, factionHasRule, hasTag, militaryRoleOf } from './defs';
import { bonus, hasEffect, techSum } from './effects';
import { Colony, ColonyMember, MemberState, markDead, memberDef, memberRole } from './entities';
import { Layer, distance, neighbors } from './hex';
import { jobOf } from './jobs';
import { HexOnLayer, edges, enemyAt, groupAt, hkey, maxMP, moversAt, mpLeft } from './movement';
import { OrderResult, registerOrder } from './orders';
import type { World } from './world';

export const TUNNEL_WIDTH = 8;
/** armor points per +100% effective hp */
export const ARMOR_SCALE = 8;
export const QUEENS_COURT_BONUS = 0.2;

export interface Casualty { caste: string; id: string }
export interface BattleResult extends OrderResult {
  attacker?: string;
  defender?: string;
  attackerLosses: Casualty[];
  defenderLosses: Casualty[];
  attackerDamage: number;
  defenderDamage: number;
  attackerHp: number;
  defenderHp: number;
  advanced: boolean;
  queenKilled: boolean;
  /** decisive | favorable | even | risky | bad */
  odds: string;
}

const FRONT: Record<string, number> = { soldier: 1, specialist: 1, worker: 2, scout: 3, flyer: 3, royal: 9 };
function frontRank(m: ColonyMember): number {
  const d = memberDef(m);
  if (hasTag(d, 'heavy_wall')) return 0;
  return FRONT[d.role] ?? 5;
}

function nearHome(c: Colony, at: HexOnLayer, r = 2): boolean {
  return distance(c.entrance, at) <= r || (at.layer === Layer.UNDERGROUND && distance(c.royal, at) <= r);
}

/** Bullet Striker Shock: consecutive attack turns (this one included) */
export function shockStreak(world: World, m: ColonyMember): number {
  const last = Number(m.data.struck_turn ?? -9);
  const streak = Number(m.data.streak ?? 0);
  if (last === world.turn) return streak; // already struck this turn
  return last === world.turn - 1 ? streak + 1 : 1;
}
export const SHOCK_FALLOFF = 0.2;
export const CLEAVE_MULT = 1.5;
export const RAIDER_MULT = 1.5;
export const PLUNDER_PROTEIN = 1.5;

/** light stack = nothing on it that fights for a living (Sting cleave target) */
function isLight(members: ColonyMember[]): boolean {
  return members.length > 0 && members.every((m) => !['soldier', 'specialist', 'royal'].includes(memberRole(m)));
}

export function effAttack(world: World, c: Colony, m: ColonyMember, at: HexOnLayer, target: HexOnLayer, targetMembers?: ColonyMember[]): number {
  const d = memberDef(m);
  let a = d.attack;
  // Army Ants' Fanged Soldiers: bonus against nests (entrance mound or tunnels of another colony)
  if (hasTag(d, 'raider')) {
    const t = world.map.get(target, target.layer);
    if (t && t.owner && t.owner !== c.id) a *= RAIDER_MULT;
  }
  // Bullet Striker: Sting cleave vs light stacks, Shock exhaustion when it keeps fighting
  if (hasTag(d, 'cleave') && targetMembers && isLight(targetMembers)) a *= CLEAVE_MULT;
  if (hasTag(d, 'shock') && targetMembers) a *= Math.max(0.4, 1 - SHOCK_FALLOFF * (shockStreak(world, m) - 1));
  if (d.role === 'worker') a += techSum(c, 'worker_attack');
  if (hasTag(d, 'swarm_sting_bonus')) {
    let allies = 0;
    for (const n of neighbors(target)) {
      const h = { ...n, layer: target.layer };
      if (hkey(h) === hkey(at)) continue;
      if (groupAt(c, h).length) allies += 1;
    }
    // the swarm also stings harder in numbers: +1 per 3 other swarmers in the attacking stack
    const swarm = groupAt(c, at).filter((x) => x.id !== m.id && hasTag(memberDef(x), 'swarm_sting_bonus')).length;
    a += Math.min(3, allies + Math.floor(swarm / 3));
  }
  let mult = 1;
  if (c.queen() && nearHome(c, at)) mult += QUEENS_COURT_BONUS;
  if (nearHome(c, at)) mult += bonus(c, 'home_attack');
  return a * mult;
}

export function effArmor(world: World, c: Colony, m: ColonyMember, at: HexOnLayer, defending: boolean): number {
  const d = memberDef(m);
  let arm = d.defense;
  if (!defending) return arm;
  if (hasTag(d, 'heavy_wall')) arm += 2;
  if (jobOf(m) === 'guard') arm += 1 + techSum(c, 'guard_defense');
  const t = world.map.get(at, at.layer);
  if (t?.owner === c.id && (at.layer === Layer.UNDERGROUND || t.entrance)) arm += techSum(c, 'nest_defense');
  return arm;
}

interface Fighter { m: ColonyMember; hp: number; soak: number; atk: number; role?: MilitaryRole }

export function strikeMultiplier(source?: MilitaryRole, target?: MilitaryRole): number {
  if (!source || !target) return 1;
  if (rules.strong_against[source].includes(target)) return 1 + rules.soft_counter_edge;
  if (rules.strong_against[target].includes(source)) return 1 - rules.soft_counter_edge;
  return 1;
}

/** All sources focus the front fighter together. When it falls, each has the
 * same fraction of its original strike left against the next fighter's role.
 * Only the target copies lose HP here. Each side's committed atk stays fixed.
 */
function strike(sources: Fighter[], targets: Fighter[], positionBonus = 1): number {
  let remaining = 1;
  let dealt = 0;
  for (const f of targets) {
    if (remaining <= 0) break;
    const pool = sources.reduce((sum, s) => sum + s.atk * strikeMultiplier(s.role, f.role), 0);
    if (pool <= 0) break;
    const fullDamage = pool * positionBonus / f.soak;
    const available = remaining * fullDamage;
    const damage = Math.min(f.hp, available);
    remaining = available > f.hp ? remaining - damage / fullDamage : 0;
    f.hp -= damage;
    dealt += damage;
  }
  return dealt;
}

/** Hexes a group at `from` can attack right now (adjacent enemy stacks). */
export function attackTargets(world: World, c: Colony, from: HexOnLayer, castes?: string[]): HexOnLayer[] {
  const g = moversAt(c, from, castes).filter((m) => memberDef(m).attack > 0 && mpLeft(m, c) > 0);
  if (!g.length) return [];
  return edges(world, from).map((e) => e.to).filter((h) => enemyAt(world, c, h));
}

function classify(attLost: number, defLost: number, kills: number, losses: number, wiped: boolean, attWiped: boolean): string {
  if (attWiped && !wiped) return 'bad';
  if (wiped && losses === 0) return 'decisive';
  const r = (defLost + kills * 2) / Math.max(attLost + losses * 2, 0.5);
  if (r >= 3) return 'decisive';
  if (r >= 1.5) return 'favorable';
  if (r >= 0.8) return 'even';
  if (r >= 0.4) return 'risky';
  return 'bad';
}

/** Resolve (or, with dryRun, just predict) one attack. */
export function resolveAttack(world: World, colonyId: string, from: HexOnLayer, to: HexOnLayer, castes?: string[], dryRun = false): BattleResult {
  const fail = (error: string): BattleResult => ({
    ok: false, error, attackerLosses: [], defenderLosses: [], attackerDamage: 0, defenderDamage: 0,
    attackerHp: 0, defenderHp: 0, advanced: false, queenKilled: false, odds: 'bad',
  });
  const c = world.colonies[colonyId];
  if (!c) return fail('unknown colony');
  if (!attackTargets(world, c, from, castes).some((h) => hkey(h) === hkey(to))) return fail('no target in reach');
  const foe = enemyAt(world, c, to)!;
  const atkUnits = moversAt(c, from, castes).filter((m) => memberDef(m).attack > 0 && mpLeft(m, c) > 0);
  const defUnits = foe.members;
  const underground = to.layer === Layer.UNDERGROUND;

  const A: Fighter[] = atkUnits.map((m) => ({ m, role: militaryRoleOf(m.caste), hp: m.hp, soak: 1 + effArmor(world, c, m, from, false) / ARMOR_SCALE, atk: effAttack(world, c, m, from, to, defUnits) }));
  const D: Fighter[] = defUnits.map((m) => ({ m, role: militaryRoleOf(m.caste), hp: m.hp, soak: 1 + effArmor(world, foe.colony, m, to, true) / ARMOR_SCALE, atk: effAttack(world, foe.colony, m, to, from) }));
  A.sort((x, y) => frontRank(x.m) - frontRank(y.m) || y.hp - x.hp);
  D.sort((x, y) => frontRank(x.m) - frontRank(y.m) || y.hp - x.hp);

  const strikers = underground ? [...A].sort((x, y) => y.atk - x.atk).slice(0, TUNNEL_WIDTH) : A;
  const counter = underground ? [...D].sort((x, y) => y.atk - x.atk).slice(0, TUNNEL_WIDTH) : D;

  const attackerHp = A.reduce((s, f) => s + f.hp, 0);
  const defenderHp = D.reduce((s, f) => s + f.hp, 0);
  const defenderDamage = strike(strikers, D);
  const attackerDamage = strike(counter, A, underground ? 1.1 : 1);
  // Preserve full precision in strike pools and the battle evaluation. Use the
  // same saved HP precision for preview casualties and committed casualties.
  for (const f of [...A, ...D]) f.hp = Math.round(f.hp * 100) / 100;
  const defenderLosses = D.filter((f) => f.hp === 0).map((f) => ({ caste: f.m.caste, id: f.m.id }));
  const attackerLosses = A.filter((f) => f.hp === 0).map((f) => ({ caste: f.m.caste, id: f.m.id }));
  const wiped = defenderLosses.length === D.length;
  const attWiped = attackerLosses.length === A.length;
  const queenKilled = defenderLosses.some((l) => caste(l.caste).role === 'royal');
  const res: BattleResult = {
    ok: true, attacker: c.id, defender: foe.colony.id,
    attackerLosses, defenderLosses, attackerDamage, defenderDamage, attackerHp, defenderHp,
    advanced: wiped && !attWiped, queenKilled,
    odds: classify(attackerDamage, defenderDamage, defenderLosses.length, attackerLosses.length, wiped, attWiped),
  };
  if (dryRun) return res;

  // apply
  for (const f of [...A, ...D]) {
    f.m.hp = f.hp;
    if (f.m.hp <= 0) markDead(f.m);
  }
  // Only resolved casualties surrender their load. Overflow is lost with the carrier.
  for (const [fighters, captor] of [[A, foe.colony], [D, c]] as const) {
    for (const { m } of fighters) {
      if (m.state !== MemberState.DEAD || !m.data.cargo) continue;
      captor.ledger.accept(m.data.cargo.resource, m.data.cargo.amount, 'stolen cargo');
      delete m.data.cargo;
      delete m.data.shipment;
    }
  }
  for (const m of atkUnits) {
    if (hasTag(memberDef(m), 'shock')) {
      m.data.streak = shockStreak(world, m);
      m.data.struck_turn = world.turn;
    }
    m.data.mp_used = maxMP(m, c);
    delete m.data.rally;
    if (m.data.job === 'forage' || m.data.job === undefined) m.data.job = 'hold';
  }
  if (res.advanced) {
    c.visit(to, to.layer);
    for (const m of atkUnits) {
      if (m.hp <= 0) continue;
      m.q = to.q;
      m.r = to.r;
      m.layer = to.layer;
    }
  }
  // Army Ants live off their raids: every kill feeds the colony
  if (factionHasRule(c.faction, 'plunder') && defenderLosses.length) c.ledger.add('protein', defenderLosses.length * PLUNDER_PROTEIN, 'plunder');
  if (factionHasRule(foe.colony.faction, 'plunder') && attackerLosses.length) foe.colony.ledger.add('protein', attackerLosses.length * PLUNDER_PROTEIN, 'plunder');
  if (queenKilled) foe.colony.flags.killed_by = Number(c.id.replace(/\D/g, '')) || 0;
  c.stats.kills += defenderLosses.length;
  c.stats.losses += attackerLosses.length;
  c.stats.battles += 1;
  foe.colony.stats.kills += attackerLosses.length;
  foe.colony.stats.losses += defenderLosses.length;
  foe.colony.stats.battles += 1;
  world.logEvent({
    kind: 'battle', colonies: [c.id, foe.colony.id],
    text: `${c.faction.name} attacked ${foe.colony.faction.name}: lost ${attackerLosses.length}, killed ${defenderLosses.length}${res.advanced ? ' and took the hex' : ''}${queenKilled ? '. The queen is dead!' : ''}`,
  });
  return res;
}

/** Rough military strength of a set of members (AI + reports). */
export function strength(members: ColonyMember[]): number {
  return members.reduce((s, m) => {
    const d = memberDef(m);
    if (memberRole(m) === 'royal') return s;
    return s + d.attack * (m.hp * (1 + d.defense / 5)) / 10;
  }, 0);
}

export function hasCrossWater(c: Colony) {
  return hasEffect(c, 'cross_water');
}

registerOrder('attack', (w, c, p) => resolveAttack(w, c.id, p.from as HexOnLayer, p.to as HexOnLayer, p.castes as string[] | undefined));
