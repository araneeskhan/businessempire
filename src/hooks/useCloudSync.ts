import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { getFreshGameState, useGameStore } from '../store/gameStore';
import { migrateSave, normalizeSaveFields, ensureStateShape, SAVE_VERSION } from '../store/saveMigration';
import { showToastImperative } from '../components/ui';
import { shieldUntil } from '../data/shield';
import { settleOfflineEarnings } from './useOfflineEarnings';

// ── Sync status store ─────────────────────────────────────────────────────────
export interface CloudConflict { userId: string; revision: number; updatedAt: string; save: Record<string, unknown>; }
interface SyncState {
  conflict: CloudConflict | null;
  choiceOpen: boolean;
  status: 'idle' | 'saving' | 'loading' | 'saved' | 'error';
  lastSaved: Date | null;
  setStatus: (s: SyncState['status']) => void;
  setLastSaved: (d: Date) => void;
}
export const useSyncStore = create<SyncState>(set => ({
  conflict: null,
  choiceOpen: false,
  status:    'idle',
  lastSaved: null,
  setStatus:   (status)    => set({ status }),
  setLastSaved:(lastSaved) => set({ lastSaved, status: 'saved' }),
}));

export { SAVE_KEYS } from '../store/saveSchema';
import { extractGameSave } from '../store/saveSchema';

function extractSave(): Record<string, unknown> {
  return { ...extractGameSave(useGameStore.getState()), saveVersion: SAVE_VERSION };
}

// ── Silent-failure guard for the AUTOMATIC sync paths ─────────────────────────
// The two manual "Save to Cloud" buttons (ProfileModal, SettingsScreen) already
// check pushSave's return value and toast themselves. The three automatic paths
// below — login pull-then-push, the 5-minute timer, and the background-transition
// push — never did, so a real failure (e.g. RLS not set up yet) only ever showed
// up as a console network error with nothing on screen. `notifyAutoPushResult`
// is the single place that surfaces those. It's deduped with a module-level flag
// rather than showing a toast every 5 minutes while offline/misconfigured, and
// clears on the next success so a real NEW failure still gets reported.
let autoSyncErrorShown = false;
function notifyAutoPushResult(ok: boolean) {
  if (ok) {
    autoSyncErrorShown = false;
    return;
  }
  if (pushing || choosing || pulls.size) return;
  if (autoSyncErrorShown) return;
  autoSyncErrorShown = true;
  showToastImperative({
    variant: 'error',
    title: useSyncStore.getState().conflict ? 'Cloud copies differ' : 'Cloud save failed',
    subtitle: useSyncStore.getState().conflict ? 'Choose a progress copy in Profile or Settings.' : 'Progress remains on this device. Check your connection.',
  });
}

// ── Push local save → Supabase ────────────────────────────────────────────────
/**
 * Uploads the local save.
 *
 * **Returns `false` on failure — it never throws.** Both the Supabase error and
 * any unexpected exception are handled here so the 5-minute autosave timer and
 * the background-transition save can't take the app down. Callers that want to
 * report the outcome MUST check the return value; an `await pushSave(...)`
 * inside a try/catch will report success for a save that never left the device.
 */
