/** Builds a new match (port of entities/world_factory.gd). M1 default: Red Ants vs Leafcutters. */
import { hasTag } from './defs';
import { Colony, MemberState, makeNode, memberDef, memberRole, placeMember } from './entities';
import { DIRECTIONS, Layer, add, scale, spiral } from './hex';
import { MATERIAL, PROTEIN, ResourceLedger, SUGAR } from './ledger';
import { Rng } from './rng';
import { World } from './world';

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

  // Start positions: evenly spaced on a ring at ~60% radius. TODO: fair-start solver.
  const ring = Math.max(2, Math.trunc(radius * 0.6));
  seats.forEach((seat, i) => {
    const dir = DIRECTIONS[(i * 3) % 6];
    const c = new Colony();
    c.id = `col${i + 1}`;
    c.owner = seat.owner;
    c.factionId = seat.faction;
    const f = c.faction;
    c.ledger = new ResourceLedger(f.start_resources as Record<string, number>);
    c.government = f.default_government;
    c.entrance = scale(dir, ring);
    w.map.setEntrance(c.entrance, c.id);
    w.map.digNest(c.entrance, c.id, new Rng(seed + 17 * (i + 1)));
    for (const casteId in f.start_members) {
      for (let n = 0; n < f.start_members[casteId]; n++) c.addMember(casteId);
    }
    placeStartMembers(c, i);
    w.colonies[c.id] = c;
  });

  // Scatter resource nodes on the surface (deterministic). TODO: biome-driven spawns.
  const rng = new Rng(seed + 1);
  const types = [SUGAR, PROTEIN, MATERIAL];
  const coords = spiral({ q: 0, r: 0 }, radius);
  const count = Math.max(6, Math.trunc(coords.length / 8));
  for (let i = 0; i < count; i++) {
    const coord = coords[rng.int(coords.length)];
    const amount = rng.range(20, 60);
    if (w.colonyAtEntrance(coord) || w.map.get(coord, Layer.SURFACE)?.biome === 'puddle') continue;
    const t = types[i % types.length];
    const regen = t === SUGAR ? 1 : 0; // aphids regen; carcasses/soil don't
    const n = makeNode(`node${i}`, t, Math.round(amount * 100) / 100, regen, coord);
    w.nodes[n.id] = n;
  }
  return w;
}

/** Opening positions: soldiers guard the entrance, workers forage outside, scouts range ahead, queen + nurses below. */
function placeStartMembers(c: Colony, seat: number): void {
  const towardCenter = scale(DIRECTIONS[(seat * 3) % 6], -1);
  const side = DIRECTIONS[(seat * 3 + 1) % 6];
  for (const m of c.members) {
    switch (memberRole(m)) {
      case 'royal':
        placeMember(m, c.entrance, Layer.UNDERGROUND);
        break;
      case 'soldier':
      case 'specialist':
        placeMember(m, add(c.entrance, side), Layer.SURFACE);
        m.state = MemberState.GUARDING;
        break;
      case 'scout':
        placeMember(m, add(c.entrance, scale(towardCenter, 2)), Layer.SURFACE);
        break;
      default:
        if (hasTag(memberDef(m), 'nurse')) {
          placeMember(m, c.entrance, Layer.UNDERGROUND);
          m.state = MemberState.NURSING;
        } else {
          placeMember(m, add(c.entrance, towardCenter), Layer.SURFACE);
        }
    }
  }
}
