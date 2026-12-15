/**
 * Pure camera math for the hex map. No React. screen = world * zoom + (tx, ty).
 */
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
