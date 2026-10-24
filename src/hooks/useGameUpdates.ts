import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { gameUpdates } from '../lib/gameUpdates';

export function useGameUpdates() {
  const state = useSyncExternalStore(gameUpdates.subscribe, gameUpdates.getSnapshot, gameUpdates.getSnapshot);
  useEffect(() => {
    const stop = gameUpdates.start();
    const listener = AppState.addEventListener('change', next => { if (next === 'active') void gameUpdates.check(); });
    return () => { listener.remove(); stop(); };
  }, []);
  return state;
}
