import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';
import { defaultsToGuided } from '../data/playerJourney';

type Mode = 'auto' | 'guided' | 'full';
export const useGuidePreferences = create<{ mode: Mode; ready: boolean; markReady: () => void; setMode: (mode: Mode) => void }>()(persist(
  set => ({ mode: 'auto', ready: false, markReady: () => set({ ready: true }), setMode: mode => set({ mode }) }),
  {
    name: 'business-empire-guidance',
    storage: createJSONStorage(() => ({
      getItem: async key => { try { return await AsyncStorage.getItem(key); } catch { return null; } },
      setItem: async (key, value) => { try { await AsyncStorage.setItem(key, value); } catch { /* The current session remains usable. */ } },
      removeItem: async key => { try { await AsyncStorage.removeItem(key); } catch { /* Preference only; no game data. */ } },
    })),
    partialize: state => ({ mode: state.mode }),
    onRehydrateStorage: state => () => state.markReady(),
    merge: (saved, current) => {
      const mode = (saved as { mode?: unknown } | undefined)?.mode;
      // A slow disk read must not overwrite a choice made since startup.
      return current.mode !== 'auto' ? current : { ...current, mode: mode === 'guided' || mode === 'full' ? mode : 'auto' };
    },
  },
));

export function useGuidedView() {
  const automatic = useGameStore(defaultsToGuided);
  const gameReady = useGameStore(s => s._hasHydrated);
  const mode = useGuidePreferences(s => s.mode);
  const ready = useGuidePreferences(s => s.ready);
  const setMode = useGuidePreferences(s => s.setMode);
  // Choose once after both saves load. A level-up must not suddenly replace
  // a beginner's screen with the full interface in the middle of playing.
  useEffect(() => {
    if (ready && gameReady && mode === 'auto') setMode(automatic ? 'guided' : 'full');
  }, [ready, gameReady, mode, automatic, setMode]);
  return { guided: mode === 'guided' || mode === 'auto' && automatic, setMode };
}
