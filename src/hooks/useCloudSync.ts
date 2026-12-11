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
import { throttledStorage } from '../store/throttledStorage';
import { toNumberSafe } from '../lib/num';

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
  if (useSyncStore.getState().status === 'idle' && !useSyncStore.getState().conflict) return;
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
type SaveRow = { save_revision: unknown; updated_at: string; save_data: Record<string, unknown> };
const revisionKey = (id: string) => 'empire-cloud-revision:' + id;
const ownsSession = (id: string) => useAuthStore.getState().user?.id === id;
// Only ignore setup preferences and automatically generated clocks/market data.
// Every other saved field must still match a fresh game before it can be replaced.
const FRESH_IGNORED = new Set(['saveVersion', 'saveOwnerId', 'analyticsConsent', 'musicEnabled', 'sfxEnabled', 'hapticsEnabled',
  'reducedMotion', 'graphicsQuality', 'notificationsEnabled', 'tutorialStep', 'empireNamee', 'avatarId', 'playerBio',
  'gameStartTime', 'lastTickTime', 'lastStockTick', 'lastDividendTick', 'lastSalaryTick', 'lastPrestigeAt',
  'lastEnergyRegen', 'lastWantedDecay', 'lastCrimeTick', 'lastHeatDecay', 'lastContrabandPriceTick', 'lastInfluenceTick', 'lastRaidCheck', 'lastTransportTick', 'lastTransportSalaryTick', 'lastDemandEventCheck',
  'lastVaultInterestTick', 'lastLifestyleCheck', 'lastSuspicionDecay', 'lastTrustPassiveTick', 'lastFrontIncomeAt',
  'lastDistrictTickAt', 'lastIndustryTick', 'lastOperationsAt', 'lastSupplyTick', 'lastArmyRaidCheck',
  'economicPhaseEndsAt', 'taxDueAt', 'nextAuthorityInvestigationAt', 'storyNextAt', 'seasonId',
  'stockPrices', 'contrabandPrices', 'currentFuelPrice', 'contractBoard', 'contractBoardRefreshAt',
  'blackMarketDeals', 'blackMarketRefreshAt', 'blackMarketSeed', 'dailyChallenges', 'lastChallengeDay',
  'netWorthHistory', 'lastNetWorthSnap']);
export function isFreshLocalSave(current: Record<string, unknown>, fresh: Record<string, unknown>): boolean {
  if (current.saveOwnerId != null) return false;
  try {
    return Object.keys(fresh).every(key => FRESH_IGNORED.has(key) || JSON.stringify(current[key]) === JSON.stringify(fresh[key]));
  } catch { return false; }
}
function localIsFresh(): boolean {
  return isFreshLocalSave(extractGameSave(useGameStore.getState()), extractGameSave(getFreshGameState()));
}
export function validCloudSave(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const save = value as Record<string, unknown>;
  return (typeof save.money === 'number' && Number.isFinite(save.money) && save.money >= 0
    || typeof save.money === 'string' && /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(save.money))
    && (typeof save.saveVersion !== 'number' || Number.isSafeInteger(save.saveVersion) && save.saveVersion >= 0 && save.saveVersion <= SAVE_VERSION);
}
export type SaveBackup = { at: string; local: Record<string, unknown>; cloud: Record<string, unknown> };
const backupKey = (userId: string) => 'empire-save-recovery:' + userId;

export async function readSaveBackups(userId: string): Promise<SaveBackup[]> {
  if (!ownsSession(userId)) return [];
  const raw = await AsyncStorage.getItem(backupKey(userId));
  if (!ownsSession(userId) || !raw) return [];
  const backups: unknown = JSON.parse(raw);
  if (!Array.isArray(backups)) return [];
  return backups.filter((entry): entry is SaveBackup => entry && typeof entry.at === 'string' &&
    validCloudSave(entry.local) && validCloudSave(entry.cloud));
}

async function backupCopies(id: string, cloud: Record<string, unknown>) {
  const previous = await readSaveBackups(id);
  if (!ownsSession(id)) throw new Error('Save account changed');
  await AsyncStorage.setItem(backupKey(id), JSON.stringify([{ at: new Date().toISOString(), local: extractSave(), cloud }, ...previous].slice(0, 3)));
}

function canUseCloud(id: string, save: unknown): save is Record<string, unknown> {
  return validCloudSave(save) && (save.saveOwnerId == null || save.saveOwnerId === id);
}

function automaticSource(id: string, cloud: Record<string, unknown>): 'local' | 'cloud' | null {
  const local = useGameStore.getState();
  if (local.saveOwnerId !== id) {
    const sameEmpire = local.saveOwnerId == null && local.gameStartTime > 0 && cloud.gameStartTime === local.gameStartTime;
    if (!sameEmpire) return localIsFresh() ? 'cloud' : null;
  }

  // Cash and tick timestamps change passively. Prestige and earned XP
  // recognize advancement without treating recent spending as lost progress.
  for (const key of ['prestigeCount', 'xp', 'totalUpgradesDone', 'contractsCompleted'] as const) {
    const localValue = Number(local[key] ?? 0);
    const cloudValue = Number(cloud[key] ?? 0);
    if (Number.isFinite(localValue) && Number.isFinite(cloudValue) && localValue !== cloudValue) {
      return localValue > cloudValue ? 'local' : 'cloud';
    }
  }
  return 'cloud';
}

