/** Title screen: Continue (if there's an autosave), New Game, How to play. */
import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PROP_SOURCES, UNIT_SOURCES } from '../render/art';
import { GOLD, INK, MUTED, PANEL, ui } from './theme';

export interface SaveInfo { turn: number; faction: string; over: boolean }

export function MainMenu({ save, onContinue, onNew }: { save: SaveInfo | null; onContinue: () => void; onNew: () => void }) {
  const insets = useSafeAreaInsets();
  const [help, setHelp] = useState(false);
  return (
    <View style={[styles.root, { paddingTop: insets.top + 30, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.hero}>
        <Image source={PROP_SOURCES.nest_mound} style={styles.mound} />
        <Image source={UNIT_SOURCES.red_ants_soldier} style={[styles.ant, { left: 30, top: 100, transform: [{ rotate: '-20deg' }] }]} />
        <Image source={UNIT_SOURCES.leafcutters_soldier} style={[styles.ant, { right: 26, top: 92, transform: [{ rotate: '200deg' }] }]} />
      </View>
      <Text style={styles.title}>COLONY</Text>
      <Text style={styles.sub}>Red Ants vs. Leafcutters</Text>
      <View style={{ flex: 1 }} />
      {save && !save.over && (
        <Pressable onPress={onContinue} style={({ pressed }) => [ui.btn, ui.btnPrimary, styles.btn, pressed && ui.pressed]}>
          <Text style={ui.btnTxt}>Continue</Text>
          <Text style={styles.btnSub}>{save.faction} · turn {save.turn}</Text>
        </Pressable>
      )}
      <Pressable onPress={onNew} style={({ pressed }) => [ui.btn, (!save || save.over) && ui.btnPrimary, styles.btn, pressed && ui.pressed]}>
        <Text style={ui.btnTxt}>New game</Text>
        <Text style={styles.btnSub}>You: Red Ants (Queen Ember) · AI: Leafcutters</Text>
      </Pressable>
      <Pressable onPress={() => setHelp(true)} style={({ pressed }) => [ui.btn, styles.btn, pressed && ui.pressed]}>
        <Text style={ui.btnTxt}>How to play</Text>
      </Pressable>
      {help && (
        <View style={[StyleSheet.absoluteFill, styles.helpWrap, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
          <View style={[ui.panel, styles.help]}>
            <Text style={ui.h1}>How to play</Text>
            <ScrollView style={{ marginTop: 8 }}>
              {HELP.map(([h, t]) => (
                <Text key={h} style={styles.helpLine}><Text style={styles.helpH}>{h} </Text>{t}</Text>
              ))}
            </ScrollView>
            <Pressable onPress={() => setHelp(false)} style={({ pressed }) => [ui.btn, ui.btnPrimary, { marginTop: 10 }, pressed && ui.pressed]}><Text style={ui.btnTxt}>Got it</Text></Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const HELP: [string, string][] = [
  ['Goal.', 'Kill the Leafcutter queen in her Royal Chamber (go down through their mound). If your queen dies, you lose.'],
  ['Map.', 'Drag to pan, pinch to zoom. "⬇ Nest" flips to the underground layer, where tunnels and chambers are.'],
  ['Ants.', 'Tap a group to select it. Lit hexes = move, red hexes = attack (you get an exact preview first). Tap caste chips to leave some behind.'],
  ['Jobs.', 'Foragers gather food on their own. Forage / Guard set what a group does when you leave it alone. Trail lays scent (after Pheromone Trails): moving on your trail costs half.'],
  ['Nest.', 'Raise larvae into castes, build chambers (Granary, Nursery, Raft Chamber, Guard Post), and dig tunnels. Nurses at home do the work.'],
  ['Food.', 'Everyone eats sugar/protein every turn. Run dry and ants starve. Enemies on your entrance block food from getting in.'],
  ['Combat.', 'Ember Swarms get +1 attack per other friendly group next to the target, so surround! Atta Majors are a heavy wall. In tunnels only 8 ants per side fit.'],
  ['Events.', 'Floods hurt nests without a Raft Chamber. Parasitic flies sting unescorted foragers (Minims escort).'],
];

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14100b', alignItems: 'center', paddingHorizontal: 24 },
  hero: { width: 260, height: 190, alignItems: 'center', justifyContent: 'center' },
  mound: { width: 200, height: 200 },
  ant: { position: 'absolute', width: 80, height: 80 },
  title: { color: GOLD, fontSize: 52, fontWeight: '900', letterSpacing: 8, marginTop: 6 },
  sub: { color: MUTED, fontSize: 16, marginTop: 2 },
  btn: { alignSelf: 'stretch', minHeight: 58, marginTop: 12 },
  btnSub: { color: '#e6dccb', fontSize: 12, marginTop: 2 },
  helpWrap: { backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 14, justifyContent: 'center' },
  help: { padding: 16, maxHeight: '100%', backgroundColor: PANEL },
  helpLine: { color: INK, fontSize: 14, marginBottom: 8, lineHeight: 19 },
  helpH: { color: GOLD, fontWeight: '800' },
});
