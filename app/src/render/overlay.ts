/**
 * Overlay: dynamic things on the active layer, recorded into one SkPicture and
 * rebuilt only when the world changes (phase/turn/selection/layer), never on
 * pan/zoom. Port of scenes/map/map_overlay.gd:
 *  - resource props sized by remaining amount
 *  - nests: soil mound + Civ-style city banner on the surface; individual brood underground
 *  - unit stacks as ant FORMATIONS (1-5 sprites in a wedge) with a faction
 *    pennant (caste + count) and a health bar
 *  - selection highlight
 *  - lit hexes (move / attack / build / dig), scent trails, chamber plates
 * EXTENSION POINT: paths, fog of war.
 */
import { PaintStyle, SkCanvas, SkFont, SkImage, SkPicture, Skia, createPicture } from '@shopify/react-native-skia';
import { Colony, ColonyMember, Hex, HexLayout, HexOnLayer, Layer, ResourceNode, World, caste, chambers, hashString, key } from '../sim';
import { CASTE_LABEL, CASTE_PRIORITY, unitScale, unitSpriteKey } from './art';
import { RGB, darken, hexToRgb, lighten, rgba } from './color';
import { BroodMarker, broodMarkers } from './brood';
import { Rect, mapBounds } from './terrain';
import type { Art } from './useArt';

const MAX_IN_FORMATION = 5;
type V = [number, number];
/** Formation slots in hex-size units. */
const FORMATIONS: Record<number, V[]> = {
  1: [[0, 0]],
  2: [[-0.17, 0.06], [0.17, -0.06]],
  3: [[0.17, -0.13], [-0.19, -0.03], [0.04, 0.17]],
  4: [[0.2, -0.16], [-0.14, -0.14], [0.15, 0.15], [-0.2, 0.17]],
  5: [[0.23, -0.19], [-0.11, -0.21], [0.04, 0], [-0.24, 0.15], [0.2, 0.2]],
};
/** Where up to 3 stacks sit inside one hex. */
const STACK_SLOTS: Record<number, V[]> = {
  1: [[0, 0.12]],
  2: [[-0.36, 0.3], [0.36, -0.12]],
  3: [[-0.4, 0.32], [0.4, 0.22], [0, -0.3]],
};

export type HighlightKind = 'move' | 'attack' | 'build' | 'dig';
export interface Highlight { at: HexOnLayer; kind: HighlightKind }
const HL_STYLE: Record<HighlightKind, [string, string]> = {
  move: ['rgba(170,225,255,0.2)', 'rgba(200,240,255,0.75)'],
  attack: ['rgba(255,70,50,0.28)', 'rgba(255,110,90,0.95)'],
  build: ['rgba(255,210,90,0.25)', 'rgba(255,225,130,0.95)'],
  dig: ['rgba(230,150,70,0.25)', 'rgba(245,175,95,0.95)'],
};

export interface Stack {
  colony: Colony;
  caste: string;
  coord: Hex;
  members: ColonyMember[];
  mixed: boolean;
}

/** coord key -> stacks (one column per colony per hex, GDD 6.2), royals first then biggest. */
export function collectStacks(world: World, layer: Layer): Map<string, Stack[]> {
  const byKey = new Map<string, Stack>();
  for (const col of world.colonyList()) {
    for (const m of col.living()) {
      if (m.layer !== layer) continue;
      const k = `${col.id}|${m.q}|${m.r}`;
      if (!byKey.has(k)) byKey.set(k, { colony: col, caste: m.caste, coord: { q: m.q, r: m.r }, members: [], mixed: false });
      byKey.get(k)!.members.push(m);
    }
  }
  const out = new Map<string, Stack[]>();
  for (const st of byKey.values()) {
    st.members.sort((a, b) => (CASTE_PRIORITY[a.caste] ?? 9) - (CASTE_PRIORITY[b.caste] ?? 9));
    st.caste = st.members[0].caste;
    st.mixed = st.members.some((m) => m.caste !== st.caste);
    const k = key(st.coord);
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(st);
  }
  for (const list of out.values()) {
    list.sort((a, b) => {
      if ((a.caste === 'queen') !== (b.caste === 'queen')) return a.caste === 'queen' ? -1 : 1;
      return b.members.length - a.members.length;
    });
  }
  return out;
}

