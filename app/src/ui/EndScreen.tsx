/** Full-screen win / lose card. */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { World } from '../sim';
import { PROP_SOURCES } from '../render/art';
import { useArmed } from './Sheet';
import { GOLD, INK, MUTED, ui } from './theme';

export function EndScreen({ world, colonyId, onNewGame, onMenu, onView }: { world: World; colonyId: string; onNewGame: () => void; onMenu: () => void; onView: () => void }) {
  const armed = useArmed(600);
  const won = world.winner === colonyId;
  const me = world.colonies[colonyId];
  const winner = world.colonies[world.winner ?? ''];
  const fallen = world.colonyList().filter((c) => c.id !== colonyId && c.eliminated).map((c) => c.faction.name);
  const title = won ? 'Victory!' : world.winner === 'none' ? 'Draw' : 'Defeat';
  const why = won
    ? world.winReason === 'score' ? 'The season ends with your colony on top.' : `Every rival Royal Chamber is yours (${fallen.join(', ')}).`
    : world.winReason === 'score' ? `The season ends with ${winner?.faction.name ?? 'a rival'} ahead.`
      : me.eliminated ? `Your queen has fallen. ${winner?.faction.name ?? 'A rival'} ${winner ? 'take' : 'takes'} the field.` : `${winner?.faction.name ?? 'A rival'} conquered every other colony.`;
  const stats: [string, string | number][] = [
    ['Turns', world.turn - 1], ['Ants at the end', me.living().length], ['Enemies killed', me.stats.kills],
    ['Ants lost', me.stats.losses], ['Food gathered', Math.round(me.stats.food_gathered)], ['Chambers', me.chambers.length], ['Techs', me.research.known.length],
  ];
  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents={armed ? 'auto' : 'box-only'}>
      <Image source={won ? PROP_SOURCES.nest_mound : PROP_SOURCES.brood_pile} style={styles.art} />
      <Text style={[styles.title, { color: won ? GOLD : '#e0574a' }]}>{title}</Text>
      <Text style={styles.why}>{why}</Text>
      <View style={[ui.panel, styles.stats]}>
        {stats.map(([k, v]) => (
          <View key={k} style={styles.row}>
            <Text style={styles.k}>{k}</Text>
            <Text style={styles.v}>{v}</Text>
          </View>
        ))}
      </View>
      <Pressable onPress={onNewGame} style={({ pressed }) => [ui.btn, ui.btnPrimary, styles.btn, pressed && ui.pressed]}><Text style={ui.btnTxt}>New game</Text></Pressable>
      <Pressable onPress={onView} style={({ pressed }) => [ui.btn, styles.btn, pressed && ui.pressed]}><Text style={ui.btnTxt}>View the map</Text></Pressable>
      <Pressable onPress={onMenu} style={({ pressed }) => [ui.btn, styles.btn, pressed && ui.pressed]}><Text style={ui.btnTxt}>Main menu</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: 'rgba(14,10,6,0.94)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  art: { width: 150, height: 150, marginBottom: 4 },
  title: { fontSize: 44, fontWeight: '900', letterSpacing: 1 },
  why: { color: INK, fontSize: 15, textAlign: 'center', marginVertical: 10 },
  stats: { alignSelf: 'stretch', padding: 12, marginBottom: 16 },
  row: { flexDirection: 'row', paddingVertical: 3 },
  k: { color: MUTED, flex: 1, fontSize: 14 },
  v: { color: INK, fontSize: 14, fontWeight: '700' },
  btn: { alignSelf: 'stretch', marginTop: 10, minHeight: 50 },
});
