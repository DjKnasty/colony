/** Builds a new match. M1 default: Red Ants (you) vs Leafcutters (AI). */
import { hasTag } from './defs';
import { Colony, MemberState, makeNode, memberDef, memberRole, placeMember } from './entities';
import { DIRECTIONS, Hex, Layer, add, distance, neighbors, scale, spiral } from './hex';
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

export function newMatch(seed = 1337, radius = 7, seats: Seat[] = DEFAULT_SEATS): World {
  const w = new World();
  w.seed = seed;
  w.map.generate(radius, seed);

  // Start positions: opposite each other on a ring at ~60% radius.
  const ring = Math.max(2, Math.trunc(radius * 0.6));
  seats.forEach((seat, i) => {
    const dirIdx = (i * 3) % 6;
    const dir = DIRECTIONS[dirIdx];
    const c = new Colony();
    c.id = `col${i + 1}`;
    c.owner = seat.owner;
    c.factionId = seat.faction;
    const f = c.faction;
    c.ledger = new ResourceLedger(f.start_resources as Record<string, number>);
    c.government = f.default_government;
    c.entrance = scale(dir, ring);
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
    placeStartMembers(c, dirIdx);
    applyCaps(c);
    if (!c.isAI) c.flags.auto_brood = 1;
    w.colonies[c.id] = c;
  });

  // Resource nodes: a fair pair near each nest, the rest scattered (deterministic, mirrored).
  const rng = new Rng(seed + 1);
  const cols = w.colonyList();
  const coords = spiral({ q: 0, r: 0 }, radius).filter((h) => {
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
  // a sugar + protein source two hexes from each nest (mirrored)
  if (cols.length === 2) {
    const e = cols[0].entrance;
    const near: [Hex, string][] = [[{ q: e.q - 2, r: e.r + 1 }, SUGAR], [{ q: e.q, r: e.r - 2 }, PROTEIN], [{ q: e.q - 3, r: e.r - 1 }, MATERIAL]];
    for (const [h, type] of near) {
      for (const x of [h, { q: -h.q, r: -h.r }]) {
        const t = w.map.get(x, Layer.SURFACE);
        if (t && t.biome === 'puddle') {
          t.biome = 'grass';
          coords.push(x);
        }
      }
      place(h, type, 40);
      place({ q: -h.q, r: -h.r }, type, 40);
    }
  }
  // mirrored pairs so both sides get the same economy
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

/**
 * Every few turns a new food source appears as a mirrored pair (a fallen
 * beetle, a fresh aphid colony, a leaf drop), so long matches don't starve out.
 */
export function spawnNodes(w: World): void {
  if (w.turn % 5 !== 0) return;
  const rng = new Rng(w.seed * 31 + w.turn);
  const cols = w.colonyList();
  const free = spiral({ q: 0, r: 0 }, w.map.radius).filter((h) => {
    const t = w.map.get(h, Layer.SURFACE);
    const m = w.map.get({ q: -h.q, r: -h.r }, Layer.SURFACE);
    return t && m && t.biome !== 'puddle' && m.biome !== 'puddle' && (h.q !== 0 || h.r !== 0) &&
      cols.every((c) => distance(c.entrance, h) >= 2 && distance(c.entrance, { q: -h.q, r: -h.r }) >= 2) &&
      !Object.values(w.nodes).some((n) => n.amount > 0 && ((n.q === h.q && n.r === h.r) || (n.q === -h.q && n.r === -h.r)));
  });
  if (!free.length) return;
  const h = free[rng.int(free.length)];
  const type = [PROTEIN, SUGAR, PROTEIN, MATERIAL][(w.turn / 5) % 4];
  const names: Record<string, string> = { [PROTEIN]: 'A beetle fell', [SUGAR]: 'Aphids settled', [MATERIAL]: 'Fresh leaves dropped' };
  for (const x of [h, { q: -h.q, r: -h.r }]) {
    // reuse an exhausted node slot on that hex if there is one
    const old = Object.values(w.nodes).find((n) => n.q === x.q && n.r === x.r);
    if (old) delete w.nodes[old.id];
    const n = makeNode(`node_t${w.turn}_${x.q}_${x.r}`, type, 30, NODE_REGEN[type] ?? 0, x);
    w.nodes[n.id] = n;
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
