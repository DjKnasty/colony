/** Top-level screens: main menu (New Game / Continue) <-> the match. */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import GameScreen from './GameScreen';
import { GameController } from './state/GameController';
import { MainMenu, SaveInfo } from './ui/MainMenu';

export default function AppShell() {
  const [save, setSave] = useState<SaveInfo | null | undefined>(undefined);
  const [game, setGame] = useState<GameController | null>(null);

  const refresh = useCallback(async () => {
    const w = await GameController.loadSaved();
    const local = w?.colonies.col1;
    setSave(w && local ? { turn: w.turn, faction: local.faction.name, over: !!w.winner } : null);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const startNew = () => {
    game?.stop();
    const g = new GameController();
    g.newGame();
    setGame(g);
  };

  const cont = async () => {
    const w = await GameController.loadSaved();
    if (!w) return startNew();
    const g = new GameController();
    g.start(w);
    setGame(g);
  };

  const exit = async () => {
    if (game) {
      game.stop();
      await game.saveNow();
    }
    setGame(null);
    refresh();
  };

  // Web only: expose the controller for automated screenshot scripts.
  if (Platform.OS === 'web' && typeof window !== 'undefined') (window as unknown as { __colony?: GameController | null }).__colony = game;
  if (game) return <GameScreen key={game.world.seed + ':' + game.world.gameId} game={game} onExit={exit} onNewGame={startNew} />;
  if (save === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: '#14100b', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#d8b25a" />
      </View>
    );
  }
  return <MainMenu save={save} onContinue={cont} onNew={startNew} />;
}
