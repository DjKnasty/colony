/**
 * Terrain baker: renders ONE map layer (surface or underground) as textured,
 * lit hex terrain into an offscreen image ONCE (port of scenes/map/terrain_layer.gd).
 * The map view then just draws that image under a pan/zoom transform, so
 * gestures never re-render terrain (phone-friendly).
 *
 * Look (Civ-style, insect scale):
 *  - world-space texture shaders so textures flow across tiles (no per-hex stamp)
 *  - soft biome transitions: each biome is drawn again, blurred, over its neighbors
 *  - elevation + hillshade overlay per tile, blurred so there are no seams
 *  - water with a dark wet shore; underground: lit tunnels and glowing chambers
 *  - faint grid, map edge fading into darkness
 */
import {
  BlendMode, FilterMode, MipmapMode, PaintStyle, StrokeCap, SkCanvas, SkImage, SkPaint, SkPath, Skia, TileMode,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';
import { DIRECTIONS, HexLayout, HexTile, Layer, World, add, biomes, key } from '../sim';
import { TERRAIN_TEX_PX } from './art';
import type { Art } from './useArt';

export const HEX_SIZE = 48;
const PERF = typeof window !== 'undefined' && !!(window as unknown as { __debugTaps?: boolean }).__debugTaps;
const DEFAULT_TEX_WORLD = 300;
/** Bake resolution (pixels per world unit); capped so the image stays phone-sized. */
const BAKE_SCALE = 2;
const MAX_BAKE_PX = 3072;

export interface Rect { x: number; y: number; w: number; h: number }
export interface BakedLayer { image: SkImage; rect: Rect }

export function mapBounds(world: World, layout: HexLayout, margin = 1.6): Rect {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const t of world.map.tiles(Layer.SURFACE)) {
    const p = layout.toPixel(t);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const m = layout.size * margin;
  return { x: minX - m, y: minY - m, w: maxX - minX + 2 * m, h: maxY - minY + 2 * m };
}

/** Pixels per world unit for the full-quality bake of this map. */
export function bakeScale(world: World, layout: HexLayout): number {
  const rect = mapBounds(world, layout, 2.2);
  return Math.min(BAKE_SCALE, MAX_BAKE_PX / Math.max(rect.w, rect.h));
}

/** Quick low-res pass of the whole layer, shown at once while tiles fill in. */
export const PREVIEW_SCALE = 0.45;
/** World units per high-res tile side, and overdraw so blurs don't seam at tile edges. */
export const TILE_WORLD = 560;
const TILE_PAD = 80;

/**
 * Bake `region` (world coords) of a layer at `scale` px/unit. The surface is
 * padded so blurred passes see their neighbors; the padding is cropped off.
 */
export function bakeRegion(world: World, layer: Layer, art: Art, layout: HexLayout, region: Rect, scale: number): SkImage | null {
  const full = mapBounds(world, layout, 2.2);
  const r = { x: region.x - TILE_PAD, y: region.y - TILE_PAD, w: region.w + 2 * TILE_PAD, h: region.h + 2 * TILE_PAD };
  const W = Math.ceil(r.w * scale), H = Math.ceil(r.h * scale);
  const surface = makeSurface(W, H);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.save();
  canvas.scale(scale, scale);
  canvas.translate(-r.x, -r.y);
  canvas.clipRect(Skia.XYWHRect(r.x, r.y, r.w, r.h), 1, false);
  BAKE = { rect: r, scale };
  try {
    drawTerrain(canvas, world, layer, art, layout, full);
  } finally {
    BAKE = null;
  }
  canvas.restore();
  surface.flush();
  const crop = Skia.XYWHRect(Math.round(TILE_PAD * scale), Math.round(TILE_PAD * scale), Math.round(region.w * scale), Math.round(region.h * scale));
  const snap = surface.makeImageSnapshot(crop);
  return (Platform.OS === 'web' ? snap : snap.makeNonTextureImage()) ?? snap;
}

/** The whole layer in one go (preview quality by default). */
export function bakeTerrain(world: World, layer: Layer, art: Art, layout: HexLayout, scale = PREVIEW_SCALE): BakedLayer | null {
  const rect = mapBounds(world, layout, 2.2);
  const image = bakeRegion(world, layer, art, layout, rect, scale);
  return image ? { image, rect } : null;
}

/** High-res tile grid over the map, nearest to `center` (world coords) first. */
export function tileRects(world: World, layout: HexLayout, center: { x: number; y: number }): Rect[] {
  const full = mapBounds(world, layout, 2.2);
  const out: Rect[] = [];
  for (let y = full.y; y < full.y + full.h; y += TILE_WORLD) {
    for (let x = full.x; x < full.x + full.w; x += TILE_WORLD) {
      out.push({ x, y, w: Math.min(TILE_WORLD, full.x + full.w - x), h: Math.min(TILE_WORLD, full.y + full.h - y) });
    }
  }
  const d = (r: Rect) => Math.hypot(r.x + r.w / 2 - center.x, r.y + r.h / 2 - center.y);
  return out.sort((a, b) => d(a) - d(b));
}

// ---------------------------------------------------------------------------
function texPaint(art: Art, texId: string, tint: [number, number, number], brightness: number, texWorld: number): SkPaint {
  const img = art.terrain[texId] ?? art.terrain.soil;
  const k = texWorld / TERRAIN_TEX_PX;
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setShader(img.makeShaderOptions(TileMode.Repeat, TileMode.Repeat, FilterMode.Linear, MipmapMode.None, Skia.Matrix().scale(k, k)));
  const [r, g, b] = tint.map((v) => v * brightness);
  p.setColorFilter(Skia.ColorFilter.MakeMatrix([r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0]));
  return p;
}

function hexPath(layout: HexLayout, tiles: { q: number; r: number }[], k = 1): SkPath {
  const path = Skia.PathBuilder.Make();
  for (const t of tiles) {
    const pts = layout.corners(t, k);
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 6; i++) path.lineTo(pts[i].x, pts[i].y);
    path.close();
  }
  return path.build();
}

