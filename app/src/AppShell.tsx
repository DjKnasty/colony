/** Top-level screens: main menu (New Game / Continue) <-> the match. */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import GameScreen from './GameScreen';
import { FriendMatch } from './net/friend';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { FriendLobby } from './ui/FriendLobby';
import { GameController, NewGameOptions } from './state/GameController';
import { MainMenu, SaveInfo } from './ui/MainMenu';

export default function AppShell() {
  const [save, setSave] = useState<SaveInfo | null | undefined>(undefined);
  const [game, setGame] = useState<GameController | null>(null);

  const refresh = useCallback(async () => {
    const w = await GameController.loadSaved();
    const local = w?.colonies.col1;
    setSave(w && local ? { turn: w.turn, faction: local.faction.name, colonies: w.colonyList().length, over: !!w.winner } : null);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const [setupOnMenu, setSetupOnMenu] = useState(false);
  const [online, setOnline] = useState(false);
  const startFriend = useCallback((match: FriendMatch) => {
    const g = new GameController();
    g.attachFriend(match);
    setOnline(false);
    setGame(g);
  }, []);
  const startNew = (opts: NewGameOptions) => {
    game?.stop();
    const g = new GameController();
    g.newGame(opts);
    setSetupOnMenu(false);
    setGame(g);
  };

  const cont = async () => {
    const w = await GameController.loadSaved();
    if (!w) return setSetupOnMenu(true);
    const g = new GameController();
    g.start(w);
    setGame(g);
  };

  const exit = async () => {
    if (game) {
      game.stop();
      await game.saveNow().catch(() => {});
    }
    setGame(null);
    refresh();
  };
  /** from inside a match: save, go to the menu and open the New Game setup */
  const newFromGame = async () => {
    await exit();
    setSetupOnMenu(true);
  };

  // Web only: expose the controller for automated screenshot scripts.
  if (Platform.OS === 'web' && typeof window !== 'undefined') (window as unknown as { __colony?: GameController | null }).__colony = game;
  if (game) {
    return (
      <ErrorBoundary onReset={exit}>
        <GameScreen key={game.world.seed + ':' + game.world.gameId} game={game} onExit={exit} onNewGame={newFromGame} />
      </ErrorBoundary>
    );
  }
  if (online) return <FriendLobby onBack={() => setOnline(false)} onStart={startFriend} />;
  if (save === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: '#14100b', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#d8b25a" />
      </View>
    );
  }
  return <MainMenu key={setupOnMenu ? 'setup' : 'menu'} save={save} onContinue={cont} onNew={startNew} onFriend={() => setOnline(true)} startInSetup={setupOnMenu} />;
}
