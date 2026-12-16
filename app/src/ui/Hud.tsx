/**
 * Phone HUD: top bar (turn, resources, research), bottom bar (layer toggle,
 * selection info, End Turn), floating Nest / Research buttons.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hex, KNOWLEDGE, Layer, PROTEIN, SUGAR, World, biomes, chambers, foodCap, knowledgePerTurn, techs } from '../sim';
import { upkeepLabel, upkeepMultiplier } from '../sim/systems/upkeep';
import { CASTE_LABEL, RESOURCE_ICONS } from '../render/art';
import { CHAMBER_ICON, countNoun } from './labels';
import { GOLD, INK, MUTED, PANEL, ui } from './theme';

const BIOME_LABEL: Record<string, string> = {
  grass: 'Grass', leaf_litter: 'Leaf litter', rock_flat: 'Pebble flat', flower_meadow: 'Meadow',
  puddle: 'Puddle', soil: 'Soil', clay: 'Clay', sand: 'Sand', root_tangle: 'Roots',
  bedrock: 'Bedrock', bare_soil: 'Bare soil', tunnel: 'Tunnel', groundwater: 'Groundwater',
};

export function TopBar({ world, colonyId, resolving, onMenu, onTech }: { world: World; colonyId: string; resolving: boolean; onMenu: () => void; onTech: () => void }) {
  const insets = useSafeAreaInsets();
  const c = world.colonies[colonyId];
  const cap = foodCap(c);
  const res: [keyof typeof RESOURCE_ICONS, number, number | null][] = [
    ['sugar', c.ledger.get(SUGAR), cap], ['protein', c.ledger.get(PROTEIN), cap],
    ['material', c.ledger.get('material'), null], ['larvae', c.ledger.get('larvae'), c.larvaeCap],
  ];
  const cur = techs[c.research.current];
  const mult = upkeepMultiplier(c, false);
  const need = c.upkeepPerTurn();
  const dawn = upkeepLabel((need[SUGAR] ?? 0) * mult, (need[PROTEIN] ?? 0) * mult);
  return (
    <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
      <View style={ui.row}>
        <Text style={styles.turn}>Turn {world.turn}</Text>
        <Text style={styles.faction} numberOfLines={1}>{c.faction.name} · pop {c.living().length}{c.flags.nomadic ? ' · marching' : ''} · {countNoun(world.colonyList().filter((o) => o.id !== c.id && !o.eliminated).length, 'rival')}</Text>
        <View style={{ flex: 1 }} />
        {resolving && <Text style={styles.phase}>Resolving…</Text>}
        <Pressable onPress={onMenu} hitSlop={12} style={styles.menuBtn} accessibilityLabel="Menu">
          <Text style={styles.menuTxt}>☰</Text>
        </Pressable>
      </View>
      <View style={[ui.row, { marginTop: 3 }]}>
        {res.map(([k, v, mx]) => (
          <View key={k} style={styles.chip} accessibilityLabel={`${k} ${Math.floor(v)}`}>
            <Image source={RESOURCE_ICONS[k]} style={styles.icon} />
            <Text style={[styles.chipTxt, mx !== null && v >= mx - 0.01 && styles.full]}>{Math.floor(v)}</Text>
          </View>
        ))}
        <Pressable onPress={onTech} style={styles.tech} accessibilityLabel="Research">
          <Text style={styles.techTxt} numberOfLines={1}>
            💡 {cur ? `${Math.floor(c.research.progress)}/${cur.cost}` : `${Math.floor(c.ledger.get(KNOWLEDGE))}`}
            <Text style={styles.techSub}> +{knowledgePerTurn(c)}</Text>
          </Text>
          {cur ? <View style={styles.bar}><View style={[styles.barFill, { width: `${(100 * c.research.progress) / cur.cost}%` }]} /></View>
            : <Text style={styles.pick}>pick tech</Text>}
        </Pressable>
      </View>
      <Text style={styles.dawn} accessibilityLabel={dawn}>{dawn}</Text>
    </View>
  );
}

export function BottomBar({ layer, onToggleLayer, onEndTurn, resolving, info, endLabel }: {
  layer: Layer; onToggleLayer: () => void; onEndTurn: () => void; resolving: boolean; info: string; endLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <Pressable onPress={onToggleLayer} style={({ pressed }) => [styles.btn, styles.layerBtn, pressed && ui.pressed]} accessibilityLabel="Toggle layer">
        <Text style={styles.btnTxt}>{layer === Layer.SURFACE ? '⬇ Nest' : '⬆ Surface'}</Text>
      </Pressable>
      <Text style={styles.info} numberOfLines={3}>{info}</Text>
      <Pressable
        onPress={onEndTurn}
        disabled={resolving}
        style={({ pressed }) => [styles.btn, styles.endBtn, (pressed || resolving) && ui.pressed]}>
        <Text style={styles.btnTxt}>{resolving ? '…' : endLabel ?? 'End Turn'}</Text>
      </Pressable>
    </View>
  );
}

export function Fab({ label, onPress, badge, style, accessibilityLabel }: { label: string; onPress: () => void; badge?: string; style?: object; accessibilityLabel?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.fab, style, pressed && ui.pressed]} accessibilityLabel={accessibilityLabel ?? label}>
      <Text style={styles.fabTxt}>{label}</Text>
      {badge ? <View style={styles.badge}><Text style={styles.badgeTxt}>{badge}</Text></View> : null}
    </Pressable>
  );
}

/** Description of any hex: terrain, nest, chamber, food, units. */
export function describeHex(world: World, h: Hex | null, layer: Layer): string {
  if (!h) return 'Tap your ants to command them';
  const t = world.map.get(h, layer);
  if (!t) return 'Tap your ants to command them';
  const parts: string[] = [];
  let name = BIOME_LABEL[t.biome] ?? t.biome;
  if (t.chamber) name = `${CHAMBER_ICON[t.chamber] ?? ''} ${chambers[t.chamber]?.name ?? 'Chamber'}`;
  else if (t.f === 'tunnel') name = t.entrance ? 'Entrance shaft' : 'Tunnel';
  if (t.entrance && layer === Layer.SURFACE) name = `${world.colonies[t.owner]?.faction.name ?? ''} nest mound`;
  const owner = t.owner && layer === Layer.UNDERGROUND && world.colonies[t.owner] ? ` (${world.colonies[t.owner].faction.name})` : '';
  const cost = biomes[t.biome]?.move_cost;
  parts.push(`${name}${owner}${cost && cost >= 99 ? ' · impassable' : ''}`);
  for (const n of world.nodesAt(h, layer)) if (n.amount >= 1) parts.push(`${n.type} ${Math.floor(n.amount)}`);
  for (const c of world.colonyList()) {
    const rec: Record<string, number> = {};
    for (const m of c.living()) if (m.q === h.q && m.r === h.r && m.layer === layer) rec[CASTE_LABEL[m.caste] ?? m.caste] = (rec[CASTE_LABEL[m.caste] ?? m.caste] ?? 0) + 1;
    if (Object.keys(rec).length) parts.push(`${c.faction.name}: ${Object.entries(rec).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  }
  return parts.join('\n');
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 10, paddingBottom: 6,
    backgroundColor: PANEL, borderBottomWidth: 1.5, borderColor: 'rgba(216,178,90,0.55)',
  },
  turn: { color: GOLD, fontSize: 19, fontWeight: '700' },
  faction: { color: '#cdbfa8', fontSize: 13, flexShrink: 1, marginLeft: 10 },
  phase: { color: '#cdbfa8', fontSize: 13, marginRight: 10 },
  menuBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  menuTxt: { color: GOLD, fontSize: 22 },
  chip: { flexDirection: 'row', alignItems: 'center', marginRight: 9 },
  icon: { width: 24, height: 24, marginRight: 2 },
  chipTxt: { color: INK, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  full: { color: '#e8c75a' },
  tech: { flex: 1, marginLeft: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(216,178,90,0.6)', backgroundColor: '#2a1f15' },
  techTxt: { color: INK, fontSize: 13, fontWeight: '700' },
  techSub: { color: MUTED, fontSize: 11, fontWeight: '500' },
  dawn: { color: MUTED, fontSize: 11, marginTop: 2 },
  pick: { color: '#e8c75a', fontSize: 10, fontWeight: '700' },
  bar: { height: 4, borderRadius: 2, backgroundColor: '#000', marginTop: 2, overflow: 'hidden' },
  barFill: { height: 4, backgroundColor: '#7fb8e8' },
  bottom: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, paddingTop: 8, backgroundColor: PANEL, borderTopWidth: 1.5, borderColor: 'rgba(216,178,90,0.55)',
  },
  btn: { minHeight: 50, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5, borderColor: GOLD, justifyContent: 'center', alignItems: 'center' },
  layerBtn: { backgroundColor: '#2a1f15', minWidth: 96 },
  endBtn: { backgroundColor: '#9b2e22', minWidth: 100 },
  btnTxt: { color: '#fff7e8', fontSize: 16, fontWeight: '700' },
  info: { flex: 1, color: '#e6dccb', fontSize: 12, marginHorizontal: 8 },
  fab: {
    width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(42,31,21,0.95)', borderWidth: 2, borderColor: GOLD,
    alignItems: 'center', justifyContent: 'center',
  },
  fabTxt: { color: INK, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: '#c0392b', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeTxt: { color: 'white', fontSize: 11, fontWeight: '800' },
});
