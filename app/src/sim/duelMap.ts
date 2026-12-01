import { FoodSource, makeNode } from './entities';
import { Hex, Layer, key, scale } from './hex';
import { MATERIAL, PROTEIN, SUGAR } from './ledger';
import { HexMap, makeTile } from './map';
import { Rng } from './rng';
import type { World } from './world';

// Axial rows from north to south. T is the walkable Great Tree clearing.
// Both banks have a dry route to the clearing and an outer meadow for gathering.
const ROWS = [
  '..ll.rr.',
  '.ll...rr.',
  '...**..r..',
  '..*..~~....',
  '....~~...l..',
  '.l.......l...',
  '...*.......rr.',
  '..l....T....l..',
  '.rr.......*...',
  '...l.......l.',
  '..l...~~....',
  '....~~..*..',
  '..r..**...',
  '.rr...ll.',
  '.rr.ll..',
];
const TERRAIN: Record<string, string> = {
  '.': 'grass', l: 'leaf_litter', r: 'rock_flat', '*': 'flower_meadow', '~': 'puddle', T: 'great_tree',
};

export function createDuelMap(): HexMap {
  const map = new HexMap();
  map.radius = (ROWS.length - 1) / 2;
  ROWS.forEach((row, i) => {
    const r = i - map.radius;
    const left = Math.max(-map.radius, -r - map.radius);
    [...row].forEach((symbol, j) => {
      const at = { q: left + j, r };
      const under = symbol === 'T' ? 'root_tangle' : symbol === 'r' ? 'bedrock' : 'soil';
      map.layers[Layer.SURFACE][key(at)] = makeTile(at, Layer.SURFACE, TERRAIN[symbol], 0.5);
      map.layers[Layer.UNDERGROUND][key(at)] = makeTile(at, Layer.UNDERGROUND, under, 0.5);
    });
  });
  return map;
}

export function duelStarts() {
  return [{ at: { q: 4, r: 0 }, dirIdx: 0 }, { at: { q: -4, r: 0 }, dirIdx: 3 }];
}

// Sample equal-distance pockets on the east bank and mirror their positions west.
// Each bank gets protein and honeydew, with a different rich source on each side.
export function seedDuelNodes(world: World, regen: Record<string, number>): void {
  const rng = new Rng(world.seed);
  const proteinSites = [{ q: 4, r: -2 }, { q: 5, r: -2 }, { q: 6, r: -2 }];
  const sugarSites = [{ q: 2, r: 2 }, { q: 3, r: 2 }, { q: 4, r: 2 }];
  const prey = proteinSites[rng.int(proteinSites.length)];
  const honeydew = sugarSites[rng.int(sugarSites.length)];
  const richPreyBank = rng.int(2);
  const aphidBank = rng.int(2);
  function place(at: Hex, type: string, amount: number, kind?: FoodSource) {
    const node = makeNode('node' + key(at), type, amount, regen[type], at);
    if (kind) node.kind = kind;
    world.nodes[node.id] = node;
  }
  for (const [bank, sign] of [1, -1].entries()) {
    place({ q: 2 * sign, r: 0 }, MATERIAL, 40);
    place(scale(prey, sign), PROTEIN, bank === richPreyBank ? 60 : 35, 'prey');
    const sweetSource = bank === aphidBank ? 'aphids' : 'nectar';
    place(scale(honeydew, sign), SUGAR, bank === richPreyBank ? 35 : 60, sweetSource);
    // A second patch on the inward approach supports the opening forage parties.
    const inner = scale({ q: 2, r: 1 }, sign);
    if (bank === richPreyBank) place(inner, PROTEIN, 30, 'prey');
    else place(inner, SUGAR, 30, sweetSource);
  }
}