function exposeConflict(id: string, row: SaveRow, prompt = false) {
  useSyncStore.setState({
    status: 'idle', choiceOpen: prompt,
    conflict: { userId: id, revision: Number(row.save_revision), updatedAt: row.updated_at, save: row.save_data },
  });
}

async function recordRevision(id: string, revision: number, updatedAt: string) {
  await AsyncStorage.setItem(revisionKey(id), String(revision));
  if (!ownsSession(id)) return;
  revisions.set(id, revision);
  useSyncStore.setState({ conflict: null, choiceOpen: false, status: 'saved', lastSaved: new Date(updatedAt) });
}

async function readCloud(id: string): Promise<SaveRow | null> {
  const { data, error } = await supabase.from('game_saves')
    .select('save_data, updated_at, save_revision').eq('user_id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (!Number.isSafeInteger(Number(data.save_revision)) || Number(data.save_revision) < 0 || !canUseCloud(id, data.save_data)) {
    throw new Error('Invalid cloud save');
  }
  return data;
}

async function commitLocal(id: string, revision: number): Promise<SaveRow | null> {
  const gs = useGameStore.getState();
  const metric = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1e300, value)) : 0;
  const { data, error } = await supabase.rpc('commit_game_save', {
    expected_revision: revision, payload: { ...extractSave(), saveOwnerId: id },
    reported_worth: metric(gs.netWorth()), reported_earned: metric(toNumberSafe(gs.totalEarned)),
    reported_prestige: gs.prestigeCount, reported_shield: shieldUntil(gs.gameStartTime, gs.armyShieldBroken),
  });
  if (error) throw error;
  if (!ownsSession(id)) return null;
  if (!data || !Number.isSafeInteger(Number(data.revision)) || Number(data.revision) < 0) throw new Error('Invalid save revision');
  const committed = Number(data.revision);
  if (data.conflict) {
    if (!canUseCloud(id, data.save_data)) throw new Error('Invalid cloud save');
    return { save_revision: committed, updated_at: data.updated_at, save_data: data.save_data };
  }
  if (gs.saveOwnerId !== id) {
    useGameStore.setState({ saveOwnerId: id });
    await throttledStorage.flush();
    if (!ownsSession(id)) return null;
  }
  await recordRevision(id, committed, data.updated_at);
  return null;
}

async function reconcileCopies(id: string, cloud: SaveRow): Promise<PullResult> {
  if (!automaticSource(id, cloud.save_data)) {
    exposeConflict(id, cloud);
    return 'conflict';
  }

  const latest = await readCloud(id);
  if (!latest || !ownsSession(id)) throw new Error('Cloud save changed');
  if (!automaticSource(id, latest.save_data)) {
    exposeConflict(id, latest);
    return 'conflict';
  }
  await backupCopies(id, latest.save_data);
  if (!ownsSession(id)) return 'no_cloud';

  // Re-evaluate after storage I/O in case the player advanced while we backed up.
  const stillPreferred = automaticSource(id, latest.save_data);
  if (!stillPreferred) {
    exposeConflict(id, latest);
    return 'conflict';
  }
  const revision = Number(latest.save_revision);
  if (stillPreferred === 'cloud') {
    loadProgress(latest.save_data);
    await throttledStorage.flush();
    if (!ownsSession(id)) return 'no_cloud';
    await recordRevision(id, revision, latest.updated_at);
    return 'loaded';
  }
  const conflict = await commitLocal(id, revision);
  if (!ownsSession(id)) return 'no_cloud';
  if (!conflict) return 'kept_local';

  // A concurrent commit gets another automatic check on the next sync.
  useSyncStore.setState({ conflict: null, choiceOpen: false, status: 'idle' });
  return 'busy';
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
  if (!ownsSession(userId) || pushing || choosing || pulls.has(userId) || useSyncStore.getState().conflict) return false;
  const revision = revisions.get(userId);
  const owner = useGameStore.getState().saveOwnerId;
  if (revision === undefined || (owner && owner !== userId)) return false;
  pushing = userId;
  useSyncStore.setState({ status: 'saving' });
  try {
    const conflict = await commitLocal(userId, revision);
    if (!ownsSession(userId)) return false;
    if (!conflict) return true;
    revisions.delete(userId);
    const result = await reconcileCopies(userId, conflict);
    return result === 'loaded' || result === 'kept_local';
  } catch {
    if (ownsSession(userId)) useSyncStore.setState({ status: 'error' });
    return false;
  } finally { pushing = null; }
}

