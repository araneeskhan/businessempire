import { useCallback, useRef, type RefObject } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { TownEngine } from './townEngine';

export function useTownLifecycle(engine: RefObject<TownEngine | null>, active = true) {
  const running = useRef(false);
  useFocusEffect(useCallback(()=>{
    const sync = () => {
      running.current = active && AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
      if (running.current) engine.current?.start(); else engine.current?.stop();
    };
    sync();
    const listener=AppState.addEventListener('change',sync);
    return ()=>{running.current=false;listener.remove();engine.current?.stop();};
  },[active,engine]));
  return running;
}
