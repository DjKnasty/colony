/** Display names + emoji glyphs for UI chips (map art stays sprite-based). */
import { CASTE_LABEL } from '../render/art';

export const casteName = (id: string) => CASTE_LABEL[id] ?? id;

/** "1 rival", "0 rivals", "2 rivals". Plural defaults to singular + s. */
export function countNoun(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export const CHAMBER_ICON: Record<string, string> = {
  royal_chamber: '👑', granary: '🌾', nursery: '🥚', fungus_garden: '🍄', raft_chamber: '🛶', guard_post: '🛡️',
  pantry_satellite: '🍯', venom_gallery: '🧪',
};
export const JOB_LABEL: Record<string, string> = {
  forage: 'Foraging', muster: 'Mustering', explore: 'Exploring', guard: 'Guarding', nurse: 'In the nest', hold: 'Holding',
};
export const RES_ICON: Record<string, string> = { sugar: '🍯', protein: '🥩', material: '🍂', larvae: '🥚', knowledge: '💡' };

export function costText(cost: Record<string, number | undefined>): string {
  return Object.entries(cost)
    .filter(([, v]) => v)
    .map(([k, v]) => `${RES_ICON[k] ?? k}${v}`)
    .join(' ');
}

export const ODDS_LABEL: Record<string, [string, string]> = {
  decisive: ['Decisive victory', '#7fd36b'],
  favorable: ['Favorable', '#b6d96b'],
  even: ['Even fight', '#e8c75a'],
  risky: ['Risky', '#e89a4a'],
  bad: ['Losing fight', '#e0574a'],
};
