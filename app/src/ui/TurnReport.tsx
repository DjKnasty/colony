/** End-of-turn report: what was gathered, hatched, lost, learned, and what happened on the map. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { KNOWLEDGE, TurnReport, World, researchIdleLine, techs } from '../sim';
import { Sheet } from './Sheet';
import { casteName } from './labels';
import { INK, MUTED, ui } from './theme';

function group(ids: string[]): string {
  const c: Record<string, number> = {};
  for (const x of ids) c[x] = (c[x] ?? 0) + 1;
  return Object.entries(c).map(([k, v]) => `${casteName(k)} ×${v}`).join(', ');
}

export function TurnReportSheet({ world, report, colonyId, onClose }: { world: World; report: TurnReport; colonyId: string; onClose: () => void }) {
  const r = report.colonies[colonyId];
  const flow = r?.flow;
  const net = (k: string) => Math.round(((flow?.income[k] ?? 0) - (flow?.expense[k] ?? 0)) * 10) / 10;
  const lines: [string, string][] = [];
  if (r) {
    lines.push(['🍯🥩 Food', `gathered ${Math.round(r.gathered)}${r.garden ? `, gardens +${r.garden}` : ''} · sugar ${net('sugar') >= 0 ? '+' : ''}${net('sugar')}, protein ${net('protein') >= 0 ? '+' : ''}${net('protein')}`]);
    if (r.laid) lines.push(['🥚 Eggs', `+${r.laid} larvae`]);
    if (r.hatched.length) lines.push(['🐜 Hatched', group(r.hatched)]);
    if (r.died.length) lines.push(['💀 Starved', group(r.died)]);
    for (const t of r.research) lines.push(['💡 Learned', techs[t]?.name ?? t]);
    const idle = researchIdleLine(world.colonies[colonyId]?.research.current ?? '', world.colonies[colonyId]?.ledger.get(KNOWLEDGE) ?? 0);
    if (idle) lines.push(['💡 Research', idle]);
    if (r.besieged) lines.push(['⚠️ Siege', 'Enemies hold your entrance: no food gets in!']);
  }
  const log = report.log.filter((e) => !e.colonies.length || e.colonies.includes(colonyId));
  return (
    <Sheet title={`Turn ${report.turn} report`} onClose={onClose} maxHeight="70%" footer={
      <Pressable onPress={onClose} style={({ pressed }) => [ui.btn, ui.btnPrimary, { marginTop: 8 }, pressed && ui.pressed]}><Text style={ui.btnTxt}>Continue</Text></Pressable>
    }>
      {lines.map(([k, v]) => (
        <View key={k} style={styles.line}>
          <Text style={styles.k}>{k}</Text>
          <Text style={styles.v}>{v}</Text>
        </View>
      ))}
      {log.length > 0 && <Text style={[ui.h2, { marginTop: 10 }]}>On the map</Text>}
      {log.map((e, i) => (
        <Text key={i} style={[styles.log, e.kind === 'battle' && styles.battle]}>{e.kind === 'battle' ? '⚔ ' : e.kind === 'victory' ? '👑 ' : '• '}{e.text}</Text>
      ))}
      <Text style={[ui.h2, { marginTop: 10 }]}>Colonies</Text>
      {world.colonyList().map((c) => (
        <Text key={c.id} style={[styles.log, c.eliminated && { color: MUTED, textDecorationLine: 'line-through' }]}>
          <Text style={{ color: c.faction.color }}>● </Text>{c.faction.name}{c.id === colonyId ? ' (you)' : ''}: {c.eliminated ? 'fallen' : `${c.living().length} ants, ${c.chambers.length} chamber${c.chambers.length === 1 ? '' : 's'}`}
        </Text>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', paddingVertical: 4 },
  k: { color: INK, fontWeight: '700', width: 110, fontSize: 13 },
  v: { color: '#e6dccb', flex: 1, fontSize: 13 },
  log: { color: '#e6dccb', fontSize: 13, marginTop: 4 },
  battle: { color: '#f0b8a0' },
});
