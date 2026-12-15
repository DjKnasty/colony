/** Shared phone UI look: dark parchment panels, gold trim (matches the map banners). */
import { StyleSheet } from 'react-native';

export const GOLD = '#d8b25a';
export const PANEL = 'rgba(22,16,10,0.95)';
export const INK = '#f3ead8';
export const MUTED = '#b9ab92';
export const RED = '#9b2e22';
export const GREEN = '#4f8a3a';
export const BLUE = '#3a6f9b';

export const ui = StyleSheet.create({
  panel: { backgroundColor: PANEL, borderColor: 'rgba(216,178,90,0.55)', borderWidth: 1.5, borderRadius: 14 },
  h1: { color: GOLD, fontSize: 22, fontWeight: '800' },
  h2: { color: GOLD, fontSize: 16, fontWeight: '700' },
  body: { color: INK, fontSize: 14 },
  small: { color: MUTED, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  btn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: GOLD, justifyContent: 'center', alignItems: 'center', backgroundColor: '#2a1f15' },
  btnTxt: { color: '#fff7e8', fontSize: 15, fontWeight: '700' },
  btnPrimary: { backgroundColor: RED },
  btnGo: { backgroundColor: GREEN },
  btnOff: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
