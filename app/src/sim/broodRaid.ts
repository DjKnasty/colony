import { caste } from './defs';
import { BroodCargo, Colony, ColonyMember, isAlive } from './entities';
import { Layer, eq, key } from './hex';
import { maxMP } from './movement';
import { nestDistricts } from './nest';
import { registerOrder } from './orders';
import { queueCocoon, removeNestProject } from './production';
import type { World } from './world';

function broodChamber(w: World, m: ColonyMember) {
  if (m.layer !== Layer.UNDERGROUND) return undefined;
  const tile = w.map.get(m, m.layer);
  return tile?.f === 'chamber' && (tile.chamber === 'royal_chamber' || tile.chamber === 'nursery') ? tile : undefined;
}

/** Each choice identifies a visible individual, even when several cocoons share a tile. */
export function raidTargets(w: World, raider: Colony, unit: ColonyMember): BroodCargo[] {
  const tile = broodChamber(w, unit);
  const victim = tile && w.colonies[tile.owner];
  if (!victim || victim.eliminated || victim === raider) return [];
  const larvae: BroodCargo[] = victim.ledger.larvae.filter(l => eq(l, unit))
    .map(l => ({ victim: victim.id, broodId: l.id, kind: 'larva' }));
  const gate = nestDistricts(w, victim).get(key(unit));
  for (const p of gate?.projects ?? []) {
    if (p.cocoon && eq(p.site, unit) && !caste(p.cocoon.caste).training_chamber) {
      larvae.push({ victim: victim.id, broodId: p.cocoon.larva.id, kind: 'cocoon', caste: p.cocoon.caste });
    }
  }
  return larvae;
}

export function raidReason(w: World, unit: ColonyMember) {
  if (!isAlive(unit) || maxMP(unit) <= 0) return 'Choose a living mobile unit';
  if (unit.data.lastBroodRaid === w.turn) return 'This unit already raided this turn';
  if (unit.data.cargo || unit.data.shipment || unit.data.broodCargo) return 'Carrier already loaded';
  return '';
}

registerOrder('raid_brood', (w, colony, p) => {
  const unit = colony.living().find(m => m.id === p.carrier);
  if (!unit) return { ok: false, error: 'Choose your carrier' };
  const reason = raidReason(w, unit);
  if (reason) return { ok: false, error: reason };
  const target = raidTargets(w, colony, unit).find(b => b.victim === p.victim && b.broodId === p.broodId && b.kind === p.kind);
  if (!target) return { ok: false, error: 'Choose brood in the enemy chamber occupied by this unit' };
  const victim = w.colonies[target.victim];
  if (target.kind === 'larva') {
    victim.ledger.takeLarva(target.broodId);
  } else {
    const gate = nestDistricts(w, victim).get(key(unit))!;
    const index = gate.projects!.findIndex(project => project.cocoon?.larva.id === target.broodId);
    removeNestProject(w, victim, gate, index);
  }
  unit.data.broodCargo = target;
  unit.data.lastBroodRaid = w.turn;
  unit.data.job = 'hold';
  delete unit.data.rally;
  unit.target = '';
  return { ok: true };
});

registerOrder('deliver_brood', (w, colony, p) => {
  const unit = colony.living().find(m => m.id === p.carrier);
  const cargo = unit?.data.broodCargo;
  if (!unit || !cargo) return { ok: false, error: 'Choose a carrier holding brood' };
  if (broodChamber(w, unit)?.owner !== colony.id || !nestDistricts(w, colony).has(key(unit))) {
    return { ok: false, error: 'Move the carrier into an owned Royal Chamber or Nursery' };
  }
  if (cargo.kind === 'cocoon' && colony.faction.castes.includes(cargo.caste)) {
    const queued = queueCocoon(w, colony, cargo.caste, { delivery: unit });
    if (!queued.ok) return queued;
  } else {
    if (colony.ledger.larvae.length >= colony.larvaeCap) return { ok: false, error: 'No room for another larva' };
    colony.ledger.lay(unit);
  }
  delete unit.data.broodCargo;
  return { ok: true };
});

registerOrder('abandon_brood', (_w, colony, p) => {
  const unit = colony.living().find(m => m.id === p.carrier);
  if (!unit?.data.broodCargo) return { ok: false, error: 'Choose a carrier holding brood' };
  delete unit.data.broodCargo;
  return { ok: true };
});
