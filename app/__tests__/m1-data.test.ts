import {
  Layer, buildableChambers, caste, chamberSites, effArmor, faction, factions, militaryLine,
  newMatch, worldFromJSONString, worldToJSONString,
} from '../src/sim';

describe('December military lines', () => {
  test('playable signature T1s reuse their species’ existing soldier castes', () => {
    expect(faction('red_ants').name).toBe('Fire Ants');
    for (const [id, unit] of [
      ['red_ants', 'ember_swarm'], ['army_ants', 'fanged_soldier'], ['bullet_ants', 'bullet_striker'],
    ]) {
      const species = faction(id);
      expect(species.signature_line.tiers[0]).toEqual({ caste: unit });
      expect(species.castes).toContain(unit);
      expect(caste(unit)).toMatchObject({ faction: id, role: 'soldier' });
    }
    expect(faction('army_ants').signature_line).toMatchObject({ role: 'striker', style: 'raider' });
  });

  test('planned signature fighters preserve the existing worker and scout roles', () => {
    expect(militaryLine(faction('leafcutters'), 'ranged').tiers[0]).toEqual({ name: 'Leaf Slinger' });
    expect(militaryLine(faction('sugar_ants'), 'swarm').tiers[0]).toEqual({ name: 'Sugar Soldier' });
    expect(caste(faction('leafcutters').unique_unit).role).toBe('worker');
    expect(caste(faction('sugar_ants').unique_unit).role).toBe('scout');
  });

  test('each species resolves its signature and all three standard roles', () => {
    for (const species of Object.values(factions)) {
      for (const role of ['swarm', 'heavy', 'striker', 'ranged'] as const) {
        const line = militaryLine(species, role);
        expect(line.role).toBe(role);
        if (role === species.signature_line.role) expect(line).toBe(species.signature_line);
        else expect(line.tiers).toHaveLength(3);
      }
    }
  });
});

describe('M1 save compatibility', () => {
  test('a pre-M1 save restores zero balances and an ordinary tunnel in place of a Guard Post', () => {
    const original = newMatch(71);
    const colony = original.colonies.col1;
    const site = { ...chamberSites(original, colony)[0], layer: Layer.UNDERGROUND };
    const old = original.toJSON();
    for (const entry of old.colonies) {
      delete entry.ledger.amounts.secretions;
      delete entry.ledger.amounts.genome;
    }
    old.colonies.find(c => c.id === colony.id)!.chambers.push('guard_post');
    const tile = old.map.underground.find(t => t.q === site.q && t.r === site.r)!;
    tile.f = 'chamber';
    tile.chamber = 'guard_post';

    const loaded = worldFromJSONString(JSON.stringify(old))!;
    for (const c of loaded.colonyList()) {
      expect(c.ledger.totals()).toMatchObject({ secretions: 0, genome: 0 });
      expect(buildableChambers(c).map(o => o.id)).not.toContain('guard_post');
    }
    const restored = loaded.colonies[colony.id];
    expect(restored.chambers).toEqual(colony.chambers);
    expect(chamberSites(loaded, restored)).toContainEqual(expect.objectContaining(site));
    for (const at of [site, { ...colony.entrance, layer: Layer.SURFACE }]) {
      expect(effArmor(loaded, restored, restored.queen()!, at, true))
        .toBe(effArmor(original, colony, colony.queen()!, at, true));
    }
    expect(worldToJSONString(loaded)).toBe(worldToJSONString(original));
  });

  test('nonzero secretions and genome survive a complete world round trip', () => {
    const world = newMatch(17);
    world.colonies.col1.ledger.add('secretions', 4.5);
    world.colonies.col1.ledger.add('genome', 9);
    const saved = worldToJSONString(world);
    const loaded = worldFromJSONString(saved)!;
    expect(loaded.colonies.col1.ledger.totals()).toMatchObject({ secretions: 4.5, genome: 9 });
    expect(worldToJSONString(loaded)).toBe(saved);
  });
});
