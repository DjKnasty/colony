/**
 * Victory (GDD 9, M1): Domination. A colony is eliminated when its queen dies
 * (Queen's Court: killed in her Royal Chamber or starved). The last colony
 * standing wins and captures the fallen nest. Safety net: at TURN_LIMIT the
 * highest score wins (GDD Score victory).
 */
import { MemberState } from '../entities';
import { Layer } from '../hex';
import type { World } from '../world';

export const TURN_LIMIT = 80;

export function score(world: World, id: string): number {
  const c = world.colonies[id];
  return c.living().length * 2 + c.chambers.length * 5 + c.research.known.length * 4 + c.stats.kills;
}

export function checkVictory(world: World): string | null {
  if (world.winner) return world.winner;
  for (const c of world.colonyList()) {
    if (c.eliminated || c.queen()) continue;
    c.eliminated = true;
    const victor = world.colonyList().find((o) => o.id !== c.id && !o.eliminated);
    // the fallen nest is captured: its tunnels take the victor's scent, survivors scatter
    for (const m of c.living()) m.state = MemberState.DEAD;
    if (victor) {
      for (const layer of [Layer.SURFACE, Layer.UNDERGROUND]) {
        for (const t of world.map.tiles(layer)) if (t.owner === c.id) t.owner = victor.id;
      }
    }
    world.logEvent({ kind: 'victory', colonies: [c.id], text: `${c.faction.name}' queen is dead. Their nest falls${victor ? ` to ${victor.faction.name}` : ''}.` });
  }
  const alive = world.colonyList().filter((c) => !c.eliminated);
  if (alive.length === 1 && world.colonyList().length > 1) {
    world.winner = alive[0].id;
    world.winReason = 'domination';
  } else if (alive.length === 0) {
    world.winner = 'none';
    world.winReason = 'draw';
  } else if (world.turn >= TURN_LIMIT) {
    alive.sort((a, b) => score(world, b.id) - score(world, a.id));
    world.winner = alive[0].id;
    world.winReason = 'score';
  }
  return world.winner;
}
