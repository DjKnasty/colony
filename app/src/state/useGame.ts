import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { GameController } from './GameController';

/** Subscribes to a running match: re-renders on every world change, saves on background. */
export function useGameVersion(game: GameController | null): number {
  const [version, setVersion] = useState(game?.version ?? 0);
  useEffect(() => {
    if (!game) return;
    setVersion(game.version);
    return game.events.on('changed', setVersion);
  }, [game]);
  useEffect(() => {
    if (!game?.friend) return;
    const pull = () => game.pullFriend();
    pull();
    const id = setInterval(pull, 700);
    const onStorage = () => pull();
    if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(id);
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    };
  }, [game]);
  useEffect(() => {
    if (!game) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') game.saveNow();
    });
    return () => sub.remove();
  }, [game]);
  return version;
}
