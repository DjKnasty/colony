/**
 * The match screen: map + HUD + unit panel + sheets (nest, research, combat
 * preview, turn report, menu) + win/lose card. All world changes go through
 * GameController.order() (plain-data orders).
 */
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { BUILD } from './build';
import { Hints } from './ui/Hints';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapView } from './render/MapView';
import { Highlight } from './render/overlay';
import { useArt } from './render/useArt';
import {
  BattleResult, Hex, HexOnLayer, Layer, TurnReport, aiLevel, chamberSites, chambers, diggable, digsLeft, groupMP, hkey, techList,
} from './sim';
import { GameController } from './state/GameController';
import { useGameVersion } from './state/useGame';
import { BattleSheet } from './ui/BattleSheet';
import { EndScreen } from './ui/EndScreen';
import { BottomBar, Fab, TopBar, describeHex } from './ui/Hud';
import { NestSheet } from './ui/NestSheet';
import { Sheet } from './ui/Sheet';
import { TechSheet } from './ui/TechSheet';
import { Toast } from './ui/Toast';
import { TurnReportSheet } from './ui/TurnReport';
import { UnitPanel } from './ui/UnitPanel';
import { ui } from './ui/theme';

const DEBUG_TAPS = typeof window !== 'undefined' && !!(window as unknown as { __debugTaps?: boolean }).__debugTaps;
type Mode = { kind: 'normal' } | { kind: 'dig' } | { kind: 'build'; chamber: string };
type Panel =
  | { kind: 'none' } | { kind: 'nest' } | { kind: 'tech' } | { kind: 'menu' }
  | { kind: 'battle'; from: HexOnLayer; to: HexOnLayer; castes: string[] | undefined; preview: BattleResult }
  | { kind: 'report'; report: TurnReport };