const revisions = new Map<string, number>();
type PullResult = 'loaded' | 'kept_local' | 'no_cloud' | 'conflict' | 'busy' | 'error';
const pulls = new Map<string, Promise<PullResult>>();
let pushing: string | null = null;
let choosing = false;
const revisionKey = (id: string) => 'empire-cloud-revision:' + id;
const ownsSession = (id: string) => useAuthStore.getState().user?.id === id;
async function backupCopies(id: string, cloud: Record<string, unknown>) {
  const key = 'empire-save-recovery:' + id;
  const previous = JSON.parse(await AsyncStorage.getItem(key) ?? '[]');
  await AsyncStorage.setItem(key, JSON.stringify([{ at: new Date().toISOString(), local: extractSave(), cloud },
    ...(Array.isArray(previous) ? previous : [])].slice(0, 3)));
}
function loadProgress(save: Record<string, unknown>) {
  const migrated = migrateSave(save, typeof save.saveVersion === 'number' ? save.saveVersion : 0);
  const current = { ...useGameStore.getState(), ...extractGameSave(getFreshGameState()) } as unknown as Record<string, unknown>;
  migrated.saveOwnerId = useAuthStore.getState().user?.id ?? null;
  useGameStore.setState(ensureStateShape(normalizeSaveFields(migrated, current)) as any, true);
  settleOfflineEarnings();
}
export async function pushSave(userId: string): Promise<boolean> {
  if (useGameStore.getState()._hasHydrated === false) return false;
  if (!ownsSession(userId) || pushing || choosing || pulls.has(userId) || useSyncStore.getState().conflict || !revisions.has(userId)) return false;
  const owner = useGameStore.getState().saveOwnerId;
  if (owner && owner !== userId) return false;
  useGameStore.setState({ saveOwnerId: userId });
  pushing = userId;
  useSyncStore.setState({ status: 'saving' });
  try {
    const gs = useGameStore.getState();
    const metric = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1e300, value)) : 0;
    const { data, error } = await supabase.rpc('commit_game_save', {
      expected_revision: revisions.get(userId), payload: extractSave(),
      reported_worth: metric(gs.netWorth()), reported_earned: metric(gs.totalEarned.toNumber()),
      reported_prestige: gs.prestigeCount, reported_shield: shieldUntil(gs.gameStartTime, gs.armyShieldBroken),
    });
    if (error) throw error;
    if (!ownsSession(userId)) return false;
    if (data.conflict) {
      useSyncStore.setState({ status: 'error', choiceOpen: true, conflict: { userId, revision: data.revision, updatedAt: data.updated_at, save: data.save_data } });
      return false;
    }
    revisions.set(userId, data.revision);
    await AsyncStorage.setItem(revisionKey(userId), String(data.revision));
    if (!ownsSession(userId)) return false;
    useSyncStore.getState().setLastSaved(new Date(data.updated_at));
    return true;
  } catch {
    if (ownsSession(userId)) useSyncStore.setState({ status: 'error' });
    return false;
  } finally { pushing = null; }
}
export async function pullSave(userId: string, options: { prompt?: boolean } = {}): Promise<PullResult> {
  if (!ownsSession(userId)) return 'no_cloud';
  if (useGameStore.getState()._hasHydrated === false) return 'busy';
  if (pushing || choosing) return 'busy';
  const existing = pulls.get(userId);
  if (existing) return existing;
  const request = readSave(userId, options.prompt ?? false);
  pulls.set(userId, request);
  try { return await request; }
  finally { if (pulls.get(userId) === request) pulls.delete(userId); }
}
async function readSave(userId: string, prompt: boolean): Promise<PullResult> {
  if (!ownsSession(userId)) return 'no_cloud';
  revisions.delete(userId);
  useSyncStore.setState({ status: 'loading', conflict: null });
  try {
    const { data, error } = await supabase.from('game_saves')
      .select('save_data, updated_at, save_revision').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    const stored = await AsyncStorage.getItem(revisionKey(userId));
    if (!ownsSession(userId)) return 'no_cloud';
    if (!data) {
      revisions.set(userId, 0);
      useSyncStore.setState({ status: 'idle' });
      return 'no_cloud';
    }
    const revision = Number(data.save_revision);
    if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Save server update required');
    if (!prompt && stored !== null && Number(stored) === revision && useGameStore.getState().saveOwnerId === userId) {
      revisions.set(userId, revision);
      useSyncStore.setState({ status: 'saved', lastSaved: new Date(data.updated_at) });
      return 'kept_local';
    }
    useSyncStore.setState({ status: 'idle', choiceOpen: true, conflict: { userId, revision, updatedAt: data.updated_at, save: data.save_data } });
    return 'conflict';
  } catch {
    if (ownsSession(userId)) useSyncStore.setState({ status: 'error' });
    return 'error';
  }
}
export async function resolveCloudConflict(source: 'local' | 'cloud'): Promise<boolean> {
  const conflict = useSyncStore.getState().conflict;
  if (!conflict || choosing || pushing || pulls.has(conflict.userId) || !ownsSession(conflict.userId)) return false;
  choosing = true;
  try {
    const { data, error } = await supabase.from('game_saves')
      .select('save_data, updated_at, save_revision').eq('user_id', conflict.userId).single();
    if (error || !data || !ownsSession(conflict.userId)) return false;
    if (Number(data.save_revision) !== conflict.revision) {
      useSyncStore.setState({ conflict: { ...conflict, revision: Number(data.save_revision), updatedAt: data.updated_at, save: data.save_data } });
      return false;
    }
    await backupCopies(conflict.userId, data.save_data);
    if (!ownsSession(conflict.userId)) return false;
    revisions.set(conflict.userId, conflict.revision);
    await AsyncStorage.setItem(revisionKey(conflict.userId), String(conflict.revision));
    if (!ownsSession(conflict.userId)) return false;
    if (source === 'cloud') loadProgress(data.save_data);
    else useGameStore.setState({ saveOwnerId: conflict.userId });
    useSyncStore.setState({ conflict: null, choiceOpen: false, status: source === 'cloud' ? 'saved' : 'idle', lastSaved: new Date(data.updated_at) });
  } catch { return false; }
  finally { choosing = false; }
  if (source === 'cloud') return true;
  const saved = await pushSave(conflict.userId);
  // An unsuccessful upload is not a completed choice. Keep recovery and retry visible.
  if (!saved && ownsSession(conflict.userId) && !useSyncStore.getState().conflict) {
    useSyncStore.setState({ conflict, choiceOpen: true, status: 'error' });
  }
  return saved;
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
export interface LeaderboardRow {
  username: string;
  net_worth: number;
  total_earned: number;
  prestige_count: number;
  /** Epoch ms this account's new-player shield lapses, or null if broken/expired/unset. */
  army_shield_until: number | null;
  updated_at: string;
  avatar_id?: string;
  empire_name?: string;
}

let _leaderboardCache: LeaderboardRow[] = [];

export function getCachedLeaderboard(): LeaderboardRow[] {
  return _leaderboardCache;
}

/**
 * Returns `{ rows, error }` rather than silently swallowing failures —
 * an empty `rows` array used to mean either "no data" or "the request
 * failed", indistinguishably. Callers should branch on `error`, not on
 * `rows.length === 0`.
 */
export async function fetchLeaderboard(): Promise<{ rows: LeaderboardRow[]; error: boolean }> {
  try {
    const { data, error } = await supabase
      .from('leaderboard')
      .select('*')
      .order('net_worth', { ascending: false })
      .limit(100);
    const rows = (data as LeaderboardRow[] | null) ?? [];
    if (!error && rows.length > 0) {
      _leaderboardCache = rows;
    }
    return { rows, error: !!error };
  } catch {
    return { rows: _leaderboardCache, error: true };
  }
}

/**
 * Projected global rank for a supplied net worth, independent of the top-100
 * window `fetchLeaderboard()` returns. The supplied value may be local and
 * unsynced; callers must not present this as a verified account rank. Uses an exact head-count query rather than
 * fetching every row, so it stays cheap regardless of player count.
 * Returns null on failure so callers can fall back to not showing a rank.
 */
export async function fetchMyRank(netWorth: number): Promise<number | null> {
  try {
  if (!Number.isFinite(netWorth)) return null;
  const { count, error } = await supabase
    .from('leaderboard')
    .select('*', { count: 'exact', head: true })
    .gt('net_worth', netWorth);
  if (error || count === null) return null;
  return count + 1;
  } catch { return null; }
}

// ── Hook: wires up auto-sync ──────────────────────────────────────────────────
export function useCloudSync() {
  const user  = useAuthStore(s => s.user);
  const userId = user?.id;
  const hydrated = useGameStore(s => s._hasHydrated);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    useSyncStore.setState({ conflict: null, choiceOpen: false, status: 'idle', lastSaved: null });
    if (!userId || !hydrated) return;

    // Pull on login / re-auth
    pullSave(userId).then(result => {
      // Claim local guest progress immediately for a new account, not five minutes later.
      if (result === 'no_cloud' && ownsSession(userId)) pushSave(userId).then(notifyAutoPushResult);
    });

    // Push every 5 minutes
    timer.current = setInterval(() => { pushSave(userId).then(notifyAutoPushResult); }, 5 * 60 * 1000);

    // Push when app goes to background
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') pushSave(userId).then(notifyAutoPushResult);
    });

    return () => {
      if (timer.current) clearInterval(timer.current);
      sub.remove();
    };
  }, [userId, hydrated]);
}
