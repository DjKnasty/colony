/**
 * Pure math for pointy-top axial hex coordinates (q, r); port of map/hex_grid.gd.
 * Reference: redblobgames.com/grids/hexagons.
 */
export type Hex = { q: number; r: number };
export enum Layer { SURFACE = 0, UNDERGROUND = 1 }
export const LAYERS: Layer[] = [Layer.SURFACE, Layer.UNDERGROUND];

export const SQRT3 = 1.7320508075688772;

/** Neighbor offsets, starting east, counter-clockwise (same order as the Godot build). */
export const DIRECTIONS: ReadonlyArray<Hex> = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

export const hex = (q: number, r: number): Hex => ({ q, r });
export const add = (a: Hex, b: Hex): Hex => ({ q: a.q + b.q, r: a.r + b.r });
export const sub = (a: Hex, b: Hex): Hex => ({ q: a.q - b.q, r: a.r - b.r });
export const scale = (a: Hex, k: number): Hex => ({ q: a.q * k, r: a.r * k });
export const eq = (a: Hex, b: Hex): boolean => a.q === b.q && a.r === b.r;
export const key = (h: Hex): string => `${h.q},${h.r}`;
export const fromKey = (k: string): Hex => {
  const [q, r] = k.split(',').map(Number);
  return { q, r };
};
export const dirIndex = (d: Hex): number => DIRECTIONS.findIndex((x) => eq(x, d));

export function distance(a: Hex, b: Hex): number {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function neighbors(h: Hex): Hex[] {
  return DIRECTIONS.map((d) => add(h, d));
}

/** All coords within `radius` of `center` (hexagon-shaped map), in the Godot order. */
export function spiral(center: Hex, radius: number): Hex[] {
  const out: Hex[] = [];
  for (let q = -radius; q <= radius; q++) {
    const lo = Math.max(-radius, -q - radius);
    const hi = Math.min(radius, -q + radius);
    for (let r = lo; r <= hi; r++) out.push(add(center, { q, r }));
  }
  return out;
}

export function axialRound(fq: number, fr: number): Hex {
  const x = fq, z = fr, y = -x - z;
  let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
  const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return { q: rx + 0, r: rz + 0 }; // +0 normalizes -0
}

/** Pixel layout for a given hex size (center-to-corner, world units). */
export class HexLayout {
  constructor(public size = 48) {}
  toPixel(h: Hex): { x: number; y: number } {
    return { x: this.size * (SQRT3 * h.q + (SQRT3 / 2) * h.r), y: this.size * 1.5 * h.r };
  }
  fromPixel(x: number, y: number): Hex {
    const q = ((SQRT3 / 3) * x - (1 / 3) * y) / this.size;
    const r = ((2 / 3) * y) / this.size;
    return axialRound(q, r);
  }
  corners(h: Hex, k = 1): { x: number; y: number }[] {
    const c = this.toPixel(h);
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = ((60 * i - 30) * Math.PI) / 180;
      pts.push({ x: c.x + Math.cos(a) * this.size * k, y: c.y + Math.sin(a) * this.size * k });
    }
    return pts;
  }
}
