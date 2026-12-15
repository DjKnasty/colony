/**
 * Pure camera framing for the hex map. No React, Skia, or simulation rules.
 * screen = world * zoom + (tx, ty). The focused hex sits at (width/2, height*0.45).
 */
import { Hex, HexLayout } from '../sim/hex';

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.6;

export interface CameraFrame {
  zoom: number;
  tx: number;
  ty: number;
}

/** Zoom to a few hexes across and place `focus` slightly above the vertical middle. */
export function frameCamera(viewport: { w: number; h: number }, layoutSize: number, focus: Hex): CameraFrame {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, viewport.w / (layoutSize * 1.732 * 4.6)));
  const p = new HexLayout(layoutSize).toPixel(focus);
  return {
    zoom,
    tx: viewport.w / 2 - p.x * zoom,
    ty: viewport.h * 0.45 - p.y * zoom,
  };
}
