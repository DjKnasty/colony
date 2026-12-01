import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { GameController } from './GameController';

/** Boots (or continues) the match and re-renders on every world change. */
export function useGame(): { game: GameController | null; version: number } {
  const [game, setGame] = useState<GameController | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let off: (() => void) | undefined;
    let alive = true;
    GameController.boot().then((g) => {
      if (!alive) return;
      setGame(g);
      setVersion(g.version);
      off = g.events.on('changed', setVersion);
    });
    return () => {
      alive = false;
      off?.();
    };
  }, []);
  useEffect(() => {
    if (!game) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') game.saveNow();
    });
    return () => sub.remove();
  }, [game]);
  return { game, version };
}
