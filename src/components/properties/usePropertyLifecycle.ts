import { useEffect, useRef, type RefObject } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

export function usePropertyLifecycle(engine: RefObject<{ start: () => void; stop: () => void } | null>, active: boolean) {
  const focused = useIsFocused(), running = useRef(false);
  running.current = focused && active && AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
  useEffect(() => {
    const sync = () => {
      running.current = focused && active && AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
      if (running.current) engine.current?.start(); else engine.current?.stop();
    };
    sync(); const listener = AppState.addEventListener('change', sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { running.current = false; listener.remove(); engine.current?.stop(); };
  }, [engine, active, focused]);
  return running;
}
