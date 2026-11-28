import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useAuthStore } from '../store/authStore';
import { commandWorld, enrollWorldEstate, enterWorld, readWorld, WorldUnavailableError, worldRequestId } from '../lib/world';
import type { WorldAction, WorldSnapshot } from '../data/world';
import { normalizeWorldSnapshot, WORLD_MILITARY_VERSION } from '../data/worldMilitary';
import { armyJobsWithExpeditions } from '../data/armyExpedition';
import { loadWorldInbox, publishWorldInbox, useWorldInbox } from '../store/worldStore';

export function useWorldSession() {
  const userId = useAuthStore(s => s.user?.id);
  const focused = useIsFocused();
  const snapshot = useWorldInbox(s => s.userId === userId ? s.snapshot : null);
  const serverOffset = useWorldInbox(s => s.userId === userId ? s.serverOffset : 0);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const epoch = useRef(0);
  const reading = useRef(false);
  const submitting = useRef(false);
  const offset = useRef(0);
  const commandFailure = useRef('');
  const pending = useRef<{ signature: string; id: string; requestedAt: string } | null>(null);
  offset.current = serverOffset;

  const accept = useCallback((data: WorldSnapshot) => {
    const serverTime = Date.parse(data.server_now);
    if (!Number.isFinite(serverTime)) return;
    const normalized = normalizeWorldSnapshot(data);
    const missions = Array.isArray(data.mining_missions) ? data.mining_missions : [];
    normalized.jobs = armyJobsWithExpeditions(normalized.jobs, missions, serverTime);
    setError(''); setUnavailable(false);
    if (userId) publishWorldInbox(userId, normalized);
  }, [userId]);
  const refresh = useCallback(async () => {
    if (!userId || reading.current || submitting.current) return;
    const ticket = epoch.current;
    reading.current = true;
    try {
      let data = await readWorld();
      if (!data.account && ticket === epoch.current && !submitting.current) {
        await enrollWorldEstate();
        data = await readWorld();
      }
      if (ticket === epoch.current && !submitting.current) accept(data);
    }
    catch (e) {
      if (ticket === epoch.current) {
        setError(e instanceof Error ? e.message : 'World connection unavailable');
        setUnavailable(e instanceof WorldUnavailableError);
      }
    } finally { if (ticket === epoch.current) reading.current = false; }
  }, [userId, accept]);

  useEffect(() => {
    epoch.current++; reading.current = false; submitting.current = false; pending.current = null;
    setError(''); setBusy(false); setUnavailable(false); setLoading(false);
    if (!userId) return;
    void loadWorldInbox(userId);
    let live = true;
    const ticket = epoch.current;
    setLoading(true);
    void refresh().finally(() => { if (live) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { live = false; if (epoch.current === ticket) epoch.current++; };
  }, [userId, refresh]);

  useEffect(() => {
    if (!userId || !focused || unavailable) return;
    void refresh();
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (!timer) timer = setInterval(() => { void refresh(); }, 15_000); };
    const stop = () => { if (timer) clearInterval(timer); timer = null; };
    if (AppState.currentState === 'active') start();
    const subscription = AppState.addEventListener('change', state => {
      stop(); if (state === 'active') { void refresh(); start(); }
    });
    return () => { stop(); subscription.remove(); };
  }, [userId, focused, unavailable, refresh]);

  const join = useCallback(async () => {
    if (!userId || submitting.current) return;
    const ticket = epoch.current; submitting.current = true; setBusy(true);
    try {
      const entered = await enterWorld();
      if (ticket !== epoch.current) return;
      let data = entered;
      try { data = await readWorld(); } catch { /* Keep the successfully enrolled estate visible. */ }
      if (ticket === epoch.current) accept(data);
    }
    catch (e) { if (ticket === epoch.current) setError(e instanceof Error ? e.message : 'Could not enter world'); }
    finally { if (ticket === epoch.current) { submitting.current = false; setBusy(false); } }
  }, [userId, accept]);

  const run = useCallback(async (action: WorldAction, payload: Record<string, unknown>) => {
    if (!userId || submitting.current) return false;
    commandFailure.current = '';
    const shared = useWorldInbox.getState();
    if ((shared.userId !== userId || shared.snapshot?.military_version !== WORLD_MILITARY_VERSION) && action !== 'appearance') {
      commandFailure.current = 'Military server update required. Please contact support and refresh.';
      setError(commandFailure.current);
      return false;
    }
    const signature = JSON.stringify([action, payload]);
    const existing = pending.current;
    const request = !existing || existing.signature !== signature || Date.now() + offset.current - Date.parse(existing.requestedAt) >= 86_400_000
      ? { signature, id: worldRequestId(), requestedAt: new Date(Date.now() + offset.current).toISOString() }
      : existing;
    pending.current = request;
    const ticket = epoch.current; submitting.current = true; setBusy(true);
    try {
      await commandWorld(action, { ...payload, ...(action==='train'&&shared.snapshot?.account?.army_expansion_version?{cohort:true}:{}), requested_at: request.requestedAt }, request.id);
      if (ticket !== epoch.current) return false;
      pending.current = null;
      // A refresh failure must not turn a successful command into a failed command.
      setError('');
      try { const data = await readWorld(); if (ticket === epoch.current) accept(data); }
      catch { if (ticket === epoch.current) setError('Command accepted. Refresh to see the latest state.'); }
      return ticket === epoch.current;
    } catch (e) {
      if (ticket === epoch.current) {
        commandFailure.current = e instanceof Error ? e.message : 'Command unavailable';
        setError(commandFailure.current);
      }
      return false;
    } finally { if (ticket === epoch.current) { submitting.current = false; setBusy(false); } }
  }, [userId, accept]);

  return { userId, snapshot, loading, busy, error, unavailable, join, refresh, run,
    getCommandError: () => commandFailure.current, serverOffset };
}
