/** Bottom sheet over the map: dim backdrop (tap to close) + gold-trimmed panel. */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOLD, PANEL, ui } from './theme';

export function Sheet({ title, onClose, children, maxHeight = '78%', footer }: {
  title: string; onClose: () => void; children: React.ReactNode; maxHeight?: `${number}%` | number; footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { maxHeight, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={[ui.row, styles.head]}>
          <Text style={ui.h1}>{title}</Text>
          <View style={{ flex: 1 }} />
          <Pressable onPress={onClose} hitSlop={14} style={styles.x}>
            <Text style={styles.xTxt}>✕</Text>
          </Pressable>
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 8 }}>{children}</ScrollView>
        {footer}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: PANEL, borderTopLeftRadius: 18, borderTopRightRadius: 18,
    borderTopWidth: 1.5, borderColor: GOLD, paddingHorizontal: 14, paddingTop: 12,
  },
  head: { marginBottom: 8 },
  x: { padding: 6 },
  xTxt: { color: GOLD, fontSize: 20 },
});
