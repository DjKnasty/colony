/**
 * Victory (GDD 9, M1): Domination. A colony is eliminated when its queen dies
 * (Queen's Court: killed in her Royal Chamber or starved); her killer captures
 * the nest. Capture every rival Royal Chamber (last colony standing) to win;
 * if your own queen dies you lose at once. Safety net: at TURN_LIMIT the
 * highest score wins (GDD Score victory).
 */
import { MemberState } from '../entities';
import { Layer, distance } from '../hex';
import { MATERIAL, PROTEIN, SUGAR } from '../ledger';
import type { World } from '../world';

export const TURN_LIMIT = 80;
/** Share of a fallen colony's stores the conqueror carries off (keeps big FFAs from stalling). */
export const SPOILS_SHARE = 0.75;
const SPOILS = [SUGAR, PROTEIN, MATERIAL];

export function score(world: World, id: string): number {
  const c = world.colonies[id];
  return c.living().length * 2 + c.chambers.length * 5 + c.research.known.length * 4 + c.stats.kills;
}

export function checkVictory(world: World): string | null {
  if (world.winner) return world.winner;
  for (const c of world.colonyList()) {
    if (c.eliminated || c.queen()) continue;
    c.eliminated = true;
    // the nest goes to whoever killed the queen (else the nearest surviving colony)
    const killer = c.flags.killed_by ? world.colonies[`col${c.flags.killed_by}`] : undefined;
    const others = world.colonyList().filter((o) => o.id !== c.id && !o.eliminated);
    const victor = killer && !killer.eliminated ? killer : others.sort((a, b) => distance(a.entrance, c.entrance) - distance(b.entrance, c.entrance))[0];
    // the fallen nest is captured: its tunnels take the victor's scent, survivors scatter
    for (const m of c.living()) m.state = MemberState.DEAD;
    let spoils = 0;
    if (victor) {
      for (const r of SPOILS) {
        const got = Math.floor(c.ledger.get(r) * SPOILS_SHARE);
        if (got > 0) victor.ledger.add(r, got, 'spoils');
        spoils += got;
      }
      for (const layer of [Layer.SURFACE, Layer.UNDERGROUND]) {
        for (const t of world.map.tiles(layer)) {
          if (t.owner !== c.id) continue;
          t.owner = victor.id;
          delete t.convertFood;
          delete t.rally;
          delete t.projects;
          delete t.laborOverflow;
        }
      }
    }
    world.logEvent({ kind: 'victory', colonies: [c.id], text: `${c.faction.name}' queen is dead. Their nest falls${victor ? ` to ${victor.faction.name}` : ''}${spoils ? ` (${spoils} stores plundered)` : ''}.` });
  }
  const alive = world.colonyList().filter((c) => !c.eliminated);
  const humans = world.colonyList().filter((c) => !c.isAI);
  if (humans.length && humans.every((c) => c.eliminated) && alive.length) {
    // every human player is out: the match is over for them (strongest survivor takes it)
    alive.sort((a, b) => score(world, b.id) - score(world, a.id));
    world.winner = alive[0].id;
    world.winReason = 'domination';
  } else if (alive.length === 1 && world.colonyList().length > 1) {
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
