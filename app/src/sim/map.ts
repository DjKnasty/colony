/**
 * HexTile + HexMap: both map layers (surface + underground) keyed by "q,r".
 * Port of map/hex_tile.gd + map/hex_map.gd. Worldgen is deterministic per seed.
 */
import { Hex, HexLayout, Layer, add, key, spiral } from './hex';
import { Noise2D } from './noise';

export type TileFeature = '' | 'tunnel' | 'chamber';

export interface NestProject {
  /** A cocoon takes the selected larva out of available stock until it hatches or is refunded. */
  cocoon?: { caste: string; larva: import('./ledger').Larva };
  chamber: string;
  site: Hex;
  progress: number;
  paid?: Record<string, number>;
  worked?: true;
  expiresAt?: number;
}

function copyProject(p: NestProject): NestProject {
  return { ...p, ...(p.cocoon && { cocoon: { ...p.cocoon, larva: { ...p.cocoon.larva } } }), site: { ...p.site }, ...(p.paid && { paid: { ...p.paid } }) };
}

export interface HexTile {
  q: number;
  r: number;
  layer: Layer;
  /** id into data/biomes.json */
  biome: string;
  /** tunnel entrance linking both layers (GDD 3.2) */
  entrance: boolean;
  /** 0..1 terrain elevation from worldgen noise (drives shading) */
  h: number;
  /** underground excavation */
  f: TileFeature;
  /** territory owner colony id ("" = none) */
  owner: string;
  /** scent strength per colony id (see systems/scent) */
  scent: Record<string, number>;
  /** chamber type built on this tile (e.g. "granary"); extension point for nest building */
  chamber?: string;
  rally?: Hex; // surface destination for future hatches in this War Chamber
  convertFood?: true;
  projects?: NestProject[];
  laborOverflow?: number;
  broodFeed?: { turn: number; colony: string };
}

export const NOISE_FREQ = 0.11;
const snap3 = (v: number) => Math.round(v * 1000) / 1000;

export function surfaceBiome(h: number, m: number, d: number): string {
  if (h < -0.38 && m > -0.1) return 'puddle';
  if (h > 0.42) return 'rock_flat';
  if (m < -0.28) return 'leaf_litter';
  if (m < -0.12 && d > 0.15) return 'bare_soil';
  if (m > 0.22 && d > 0.05) return 'flower_meadow';
  return 'grass';
}

export function undergroundBiome(s: number, d: number, surface: string): string {
  if (s > 0.45) return 'bedrock';
  if (s > 0.2) return 'clay';
  if (s < -0.42) return 'sand';
  if ((surface === 'grass' || surface === 'flower_meadow') && d > 0.2) return 'root_tangle';
  return 'soil';
}

export class HexMap {
  radius = 0;
  seed = 0;
  layers: [Record<string, HexTile>, Record<string, HexTile>] = [{}, {}];
  /** bumps whenever tiles are dug/built (renderers re-bake terrain); not saved */
  rev = 0;

  generate(radius: number, seed: number): void {
    this.radius = radius;
    this.seed = seed;
    const height = new Noise2D(seed, NOISE_FREQ);
    const moist = new Noise2D(seed + 101, NOISE_FREQ * 1.3);
    const detail = new Noise2D(seed + 202, NOISE_FREQ * 2.6);
    const strata = new Noise2D(seed + 303, NOISE_FREQ * 1.1);
    const unit = new HexLayout(1);
    this.layers = [{}, {}];
    for (const c of spiral({ q: 0, r: 0 }, radius)) {
      const p = unit.toPixel(c);
      const h = height.get(p.x, p.y);
      const m = moist.get(p.x, p.y);
      const dn = detail.get(p.x, p.y);
      const st = strata.get(p.x, p.y);
      const surf = surfaceBiome(h, m, dn);
      this.layers[Layer.SURFACE][key(c)] = makeTile(c, Layer.SURFACE, surf, clamp01(h * 0.5 + 0.5));
      this.layers[Layer.UNDERGROUND][key(c)] = makeTile(c, Layer.UNDERGROUND, undergroundBiome(st, dn, surf), clamp01(st * 0.5 + 0.5));
    }
  }

