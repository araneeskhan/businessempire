import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { enrollWorldEstate } from '../lib/world';

/** Publish a fictional, protected estate on sign-in without requiring an Army visit. */
export function useWorldRegistration() {
  const userId = useAuthStore(state => state.user?.id);
  useEffect(() => {
    if (!userId) return;
    let live = true, running = false, timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0, registered = false;
    const register = async () => {
      if (!live || running || registered || useAuthStore.getState().user?.id !== userId) return;
      running = true;
      try { await enrollWorldEstate(); if (live) registered = true; }
      catch {
        if (live && ++attempts < 4) timer = setTimeout(() => { timer = null; void register(); }, Math.min(60_000,attempts*15_000));
      } finally { running = false; }
    };
    void register();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && !registered) {
        if (timer) clearTimeout(timer); timer = null; void register();
      }
    });
    return () => { live = false; if (timer) clearTimeout(timer); subscription.remove(); };
  }, [userId]);
}
