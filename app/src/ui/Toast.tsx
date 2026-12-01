import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';

/** Brief end-of-turn report ("Turn 4: +2 larvae, 1 Forager hatched"). */
export function Toast({ text, stamp, bottom }: { text: string; stamp: number; bottom: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!text) return;
    a.setValue(0);
    Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(a, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [stamp, text, a]);
  if (!text) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.toast, { bottom, opacity: a }]}>
      <Text style={styles.txt}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(22,16,10,0.92)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(216,178,90,0.6)', paddingHorizontal: 14, paddingVertical: 8, maxWidth: '90%',
  },
  txt: { color: '#f3ead8', fontSize: 13, textAlign: 'center' },
});
