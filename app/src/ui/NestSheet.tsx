/** Nest panel: raise brood (pick caste, pay cost), build chambers, dig tunnels. */
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import {
  Colony, World, conversionRate, nestDistricts, nestBroodOptions, buildableChambers, chambers, digsLeft, diggable, eggsPerTurn, nestEntrances, homeWorkers, chamberSites,
} from '../sim';
import { UNIT_SOURCES, unitSpriteKey } from '../render/art';
import { Sheet } from './Sheet';
import { CHAMBER_ICON, casteName, costText } from './labels';
import { GOLD, INK, MUTED, ui } from './theme';

import { ProductionPanel, ProductionOrder } from './ProductionPanel';
import { TradePanel } from './TradePanel';

type Tab = 'brood' | 'chambers' | 'trade';

export function NestSheet({ world, colony, onClose, onRaise, onBuild, onDig, onConversion, onTrade, onProduction, onPickRally, onAutoBrood, selectedLarva, initialTab }: {
  selectedLarva?: number; initialTab?: Tab;
  onProduction: ProductionOrder;
  onPickRally: React.ComponentProps<typeof ProductionPanel>['onPickRally'];
  onTrade: React.ComponentProps<typeof TradePanel>['order'];
  onConversion: (at: { q: number; r: number }, on: boolean) => void;
  world: World; colony: Colony; onClose: () => void; onRaise: (caste: string) => void;
  onBuild: (chamber: string) => void; onDig: () => void; onAutoBrood: (on: boolean) => void;
}) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'brood');
  const larvae = Math.floor(colony.ledger.get('larvae'));
  const larva = selectedLarva === undefined ? colony.ledger.larvae[0] : colony.ledger.larvae.find(l => l.id === selectedLarva);
  const queue: Record<string, number[]> = {};
  for (const b of colony.brood) (queue[b.caste] ??= []).push(b.turns_left);
  const digs = digsLeft(colony);
  const canDig = diggable(world, colony).length > 0;
  const districts = nestDistricts(world, colony);
  const sites = chamberSites(world, colony).length;
  return (
    <Sheet title={selectedLarva === undefined ? "Nest" : `Larva ${selectedLarva} · Choose a caste`} onClose={onClose}>
      <View style={[ui.row, { marginBottom: 10, gap: 8 }]}>
        {(['brood', 'chambers', 'trade'] as Tab[]).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[ui.btn, styles.tab, tab === t && styles.tabOn]}>
            <Text style={ui.btnTxt}>{t === 'brood' ? '🥚 Brood' : t === 'chambers' ? '⛏ Chambers' : 'Trade'}</Text>
          </Pressable>
        ))}
      </View>
      {tab !== 'trade' && nestEntrances(world, colony).map(at => (
        <View key={at.q + ',' + at.r} style={ui.row}>
          <View style={{ flex: 1 }}>
            <Text style={ui.body}>Conversion at ({at.q}, {at.r}) · {at.convertFood ? 'On' : 'Off'}</Text>
            <Text style={ui.small}>Up to {conversionRate(world, districts, at)} per turn · 1 protein + 1 honeydew → 1 secretion · {colony.ledger.get('secretions')} stored</Text>
          </View>
          <Switch accessibilityLabel="Convert food to secretions" value={!!at.convertFood}
            onValueChange={on => onConversion({ q: at.q, r: at.r }, on)} />
        </View>
      ))}
      {tab === 'trade' ? <TradePanel world={world} colony={colony} order={onTrade} /> : tab === 'brood' ? (
        <View>
          <Text style={ui.small}>
            🥚 {larvae}/{colony.larvaeCap} larvae · queen lays {eggsPerTurn(colony)}/turn (1 🥩 each). Tap a larva underground to choose its caste.
          </Text>
          <View style={[ui.row, { marginVertical: 8 }]}>
            <Text style={[ui.body, { flex: 1 }]}>Auto-raise brood (advisor)</Text>
            <Switch value={!!colony.flags.auto_brood} onValueChange={onAutoBrood} trackColor={{ true: '#8a6a2a', false: '#444' }} thumbColor={GOLD} />
          </View>
          {nestBroodOptions(world, colony, larva).map((o) => (
            <View key={o.caste.id} style={styles.item}>
              <Image source={UNIT_SOURCES[unitSpriteKey(colony.factionId, o.caste.id) as keyof typeof UNIT_SOURCES]} style={styles.sprite} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  {o.caste.name} <Text style={ui.small}>({casteName(o.caste.id)}) · {o.caste.labor ? `${o.caste.labor} Labor` : `${o.turns} turn${o.turns === 1 ? '' : 's'}`}</Text>
                </Text>
                <Text style={styles.stats}>⚔ {o.caste.attack} 🛡 {o.caste.defense} ❤ {o.caste.hp} 👣 {o.caste.speed} · {costText(o.caste.cost as Record<string, number>)}</Text>
                {o.caste.training_chamber && <Text style={ui.small}>Hatches in the {chambers[o.caste.training_chamber].name}</Text>}
                <Text style={ui.small} numberOfLines={2}>{String(o.caste.blurb ?? '')}</Text>
                {queue[o.caste.id] && <Text style={styles.queued}>In brood: {queue[o.caste.id].length} (next in {Math.min(...queue[o.caste.id])})</Text>}
              </View>
              <Pressable disabled={!o.ok} onPress={() => onRaise(o.caste.id)} style={({ pressed }) => [ui.btn, ui.btnGo, styles.raise, !o.ok && ui.btnOff, pressed && ui.pressed]}>
                <Text style={ui.btnTxt}>{o.ok ? 'Raise' : o.why}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <View>
          <ProductionPanel world={world} colony={colony} order={onProduction} onPickRally={onPickRally} />
          <Text style={ui.small}>
            Nurses at home dig and build. {homeWorkers(colony) ? `${homeWorkers(colony)} workers at home.` : 'No workers at home: send some down!'} Chambers go on your own empty tunnels ({sites} free).
          </Text>
          <Pressable disabled={!canDig} onPress={onDig} style={({ pressed }) => [ui.btn, styles.dig, !canDig && ui.btnOff, pressed && ui.pressed]}>
            <Text style={ui.btnTxt}>⛏ Dig a tunnel ({digs} left this turn, +1 🍂)</Text>
          </Pressable>
          {buildableChambers(colony).length === 0 && (
            <Text style={[ui.small, { marginTop: 10 }]}>
              {colony.faction.name} build no permanent chambers: the colony lives in a bivouac of its own bodies and feeds itself by raiding.
            </Text>
          )}
          {buildableChambers(colony).map((o) => {
            const d = chambers[o.id];
            const built = colony.chamberCount(o.id);
            return (
              <View key={o.id} style={styles.item}>
                <Text style={styles.cicon}>{CHAMBER_ICON[o.id]}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{d.name} <Text style={ui.small}>{built}/{d.max} · {costText(o.cost)}</Text></Text>
                  <Text style={ui.small}>{d.blurb}</Text>
                </View>
                <Pressable disabled={!o.ok || !sites} onPress={() => onBuild(o.id)} style={({ pressed }) => [ui.btn, ui.btnGo, styles.raise, (!o.ok || !sites) && ui.btnOff, pressed && ui.pressed]}>
                  <Text style={ui.btnTxt}>{o.ok ? (sites ? 'Build' : 'dig first') : o.why}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tab: { flex: 1, minHeight: 38 },
  tabOn: { backgroundColor: '#5a4220' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(216,178,90,0.35)' },
  sprite: { width: 44, height: 44, marginRight: 8 },
  cicon: { fontSize: 30, width: 44, textAlign: 'center', marginRight: 8 },
  name: { color: INK, fontSize: 15, fontWeight: '700' },
  stats: { color: '#e6dccb', fontSize: 12, marginVertical: 1 },
  queued: { color: '#9fd17f', fontSize: 12, marginTop: 2 },
  raise: { minWidth: 82, minHeight: 40, marginLeft: 8, paddingHorizontal: 6 },
  dig: { marginVertical: 8, backgroundColor: '#5a4220' },
});
void MUTED;
