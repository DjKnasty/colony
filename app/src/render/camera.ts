/**
 * Pure camera math for the hex map. No React. screen = world * zoom + (tx, ty).
 * Motion helpers are display-only and are not a simulation input.
 */
import { Hex, Layer, key } from '../sim/hex';
import type { World } from '../sim/world';
export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.6;

export interface ZoomAtPoint {
  tx: number;
  ty: number;
  zoom: number;
  cursorX: number;
  cursorY: number;
  factor: number;
  min: number;
  max: number;
}

/** Multiply zoom by factor, clamp it, and keep the world point under the cursor fixed. */
export function zoomAtPoint(s: ZoomAtPoint): { tx: number; ty: number; zoom: number } {
  const next = Math.min(s.max, Math.max(s.min, s.zoom * s.factor));
  const wx = (s.cursorX - s.tx) / s.zoom;
  const wy = (s.cursorY - s.ty) / s.zoom;
  return { zoom: next, tx: s.cursorX - wx * next, ty: s.cursorY - wy * next };
}

/** Deterministic shake that settles at the origin. Each axis stays within ±6px. */
export function shakeOffsets(steps: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < steps; i++) {
    if (i === steps - 1) {
      out.push({ x: 0, y: 0 });
      continue;
    }
    const amp = 6 * (1 - i / Math.max(1, steps - 1));
    const sign = i % 2 === 0 ? 1 : -1;
    out.push({
      x: Math.round(sign * amp * 10) / 10,
      y: Math.round(sign * -amp * 0.5 * 10) / 10,
    });
  }
  return out;
}

/** Underground chamber and royal hexes to light for one colony. Surface returns none. */
export function lightHexes(world: World, layer: Layer, colonyId: string): Hex[] {
  if (layer !== Layer.UNDERGROUND) return [];
  const colony = world.colonies[colonyId];
  const seen = new Set<string>();
  const out: Hex[] = [];
  const add = (h: Hex) => {
    const k = key(h);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ q: h.q, r: h.r });
  };
  if (colony) add(colony.royal);
  for (const t of world.map.tiles(layer)) {
    if (t.owner === colonyId && t.chamber) add(t);
  }
  return out;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}