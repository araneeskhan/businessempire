/**
 * Keeps the one (online) army's headline numbers in the game save
 * (`worldArmy`), so the Empire HQ spine, goals and Vale read them without the
 * Army screen being open. Mounted once in GameRoot.
 *
 * - Every new World snapshot (from any screen) is copied in.
 * - While signed in and the app is in the foreground, the World is read every
 *   SYNC_MS on its own, so progress made on the server shows up on Home too.
 *   It never enrolls an estate or sends a command; a failed read changes nothing.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useWorldInbox, loadWorldInbox, publishWorldInbox } from '../store/worldStore';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { worldArmyFromSnapshot } from '../data/worldArmyStats';
import { readWorld } from '../lib/world';
import { normalizeWorldSnapshot } from '../data/worldMilitary';
import { armyJobsWithExpeditions } from '../data/armyExpedition';

export const WORLD_ARMY_SYNC_MS = 120_000;

export function useWorldArmySync() {
  const userId = useAuthStore(s => s.user?.id);
  useEffect(() => {
    const apply = () => {
      const inbox = useWorldInbox.getState();
      if (!userId || inbox.userId !== userId || !inbox.snapshot) return;
      useGameStore.getState().setWorldArmy(worldArmyFromSnapshot(inbox.snapshot));
    };
    apply();
    return useWorldInbox.subscribe((next, prev) => { if (next.snapshot !== prev.snapshot) apply(); });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let live = true, reading = false;
    const read = async () => {
      if (reading || AppState.currentState !== 'active') return;
      reading = true;
      try {
        const data = await readWorld();
        const time = Date.parse(data.server_now);
        if (!live || !data.account || !Number.isFinite(time) || useAuthStore.getState().user?.id !== userId) return;
        const normalized = normalizeWorldSnapshot(data);
        normalized.jobs = armyJobsWithExpeditions(normalized.jobs, Array.isArray(data.mining_missions) ? data.mining_missions : [], time);
        publishWorldInbox(userId, normalized);
      } catch { /* offline or no World yet: keep the cached figures */ }
      finally { reading = false; }
    };
    void loadWorldInbox(userId).then(read);
    const timer = setInterval(() => { void read(); }, WORLD_ARMY_SYNC_MS);
    return () => { live = false; clearInterval(timer); };
  }, [userId]);
}