export function buildOverlay(world: World, layer: Layer, art: Art, layout: HexLayout, selected: Hex | null, highlights: Highlight[] = []): SkPicture {
  const b: Rect = mapBounds(world, layout, 2.5);
  return createPicture((canvas) => drawOverlay(canvas, world, layer, art, layout, selected, highlights), Skia.XYWHRect(b.x, b.y, b.w, b.h));
}

function drawOverlay(canvas: SkCanvas, world: World, layer: Layer, art: Art, layout: HexLayout, selected: Hex | null, highlights: Highlight[]) {
  const s = layout.size;
  const stacks = collectStacks(world, layer);
  const nodesHere = new Map<string, ResourceNode>();
  for (const n of Object.values(world.nodes)) if (n.layer === layer && n.amount > 0) nodesHere.set(key(n), n);
  const tiles = world.map.tiles(layer).slice().sort((a, b) => layout.toPixel(a).y - layout.toPixel(b).y);
  const d = new Draw(canvas, art);

  // scent trails, then lit hexes + selection underlay so units stay readable on top
  if (layer === Layer.SURFACE) d.scent(world, layout);
  for (const h of highlights) d.highlight(layout, h);
  if (selected) d.selectionFill(layout, selected);

  for (const t of tiles) {
    const c = layout.toPixel(t);
    const hasUnits = stacks.has(key(t));
    if (t.biome === 'great_tree') d.greatTree(c.x, c.y, s);
    if (t.entrance) d.nest(world.colonies[t.owner], layer, c.x, c.y, s);
    const n = nodesHere.get(key(t));
    if (n) d.node(n, c.x, c.y + (hasUnits || t.entrance ? -0.3 * s : 0), s);
  }
  for (const t of tiles) {
    const list = stacks.get(key(t));
    if (!list) continue;
    const c = layout.toPixel(t);
    const n = Math.min(list.length, 3);
    for (let i = 0; i < n; i++) {
      const [ox, oy] = STACK_SLOTS[n][i];
      d.stack(list[i], c.x + ox * s, c.y + oy * s, s);
    }
  }
  // chamber name plates underground
  if (layer === Layer.UNDERGROUND) {
    for (const t of tiles) {
      if (!t.chamber || t.chamber === 'royal_chamber') continue;
      const c = layout.toPixel(t);
      const col = world.colonies[t.owner];
      const blighted = t.chamber === 'fungus_garden' && !!col?.flags.blight;
      d.plate(`${chambers[t.chamber]?.name ?? t.chamber}${blighted ? ' (blight)' : ''}`, c.x, c.y + s * 0.62, s, col, blighted);
    }
  }
  // City banners last so units never cover them (Civ convention).
  for (const t of tiles) {
    if (!t.entrance) continue;
    const col = world.colonies[t.owner];
    if (!col) continue;
    const c = layout.toPixel(t);
    d.cityBanner(col, c.x, c.y + s * (layer === Layer.SURFACE ? 0.52 : 0.8), s);
  }
  if (layer === Layer.UNDERGROUND) {
    for (const m of broodMarkers(world, layout)) d.brood(m);
  }
  if (selected) d.selectionOutline(layout, selected);
}

class Draw {
  private shadowPaint = Skia.Paint();
  private imgPaint = Skia.Paint();
  constructor(private canvas: SkCanvas, private art: Art) {
    this.imgPaint.setAntiAlias(true);
    this.shadowPaint.setAntiAlias(true);
  }

