/**
 * Data registry: castes, factions, chambers and biomes loaded from src/data/*.json
 * (port of data/defs/*.gd). Species-agnostic by design: `role` picks behavior,
 * everything else is data. Add a faction or caste by editing JSON, not code.
 */
import castesJson from '../data/castes.json';
import factionsJson from '../data/factions.json';
import chambersJson from '../data/chambers.json';
import biomesJson from '../data/biomes.json';
import techsJson from '../data/techs.json';

export type ResourceMap = Partial<Record<string, number>>;
export type Role = 'royal' | 'worker' | 'soldier' | 'scout' | 'specialist' | 'flyer';

/** Military lines are separate from the caste role used for runtime behavior. */
export type MilitaryRole = 'swarm' | 'heavy' | 'striker' | 'ranged';
/** A playable tier refers to its existing caste. Named tiers are design data only. */
export type LineTier = { caste: string } | { name: string };
export interface MilitaryLine {
  role: MilitaryRole;
  style?: string;
  /** Ordered from T1 upwards. Unspecified future tiers are omitted. */
  tiers: LineTier[];
}

export interface CasteDef {
  id: string;
  name: string;
  role: Role;
  faction: string | null;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  damage_type: 'bite' | 'sting' | 'spray' | string;
  upkeep: ResourceMap;
  cost: ResourceMap;
  training_chamber?: string;
  mature_turns: number;
  labor?: number;
  tags?: string[];
  /** role-specific extras: eggs_per_turn, egg_cost, carry, cargo_resource, vision ... */
  [extra: string]: unknown;
}

export interface FactionDef {
  id: string;
  name: string;
  leader: string;
  color: string;
  secondary_color: string;
  difficulty: string;
  castes: string[];
  unique_unit: string;
  signature_line: MilitaryLine;
  unique_chamber: string;
  default_government: string;
  start_resources: ResourceMap;
  start_members: Record<string, number>;
  start_chambers?: string[];
  /** extra eggs per turn (Fire Ants: fast growth) */
  eggs_bonus?: number;
  rule_bends: Record<string, boolean>;
  /** techs known from turn 1 */
  start_techs?: string[];
  /** one-line pitch for the New Game screen */
  tagline?: string;
  /** AI playbook as data, so new species need no AI code */
  ai?: FactionAI;
}

export interface FactionPlan {
  rationale: string;
  opening_unit: string;
  muster: number;
  signal: 'mass' | 'garden' | 'infiltration' | 'march' | 'trainer';
  protect: 'gate' | 'food_routes' | 'fungus_garden' | 'war_chamber';
  battle: 'advance' | 'preserve' | 'cargo' | 'plunder' | 'capital';
  food_turns: number;
}

export interface FactionAI {
  plan: FactionPlan;
  tech_priority: string[];
  chamber_priority: string[];
  /** unit type that gathers */
  gatherer: string;
  /** army unit types, cycled in order */
  army: string[];
  /** used when an army type can't be raised (cost, prerequisites) */
  army_fallback?: string;
  /** spy / infiltrator unit type and how many to keep */
  infiltrator?: string;
  infiltrators?: number;
  /** forage parties sent for building material */
  material_parties?: number;
}

export interface ChamberDef {
  id: string;
  name: string;
  faction?: string;
  cost: ResourceMap;
  /** how many one colony may build */
  max: number;
  per_nest?: boolean;
  buildable?: boolean;
  labor?: number;
  effects: Record<string, number | boolean>;
  blurb: string;
}

export interface TechDef {
  id: string;
  name: string;
  era: number;
  cost: number;
  requires: string[];
  faction?: string;
  effects: Record<string, number | boolean>;
  blurb: string;
}

export interface BiomeDef {
  layer: 'surface' | 'underground';
  move_cost: number;
  color: string;
  texture: string;
  tint: [number, number, number];
  tex_world?: number;
}

export const castes: Record<string, CasteDef> = {};
for (const c of (castesJson as { castes: CasteDef[] }).castes) castes[c.id] = c;

export const factions: Record<string, FactionDef> = {};
for (const f of (factionsJson as unknown as { factions: FactionDef[] }).factions) factions[f.id] = f;

export const chambers: Record<string, ChamberDef> = {};
for (const c of (chambersJson as unknown as { chambers: ChamberDef[] }).chambers) chambers[c.id] = c;

export const techs: Record<string, TechDef> = {};
export const TECH_ORDER: string[] = [];
for (const t of (techsJson as unknown as { techs: TechDef[] }).techs) {
  techs[t.id] = t;
  TECH_ORDER.push(t.id);
}

export const biomes: Record<string, BiomeDef> = (biomesJson as unknown as { biomes: Record<string, BiomeDef> }).biomes;

const standardLines = castesJson.standard_lines as Record<MilitaryRole, MilitaryLine>;

export function militaryLine(species: FactionDef, role: MilitaryRole): MilitaryLine {
  return species.signature_line.role === role ? species.signature_line : standardLines[role];
}

// Only a tier linked to a runtime caste confirms a military role. Raider is
// the Army Ant signature's style; its line already declares the Striker role.
const casteMilitaryRoles = new Map<string, MilitaryRole>();
for (const line of [...Object.values(standardLines), ...Object.values(factions).map(f => f.signature_line)]) {
  for (const tier of line.tiers) {
    if ('caste' in tier) casteMilitaryRoles.set(tier.caste, line.role);
  }
}

export function militaryRoleOf(casteId: string): MilitaryRole | undefined {
  return casteMilitaryRoles.get(casteId);
}

export function caste(id: string): CasteDef {
  const c = castes[id];
  if (!c) throw new Error(`Unknown caste ${id}`);
  return c;
}

export function faction(id: string): FactionDef {
  const f = factions[id];
  if (!f) throw new Error(`Unknown faction ${id}`);
  return f;
}

export function chamber(id: string): ChamberDef {
  const c = chambers[id];
  if (!c) throw new Error(`Unknown chamber ${id}`);
  return c;
}

export function casteExtra<T>(c: CasteDef, k: string, fallback: T): T {
  return (c[k] as T) ?? fallback;
}

export function hasTag(c: CasteDef, tag: string): boolean {
  return (c.tags ?? []).includes(tag);
}

export function factionHasRule(f: FactionDef, flag: string): boolean {
  return !!f.rule_bends?.[flag];
}
