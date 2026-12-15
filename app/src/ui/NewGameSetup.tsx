/** New Game setup: pick your faction and how many colonies share the map. */
import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UNIT_SOURCES, unitSpriteKey } from '../render/art';
import { AILevel, AI_LEVELS, DEFAULT_COLONIES, MAX_COLONIES, MIN_COLONIES, ROSTER, factions, makeSeats } from '../sim';
import type { NewGameOptions } from '../state/GameController';
import { useArmed } from './Sheet';
import { GOLD, INK, MUTED, PANEL, ui } from './theme';

export function NewGameSetup({ onStart, onClose }: { onStart: (o: NewGameOptions) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const armed = useArmed();
  const [faction, setFaction] = useState('red_ants');
  const [colonies, setColonies] = useState(DEFAULT_COLONIES);
  const [aiLevel, setAiLevel] = useState<AILevel>('normal');
  const rivals = makeSeats(faction, colonies).slice(1).map((s) => factions[s.faction]);
  const counts: number[] = [];
  for (let n = MIN_COLONIES; n <= MAX_COLONIES; n++) counts.push(n);
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10 }]} pointerEvents={armed ? 'auto' : 'box-only'}>
      <View style={[ui.panel, styles.panel]}>
        <View style={ui.row}>
          <Text style={ui.h1}>New game</Text>
          <View style={{ flex: 1 }} />
          <Pressable onPress={onClose} hitSlop={14} accessibilityLabel="Close"><Text style={styles.x}>✕</Text></Pressable>
        </View>
        <Text style={styles.label}>Colonies on the map</Text>
        <View style={[ui.row, { gap: 8 }]}>
          {counts.map((n) => (
            <Pressable key={n} onPress={() => setColonies(n)} style={({ pressed }) => [ui.btn, styles.count, n === colonies && styles.on, pressed && ui.pressed]}>
              <Text style={ui.btnTxt}>{n}</Text>
              <Text style={styles.countSub}>{n === 2 ? 'duel' : `${n - 1} rivals`}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>AI aggression</Text>
        <View style={[ui.row, { gap: 8 }]}>
          {AI_LEVELS.map((l) => (
            <Pressable key={l} onPress={() => setAiLevel(l)} style={({ pressed }) => [ui.btn, styles.count, l === aiLevel && styles.on, pressed && ui.pressed]}>
              <Text style={ui.btnTxt}>{l[0].toUpperCase() + l.slice(1)}</Text>
              <Text style={styles.countSub}>{AI_BLURB[l]}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Your colony</Text>
        <ScrollView style={{ flexShrink: 1 }}>
          {ROSTER.map((id) => {
            const f = factions[id];
            const on = id === faction;
            return (
              <Pressable key={id} onPress={() => setFaction(id)} style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && ui.pressed]}>
                <Image source={UNIT_SOURCES[unitSpriteKey(id, f.unique_unit || 'soldier') as keyof typeof UNIT_SOURCES]} style={styles.sprite} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}><Text style={{ color: f.color }}>● </Text>{f.name} <Text style={styles.diff}>· {f.leader} · {f.difficulty}</Text></Text>
                  <Text style={styles.tag}>{f.tagline}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={[ui.small, { marginTop: 8 }]}>Rivals (AI): {rivals.map((r) => r.name).join(', ')}</Text>
        <Pressable onPress={() => onStart({ faction, colonies, aiLevel })} style={({ pressed }) => [ui.btn, ui.btnPrimary, styles.start, pressed && ui.pressed]}>
          <Text style={ui.btnTxt}>Start as {factions[faction].name}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const AI_BLURB: Record<AILevel, string> = { easy: 'attacks late', normal: 'standard', hard: 'early raids' };

const styles = StyleSheet.create({
  wrap: { backgroundColor: 'rgba(0,0,0,0.75)', paddingHorizontal: 10, justifyContent: 'center' },
  panel: { padding: 14, backgroundColor: PANEL, maxHeight: '100%' },
  x: { color: GOLD, fontSize: 22, padding: 4 },
  label: { color: MUTED, fontSize: 13, marginTop: 12, marginBottom: 6, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  count: { flex: 1, minHeight: 52 },
  countSub: { color: '#cdbfa8', fontSize: 11 },
  on: { backgroundColor: '#7a2c20', borderColor: GOLD },
  card: { flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(216,178,90,0.25)', marginBottom: 6 },
  cardOn: { borderColor: GOLD, backgroundColor: '#3a2a18' },
  sprite: { width: 52, height: 52, marginRight: 10 },
  name: { color: INK, fontSize: 15, fontWeight: '800' },
  diff: { color: MUTED, fontSize: 12, fontWeight: '400' },
  tag: { color: '#e6dccb', fontSize: 12, marginTop: 2 },
  start: { marginTop: 10, minHeight: 52 },
});
