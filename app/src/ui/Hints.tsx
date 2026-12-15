/** First-turn tips for playtesters: one card per early turn, dismissible, "Hide tips" turns them off for the match. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOLD, INK, PANEL } from './theme';

export const HINTS: Record<number, string> = {
  1: 'Welcome! Gatherers forage by themselves. Tap a stack of your units, then a highlighted hex to move it. ⬇ Nest shows your tunnels.',
  2: 'Open 🐜 Nest to raise brood (gatherers for food, fighters for war) and dig/build. 💡 Tech picks research.',
  3: 'Win by taking every rival Royal Chamber. Tap a red-ringed enemy to see battle odds first. ☰ Menu has bug-report info.',
  5: 'Tip: a rival with no army nearby is an easy target, but keep a few fighters home: AIs raid undefended nests.',
};

export function Hints({ turn, off, closed, onClose, onHide }: { turn: number; off: boolean; closed: number; onClose: (turn: number) => void; onHide: () => void }) {
  const insets = useSafeAreaInsets();
  const text = HINTS[turn];
  if (off || !text || closed === turn) return null;
  return (
    <View style={[styles.card, { bottom: insets.bottom + 132 }]} accessibilityLabel="Tip">
      <Text style={styles.txt}>💬 {text}</Text>
      <View style={styles.row}>
        <Pressable onPress={onHide} hitSlop={8}><Text style={styles.link}>Hide tips</Text></Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => onClose(turn)} hitSlop={8} style={styles.ok}><Text style={styles.okTxt}>Got it</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 10, right: 10, padding: 10, borderRadius: 12, backgroundColor: PANEL, borderWidth: 1.5, borderColor: GOLD },
  txt: { color: INK, fontSize: 14, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  link: { color: '#cdbfa8', fontSize: 13, textDecorationLine: 'underline' },
  ok: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, backgroundColor: '#7a2c20', borderWidth: 1, borderColor: GOLD },
  okTxt: { color: '#fff7e8', fontWeight: '700' },
});
