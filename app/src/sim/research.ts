/**
 * Research (GDD 8): Founding + Expansion eras from data/techs.json.
 * Knowledge income each COLONY phase = 2 + 1 per 6 population + scouts'
 * knowledge_per_turn. It pours into the current tech; with nothing picked it
 * banks in the ledger and pours in once you pick one.
 */
import { TECH_ORDER, TechDef, casteExtra, techs } from './defs';
import { Colony, memberDef } from './entities';
import { KNOWLEDGE } from './ledger';
import { OrderResult, registerOrder } from './orders';
import type { World } from './world';

/** Null when a tech is queued or nothing is banked. Does not spend knowledge or pick a tech. */
export function researchIdleLine(currentTechId: string, knowledge: number): string | null {
  if (currentTechId || knowledge <= 0) return null;
  return `Research idle: ${Math.floor(knowledge)} banked. Open Tech.`;
}

export function knowledgePerTurn(c: Colony): number {
  const living = c.living();
  let k = 2 + Math.floor(living.length / 6);
  for (const m of living) k += casteExtra<number>(memberDef(m), 'knowledge_per_turn', 0);
  return k;
}

export function techAvailable(c: Colony, t: TechDef): boolean {
  if (c.knows(t.id)) return false;
  if (t.faction && t.faction !== c.factionId) return false;
  return t.requires.every((r) => c.knows(r));
}

/** All techs this colony could ever research, in tree order, with status. */
export function techList(c: Colony): { tech: TechDef; status: 'known' | 'current' | 'available' | 'locked' }[] {
  return TECH_ORDER.map((id) => techs[id])
    .filter((t) => !t.faction || t.faction === c.factionId)
    .map((t) => ({
      tech: t,
      status: c.knows(t.id) ? 'known' : c.research.current === t.id ? 'current' : techAvailable(c, t) ? 'available' : 'locked',
    }));
}

export function setResearch(c: Colony, techId: string): OrderResult {
  const t = techs[techId];
  if (!t) return { ok: false, error: 'unknown tech' };
  if (!techAvailable(c, t)) return { ok: false, error: 'not available' };
  if (c.research.current !== techId) {
    c.research.current = techId;
    c.research.progress = 0;
  }
  return { ok: true };
}

/** Returns tech ids completed this turn. */
export function advanceResearch(world: World): Record<string, string[]> {
  const done: Record<string, string[]> = {};
  for (const c of world.colonyList()) {
    if (c.eliminated) continue;
    c.ledger.add(KNOWLEDGE, knowledgePerTurn(c), 'research');
    done[c.id] = pourKnowledge(c);
  }
  return done;
}

export function pourKnowledge(c: Colony): string[] {
  const done: string[] = [];
  const t = techs[c.research.current];
  if (!t) return done;
  const need = t.cost - c.research.progress;
  const put = Math.min(need, c.ledger.get(KNOWLEDGE));
  c.ledger.amounts[KNOWLEDGE] = c.ledger.get(KNOWLEDGE) - put;
  c.research.progress += put;
  if (c.research.progress >= t.cost - 1e-6) {
    c.research.known.push(t.id);
    c.research.current = '';
    c.research.progress = 0;
    c.stats.techs += 1;
    done.push(t.id);
  }
  return done;
}

registerOrder('set_research', (_w, c, p) => {
  const r = setResearch(c, String(p.tech ?? ''));
  if (r.ok) pourKnowledge(c);
  return r;
});
