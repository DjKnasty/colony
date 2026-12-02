import { Hex, HexLayout, World, key, nestEntrances, projectDef, projectProgress } from '../sim';

export interface BroodMarker {
  id: number; colony: string; site: Hex; x: number; y: number; radius: number; progress?: number;
}

/** Rendering and touch detection share the individual brood positions within each hex. */
export function broodMarkers(world: World, layout: HexLayout): BroodMarker[] {
  const groups = new Map<string, BroodMarker[]>();
  for (const col of world.colonyList()) {
    if (col.eliminated) continue;
    const add = (id: number, site: Hex, progress?: number) => {
      const k = key(site);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push({ id, colony: col.id, site, progress, x: 0, y: 0, radius: 0 });
    };
    for (const l of col.ledger.larvae) add(l.id, l);
    for (const g of nestEntrances(world, col)) {
      for (const p of g.projects ?? []) {
        if (p.cocoon) add(p.cocoon.larva.id, p.site, projectProgress(p, world.turn) / projectDef(p).labor!);
      }
    }
  }
  for (const brood of groups.values()) {
    const center = layout.toPixel(brood[0].site);
    const cols = Math.min(5, brood.length);
    const rows = Math.ceil(brood.length / cols);
    const spacing = Math.min(0.26, 0.68 / rows) * layout.size;
    brood.forEach((m, i) => {
      m.x = center.x + ((i % cols) - (cols - 1) / 2) * spacing;
      m.y = center.y + layout.size * 0.37 - Math.floor(i / cols) * spacing;
      m.radius = spacing * 0.45;
    });
  }
  return [...groups.values()].flat();
}

export function hitBrood(world: World, layout: HexLayout, colony: string, x: number, y: number) {
  return broodMarkers(world, layout).find(m => m.colony === colony && Math.hypot(m.x - x, m.y - y) <= m.radius * 1.15);
}