  paint(color: string, stroke = 0) {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setColor(Skia.Color(color));
    if (stroke > 0) {
      p.setStyle(PaintStyle.Stroke);
      p.setStrokeWidth(stroke);
    }
    return p;
  }

  shadow(x: number, y: number, w: number, alpha = 0.38) {
    this.shadowPaint.setColor(Skia.Color(`rgba(0,0,0,${alpha})`));
    this.canvas.drawOval(Skia.XYWHRect(x - w, y - w * 0.5, w * 2, w), this.shadowPaint);
  }

  sprite(img: SkImage | undefined, x: number, y: number, size: number, rotDeg = 0) {
    if (!img) {
      this.canvas.drawCircle(x, y, size * 0.3, this.paint('#888'));
      return;
    }
    const c = this.canvas;
    c.save();
    c.translate(x, y);
    if (rotDeg) c.rotate(rotDeg, 0, 0);
    c.drawImageRect(img, Skia.XYWHRect(0, 0, img.width(), img.height()), Skia.XYWHRect(-size / 2, -size / 2, size, size), this.imgPaint);
    c.restore();
  }

  text(t: string, cx: number, cy: number, font: SkFont, color = 'white') {
    const w = font.measureText(t).width;
    const x = cx - w / 2;
    const y = cy + font.getSize() * 0.35;
    this.canvas.drawText(t, x, y, this.paint('rgba(0,0,0,0.75)', 3), font);
    this.canvas.drawText(t, x, y, this.paint(color), font);
  }

  node(n: ResourceNode, x: number, y: number, s: number) {
    const frac = Math.min(1, Math.max(0, n.amount / Math.max(n.max, 1)));
    const size = s * (0.75 + 0.35 * frac);
    this.shadow(x + s * 0.05, y + size * 0.28, size * 0.42, 0.35);
    this.sprite(this.art.props[`node_${n.type}`], x, y, size);
  }

  greatTree(x: number, y: number, s: number) {
    this.shadow(x, y + s * 0.25, s * 0.64, 0.4);
    this.canvas.drawRect(Skia.XYWHRect(x - s * 0.12, y - s * 0.25, s * 0.24, s * 0.66), this.paint('#725032'));
    this.canvas.drawCircle(x - s * 0.25, y - s * 0.25, s * 0.41, this.paint('#385d36'));
    this.canvas.drawCircle(x + s * 0.23, y - s * 0.28, s * 0.42, this.paint('#507d41'));
    this.canvas.drawCircle(x, y - s * 0.54, s * 0.39, this.paint('#698e48'));
    this.plate('Great Tree', x, y + s * 0.56, s, undefined);
  }

  nest(col: Colony | undefined, layer: Layer, x: number, y: number, s: number) {
    if (!col) return;
    if (layer === Layer.SURFACE) {
      this.shadow(x + s * 0.06, y + s * 0.3, s * 0.78, 0.4);
      this.sprite(this.art.props.nest_mound, x, y, s * 1.55);
    }
  }

  brood({ x, y, radius, progress }: BroodMarker) {
    const ring = Skia.XYWHRect(x - radius, y - radius, radius * 2, radius * 2);
    this.canvas.drawCircle(x, y, radius, this.paint('#35281f'));
    this.canvas.drawOval(Skia.XYWHRect(x - radius * 0.55, y - radius * 0.8, radius * 1.1, radius * 1.6),
      this.paint(progress === undefined ? '#fff2ce' : '#c89054'));
    if (progress !== undefined) {
      this.canvas.drawOval(ring, this.paint('#796a5a', 1.5));
      this.canvas.drawArc(ring, -90, 360 * progress, false, this.paint('#a4ed95', 2));
    }
  }