export default function GameScreen({ game, onExit, onNewGame }: { game: GameController; onExit: () => void; onNewGame: () => void }) {
  const art = useArt();
  const version = useGameVersion(game);
  const insets = useSafeAreaInsets();
  const [layer, setLayer] = useState<Layer>(Layer.SURFACE);
  const [selected, setSelected] = useState<Hex | null>(null);
  /** the local unit group picked for orders (kept across layer toggles) */
  const [group, setGroup] = useState<HexOnLayer | null>(null);
  const [castes, setCastes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'normal' });
  const [panel, setPanel] = useState<Panel>({ kind: 'none' });
  const [endHidden, setEndHidden] = useState(false);
  const [tipClosed, setTipClosed] = useState(0);
  const [toast, setToast] = useState({ text: '', stamp: 0 });
  const say = useCallback((text: string) => setToast({ text, stamp: Date.now() }), []);
  const world = game.world;
  const me = game.localColony;
  const castesArg = castes ?? undefined;

  const reach = useMemo(() => (group && !game.resolving ? game.reachableFrom(group, castesArg) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, group, castes, version]);
  const targets = useMemo(() => (group && !game.resolving ? game.targetsFrom(group, castesArg) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, group, castes, version]);
  const digSites = useMemo(() => (mode.kind === 'dig' ? diggable(world, me) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, version]);
  const buildSites = useMemo(() => (mode.kind === 'build' ? chamberSites(world, me) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, version]);
  const highlights = useMemo<Highlight[]>(() => {
    if (mode.kind === 'dig') return digSites.map((h) => ({ at: { ...h, layer: Layer.UNDERGROUND }, kind: 'dig' }));
    if (mode.kind === 'build') return buildSites.map((h) => ({ at: { ...h, layer: Layer.UNDERGROUND }, kind: 'build' }));
    return [...reach.map((at) => ({ at, kind: 'move' as const })), ...targets.map((at) => ({ at, kind: 'attack' as const }))];
  }, [mode, digSites, buildSites, reach, targets]);
  const reachKeys = useMemo(() => new Set(reach.map(hkey)), [reach]);
  const targetKeys = useMemo(() => new Set(targets.map(hkey)), [targets]);

  useEffect(() => {
    const offT = game.events.on('turnEnded', (r: TurnReport) => {
      if (!game.over) setPanel({ kind: 'report', report: r });
    });
    const offV = game.events.on('victory', () => {
      setEndHidden(false);
      setPanel({ kind: 'none' });
    });
    return () => {
      offT();
      offV();
    };
  }, [game]);

  const clearSel = () => {
    setSelected(null);
    setGroup(null);
    setCastes(null);
  };

  const onTapHex = useCallback(
    (h: Hex | null) => {
      void (async () => {
      if (game.resolving) return;
      if (DEBUG_TAPS) console.log('tap', JSON.stringify(h), JSON.stringify(group), [...targetKeys].join('|'));
      if (!h) {
        clearSel();
        setMode({ kind: 'normal' });
        return;
      }
      const at: HexOnLayer = { ...h, layer };
      if (mode.kind === 'dig') {
        if (layer === Layer.UNDERGROUND && digSites.some((d) => d.q === h.q && d.r === h.r)) {
          const r = await game.order('dig', { at: { q: h.q, r: h.r } });
          say(r.ok ? 'Tunnel dug (+1 material)' : String(r.error));
          if (digsLeft(me) <= 0 || !diggable(world, me).length) setMode({ kind: 'normal' });
          return;
        }
        setMode({ kind: 'normal' });
      } else if (mode.kind === 'build') {
        if (layer === Layer.UNDERGROUND && buildSites.some((d) => d.q === h.q && d.r === h.r)) {
          const r = await game.order('build_chamber', { chamber: mode.chamber, at: { q: h.q, r: h.r } });
          say(r.ok ? `${chambers[mode.chamber].name} built!` : String(r.error));
          setMode({ kind: 'normal' });
          setSelected(h);
          return;
        }
        setMode({ kind: 'normal' });
      }
      if (group) {
        if (targetKeys.has(hkey(at))) {
          const preview = game.preview(group, at, castesArg);
          if (DEBUG_TAPS) console.log('preview', preview.ok, preview.error);
          if (preview.ok) setPanel({ kind: 'battle', from: group, to: at, castes: castesArg, preview });
          return;
        }
        const ownThere = !(at.q === group.q && at.r === group.r && at.layer === group.layer) && game.localGroupAt(at).length > 0;
        if (reachKeys.has(hkey(at)) && !ownThere) {
          const r = await game.order('move_group', { from: group, to: at, ...(castes ? { castes } : {}) });
          if (r.ok) {
            setSelected(h);
            setGroup(at);
            return;
          }
          say(String(r.error));
        }
      }
      setSelected(h);
      const mine = game.localGroupAt(at);
      setGroup(mine.length ? at : null);
      setCastes(null);
      })();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game, group, castes, reachKeys, targetKeys, layer, mode, digSites, buildSites],
  );

  if (!art) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color="#d8b25a" />
        <Text style={styles.loading}>Digging the nest…</Text>
      </View>
    );
  }

  const members = group ? game.localGroupAt(group) : [];
  const movers = group ? game.movers(group, castesArg) : [];
  const larvae = Math.floor(me.ledger.get('larvae'));
  const techPick = !me.research.current && techList(me).some((t) => t.status === 'available');
  let info = describeHex(world, selected, layer);
  if (mode.kind === 'dig') info = `Tap an amber hex to dig (${digsLeft(me)} left). Tap elsewhere to stop.`;
  else if (mode.kind === 'build') info = `Tap a gold tunnel to build the ${chambers[mode.chamber].name}.`;
  else if (!selected) info = layer === Layer.SURFACE ? 'Tap your ants to command them. ⬇ Nest shows your tunnels.' : 'Your nest: Royal Chamber, tunnels and chambers.';

  const bugInfo = `build ${BUILD} · seed ${world.seed} · turn ${world.turn} · ${world.colonyList().length} colonies · AI ${aiLevel(world)} · ${me.faction.name} · ${Platform.OS}${world.gameId ? ` · game ${world.gameId}` : ''}`;

  const toggleCaste = (id: string) => {
    const all = [...new Set(members.filter((m) => m.caste !== 'queen').map((m) => m.caste))];
    const cur = castes ?? all;
    const next = cur.includes(id) ? cur.filter((c) => c !== id) : [...cur, id];
    setCastes(next.length === all.length ? null : next);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <MapView world={world} version={version} layer={layer} art={art} selected={group && group.layer !== layer ? null : selected} highlights={highlights} focus={me.entrance} onSelect={onTapHex} />
      <TopBar world={world} colonyId={game.localColonyId} resolving={game.resolving} onMenu={() => setPanel({ kind: 'menu' })} onTech={() => setPanel({ kind: 'tech' })} />
      {panel.kind === 'none' && !game.over && mode.kind === 'normal' && !group && (
        <Hints turn={world.turn} off={!!world.flags.hints_off} closed={tipClosed} onClose={setTipClosed} onHide={() => game.setUiFlag('hints_off', 1)} />
      )}
      <Toast text={toast.text} stamp={toast.stamp} bottom={insets.bottom + 200} />
      <View style={styles.bottomCol} pointerEvents="box-none">
        <View style={styles.fabs} pointerEvents="box-none">
          <Fab label={'🐜\nNest'} badge={larvae > 0 && !me.flags.auto_brood ? String(larvae) : undefined} onPress={() => setPanel({ kind: 'nest' })} />
          <Fab label={'💡\nTech'} badge={techPick ? '!' : undefined} onPress={() => setPanel({ kind: 'tech' })} style={{ marginLeft: 10 }} />
        </View>
        {group && members.length > 0 && mode.kind === 'normal' && (
          <UnitPanel
            colony={me} members={members} castes={castes} at={group}
            onToggleCaste={toggleCaste}
            onJob={(job) => {
              void game.order('set_job', { at: group, job, ...(castes ? { castes } : {}) }).then((r) => {
                if (!r.ok) say(String(r.error));
              });
            }}
            onTrail={(on) => {
              if (!me.knows('pheromone_trails')) return say('Research Pheromone Trails (💡 Tech) to lay scent trails');
              void game.order('set_trail', { at: group, on, ...(castes ? { castes } : {}) }).then((r) => {
                say(r.ok ? (on ? 'Laying a scent trail as they move' : 'Trail off') : String(r.error));
              });
            }}
            trailsKnown={me.knows('pheromone_trails')}
            mp={groupMP(movers, me)} nReach={reach.length} nTargets={targets.length}
          />
        )}
        <BottomBar
          layer={layer}
          resolving={game.resolving}
          wait={game.friendWaiting}
          info={game.friendWaiting ? 'Waiting for your friend to end the turn' : group && members.length && mode.kind === 'normal' ? describeHex(world, group, group.layer).split('\n')[0] : info}
          endLabel={game.over ? 'Results' : undefined}
          onToggleLayer={() => setLayer((l) => (l === Layer.SURFACE ? Layer.UNDERGROUND : Layer.SURFACE))}
          onEndTurn={() => {
            if (game.over) {
              setEndHidden(false);
              return;
            }
            clearSel();
            setMode({ kind: 'normal' });
            void game.endTurn();
          }}
        />
      </View>

      {panel.kind === 'nest' && (
        <NestSheet
          world={world} colony={me} onClose={() => setPanel({ kind: 'none' })}
          onRaise={(c) => {
            void game.order('queue_brood', { caste: c }).then((r) => {
              if (!r.ok) say(String(r.error));
            });
          }}
          onAutoBrood={(on) => { void game.order('set_auto_brood', { on }); }}
          onBuild={(c) => {
            setPanel({ kind: 'none' });
            clearSel();
            setLayer(Layer.UNDERGROUND);
            setMode({ kind: 'build', chamber: c });
          }}
          onDig={() => {
            setPanel({ kind: 'none' });
            clearSel();
            setLayer(Layer.UNDERGROUND);
            setMode({ kind: 'dig' });
          }}
        />
      )}
      {panel.kind === 'tech' && (
        <TechSheet colony={me} onClose={() => setPanel({ kind: 'none' })} onPick={(id) => {
          void game.order('set_research', { tech: id }).then((r) => {
            if (!r.ok) say(String(r.error));
          });
          setPanel({ kind: 'none' });
        }} />
      )}
      {panel.kind === 'battle' && (
        <BattleSheet world={world} preview={panel.preview} onClose={() => setPanel({ kind: 'none' })} onAttack={() => {
          const from = panel.from;
          const to = panel.to;
          const castes = panel.castes;
          setPanel({ kind: 'none' });
          void game.order('attack', { from, to, ...(castes ? { castes } : {}) }).then((r) => {
            const result = r as BattleResult;
            if (!result.ok) return say(String(result.error));
            say(`Killed ${result.defenderLosses.length}, lost ${result.attackerLosses.length}${result.advanced ? ' · hex taken' : ''}`);
            if (result.advanced) {
              setGroup(to);
              setSelected(to);
              if (to.layer !== layer) setLayer(to.layer);
            }
          });
        }} />
      )}
      {panel.kind === 'report' && <TurnReportSheet world={world} report={panel.report} colonyId={game.localColonyId} onClose={() => setPanel({ kind: 'none' })} />}
      {panel.kind === 'menu' && (
        <Sheet title="Menu" onClose={() => setPanel({ kind: 'none' })}>
          <Text style={[ui.small, { marginBottom: 8 }]}>
            {game.friend
              ? `Playing with a friend. Invite ${game.friend.code}. The turn advances when you have both ended it. This match does not replace your solo save.`
              : 'Your game autosaves every turn and when you leave the app.'}
          </Text>
          <Pressable onPress={() => setPanel({ kind: 'none' })} style={({ pressed }) => [ui.btn, styles.menuBtn, pressed && ui.pressed]}><Text style={ui.btnTxt}>Resume</Text></Pressable>
          <Pressable onPress={onExit} style={({ pressed }) => [ui.btn, styles.menuBtn, pressed && ui.pressed]}><Text style={ui.btnTxt}>Save & main menu</Text></Pressable>
          <Pressable onPress={onNewGame} style={({ pressed }) => [ui.btn, ui.btnPrimary, styles.menuBtn, pressed && ui.pressed]}><Text style={ui.btnTxt}>Abandon & new game</Text></Pressable>
          {world.flags.hints_off ? (
            <Pressable onPress={() => game.setUiFlag('hints_off', 0)} style={({ pressed }) => [ui.btn, styles.menuBtn, pressed && ui.pressed]}><Text style={ui.btnTxt}>Show tips again</Text></Pressable>
          ) : null}
          <Text style={[ui.small, { marginTop: 10, fontWeight: '700' }]}>Report a bug: send this line + what you did</Text>
          <Text selectable style={styles.bugInfo}>{bugInfo}</Text>
          <Pressable onPress={() => Share.share({ message: `Colony bug report\n${bugInfo}\nWhat happened: ` }).catch(() => {})} style={({ pressed }) => [ui.btn, styles.menuBtn, pressed && ui.pressed]}><Text style={ui.btnTxt}>Share bug info</Text></Pressable>
        </Sheet>
      )}
      {game.over && !endHidden && (
        <EndScreen world={world} colonyId={game.localColonyId} onNewGame={onNewGame} onMenu={onExit} onView={() => setEndHidden(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14100b' },
  center: { alignItems: 'center', justifyContent: 'center' },
  loading: { color: '#cdbfa8', marginTop: 10 },
  bottomCol: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fabs: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12, marginBottom: 8 },
  menuBtn: { marginVertical: 5, minHeight: 50 },
  bugInfo: { color: '#e6dccb', fontSize: 12, padding: 8, borderRadius: 8, backgroundColor: '#1a140d', marginTop: 4, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
});
