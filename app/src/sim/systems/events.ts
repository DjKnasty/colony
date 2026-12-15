/**
 * World events (GDD 10.3, biology brief), rolled at DAWN from a per-turn RNG
 * so replays/saves stay deterministic:
 *  - Rain: washes most scent away.
 *  - Flood: floods nests; every non-royal underground member takes damage and
 *    a third of stored sugar spoils. Raft Chamber / Living Structures: immune.
 *  - Parasitic flies: unescorted gatherers on the surface take damage. Media
 *    Cutters (hitchhiker minim) and any group with a Minim escort ignore them.
 *  - Blight: each Fungus Garden colony may lose its gardens' output for 3
 *    turns (Symbiont Bacteria: immune).
 */
import { hasTag } from '../defs';
import { hasEffect } from '../effects';
import { MemberState, memberDef, memberRole } from '../entities';
import { LAYERS, Layer } from '../hex';
import { SUGAR } from '../ledger';
import { groupAt } from '../movement';
import { Rng, hashString } from '../rng';
import type { World } from '../world';

export const FLOOD_DAMAGE = 4;
export const FLY_DAMAGE = 4;

function cooldown(world: World, key: string, turns: number): boolean {
  const last = world.flags[key] ?? -99;
  return world.turn - last >= turns;
}

export function rollWorldEvents(world: World): void {
  const rng = new Rng(hashString(`${world.seed}:events:${world.turn}`));
  const rRain = rng.next();
  const rFlood = rng.next();
  const rFlies = rng.next();
  if (rRain < 0.1) rain(world);
  if (world.turn >= 8 && rFlood < 0.06 && cooldown(world, 'flood', 10)) flood(world);
  else if (world.turn >= 5 && rFlies < 0.08 && cooldown(world, 'flies', 6)) flies(world);
  for (const c of world.colonyList()) {
    if (c.eliminated || !c.chamberCount('fungus_garden') || hasEffect(c, 'blight_immune') || c.flags.blight) continue;
    if (rng.next() < 0.05) {
      c.flags.blight = 3;
      world.logEvent({ kind: 'event', colonies: [c.id], text: `Blight! ${c.faction.name}' fungus gardens sicken for 3 turns.` });
    }
  }
}

export function rain(world: World): void {
  for (const layer of LAYERS) for (const t of world.map.tiles(layer)) for (const k of Object.keys(t.scent)) t.scent[k] *= 0.3;
  world.logEvent({ kind: 'event', colonies: [], text: 'Rain washed the scent trails away.' });
}

export function flood(world: World): void {
  world.flags.flood = world.turn;
  const parts: string[] = [];
  for (const c of world.colonyList()) {
    if (c.eliminated) continue;
    if (c.chamberCount('raft_chamber') > 0 || hasEffect(c, 'flood_immune')) {
      parts.push(`${c.faction.name} rafted out safely`);
      continue;
    }
    let dead = 0;
    for (const m of c.living()) {
      if (m.layer !== Layer.UNDERGROUND || memberRole(m) === 'royal') continue;
      m.hp -= FLOOD_DAMAGE;
      if (m.hp <= 0) {
        m.state = MemberState.DEAD;
        dead += 1;
      }
    }
    const lost = Math.floor(c.ledger.get(SUGAR) / 3);
    c.ledger.amounts[SUGAR] = c.ledger.get(SUGAR) - lost;
    c.stats.losses += dead;
    parts.push(`${c.faction.name} lost ${dead} and ${lost} sugar`);
  }
  world.logEvent({ kind: 'event', colonies: world.colonyList().map((c) => c.id), text: `Flood! ${parts.join('; ')}.` });
}

export function flies(world: World): void {
  world.flags.flies = world.turn;
  const parts: string[] = [];
  for (const c of world.colonyList()) {
    if (c.eliminated) continue;
    let hit = 0;
    let dead = 0;
    for (const m of c.living()) {
      if (m.layer !== Layer.SURFACE || memberRole(m) !== 'worker') continue;
      const d = memberDef(m);
      if (hasTag(d, 'hitchhiker_minim') || hasTag(d, 'escort')) continue;
      if (groupAt(c, m).some((o) => hasTag(memberDef(o), 'escort'))) continue;
      hit += 1;
      m.hp -= FLY_DAMAGE;
      if (m.hp <= 0) {
        m.state = MemberState.DEAD;
        dead += 1;
      }
    }
    c.stats.losses += dead;
    parts.push(hit ? `${c.faction.name}: ${hit} foragers stung${dead ? `, ${dead} died` : ''}` : `${c.faction.name}: escorts kept the flies off`);
  }
  world.logEvent({ kind: 'event', colonies: world.colonyList().map((c) => c.id), text: `Parasitic flies! ${parts.join('; ')}.` });
}
