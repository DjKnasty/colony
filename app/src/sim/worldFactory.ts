/** Builds a new match: 2-5 colonies (you + AI rivals from the base-game ant roster). */
import { hasTag } from './defs';
import { Colony, MemberState, makeNode, memberDef, memberRole, placeMember } from './entities';
import { DIRECTIONS, Hex, HexLayout, Layer, SQRT3, add, distance, neighbors, scale, spiral } from './hex';
import { MATERIAL, PROTEIN, ResourceLedger, SUGAR } from './ledger';
import { applyCaps } from './nest';
import { Rng } from './rng';
import { World } from './world';

/** per-turn regrowth: aphids keep making honeydew, prey keeps wandering in, leaves regrow */
export const NODE_REGEN: Record<string, number> = { [SUGAR]: 1.5, [PROTEIN]: 0.8, [MATERIAL]: 1 };

export interface Seat {
  faction: string;
  /** Supabase uid, "local", or "ai:<n>" */
  owner: string;
}

export const DEFAULT_SEATS: Seat[] = [
  { faction: 'red_ants', owner: 'local' },
  { faction: 'leafcutters', owner: 'ai:1' },
];

/** Base-game ant roster in the order rivals are added (Bullet Ants = optional fifth). */
export const ROSTER = ['red_ants', 'leafcutters', 'sugar_ants', 'army_ants', 'bullet_ants'];
export const MIN_COLONIES = 2;
export const MAX_COLONIES = 5;
export const DEFAULT_COLONIES = 4;

/** Seats for a single-player match: you + (n-1) AI rivals from the roster. */
export function makeSeats(playerFaction: string, colonies: number): Seat[] {
  const n = Math.max(MIN_COLONIES, Math.min(MAX_COLONIES, colonies));
  const rivals = ROSTER.filter((f) => f !== playerFaction).slice(0, n - 1);
  return [{ faction: playerFaction, owner: 'local' }, ...rivals.map((f, i) => ({ faction: f, owner: `ai:${i + 1}` }))];
}

/** Map radius grows with the number of colonies so everyone gets room. */
export function radiusFor(colonies: number): number {
  return 5 + Math.max(2, colonies);
}

const ROT = (h: Hex, k: number): Hex => {
  let x = h;
  for (let i = 0; i < ((k % 6) + 6) % 6; i++) x = { q: -x.r, r: x.q + x.r };
  return x;
};

/** Entrance hexes evenly spaced on a ring (2 seats: the classic mirrored pair). */
function startPositions(n: number, radius: number): { at: Hex; dirIdx: number }[] {
  const ring = Math.max(2, n === 2 ? Math.trunc(radius * 0.6) : radius - 3);
  if (n === 2) return [0, 3].map((d) => ({ at: scale(DIRECTIONS[d], ring), dirIdx: d }));
  const unit = new HexLayout(1);
  const out: { at: Hex; dirIdx: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const px = Math.cos(a) * ring * SQRT3;
    const py = Math.sin(a) * ring * SQRT3;
    let at = unit.fromPixel(px, py);
    for (let k = 0.95; distance(at, { q: 0, r: 0 }) > ring && k > 0.5; k -= 0.05) at = unit.fromPixel(px * k, py * k);
    // outward direction = the hex direction closest to the angle
    let best = 0;
    let bestDot = -Infinity;
    DIRECTIONS.forEach((d, k) => {
      const p = unit.toPixel(d);
      const dot = (p.x * Math.cos(a) + p.y * Math.sin(a)) / Math.hypot(p.x, p.y);
      if (dot > bestDot) {
        bestDot = dot;
        best = k;
      }
    });
    out.push({ at, dirIdx: best });
  }
  return out;
}

