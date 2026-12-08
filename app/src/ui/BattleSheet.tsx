/** Combat preview (deterministic, so it's exact) with Attack / Cancel. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BattleResult, World } from '../sim';
import { Sheet } from './Sheet';
import { ODDS_LABEL, casteName } from './labels';
import { INK, MUTED, ui } from './theme';

function losses(l: { caste: string }[]): string {
  if (!l.length) return 'none';
  const c: Record<string, number> = {};
  for (const x of l) c[x.caste] = (c[x.caste] ?? 0) + 1;
  return Object.entries(c).map(([k, v]) => `${casteName(k)} ×${v}`).join(', ');
}

export function BattleSheet({ world, preview, onAttack, onClose }: { world: World; preview: BattleResult; onAttack: () => void; onClose: () => void }) {
  const [label, color] = ODDS_LABEL[preview.odds] ?? ['?', INK];
  const foe = preview.defender ? world.colonies[preview.defender] : null;
  return (
    <Sheet title="Attack?" onClose={onClose} footer={
      <View style={[ui.row, { gap: 10, marginTop: 8 }]}>
        <Pressable onPress={onClose} style={({ pressed }) => [ui.btn, { flex: 1 }, pressed && ui.pressed]}><Text style={ui.btnTxt}>Cancel</Text></Pressable>
        <Pressable onPress={onAttack} style={({ pressed }) => [ui.btn, ui.btnPrimary, { flex: 1 }, pressed && ui.pressed]}><Text style={ui.btnTxt}>⚔ Attack</Text></Pressable>
      </View>
    }>
      <Text style={[styles.odds, { color }]}>{label}</Text>
      <Text style={ui.small}>vs {foe?.faction.name ?? 'enemy'} · one exchange, both sides strike at once. Attacking uses all remaining moves.</Text>
      <View style={styles.box}>
        <Text style={styles.side}>You</Text>
        <Text style={styles.line}>Damage taken: {Math.round(preview.attackerDamage)} of {Math.round(preview.attackerHp)} hp</Text>
        <Text style={styles.line}>Losses: {losses(preview.attackerLosses)}</Text>
      </View>
      <View style={styles.box}>
        <Text style={styles.side}>Them</Text>
        <Text style={styles.line}>Damage taken: {Math.round(preview.defenderDamage)} of {Math.round(preview.defenderHp)} hp</Text>
        <Text style={styles.line}>Losses: {losses(preview.defenderLosses)}</Text>
      </View>
      {preview.advanced && <Text style={styles.note}>Defenders wiped out: your group takes the hex.</Text>}
      {preview.queenKilled && <Text style={[styles.note, { color: '#ffd76a' }]}>👑 Their queen falls: this wins the game!</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  odds: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
  box: { marginTop: 8, padding: 8, borderRadius: 10, backgroundColor: '#2a1f15' },
  side: { color: INK, fontWeight: '800', fontSize: 14, marginBottom: 2 },
  line: { color: '#e6dccb', fontSize: 13 },
  note: { color: '#9fd17f', marginTop: 8, fontSize: 13, fontWeight: '700' },
});
void MUTED;