  /** Civ-style city banner: faction plate, population badge, name. */
  cityBanner(col: Colony, x: number, y: number, s: number) {
    const font = this.art.fontBanner;
    const fcol: RGB = hexToRgb(col.faction.color);
    const name = col.faction.name;
    const tw = font.measureText(name).width;
    const h = s * 0.38;
    const w = tw + h * 2;
    const r = Skia.XYWHRect(x - w / 2, y - h / 2, w, h);
    this.canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(r.x + 1.5, r.y + 2.5, w, h), h / 2, h / 2), this.paint('rgba(0,0,0,0.45)'));
    this.canvas.drawRRect(Skia.RRectXY(r, h / 2, h / 2), this.paint(rgba(darken(fcol, 0.35))));
    this.canvas.drawRRect(Skia.RRectXY(r, h / 2, h / 2), this.paint(rgba(lighten(fcol, 0.35)), 2));
    const bx = r.x + h * 0.5, by = r.y + h * 0.5;
    this.canvas.drawCircle(bx, by, h * 0.62, this.paint('rgb(26,20,15)'));
    this.canvas.drawCircle(bx, by, h * 0.62, this.paint(rgba(lighten(fcol, 0.4)), 2));
    this.text(String(col.living().length), bx, by, font);
    this.text(name, r.x + h * 1.4 + tw / 2, by, font, 'rgb(255,247,230)');
  }

  stack(st: Stack, x: number, y: number, s: number) {
    const count = st.members.length;
    let shown = Math.min(count, MAX_IN_FORMATION);
    if (st.caste === 'queen') shown = 1;
    const slots = FORMATIONS[shown].slice().sort((a, b) => a[1] - b[1]); // back-to-front
    const spread = count > 1 ? 1 : 0;
    for (let i = 0; i < shown; i++) {
      const m = st.members[shown - 1 - i]; // lead caste takes the front slot
      const img = this.art.units[unitSpriteKey(st.colony.factionId, m.caste)];
      const size = s * 0.95 * unitScale(m.caste, st.colony.factionId);
      const px = x + slots[i][0] * s * spread * 1.35;
      const py = y + slots[i][1] * s * spread * 1.35;
      const jitter = ((hashString(m.id) % 100) / 100 - 0.5) * 0.35;
      this.shadow(px + size * 0.08, py + size * 0.22, size * 0.36, 0.33);
      this.sprite(img, px, py, size, (jitter * 180) / Math.PI);
    }
    const label = (CASTE_LABEL[st.caste] ?? st.caste) + (st.mixed ? '+' : '');
    this.unitFlag(st, x, y - s * 0.56, s, label);
  }

  /** Civ-style unit pennant: faction color, caste + count, health bar below. */
  unitFlag(st: Stack, x: number, y: number, s: number, name: string) {
    const font = this.art.fontSmall;
    const fcol = hexToRgb(st.colony.faction.color);
    const count = st.members.length;
    const label = st.caste === 'queen' && count === 1 ? 'Queen' : `${name} ${count}`;
    const tw = font.measureText(label).width;
    const h = s * 0.3;
    const r = Skia.XYWHRect(x - tw / 2 - h * 0.45, y - h / 2, tw + h * 0.9, h);
    const rr = Skia.RRectXY(r, 4, 4);
    this.canvas.drawRRect(rr, this.paint(rgba(darken(fcol, 0.2), 0.94)));
    this.canvas.drawRRect(rr, this.paint('rgba(20,15,10,0.9)', 2));
    this.text(label, x, y, font);
    let hp = 0, mx = 0;
    for (const m of st.members) {
      hp += m.hp;
      mx += caste(m.caste).hp;
    }
    const frac = Math.min(1, Math.max(0, hp / Math.max(mx, 0.001)));
    const pw = r.width * 0.8;
    const ph = Math.max(3, s * 0.06);
    const py = r.y + r.height + 2;
    this.canvas.drawRect(Skia.XYWHRect(x - pw / 2 - 1, py - 1, pw + 2, ph + 2), this.paint('rgba(0,0,0,0.7)'));
    const hc = frac > 0.6 ? 'rgb(89,217,77)' : frac > 0.3 ? 'rgb(242,204,51)' : 'rgb(230,64,51)';
    this.canvas.drawRect(Skia.XYWHRect(x - pw / 2, py, pw * frac, ph), this.paint(hc));
  }

  private hexPath(layout: HexLayout, h: Hex) {
    const pts = layout.corners(h);
    const p = Skia.PathBuilder.Make();
    p.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 6; i++) p.lineTo(pts[i].x, pts[i].y);
    p.close();
    return p.build();
  }

  /** Lit hex: move (blue-white), attack (red), build (gold), dig (amber). */
  highlight(layout: HexLayout, h: Highlight) {
    const [f, r] = HL_STYLE[h.kind];
    const inner = layout.corners(h.at, 0.9);
    const pb = Skia.PathBuilder.Make();
    pb.moveTo(inner[0].x, inner[0].y);
    for (let i = 1; i < 6; i++) pb.lineTo(inner[i].x, inner[i].y);
    pb.close();
    const p = pb.build();
    this.canvas.drawPath(p, this.paint(f));
    this.canvas.drawPath(p, this.paint(r, h.kind === 'move' ? 2 : 3));
    if (h.kind === 'attack') {
      const c = layout.toPixel(h.at);
      const k = layout.size * 0.16;
      const x = this.paint('rgba(255,120,100,0.95)', 4);
      this.canvas.drawLine(c.x - k, c.y - k - layout.size * 0.62, c.x + k, c.y + k - layout.size * 0.62, x);
      this.canvas.drawLine(c.x + k, c.y - k - layout.size * 0.62, c.x - k, c.y + k - layout.size * 0.62, x);
    }
  }

  /** Scent trails: faction-colored dots, brighter = fresher. */
  scent(world: World, layout: HexLayout) {
    for (const t of world.map.tiles(Layer.SURFACE)) {
      for (const [cid, v] of Object.entries(t.scent)) {
        const col = world.colonies[cid];
        if (!col || v < 0.3) continue;
        const rgb = hexToRgb(col.faction.color);
        const c = layout.toPixel(t);
        const a = Math.min(0.85, 0.2 + v / 7);
        const p = this.paint(rgba(lighten(rgb, 0.3), a));
        const r = layout.size * 0.07;
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2 + (hashString(`${t.q},${t.r}`) % 10) / 10;
          this.canvas.drawCircle(c.x + Math.cos(ang) * layout.size * 0.42, c.y + Math.sin(ang) * layout.size * 0.42, r, p);
        }
      }
    }
  }

  /** Small name plate (chambers). */
  plate(label: string, x: number, y: number, s: number, col: Colony | undefined, warn = false) {
    const font = this.art.fontSmall;
    const tw = font.measureText(label).width;
    const h = s * 0.28;
    const r = Skia.XYWHRect(x - tw / 2 - h * 0.4, y - h / 2, tw + h * 0.8, h);
    const fcol = col ? hexToRgb(col.faction.color) : ([90, 70, 50] as RGB);
    this.canvas.drawRRect(Skia.RRectXY(r, h / 2, h / 2), this.paint(warn ? 'rgba(90,120,40,0.92)' : rgba(darken(fcol, 0.55), 0.9)));
    this.canvas.drawRRect(Skia.RRectXY(r, h / 2, h / 2), this.paint('rgba(255,230,160,0.6)', 1.2));
    this.text(label, x, y, font, 'rgb(255,240,210)');
  }

  selectionFill(layout: HexLayout, h: Hex) {
    this.canvas.drawPath(this.hexPath(layout, h), this.paint('rgba(255,217,77,0.14)'));
  }

  selectionOutline(layout: HexLayout, h: Hex) {
    const p = this.hexPath(layout, h);
    const glow = this.paint('rgba(255,204,51,0.35)', 9);
    glow.setStrokeJoin(1);
    this.canvas.drawPath(p, glow);
    this.canvas.drawPath(p, this.paint('rgb(255,237,140)', 3));
  }
}
