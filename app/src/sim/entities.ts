/**
 * Core entities: ResourceNode, ColonyMember, Colony. Ports of entities/*.gd.
 * Plain data + small helpers; role behavior lives in behaviors.ts and the
 * per-phase rules in systems/. Everything round-trips through toJSON/fromJSON.
 */
import { CasteDef, FactionDef, caste, castes, faction } from './defs';
import { Hex, Layer, key } from './hex';
import { Amounts, ResourceLedger } from './ledger';

// --- Resource nodes ----------------------------------------------------------
export type FoodSource = 'prey' | 'aphids' | 'nectar';

export interface ResourceNode {
  kind?: FoodSource;
  id: string;
  /** sugar | protein | material */
  type: string;
  amount: number;
  max: number;
  /** aphids regenerate, carcasses don't */
  regen: number;
  q: number;
  r: number;
  layer: Layer;
}

export function makeNode(id: string, type: string, amount: number, regen: number, c: Hex, layer = Layer.SURFACE): ResourceNode {
  return { id, type, amount, max: amount, regen, q: c.q, r: c.r, layer };
}
export function harvestNode(n: ResourceNode, want: number): number {
  const got = Math.min(want, n.amount);
  n.amount -= got;
  return got;
}
export function regenNode(n: ResourceNode): void {
  n.amount = Math.min(n.max, n.amount + n.regen);
}

// --- Members ----------------------------------------------------------------
export enum MemberState { IDLE, FORAGING, GUARDING, MOVING, NURSING, FIGHTING, DEAD }

/** One individual of a caste. Species-agnostic on purpose (GDD: no class named Ant). */
export interface Shipment {
  recipient: string;
  path: Hex[];
}

export type BroodCargo = { victim: string; broodId: number } & (
  { kind: 'larva' } | { kind: 'cocoon'; caste: string }
);

export interface ColonyMember {
  id: string;
  caste: string;
  hp: number;
  age: number;
  state: MemberState;
  q: number;
  r: number;
  layer: Layer;
  /** worker forage target node id */
  target: string;
  /** free-form per-member data for future systems (formation, xp, path, movement points...) */
  data: Record<string, unknown> & { cargo?: { resource: string; amount: number }; shipment?: Shipment; broodCargo?: BroodCargo; lastBroodRaid?: number; rally?: { exit: Hex; to: Hex } };
}

export function makeMember(id: string, casteId: string): ColonyMember {
  const def = caste(casteId);
  return { id, caste: casteId, hp: def.hp, age: 0, state: MemberState.IDLE, q: 0, r: 0, layer: Layer.UNDERGROUND, target: '', data: {} };
}
export const memberDef = (m: ColonyMember): CasteDef => caste(m.caste);
export const memberRole = (m: ColonyMember) => memberDef(m).role;
export const isAlive = (m: ColonyMember) => m.state !== MemberState.DEAD && m.hp > 0;
export const memberHex = (m: ColonyMember): Hex => ({ q: m.q, r: m.r });
export function placeMember(m: ColonyMember, c: Hex, layer: Layer): void {
  m.q = c.q;
  m.r = c.r;
  m.layer = layer;
}
/** TODO(combat, GDD 6.2): armor vs bite, spray vs armor, sting pierces. */
export function takeDamage(m: ColonyMember, amount: number, _damageType = 'bite'): void {
  m.hp -= Math.max(0, amount - memberDef(m).defense * 0.5);
  if (m.hp <= 0) markDead(m);
}

export function markDead(m: ColonyMember): void {
  m.state = MemberState.DEAD;
  delete m.data.broodCargo;
}

// --- Colony -------------------------------------------------------------------
export interface BroodItem {
  caste: string;
  turns_left: number;
}

export interface ColonyStats {
  kills: number;
  losses: number;
  battles: number;
  food_gathered: number;
  chambers_built: number;
  techs: number;
}

/** One player's (or AI's) superorganism: ledger, members, brood queue, nest. */
export class Colony {
  id = '';
  /** Supabase auth uid, "local", or "ai:<n>" */
  owner = '';
  factionId = '';
  ledger = new ResourceLedger();
  members: ColonyMember[] = [];
  visitedSurface = new Set<string>();
  brood: BroodItem[] = [];

  visit(at: Hex, layer: Layer): void {
    if (layer === Layer.SURFACE) this.visitedSurface.add(key(at));
  }
  larvaeCap = 8;
  starvingTurns = 0;
  seq = 0;
  /** surface mound / tunnel entrance (links both layers) */
  entrance: Hex = { q: 0, r: 0 };
  /** underground hex of the Royal Chamber (queen's home, hatchery) */
  royal: Hex = { q: 0, r: 0 };
  /** Built chamber ids (GDD 3.4), one entry per chamber; positions live on map tiles. */
  chambers: string[] = ['royal_chamber'];
  /** Extension points, persisted so saves stay forward-compatible. */
  government = '';
  research: { current: string; progress: number; known: string[] } = { current: '', progress: 0, known: [] };
  diplomacy: Record<string, unknown> = {};
  /** set when the queen dies / the Royal Chamber falls */
  eliminated = false;
  stats: ColonyStats = { kills: 0, losses: 0, battles: 0, food_gathered: 0, chambers_built: 0, techs: 0 };
  /** small persisted counters: blight turns, AI memory, event cooldowns */
  flags: Record<string, number> = {};

