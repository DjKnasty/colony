/** Bottom sheet over the map: dim backdrop (tap to close) + gold-trimmed panel. */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOLD, PANEL, ui } from './theme';

/** false for a short moment after mount: swallow the ghost click of the tap that opened us. */
export function useArmed(ms = 350): boolean {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return armed;
}

export function Sheet({ title, onClose, children, maxHeight = '78%', footer }: {
  title: string; onClose: () => void; children: React.ReactNode; maxHeight?: `${number}%` | number; footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  // Ignore the backdrop for a moment after opening: the tap that opened the sheet
  // (e.g. a map tap) can arrive again as a ghost click and would close it at once.
  // Children (backdrop, buttons) stay untouchable until then.
  const armed = useArmed();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={armed ? 'auto' : 'box-only'}>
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
