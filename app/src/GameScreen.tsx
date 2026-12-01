/** The single game screen: map + HUD. Wires GameController to the views. */
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapView } from './render/MapView';
import { useArt } from './render/useArt';
import { Hex, HexOnLayer, Layer, TurnReport, groupMP, hkey } from './sim';
import { useGame } from './state/useGame';
import { BottomBar, TopBar, describeGroup, describeHex } from './ui/Hud';
import { Toast } from './ui/Toast';
import { CASTE_LABEL } from './render/art';

export default function GameScreen() {
  const art = useArt();
  const { game, version } = useGame();
  const insets = useSafeAreaInsets();
  const [layer, setLayer] = useState<Layer>(Layer.SURFACE);
  const [selected, setSelected] = useState<Hex | null>(null);
  /** the local unit group picked for movement (kept across layer toggles) */
  const [group, setGroup] = useState<HexOnLayer | null>(null);

  const reach = useMemo(
    () => (game && group && !game.resolving ? game.reachableFrom(group) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, group, version],
  );
  const reachKeys = useMemo(() => new Set(reach.map(hkey)), [reach]);

  const onTapHex = useCallback(
    (h: Hex | null) => {
      if (!game) return;
      if (!h) {
        setSelected(null);
        setGroup(null);
        return;
      }
      const at: HexOnLayer = { ...h, layer };
      if (group && reachKeys.has(hkey(at))) {
        const res = game.moveGroup(group, at);
        if (res.ok) {
          setSelected(h);
          setGroup(groupMP(game.localGroupAt(at)) > 0 ? at : null);
          return;
        }
      }
      const mine = game.localGroupAt(at);
      setSelected(h);
      setGroup(mine.length ? at : null);
    },
    [game, group, reachKeys, layer],
  );
  const [toast, setToast] = useState({ text: '', stamp: 0 });

  useEffect(() => {
    if (!game) return;
    return game.events.on('turnEnded', (r: TurnReport) => {
      const mine = r.colonies[game.localColonyId];
      if (!mine) return;
      const bits = [`Turn ${r.turn}`];
      if (mine.laid) bits.push(`+${mine.laid} larvae`);
      if (mine.hatched.length) bits.push(`${mine.hatched.length} hatched (${[...new Set(mine.hatched.map((c) => CASTE_LABEL[c] ?? c))].join(', ')})`);
      if (mine.died.length) bits.push(`${mine.died.length} starved`);
      setToast({ text: bits.join(' · '), stamp: Date.now() });
    });
  }, [game]);

  const onMenu = useCallback(() => {
    if (!game) return;
    const doNew = () => {
      setSelected(null);
      setGroup(null);
      game.newGame();
    };
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (typeof window !== 'undefined' && window.confirm('Start a new game? Your autosave will be replaced.')) doNew();
      return;
    }
    Alert.alert('Colony', 'Start a new game? Your autosave will be replaced.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'New game', style: 'destructive', onPress: doNew },
    ]);
  }, [game]);

  if (!game || !art) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color="#d8b25a" />
        <Text style={styles.loading}>Digging the nest…</Text>
      </View>
    );
  }

  const world = game.world;
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <MapView
        world={world}
        version={version}
        layer={layer}
        art={art}
        selected={selected}
        reachable={reach}
        focus={game.localColony.entrance}
        onSelect={onTapHex}
      />
      <TopBar world={world} colonyId={game.localColonyId} resolving={game.resolving} onMenu={onMenu} />
      <Toast text={toast.text} stamp={toast.stamp} bottom={insets.bottom + 86} />
      <BottomBar
        layer={layer}
        resolving={game.resolving}
        info={group ? describeGroup(game.localGroupAt(group), reach, layer, group) : describeHex(world, selected, layer)}
        onToggleLayer={() => setLayer((l) => (l === Layer.SURFACE ? Layer.UNDERGROUND : Layer.SURFACE))}
        onEndTurn={() => {
          setGroup(null);
          game.endTurn();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14100b' },
  center: { alignItems: 'center', justifyContent: 'center' },
  loading: { color: '#cdbfa8', marginTop: 10 },
});
