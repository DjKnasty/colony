/**
 * ArtLibrary: maps game data -> bundled art (assets/art/*), port of scenes/map/art_library.gd.
 * Everything is required statically so Metro bundles it for Expo Go and web.
 */
export const TERRAIN_SOURCES = {
  bedrock: require('../../assets/art/terrain/bedrock.jpg'),
  clay: require('../../assets/art/terrain/clay.jpg'),
  grass: require('../../assets/art/terrain/grass.jpg'),
  leaf_litter: require('../../assets/art/terrain/leaf_litter.jpg'),
  meadow: require('../../assets/art/terrain/meadow.jpg'),
  pebbles: require('../../assets/art/terrain/pebbles.jpg'),
  roots: require('../../assets/art/terrain/roots.jpg'),
  sand: require('../../assets/art/terrain/sand.jpg'),
  soil: require('../../assets/art/terrain/soil.jpg'),
  tunnel: require('../../assets/art/terrain/tunnel.jpg'),
  water: require('../../assets/art/terrain/water.jpg'),
} as const;

export const UNIT_SOURCES = {
  red_ants_queen: require('../../assets/art/units/red_ants_queen.png'),
  red_ants_worker: require('../../assets/art/units/red_ants_worker.png'),
  red_ants_soldier: require('../../assets/art/units/red_ants_soldier.png'),
  red_ants_scout: require('../../assets/art/units/red_ants_scout.png'),
  leafcutters_queen: require('../../assets/art/units/leafcutters_queen.png'),
  leafcutters_worker: require('../../assets/art/units/leafcutters_worker.png'),
  leafcutters_soldier: require('../../assets/art/units/leafcutters_soldier.png'),
  leafcutters_scout: require('../../assets/art/units/leafcutters_scout.png'),
  // recolored from the Red Ant set by scripts/recolor_units.py
  sugar_ants_queen: require('../../assets/art/units/sugar_ants_queen.png'),
  sugar_ants_worker: require('../../assets/art/units/sugar_ants_worker.png'),
  sugar_ants_soldier: require('../../assets/art/units/sugar_ants_soldier.png'),
  sugar_ants_scout: require('../../assets/art/units/sugar_ants_scout.png'),
  army_ants_queen: require('../../assets/art/units/army_ants_queen.png'),
  army_ants_worker: require('../../assets/art/units/army_ants_worker.png'),
  army_ants_soldier: require('../../assets/art/units/army_ants_soldier.png'),
  army_ants_scout: require('../../assets/art/units/army_ants_scout.png'),
  bullet_ants_queen: require('../../assets/art/units/bullet_ants_queen.png'),
  bullet_ants_worker: require('../../assets/art/units/bullet_ants_worker.png'),
  bullet_ants_soldier: require('../../assets/art/units/bullet_ants_soldier.png'),
  bullet_ants_scout: require('../../assets/art/units/bullet_ants_scout.png'),
} as const;

export const PROP_SOURCES = {
  brood_pile: require('../../assets/art/props/brood_pile.png'),
  nest_mound: require('../../assets/art/props/nest_mound.png'),
  node_material: require('../../assets/art/props/node_material.png'),
  node_protein: require('../../assets/art/props/node_protein.png'),
  node_sugar: require('../../assets/art/props/node_sugar.png'),
} as const;

export const FONT_SOURCE = require('../../assets/fonts/BarlowCondensed-SemiBold.ttf');

/** Texture pixel size (all terrain textures are 512^2). */
export const TERRAIN_TEX_PX = 512;

/** caste id -> [sprite caste, scale relative to a worker] */
export const CASTE_SPRITES: Record<string, [string, number]> = {
  queen: ['queen', 1.8],
  worker: ['worker', 1.0],
  minim: ['worker', 0.72],
  media_cutter: ['worker', 1.12],
  soldier: ['soldier', 1.22],
  ember_swarm: ['soldier', 0.95],
  scout: ['scout', 0.95],
  crumb_scout: ['scout', 0.7],
  fanged_soldier: ['soldier', 1.3],
  bullet_striker: ['soldier', 1.4],
};

/**
 * Per-faction size overrides (real biology, docs/biology-brief.md): fire ant
 * workers vary only ~2-6 mm with no discrete soldier caste, while Atta runs
 * from tiny minims to huge-headed majors.
 */
export const FACTION_SCALE: Record<string, Record<string, number>> = {
  red_ants: { soldier: 1.15, minim: 0.75 },
  leafcutters: { soldier: 1.45, minim: 0.6, media_cutter: 1.1 },
  sugar_ants: { worker: 0.85, soldier: 1.05, minim: 0.65, queen: 1.6 },
  army_ants: { worker: 0.95, minim: 0.65 },
  bullet_ants: { worker: 1.2, soldier: 1.3, minim: 0.85, scout: 1.1 },
};

export const CASTE_PRIORITY: Record<string, number> = {
  queen: 0, bullet_striker: 1, fanged_soldier: 1, soldier: 1, ember_swarm: 2, media_cutter: 3, worker: 4, crumb_scout: 5, scout: 5, minim: 6,
};
export const CASTE_LABEL: Record<string, string> = {
  queen: 'Queen', worker: 'Forager', replete: 'Replete', minim: 'Minim', soldier: 'Major',
  scout: 'Scout', ember_swarm: 'Ember', media_cutter: 'Cutter',
  crumb_scout: 'Crumb', fanged_soldier: 'Fanged', bullet_striker: 'Striker',
};

export function unitSpriteKey(factionId: string, casteId: string): string {
  const sprite = (CASTE_SPRITES[casteId] ?? ['worker', 1])[0];
  const k = `${factionId}_${sprite}`;
  return k in UNIT_SOURCES ? k : `red_ants_${sprite}`; // unknown faction: borrow Fire Ants art
}

export function unitScale(casteId: string, factionId = ''): number {
  const over = FACTION_SCALE[factionId];
  if (over && casteId in over) return over[casteId];
  return (CASTE_SPRITES[casteId] ?? ['worker', 1])[1];
}

export const RESOURCE_ICONS = {
  sugar: PROP_SOURCES.node_sugar,
  protein: PROP_SOURCES.node_protein,
  material: PROP_SOURCES.node_material,
  larvae: PROP_SOURCES.brood_pile,
} as const;