export function newMatch(seed = 1337, radius?: number, seats: Seat[] = DEFAULT_SEATS): World {
  const w = new World();
  w.seed = seed;
  const R = radius ?? radiusFor(seats.length);
  w.map.generate(R, seed);
  const starts = startPositions(seats.length, R);

  seats.forEach((seat, i) => {
    const { at, dirIdx } = starts[i];
    const dir = DIRECTIONS[dirIdx];
    const c = new Colony();
    c.id = `col${i + 1}`;
    c.owner = seat.owner;
    c.factionId = seat.faction;
    const f = c.faction;
    c.ledger = new ResourceLedger(f.start_resources as Record<string, number>);
    c.government = f.default_government;
    c.entrance = at;
    // clear a dry, walkable patch around the mound
    for (const n of [c.entrance, ...neighbors(c.entrance)]) {
      const t = w.map.get(n, Layer.SURFACE);
      if (t && t.biome === 'puddle') t.biome = 'grass';
    }
    w.map.setEntrance(c.entrance, c.id);
    c.royal = w.map.digNest(c.entrance, dir, DIRECTIONS[(dirIdx + 2) % 6], c.id);
    const sites = w.map.tiles(Layer.UNDERGROUND).filter((t) => t.owner === c.id && t.f === 'tunnel' && !t.entrance);
    for (const ch of f.start_chambers ?? []) {
      const site = sites.shift();
      if (!site) break;
      w.map.excavate(site, c.id, 'chamber', ch);
      c.chambers.push(ch);
    }
    // keep one free tunnel to build in
    if (!sites.length) w.map.excavate(add(c.royal, DIRECTIONS[(dirIdx + 4) % 6]), c.id, 'tunnel');
    for (const casteId in f.start_members) {
      for (let n = 0; n < f.start_members[casteId]; n++) c.addMember(casteId);
    }
    for (const t of f.start_techs ?? []) if (!c.research.known.includes(t)) c.research.known.push(t);
    placeStartMembers(c, dirIdx);
    c.flags.dir = dirIdx;
    applyCaps(c);
    if (!c.isAI) c.flags.auto_brood = 1;
    w.colonies[c.id] = c;
  });

  // Resource nodes: a fair set near each nest, the rest scattered fairly.
  const rng = new Rng(seed + 1);
  const cols = w.colonyList();
  const coords = spiral({ q: 0, r: 0 }, R).filter((h) => {
    const t = w.map.get(h, Layer.SURFACE);
    return t && t.biome !== 'puddle' && cols.every((c) => distance(c.entrance, h) >= 2);
  });
  const types = [SUGAR, PROTEIN, MATERIAL];
  const used = new Set<string>();
  let id = 0;
  const place = (h: Hex, type: string, amount: number) => {
    const k = `${h.q},${h.r}`;
    if (used.has(k) || !coords.some((c) => c.q === h.q && c.r === h.r)) return false;
    used.add(k);
    const regen = NODE_REGEN[type] ?? 0;
    const n = makeNode(`node${id++}`, type, amount, regen, h);
    w.nodes[n.id] = n;
    return true;
  };
  const dry = (x: Hex) => {
    const t = w.map.get(x, Layer.SURFACE);
    if (t && t.biome === 'puddle') {
      t.biome = 'grass';
      if (cols.every((c) => distance(c.entrance, x) >= 2)) coords.push(x);
    }
  };
  if (cols.length === 2) {
    // classic duel: a sugar + protein + material source by each nest, everything mirrored
    const e = cols[0].entrance;
    const near: [Hex, string][] = [[{ q: e.q - 2, r: e.r + 1 }, SUGAR], [{ q: e.q, r: e.r - 2 }, PROTEIN], [{ q: e.q - 3, r: e.r - 1 }, MATERIAL]];
    for (const [h, type] of near) {
      for (const x of [h, { q: -h.q, r: -h.r }]) dry(x);
      place(h, type, 40);
      place({ q: -h.q, r: -h.r }, type, 40);
    }
    const half = coords.filter((h) => h.q + h.r * 0.5 > 0.01 || (Math.abs(h.q + h.r * 0.5) < 0.01 && h.r > 0));
    const count = Math.max(4, Math.trunc(coords.length / 14));
    for (let i = 0; i < count * 4 && id < count * 2; i++) {
      const h = half[rng.int(half.length)];
      const amount = Math.round(rng.range(25, 50));
      const type = types[Math.floor(id / 2) % 3];
      const mirror = { q: -h.q, r: -h.r };
      if (used.has(`${h.q},${h.r}`) || used.has(`${mirror.q},${mirror.r}`)) continue;
      if (!coords.some((c) => c.q === mirror.q && c.r === mirror.r)) continue;
      place(h, type, amount);
      place(mirror, type, amount);
    }
    return w;
  }
  // 3+ colonies: the same starter set (rotated to face the centre) for every nest...
  const NEAR: [Hex, string][] = [[{ q: -2, r: 1 }, SUGAR], [{ q: 0, r: -2 }, PROTEIN], [{ q: -1, r: 2 }, MATERIAL]];
  for (const c of cols) {
    for (const [off, type] of NEAR) {
      let h = add(c.entrance, ROT(off, c.flags.dir ?? 0));
      if (!w.map.has(h, Layer.SURFACE)) h = add(c.entrance, scale(DIRECTIONS[((c.flags.dir ?? 0) + 3) % 6], 2));
      dry(h);
      place(h, type, 40);
    }
  }
  // ...then the same number of extra sources in every colony's own region, plus a contested middle
  const perColony = Math.max(3, Math.trunc(coords.length / (14 * cols.length)) + 1);
  const owner = (h: Hex) => cols.slice().sort((a, b) => distance(a.entrance, h) - distance(b.entrance, h))[0];
  for (const c of cols) {
    const region = coords.filter((h) => owner(h) === c && distance(h, c.entrance) >= 3 && distance(h, c.entrance) <= 6);
    let placed = 0;
    for (let tries = 0; tries < 60 && placed < perColony && region.length; tries++) {
      const h = region[rng.int(region.length)];
      if (place(h, types[placed % 3], 35 + 5 * (placed % 2))) placed++;
    }
  }
  const middle = coords.filter((h) => cols.every((c) => distance(c.entrance, h) >= 4) && distance(h, { q: 0, r: 0 }) <= 3);
  for (let i = 0, placed = 0; i < 30 && placed < cols.length && middle.length; i++) {
    if (place(middle[rng.int(middle.length)], types[placed % 3], 50)) placed++;
  }
  return w;
}