/**
 * Draw `draw()` into an offscreen layer that is Gaussian-blurred (and faded) as
 * one unit when composited. One blur per group instead of per tile keeps the
 * bake fast on phones, and image-filter blur behaves the same on iOS, Android and web.
 */
function blurredLayer(canvas: SkCanvas, sigma: number, alpha: number, draw: (c: SkCanvas) => void): void {
  if (BAKE && lowResBlur(canvas, sigma, alpha, draw)) return;
  const p = Skia.Paint();
  p.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Decal, null));
  p.setAlphaf(alpha);
  canvas.saveLayer(p);
  draw(canvas);
  canvas.restore();
}

/**
 * Perf: a Gaussian blur over the whole bake is the expensive part (one per
 * biome + hillshade + water...). Blurred content has no fine detail, so draw it
 * into a small surface (2-4x smaller per side), blur THERE and upscale with
 * linear filtering when compositing: 4-16x fewer pixels to blur, same look.
 */
let BAKE: { rect: Rect; scale: number } | null = null;
export const bakeStats = { blurs: 0, lowResPx: 0 };

function makeSurface(w: number, h: number) {
  return Platform.OS === 'web' ? Skia.Surface.Make(w, h) : Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h);
}

function lowResBlur(canvas: SkCanvas, sigma: number, alpha: number, draw: (c: SkCanvas) => void): boolean {
  const { rect, scale } = BAKE!;
  // keep >= ~2.5 low-res pixels of blur so upscaling never shows steps
  const q = Math.min(1, Math.max(0.25, 2.5 / (sigma * scale)));
  if (q >= 0.99) return false;
  const k = scale * q;
  const w = Math.max(1, Math.ceil(rect.w * k));
  const h = Math.max(1, Math.ceil(rect.h * k));
  const surf = makeSurface(w, h);
  if (!surf) return false;
  const c = surf.getCanvas();
  c.save();
  c.scale(k, k);
  c.translate(-rect.x, -rect.y);
  const bp = Skia.Paint();
  bp.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Decal, null));
  c.saveLayer(bp);
  draw(c);
  c.restore();
  c.restore();
  surf.flush();
  const img = surf.makeImageSnapshot();
  const p = Skia.Paint();
  p.setAlphaf(alpha);
  canvas.drawImageRectOptions(img, Skia.XYWHRect(0, 0, w, h), Skia.XYWHRect(rect.x, rect.y, w / k, h / k), FilterMode.Linear, MipmapMode.None, p);
  bakeStats.blurs += 1;
  bakeStats.lowResPx += w * h;
  return true;
}

function fill(color: string): SkPaint {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
}

