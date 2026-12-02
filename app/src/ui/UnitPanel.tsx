/**
 * Compact unit panel for the selected own group: caste chips (tap to include /
 * leave behind), moves left, job, and action buttons. Movement and attacks
 * happen on the map (lit hexes = move, red hexes = attack).
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ColonyMember, HexOnLayer, caste, jobOf, maxMP, memberDef } from '../sim';
import type { Colony } from '../sim';
import { UNIT_SOURCES, unitSpriteKey } from '../render/art';
import { broodLabel } from './BroodRaidSheet';
import { JOB_LABEL, casteName } from './labels';
import { GOLD, INK, MUTED, PANEL, ui } from './theme';

export function UnitPanel({ colony, members, castes, onToggleCaste, onBroodOrders, onJob, onTrail, trailsKnown, mp, nReach, nTargets, at }: {
  colony: Colony; members: ColonyMember[]; castes: string[] | null; onToggleCaste: (id: string) => void;
  onBroodOrders?: () => void;
  onJob: (job: string) => void; onTrail: (on: boolean) => void; trailsKnown: boolean; mp: number; nReach: number; nTargets: number; at: HexOnLayer;
}) {
  const by: Record<string, ColonyMember[]> = {};
  for (const m of members) (by[m.caste] ??= []).push(m);
  const order = Object.keys(by).sort((a, b) => caste(b).hp - caste(a).hp);
  const active = members.filter((m) => maxMP(m) > 0 && (!castes || castes.includes(m.caste)));
  const hp = active.reduce((s, m) => s + m.hp, 0);
  const mx = active.reduce((s, m) => s + memberDef(m).hp, 0);
  const jobs = [...new Set(active.map(jobOf))];
  const rallies = [...new Set(active.flatMap(m => m.data.rally ? [`(${m.data.rally.to.q}, ${m.data.rally.to.r})`] : []))];
  const statuses = [...new Set(active.map(m => m.data.rally ? 'Rallying' : JOB_LABEL[jobOf(m)]))];
  const trail = active.some((m) => m.data.trail);
  const gatherers = active.some((m) => memberDef(m).role === 'worker');
  const loads = new Map<string, number>();
  for (const m of active) {
    if (m.data.broodCargo) {
      loads.set(`${m.id} · ${broodLabel(m.data.broodCargo)}`, 1);
      continue;
    }
    if (memberDef(m).role !== 'worker') continue;
    const cargo = m.data.cargo;
    const load = cargo ? `${cargo.amount} ${cargo.resource === 'sugar' ? 'honeydew' : cargo.resource}` : 'empty';
    const label = `${casteName(m.caste)} · ${load}`;
    loads.set(label, (loads.get(label) ?? 0) + 1);
  }
  const hint = active.length === 0
    ? 'The queen never leaves the Royal Chamber. Pick other castes to move.'
    : mp <= 0 ? 'No moves left this turn.'
    : `${nReach ? 'Tap a lit hex to move' : 'Nowhere to move'}${nTargets ? ' · tap a red hex to attack' : ''}`;
  return (
    <View style={[styles.wrap, ui.panel]}>
      <View style={[ui.row, { flexWrap: 'wrap' }]}>
        {order.map((id) => {
          const on = maxMP(by[id][0]) > 0 && (!castes || castes.includes(id));
          return (
            <Pressable key={id} onPress={() => onToggleCaste(id)} style={[styles.chip, !on && styles.chipOff]} accessibilityLabel={`${casteName(id)} ${by[id].length}`}>
              <Image source={UNIT_SOURCES[unitSpriteKey(colony.factionId, id) as keyof typeof UNIT_SOURCES]} style={styles.icon} />
              <Text style={styles.chipTxt}>{casteName(id)} ×{by[id].length}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.status}>
        {active.length ? `${Number(mp.toFixed(2))} move${mp === 1 ? '' : 's'} · ${statuses.join('/')} · HP ${Math.round((100 * hp) / Math.max(mx, 1))}%${trail ? ' · laying trail' : ''}` : 'Royal Chamber'}
        {at.layer === 1 ? ' · underground' : ''}
      </Text>
      {rallies.length > 0 && <View style={ui.row}>
        <Text style={styles.hint}>Rallying to {rallies.join(', ')}</Text>
        <Btn label="Hold here" onPress={() => onJob('hold')} />
      </View>}
      {loads.size > 0 && <Text style={styles.hint}>Cargo: {[...loads].map(([load, n]) => `${n} × ${load}`).join(' / ')}</Text>}
      <Text style={styles.hint}>{hint}</Text>
      {active.length > 0 && (
        <View style={[ui.row, { marginTop: 8, gap: 8, flexWrap: 'wrap' }]}>
          {onBroodOrders && <Btn label={active.some(m => m.data.broodCargo) ? 'Carried brood' : 'Raid brood'} onPress={onBroodOrders} />}
          {gatherers && <Btn label="Forage" on={jobs.includes('forage')} onPress={() => onJob('forage')} />}
          {gatherers && <Btn label="Tend" on={jobs.includes('tend')} onPress={() => onJob('tend')} />}
          <Btn label="Guard" on={jobs.includes('guard')} onPress={() => onJob('guard')} />
          <Btn label={trailsKnown ? (trail ? 'Trail ✓' : 'Trail') : 'Trail 🔒'} on={trail} dim={!trailsKnown} onPress={() => onTrail(!trail)} />
        </View>
      )}
    </View>
  );
}

function Btn({ label, on, onPress, disabled, dim }: { label: string; on?: boolean; onPress: () => void; disabled?: boolean; dim?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [ui.btn, styles.btn, on && styles.btnOn, (disabled || dim) && ui.btnOff, pressed && ui.pressed]}>
      <Text style={ui.btnTxt}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 8, marginBottom: 6, padding: 10, backgroundColor: PANEL },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 3, marginRight: 6, marginBottom: 4, borderRadius: 8, borderWidth: 1, borderColor: GOLD, backgroundColor: '#3a2a1a' },
  chipOff: { opacity: 0.35, borderColor: MUTED },
  chipTxt: { color: INK, fontSize: 13, fontWeight: '600' },
  icon: { width: 22, height: 22, marginRight: 3 },
  status: { color: INK, fontSize: 13, marginTop: 2 },
  hint: { color: MUTED, fontSize: 12, marginTop: 2 },
  btn: { flex: 1, minHeight: 40, paddingHorizontal: 6 },
  btnOn: { backgroundColor: '#5a4220' },
});