  get(c: Hex, layer: Layer): HexTile | undefined {
    return this.layers[layer][key(c)];
  }

  has(c: Hex, layer: Layer): boolean {
    return key(c) in this.layers[layer];
  }

  tiles(layer: Layer): HexTile[] {
    return Object.values(this.layers[layer]);
  }

  /** Mark a tunnel entrance on both layers (nests dug below, forage above). */
  setEntrance(c: Hex, colonyId: string): void {
    for (const layer of [Layer.SURFACE, Layer.UNDERGROUND]) {
      const t = this.get(c, layer);
      if (!t) continue;
      t.entrance = true;
      t.owner = colonyId;
      t.biome = layer === Layer.SURFACE ? 'bare_soil' : 'soil';
    }
    const below = this.get(c, Layer.UNDERGROUND);
    if (below) below.f = 'tunnel';
    this.rev += 1;
  }

  /**
   * Starter nest under `entrance`: the Royal Chamber one step deeper (direction
   * `deeper`) and a two-tile tunnel branch (direction `side`) with room to build.
   * Returns the Royal Chamber hex.
   */
  digNest(entrance: Hex, deeper: Hex, side: Hex, colonyId: string): Hex {
    const royal = add(entrance, deeper);
    this.excavate(royal, colonyId, 'chamber', 'royal_chamber');
    let cur = entrance;
    for (let i = 0; i < 2; i++) {
      cur = add(cur, side);
      this.excavate(cur, colonyId, 'tunnel');
    }
    return royal;
  }

  /** Dig one underground tile (tunnel or chamber). */
  excavate(c: Hex, colonyId: string, f: TileFeature, chamberId?: string): boolean {
    const t = this.get(c, Layer.UNDERGROUND);
    if (!t) return false;
    if (t.biome === 'bedrock' || t.biome === 'groundwater') t.biome = 'soil';
    t.f = f;
    t.owner = colonyId;
    if (chamberId) t.chamber = chamberId;
    else delete t.chamber;
    this.rev += 1;
    return true;
  }

  toJSON() {
    return {
      radius: this.radius,
      seed: this.seed,
      surface: this.tiles(Layer.SURFACE).map(tileJSON),
      underground: this.tiles(Layer.UNDERGROUND).map(tileJSON),
    };
  }

  static fromJSON(d: { radius: number; seed: number; surface: HexTile[]; underground: HexTile[] }): HexMap {
    const m = new HexMap();
    m.radius = d.radius;
    m.seed = d.seed;
    for (const t of d.surface ?? []) {
      m.layers[Layer.SURFACE][key(t)] = {
        ...t, scent: { ...t.scent },
        ...(t.broodFeed && { broodFeed: { ...t.broodFeed } }),
        ...(t.projects && { projects: t.projects.map(copyProject) }),
      };
    }
    for (const t of d.underground ?? []) {
      const tile = { ...t, ...(t.rally && { rally: { ...t.rally } }), scent: { ...t.scent } };
      if (tile.chamber === 'guard_post') {
        delete tile.chamber;
        tile.f = 'tunnel';
      }
      m.layers[Layer.UNDERGROUND][key(t)] = tile;
    }
    return m;
  }
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

export function makeTile(c: Hex, layer: Layer, biome: string, h: number): HexTile {
  return { q: c.q, r: c.r, layer, biome, entrance: false, h: snap3(h), f: '', owner: '', scent: {} };
}

function tileJSON(t: HexTile): HexTile {
  const o: HexTile = { q: t.q, r: t.r, layer: t.layer, biome: t.biome, entrance: t.entrance, h: snap3(t.h), f: t.f, owner: t.owner, scent: { ...t.scent } };
  if (t.rally) o.rally = { ...t.rally };
  if (t.chamber) o.chamber = t.chamber;
  if (t.broodFeed) o.broodFeed = { ...t.broodFeed };
  if (t.laborOverflow) o.laborOverflow = t.laborOverflow;
  if (t.projects?.length) o.projects = t.projects.map(copyProject);
  if (t.convertFood) o.convertFood = true;
  return o;
}