/**
 * Every few turns new food appears (a fallen beetle, a fresh aphid colony, a
 * leaf drop): one per colony in its own region (mirrored pair in a duel), so
 * long matches don't starve out and nobody gets favoured.
 */
export function spawnNodes(w: World): void {
  if (w.turn % 5 !== 0) return;
  const rng = new Rng(w.seed * 31 + w.turn);
  const cols = w.colonyList();
  const type = [PROTEIN, SUGAR, PROTEIN, MATERIAL][(w.turn / 5) % 4];
  const names: Record<string, string> = { [PROTEIN]: 'A beetle fell', [SUGAR]: 'Aphids settled', [MATERIAL]: 'Fresh leaves dropped' };
  const busy = (x: Hex) => Object.values(w.nodes).some((n) => n.amount > 0 && n.q === x.q && n.r === x.r);
  const ok = (x: Hex) => {
    const t = w.map.get(x, Layer.SURFACE);
    return !!t && t.biome !== 'puddle' && (x.q !== 0 || x.r !== 0) && cols.every((c) => distance(c.entrance, x) >= 2) && !busy(x);
  };
  const put = (x: Hex) => {
    const old = Object.values(w.nodes).find((n) => n.q === x.q && n.r === x.r);
    if (old) delete w.nodes[old.id];
    const n = makeNode(`node_t${w.turn}_${x.q}_${x.r}`, type, 30, NODE_REGEN[type] ?? 0, x);
    w.nodes[n.id] = n;
  };
  if (cols.length === 2) {
    const free = spiral({ q: 0, r: 0 }, w.map.radius).filter((h) => ok(h) && ok({ q: -h.q, r: -h.r }));
    if (!free.length) return;
    const h = free[rng.int(free.length)];
    for (const x of [h, { q: -h.q, r: -h.r }]) put(x);
  } else {
    let any = false;
    for (const c of cols) {
      if (c.eliminated) continue;
      const free = spiral(c.entrance, 5).filter((h) => distance(h, c.entrance) >= 3 && ok(h) &&
        cols.every((o) => o === c || distance(o.entrance, h) > distance(c.entrance, h)));
      if (!free.length) continue;
      put(free[rng.int(free.length)]);
      any = true;
    }
    if (!any) return;
  }
  w.logEvent({ kind: 'event', colonies: [], text: `${names[type]}: new ${type} on the map.` });
}

/** Opening positions: soldiers guard the entrance, workers forage outside, scouts range ahead, queen + nurses below. */
function placeStartMembers(c: Colony, dirIdx: number): void {
  const towardCenter = scale(DIRECTIONS[dirIdx], -1);
  for (const m of c.members) {
    switch (memberRole(m)) {
      case 'royal':
        placeMember(m, c.royal, Layer.UNDERGROUND);
        break;
      case 'soldier':
      case 'specialist':
        placeMember(m, c.entrance, Layer.SURFACE);
        m.state = MemberState.GUARDING;
        m.data.job = 'guard';
        break;
      case 'scout':
        placeMember(m, add(c.entrance, scale(towardCenter, 2)), Layer.SURFACE);
        break;
      default:
        if (hasTag(memberDef(m), 'nurse')) {
          placeMember(m, c.royal, Layer.UNDERGROUND);
          m.state = MemberState.NURSING;
        } else {
          placeMember(m, add(c.entrance, towardCenter), Layer.SURFACE);
        }
    }
  }
}