export async function pullSave(userId: string, options: { prompt?: boolean } = {}): Promise<PullResult> {
  if (!ownsSession(userId)) return 'no_cloud';
  if (useGameStore.getState()._hasHydrated === false || pushing || choosing) return 'busy';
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
  useSyncStore.setState({ status: 'loading', conflict: null, choiceOpen: false });
  try {
    const data = await readCloud(userId);
    const stored = await AsyncStorage.getItem(revisionKey(userId));
    if (!ownsSession(userId)) return 'no_cloud';
    if (!data) {
      revisions.set(userId, 0);
      useSyncStore.setState({ status: 'idle' });
      return 'no_cloud';
    }
    const revision = Number(data.save_revision);
    if (!prompt && stored !== null && Number(stored) === revision && useGameStore.getState().saveOwnerId === userId) {
      revisions.set(userId, revision);
      useSyncStore.setState({ status: 'saved', lastSaved: new Date(data.updated_at) });
      return 'kept_local';
    }
    if (prompt) {
      exposeConflict(userId, data, true);
      return 'conflict';
    }
    return await reconcileCopies(userId, data);
  } catch {
    if (ownsSession(userId)) useSyncStore.setState({ status: 'error' });
    return 'error';
  }
}

export async function resolveCloudConflict(source: 'local' | 'cloud'): Promise<boolean> {
  const conflict = useSyncStore.getState().conflict;
  if (!conflict || choosing || pushing || pulls.has(conflict.userId) || !ownsSession(conflict.userId)) return false;
  const id = conflict.userId;
  const owner = useGameStore.getState().saveOwnerId;
  if (source === 'local' && owner && owner !== id) return false;
  choosing = true;
  try {
    const data = await readCloud(id);
    if (!data || !ownsSession(id)) return false;
    if (Number(data.save_revision) !== conflict.revision) {
      exposeConflict(id, data, useSyncStore.getState().choiceOpen);
      return false;
    }
    await backupCopies(id, data.save_data);
    if (!ownsSession(id)) return false;
    if (source === 'cloud') {
      loadProgress(data.save_data);
      await throttledStorage.flush();
      if (!ownsSession(id)) return false;
      await recordRevision(id, conflict.revision, data.updated_at);
    } else {
      const newer = await commitLocal(id, conflict.revision);
      if (!ownsSession(id)) return false;
      if (newer) {
        exposeConflict(id, newer, useSyncStore.getState().choiceOpen);
        return false;
      }
    }
    return ownsSession(id);
  } catch {
    if (ownsSession(id)) useSyncStore.setState({ status: 'error' });
    return false;
  } finally { choosing = false; }
}

/** Explicit recovery keeps its selected copy even if a newer revision races the upload. */
export async function restoreSavedCopy(userId: string, save: Record<string, unknown>): Promise<'saved' | 'local' | 'unavailable'> {
  if (!ownsSession(userId) || !canUseCloud(userId, save) || pushing || choosing || pulls.has(userId) ||
    useGameStore.getState()._hasHydrated === false) return 'unavailable';

  choosing = true;
  let applied = false;
  let previous: SaveRow | null = null;
  try {
    previous = await readCloud(userId);
    if (!ownsSession(userId)) return 'unavailable';
    if (previous) await backupCopies(userId, previous.save_data);
    else await AsyncStorage.setItem('empire-manual-recovery:' + userId, JSON.stringify(extractSave()));
    if (!ownsSession(userId)) return 'unavailable';

    loadProgress(save);
    applied = true;
    await throttledStorage.flush();
    if (!ownsSession(userId)) return 'unavailable';
    const newer = await commitLocal(userId, Number(previous?.save_revision ?? 0));
    if (!ownsSession(userId)) return 'unavailable';
    if (!newer) return 'saved';
    revisions.delete(userId);
    exposeConflict(userId, newer);
    return 'local';
  } catch {
    if (!ownsSession(userId)) return 'unavailable';
    if (applied && previous) exposeConflict(userId, previous);
    useSyncStore.setState({ status: 'error' });
    return applied ? 'local' : 'unavailable';
  } finally { choosing = false; }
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
    const sync = async (initial = false) => {
      if (initial || !revisions.has(userId)) {
        if (!initial && useSyncStore.getState().conflict) return;
        const result = await pullSave(userId);
        if (result !== 'no_cloud') return;
      }
      if (ownsSession(userId)) notifyAutoPushResult(await pushSave(userId));
    };
    void sync(true);
    timer.current = setInterval(() => { void sync(); }, 5 * 60 * 1000);

    // Push when app goes to background
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') {
        if (revisions.has(userId)) void pushSave(userId).then(notifyAutoPushResult);
      } else if (state === 'active' && !revisions.has(userId)) void sync();
    });

    return () => {
      if (timer.current) clearInterval(timer.current);
      sub.remove();
    };
  }, [userId, hydrated]);
}