  get faction(): FactionDef {
    return faction(this.factionId);
  }

  get isAI(): boolean {
    return this.owner.startsWith('ai:');
  }

  nextMemberId(): string {
    this.seq += 1;
    return `${this.id}-m${this.seq}`;
  }

  /** New members hatch in the Royal Chamber. */
  addMember(casteId: string): ColonyMember {
    const m = makeMember(this.nextMemberId(), casteId);
    placeMember(m, this.royal, Layer.UNDERGROUND);
    this.members.push(m);
    return m;
  }

  living(): ColonyMember[] {
    return this.members.filter(isAlive);
  }

  /** Drop dead members (keeps saves small). */
  prune(): void {
    this.members = this.members.filter(isAlive);
  }

  countByCaste(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const m of this.living()) out[m.caste] = (out[m.caste] ?? 0) + 1;
    return out;
  }

  queen(): ColonyMember | undefined {
    return this.living().find((m) => memberRole(m) === 'royal');
  }

  knows(tech: string): boolean {
    return this.research.known.includes(tech);
  }

  chamberCount(id: string): number {
    return this.chambers.filter((c) => c === id).length;
  }

  upkeepPerTurn(): Amounts {
    const total: Amounts = {};
    for (const m of this.living()) {
      const u = memberDef(m).upkeep;
      for (const res in u) total[res] = (total[res] ?? 0) + Number(u[res]);
    }
    return total;
  }

  /** Raise one larva into `casteId` (cost paid now). Prefer nest.raiseBrood, which applies bonuses + checks. */
  queueBrood(casteId: string, speedBonus = 0, larvaId?: number): boolean {
    const def = castes[casteId];
    if (!def || def.labor || !this.faction.castes.includes(casteId)) return false;
    if (!this.ledger.spend(def.cost as Amounts, `brood:${casteId}`, larvaId)) return false;
    this.brood.push({ caste: casteId, turns_left: Math.max(def.mature_turns - speedBonus, 1) });
    return true;
  }

  /** Advance brood one turn; returns caste ids that hatched. */
  matureBrood(): string[] {
    const hatched: string[] = [];
    const still: BroodItem[] = [];
    for (const b of this.brood) {
      b.turns_left -= 1;
      if (b.turns_left <= 0) {
        this.addMember(b.caste);
        hatched.push(b.caste);
      } else still.push(b);
    }
    this.brood = still;
    return hatched;
  }

  toJSON() {
    return {
      id: this.id, owner_id: this.owner, faction_id: this.factionId,
      ledger: this.ledger.toJSON(), visited_surface: [...this.visitedSurface].sort(),
      members: this.members.filter(isAlive).map((m) => ({ ...m, data: structuredCloneJSON(m.data) })),
      brood_queue: this.brood.map((b) => ({ ...b })),
      larvae_cap: this.larvaeCap, starving_turns: this.starvingTurns, seq: this.seq,
      entrance: { q: this.entrance.q, r: this.entrance.r }, royal: { q: this.royal.q, r: this.royal.r },
      chambers: [...this.chambers],
      government_id: this.government, research: structuredCloneJSON(this.research),
      diplomacy: structuredCloneJSON(this.diplomacy),
      eliminated: this.eliminated, stats: { ...this.stats }, flags: { ...this.flags },
    };
  }

  static fromJSON(d: ReturnType<Colony['toJSON']>, layingSite = d.royal ?? d.entrance): Colony {
    const c = new Colony();
    c.id = d.id;
    c.owner = d.owner_id;
    c.factionId = d.faction_id;
    c.visitedSurface = new Set(d.visited_surface ?? []);
    c.ledger = ResourceLedger.fromJSON(d.ledger, layingSite);
    c.members = (d.members ?? []).map((m) => ({ ...m, data: structuredCloneJSON(m.data ?? {}) }));
    c.brood = (d.brood_queue ?? []).map((b) => ({ ...b }));
    c.larvaeCap = d.larvae_cap ?? 8;
    c.starvingTurns = d.starving_turns ?? 0;
    c.seq = d.seq ?? 0;
    c.entrance = { q: d.entrance.q, r: d.entrance.r };
    c.royal = d.royal ? { q: d.royal.q, r: d.royal.r } : { ...c.entrance };
    c.chambers = (d.chambers ?? ['royal_chamber']).filter((id) => id !== 'guard_post');
    c.government = d.government_id ?? '';
    c.research = structuredCloneJSON(d.research ?? c.research);
    c.diplomacy = structuredCloneJSON(d.diplomacy ?? {});
    c.eliminated = !!d.eliminated;
    c.stats = { ...c.stats, ...(d.stats ?? {}) };
    c.flags = { ...(d.flags ?? {}) };
    return c;
  }
}

export function structuredCloneJSON<T>(v: T): T {
  return v === undefined ? v : JSON.parse(JSON.stringify(v));
}