/** Deterministic 0..1 per-tile jitter for subtle color variation. */
function jitter(t: HexTile, salt: number): number {
  let h = (t.q * 374761393 + t.r * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawTerrain(canvas: SkCanvas, world: World, layer: Layer, art: Art, layout: HexLayout, rect: Rect): void {
  let tp = Date.now();
  const mark = (n: string) => {
    if (PERF) console.log('perf step', n, Date.now() - tp);
    tp = Date.now();
  };
  const s = layout.size;
  const underground = layer === Layer.UNDERGROUND;
  const brightness = underground ? 0.8 : 1.0;
  const tiles = world.map.tiles(layer);

  // 1) background beyond the map edge
  const bg = texPaint(art, underground ? 'bedrock' : 'soil', underground ? [0.22, 0.22, 0.24] : [0.3, 0.3, 0.26], 1, 260);
  canvas.drawRect(Skia.XYWHRect(rect.x, rect.y, rect.w, rect.h), bg);

  // 2) group tiles by biome (texture + tint)
  const groups = new Map<string, HexTile[]>();
  for (const t of tiles) {
    if (!groups.has(t.biome)) groups.set(t.biome, []);
    groups.get(t.biome)!.push(t);
  }
  const paintFor = (biome: string) => {
    const b = biomes[biome];
    return texPaint(art, b?.texture ?? 'soil', b?.tint ?? [1, 1, 1], brightness, b?.tex_world ?? DEFAULT_TEX_WORLD);
  };
  const land = [...groups.keys()].filter((b) => b !== 'puddle');

  // crisp base
  for (const b of land) canvas.drawPath(hexPath(layout, groups.get(b)!, 1.02), paintFor(b));
  mark('base');
  // feathered transitions: every biome bleeds softly into its neighbors
  // (texture stays sharp; only the alpha mask is blurred, so edges feather into neighbors)
  const white = fill('white');
  for (const b of land) {
    canvas.saveLayer();
    blurredLayer(canvas, s * 0.17, 1, (canvas) => canvas.drawPath(hexPath(layout, groups.get(b)!, 1.06), white));
    const tex = paintFor(b);
    tex.setBlendMode(BlendMode.SrcIn);
    // perf: only around this biome's hexes (the blurred mask never reaches further)
    canvas.drawPath(hexPath(layout, groups.get(b)!, 1.7), tex);
    canvas.restore();
  }

  mark('feather');
  // 3) water with a dark wet shore
  const water = groups.get('puddle');
  if (water) {
    blurredLayer(canvas, s * 0.14, 1, (canvas) => canvas.drawPath(hexPath(layout, water, 1.1), fill('rgba(34,24,14,0.7)')));
    blurredLayer(canvas, s * 0.07, 1, (canvas) => canvas.drawPath(hexPath(layout, water, 0.95), paintFor('puddle')));
    // depth: darker toward the middle, light sheen top-left
    blurredLayer(canvas, s * 0.25, 1, (canvas) => {
      canvas.drawPath(hexPath(layout, water, 0.55), fill('rgba(0,20,40,0.28)'));
      for (const t of water) {
        const c = layout.toPixel(t);
        canvas.drawOval(Skia.XYWHRect(c.x - s * 0.45, c.y - s * 0.42, s * 0.5, s * 0.22), fill('rgba(220,240,255,0.16)'));
      }
    });
  }

  mark('water');
  // 4) elevation + hillshade (light from the top-left), blurred per tile
  blurredLayer(canvas, s * 0.32, 1, (canvas) => {
    for (const t of tiles) {
      const up = world.map.get(add(t, DIRECTIONS[2]), layer);
      const slope = up ? t.h - up.h : 0;
      const v = (t.h - 0.5) * 0.5 + slope * 1.1 + (jitter(t, layer) - 0.5) * 0.22;
      if (Math.abs(v) < 0.01) continue;
      const a = Math.min(underground ? 0.38 : 0.3, Math.abs(v) * (v > 0 ? 0.7 : 1.1));
      canvas.drawPath(hexPath(layout, [t], 1.0), fill(v > 0 ? `rgba(255,246,220,${a})` : `rgba(0,0,0,${a})`));
    }
  });
  mark('hillshade');
  // warm/cool color variation so big same-biome areas don't read as flat tiles
  blurredLayer(canvas, s * 0.45, 1, (canvas) => {
    for (const t of tiles) {
      const j = jitter(t, 7 + layer);
      if (Math.abs(j - 0.5) < 0.18) continue;
      canvas.drawPath(hexPath(layout, [t], 0.9), fill(j > 0.5 ? 'rgba(120,90,20,0.10)' : 'rgba(20,60,30,0.10)'));
    }
  });

  mark('variation');
  // 5) underground: tunnels + chambers carved into the soil
  if (underground) drawTunnels(canvas, world, art, layout);

  mark('tunnels');
  // 6) faint grid
  const grid = Skia.Paint();
  grid.setAntiAlias(true);
  grid.setStyle(PaintStyle.Stroke);
  grid.setStrokeWidth(1.2);
  grid.setColor(Skia.Color(underground ? 'rgba(255,230,180,0.06)' : 'rgba(0,0,0,0.14)'));
  canvas.drawPath(hexPath(layout, tiles, 1), grid);

  mark('grid');
  // 7) map edge fades into darkness
  const R = (world.map.radius + 0.5) * s * 1.75;
  const fade = Skia.Paint();
  fade.setShader(Skia.Shader.MakeRadialGradient(
    { x: 0, y: 0 }, R * 1.12,
    [Skia.Color('rgba(0,0,0,0)'), Skia.Color('rgba(0,0,0,0)'), Skia.Color(underground ? 'rgba(6,4,3,0.85)' : 'rgba(10,8,5,0.7)'), Skia.Color('rgba(6,4,3,0.95)')],
    [0, 0.72, 0.9, 1], TileMode.Clamp,
  ));
  canvas.drawRect(Skia.XYWHRect(rect.x, rect.y, rect.w, rect.h), fade);
  mark('fade');
}

function drawTunnels(canvas: SkCanvas, world: World, art: Art, layout: HexLayout): void {
  const s = layout.size;
  const dug = world.map.tiles(Layer.UNDERGROUND).filter((t) => t.f !== '');
  const dugKeys = new Set(dug.map((t) => key(t)));
  const linksB = Skia.PathBuilder.Make();
  for (const t of dug) {
    const a = layout.toPixel(t);
    for (let i = 0; i < 3; i++) {
      const n = add(t, DIRECTIONS[i]);
      if (!dugKeys.has(key(n))) continue;
      const b = layout.toPixel(n);
      linksB.moveTo(a.x, a.y);
      linksB.lineTo(b.x, b.y);
    }
  }
  const chambersB = Skia.PathBuilder.Make();
  const chamberRimB = Skia.PathBuilder.Make();
  for (const t of dug) {
    const c = layout.toPixel(t);
    const r = t.f === 'chamber' ? s * 0.5 : s * 0.24;
    chambersB.addCircle(c.x, c.y, r);
    chamberRimB.addCircle(c.x, c.y, r + s * 0.1);
  }
  const links = linksB.build();
  const chambers = chambersB.build();
  const chamberRim = chamberRimB.build();
  // dark rim
  const rim = fill('rgba(14,8,4,0.92)');
  rim.setStyle(PaintStyle.Stroke);
  rim.setStrokeWidth(s * 0.6);
  rim.setStrokeCap(StrokeCap.Round);
  blurredLayer(canvas, s * 0.09, 1, (canvas) => {
    canvas.drawPath(links, rim);
    canvas.drawPath(chamberRim, fill('rgba(14,8,4,0.92)'));
  });
  // warm glow (bioluminescent fungus / brood warmth)
  for (const t of dug) {
    if (t.f !== 'chamber') continue;
    const c = layout.toPixel(t);
    const g = Skia.Paint();
    g.setBlendMode(BlendMode.Screen);
    g.setShader(Skia.Shader.MakeRadialGradient(c, s * 1.5,
      [Skia.Color('rgba(255,170,80,0.55)'), Skia.Color('rgba(255,140,50,0.18)'), Skia.Color('rgba(0,0,0,0)')], [0, 0.4, 1], TileMode.Clamp));
    canvas.drawCircle(c.x, c.y, s * 1.5, g);
  }
  // tunnel floor
  const floor = texPaint(art, 'tunnel', [0.82, 0.7, 0.56], 1, 140);
  const floorStroke = texPaint(art, 'tunnel', [0.72, 0.6, 0.48], 1, 140);
  floorStroke.setStyle(PaintStyle.Stroke);
  floorStroke.setStrokeWidth(s * 0.4);
  floorStroke.setStrokeCap(StrokeCap.Round);
  canvas.drawPath(links, floorStroke);
  canvas.drawPath(chambers, floor);
  // inner shading so chambers read as hollows
  for (const t of dug) {
    if (t.f !== 'chamber') continue;
    const c = layout.toPixel(t);
    const sh = Skia.Paint();
    sh.setShader(Skia.Shader.MakeRadialGradient({ x: c.x - s * 0.08, y: c.y - s * 0.1 }, s * 0.52,
      [Skia.Color('rgba(255,220,160,0.18)'), Skia.Color('rgba(0,0,0,0)'), Skia.Color('rgba(0,0,0,0.45)')], [0, 0.6, 1], TileMode.Clamp));
    canvas.drawCircle(c.x, c.y, s * 0.5, sh);
  }
}
