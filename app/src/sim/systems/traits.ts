/**
 * Faction rule-bends (GDD 4, "every faction bends one rule"), kept small and
 * data-driven via factions.json rule_bends:
 *  persistent_trail (Sugar Ants)  their scent decays at half speed (scent.ts)
 *  pantry_raid      (Sugar Ants)  Crumb Scouts on/next to a rival entrance or in
 *                                 its tunnels siphon sugar every Dawn (surplus
 *                                 above PANTRY_FLOOR only)
 *  plunder          (Army Ants)   every kill feeds the colony (combat.ts)
 *  no_chambers      (Army Ants)   can't build chambers (nest.ts)
 *  march_cycle      (Army Ants)   5-turn Statary (breed: +1 egg) / Nomadic (march:
 *                                 +1 move, no eggs) cycle
 *  venom            (Bullet Ants) Strikers need a Venom Gallery; Sting cleave and
 *                                 Shock exhaustion live in combat.ts
 * Pantry Satellite (sugar_per_turn) also pays out here.
 */
import { factionHasRule, hasTag } from '../defs';
import { bonus } from '../effects';
import { Colony, ColonyMember, memberDef } from '../entities';
import { Layer, distance } from '../hex';
import { SUGAR } from '../ledger';
import type { World } from '../world';

export const PANTRY_RAID = 1;
/** raids only skim surplus: a colony's last PANTRY_FLOOR sugar can't be stolen */
export const PANTRY_FLOOR = 10;
export const MARCH_PHASE_TURNS = 5;

export const trait = (c: Colony, flag: string) => factionHasRule(c.faction, flag);

export function marchPhase(turn: number): 'statary' | 'nomadic' {
  return Math.floor((turn - 1) / MARCH_PHASE_TURNS) % 2 === 0 ? 'statary' : 'nomadic';
}

export function applyTraitsDawn(world: World): void {
  const alive = world.colonyList().filter((c) => !c.eliminated);
  for (const c of alive) {
    if (trait(c, 'march_cycle')) {
      const phase = marchPhase(world.turn);
      const was = c.flags.nomadic ? 'nomadic' : 'statary';
      c.flags.nomadic = phase === 'nomadic' ? 1 : 0;
      if (phase !== was) {
        world.logEvent({
          kind: 'event', colonies: [c.id],
          text: phase === 'nomadic' ? `${c.faction.name} break camp: Nomadic phase (+1 move, no eggs).` : `${c.faction.name} make camp: Statary phase (extra eggs).`,
        });
      }
    }
    const stash = bonus(c, 'sugar_per_turn');
    if (stash > 0) c.ledger.add(SUGAR, stash, 'pantry');
    if (trait(c, 'pantry_raid')) pantryRaid(world, c, alive);
  }
}

export function atPantry(world: World, m: ColonyMember, rival: Colony): boolean {
  return m.layer === Layer.SURFACE ? distance(m, rival.entrance) <= 1 :
    world.map.get(m, Layer.UNDERGROUND)?.owner === rival.id;
}

function pantryRaid(world: World, c: Colony, alive: Colony[]): void {
  for (const o of alive) {
    if (o.id === c.id) continue;
    const agents = c.living().filter(m => hasTag(memberDef(m), 'infiltrator') && atPantry(world, m, o)).length;
    if (!agents) continue;
    const want = Math.min(agents * PANTRY_RAID, Math.max(0, o.ledger.get(SUGAR) - PANTRY_FLOOR));
    if (want <= 0) continue;
    const got = want - o.ledger.drain(SUGAR, want);
    if (got <= 0) continue;
    c.ledger.add(SUGAR, got, 'pantry raid');
    world.logEvent({ kind: 'event', colonies: [c.id, o.id], text: `${c.faction.name} Crumb Scouts raided ${o.faction.name}' pantry (${Math.round(got)} sugar).` });
  }
}
