/**
 * Compact phone HUD (port of scenes/ui/hud.gd): top bar with turn/phase and
 * resource chips, bottom bar with layer toggle, selection info and End Turn.
 * Portrait, safe-area aware, big touch targets, minimal chrome.
 * EXTENSION POINT: unit panel / order buttons go in <SelectionInfo>, tech picker
 * and brood queue as sheets opened from the top bar.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ColonyMember, Hex, HexOnLayer, Layer, PROTEIN, SUGAR, World, biomes, groupMP, phaseName } from '../sim';
import { CASTE_LABEL, RESOURCE_ICONS } from '../render/art';

const GOLD = '#d8b25a';
const PANEL = 'rgba(22,16,10,0.94)';
const BIOME_LABEL: Record<string, string> = {
  grass: 'Grass', leaf_litter: 'Leaf litter', rock_flat: 'Pebble flat', flower_meadow: 'Meadow',
  puddle: 'Puddle', soil: 'Soil', clay: 'Clay', sand: 'Sand', root_tangle: 'Roots',
  bedrock: 'Bedrock', bare_soil: 'Bare soil', tunnel: 'Tunnel',
};

export function TopBar({ world, colonyId, resolving, onMenu }: { world: World; colonyId: string; resolving: boolean; onMenu: () => void }) {
  const insets = useSafeAreaInsets();
  const c = world.colonies[colonyId];
  const res: [keyof typeof RESOURCE_ICONS, number][] = [
    ['sugar', c.ledger.get(SUGAR)], ['protein', c.ledger.get(PROTEIN)],
    ['material', c.ledger.get('material')], ['larvae', c.ledger.get('larvae')],
  ];
  return (
    <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
      <View style={styles.row}>
        <Text style={styles.turn}>Turn {world.turn}</Text>
        <Text style={styles.faction} numberOfLines={1}>{c.faction.name} · pop {c.living().length}</Text>
        <View style={{ flex: 1 }} />
        <Text style={styles.phase}>{resolving ? `${phaseName(world.phase)}…` : phaseName(world.phase)}</Text>
        <Pressable onPress={onMenu} hitSlop={12} style={styles.menuBtn} accessibilityLabel="Menu">
          <Text style={styles.menuTxt}>☰</Text>
        </Pressable>
      </View>
      <View style={[styles.row, { marginTop: 4 }]}>
        {res.map(([k, v]) => (
          <View key={k} style={styles.chip} accessibilityLabel={`${k} ${Math.floor(v)}`}>
            <Image source={RESOURCE_ICONS[k]} style={styles.icon} />
            <Text style={styles.chipTxt}>{Math.floor(v)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function BottomBar({ layer, onToggleLayer, onEndTurn, resolving, info }: {
  layer: Layer; onToggleLayer: () => void; onEndTurn: () => void; resolving: boolean; info: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <Pressable onPress={onToggleLayer} style={({ pressed }) => [styles.btn, styles.layerBtn, pressed && styles.pressed]}>
        <Text style={styles.btnTxt}>{layer === Layer.SURFACE ? 'Surface' : 'Underground'}</Text>
      </Pressable>
      <Text style={styles.info} numberOfLines={3}>{info}</Text>
      <Pressable
        onPress={onEndTurn}
        disabled={resolving}
        style={({ pressed }) => [styles.btn, styles.endBtn, (pressed || resolving) && styles.pressed]}>
        <Text style={styles.btnTxt}>{resolving ? '…' : 'End Turn'}</Text>
      </Pressable>
    </View>
  );
}

/** One-line description of the selected hex: terrain, nest, food, units. */
export function describeHex(world: World, h: Hex | null, layer: Layer): string {
  if (!h) return 'Tap a group to move';
  const t = world.map.get(h, layer);
  if (!t) return 'Tap a group to move';
  const parts: string[] = [];
  let name = BIOME_LABEL[t.biome] ?? t.biome;
  if (t.f === 'chamber') name = t.entrance ? 'Royal Chamber' : 'Chamber';
  else if (t.f === 'tunnel') name = 'Tunnel';
  if (t.entrance && layer === Layer.SURFACE) name = `${world.colonies[t.owner]?.faction.name ?? ''} nest`;
  const cost = biomes[t.biome]?.move_cost;
  parts.push(`${name}${cost && cost >= 99 ? ' (impassable)' : ''}`);
  for (const n of world.nodesAt(h, layer)) if (n.amount > 0) parts.push(`${n.type} ${Math.floor(n.amount)}/${Math.floor(n.max)}`);
  const byCol = new Map<string, Record<string, number>>();
  for (const c of world.colonyList()) {
    for (const m of c.living()) {
      if (m.q !== h.q || m.r !== h.r || m.layer !== layer) continue;
      const rec = byCol.get(c.faction.name) ?? {};
      const label = CASTE_LABEL[m.caste] ?? m.caste;
      rec[label] = (rec[label] ?? 0) + 1;
      byCol.set(c.faction.name, rec);
    }
  }
  for (const [f, rec] of byCol) parts.push(`${f}: ${Object.entries(rec).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  return parts.join('\n');
}

/** Info line for a selected local unit group: composition, moves left, what to tap. */
export function describeGroup(members: ColonyMember[], reach: HexOnLayer[], layer: Layer, at: HexOnLayer): string {
  if (!members.length) return 'Tap a group to move';
  const counts: Record<string, number> = {};
  for (const m of members) counts[CASTE_LABEL[m.caste] ?? m.caste] = (counts[CASTE_LABEL[m.caste] ?? m.caste] ?? 0) + 1;
  const what = Object.entries(counts).map(([k, v]) => `${k} ×${v}`).join(', ');
  const mp = groupMP(members);
  if (mp <= 0) return `${what}\nNo moves left this turn`;
  if (at.layer !== layer) return `${what} · ${mp} moves\nSwitch layer to see it`;
  const here = reach.some((h) => h.layer === layer);
  const other = reach.some((h) => h.layer !== layer);
  const hint = here ? (other ? 'Tap a lit hex · or switch layer' : 'Tap a lit hex to move') : other ? 'Switch layer to move' : 'Nowhere to move';
  return `${what} · ${mp} move${mp === 1 ? '' : 's'}\n${hint}`;
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 12, paddingBottom: 8,
    backgroundColor: PANEL, borderBottomWidth: 1.5, borderColor: 'rgba(216,178,90,0.55)',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  turn: { color: GOLD, fontSize: 19, fontWeight: '700' },
  faction: { color: '#cdbfa8', fontSize: 13, flexShrink: 1, marginLeft: 10 },
  phase: { color: '#cdbfa8', fontSize: 14, marginRight: 10 },
  menuBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  menuTxt: { color: GOLD, fontSize: 20 },
  chip: { flexDirection: 'row', alignItems: 'center', marginRight: 16 },
  icon: { width: 28, height: 28, marginRight: 4 },
  chipTxt: { color: '#f3ead8', fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  bottom: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingTop: 10, backgroundColor: PANEL, borderTopWidth: 1.5, borderColor: 'rgba(216,178,90,0.55)',
  },
  btn: { minHeight: 52, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: GOLD, justifyContent: 'center', alignItems: 'center' },
  layerBtn: { backgroundColor: '#2a1f15', minWidth: 112 },
  endBtn: { backgroundColor: '#9b2e22', minWidth: 112 },
  pressed: { opacity: 0.7 },
  btnTxt: { color: '#fff7e8', fontSize: 17, fontWeight: '600' },
  info: { flex: 1, color: '#e6dccb', fontSize: 12.5, marginHorizontal: 10 },
});
