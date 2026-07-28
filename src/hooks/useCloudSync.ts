import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { migrateSave, normalizeSaveFields, SAVE_VERSION } from '../store/saveMigration';
import { showToastImperative } from '../components/ui';

// ── Sync status store ─────────────────────────────────────────────────────────
interface SyncState {
  status: 'idle' | 'saving' | 'loading' | 'saved' | 'error';
  lastSaved: Date | null;
  setStatus: (s: SyncState['status']) => void;
  setLastSaved: (d: Date) => void;
}
export const useSyncStore = create<SyncState>(set => ({
  status:    'idle',
  lastSaved: null,
  setStatus:   (status)    => set({ status }),
  setLastSaved:(lastSaved) => set({ lastSaved, status: 'saved' }),
}));

// ── Exact keys that match gameStore partialize ────────────────────────────────
const SAVE_KEYS = [
  'money', 'totalEarned', 'ownedProperties', 'ownedSubBusinesses',
  'lastTickTime', 'purchasedUpgrades', 'unlockedAchievements',
  'totalUpgradesDone', 'prestigeMultiplier', 'prestigeCount', 'xp',
  'loans', 'dailyStreak', 'lastDailyBonus', 'claimedGoalIds',
  'stockPrices', 'stockHoldings', 'stockAvgCost', 'totalStockProfit',
  'lastStockTick', 'lastDividendTick', 'enterprises',
  'activeContracts', 'completedContractIds',
  'hiredAdvisors', 'lastSalaryTick',
  'completedResearch', 'activeResearch',
  'economicPhase', 'economicPhaseEndsAt',
  'reputation', 'unlockedRegions', 'activeOperations',
  'prestigeTokens', 'purchasedPrestigeUpgrades',
  'activeVentures', 'totalVentureProfit', 'completedVentureCount',
  'gameStartTime',
  'blackMarketDeals', 'blackMarketRefreshAt', 'blackMarketSeed',
  'propertyDiscountPct', 'propertyDiscountExpiry',
  'incomeSurgeMult', 'incomeSurgeExpiry',
  'lastPowerCardTime', 'powerCardActiveSec',
  'lastCeoEventTime', 'completedCeoEventIds',
  'lastAuctionEnd', 'auctionWonCount', 'activeAuction',
] as const;

function extractSave(): Record<string, unknown> {
  const state = useGameStore.getState() as unknown as Record<string, unknown>;
  const save: Record<string, unknown> = { saveVersion: SAVE_VERSION };
  for (const k of SAVE_KEYS) {
    if (k in state) save[k] = state[k];
  }
  return save;
}

// ── Push local save → Supabase ────────────────────────────────────────────────
export async function pushSave(userId: string) {
  const { setStatus, setLastSaved } = useSyncStore.getState();
  setStatus('saving');
  try {
    const save = extractSave();
    const gs   = useGameStore.getState() as any;
    const { error } = await supabase.from('game_saves').upsert({
      user_id:      userId,
      save_data:    save,
      net_worth:    gs.netWorth?.() ?? 0,
      total_earned: gs.totalEarned ?? 0,
      updated_at:   new Date().toISOString(),
    }, { onConflict: 'user_id' });

    if (error) { setStatus('error'); return false; }
    setLastSaved(new Date());
    return true;
  } catch {
    setStatus('error');
    return false;
  }
}

// ── Pull cloud save → local ───────────────────────────────────────────────────
export async function pullSave(userId: string): Promise<'loaded' | 'kept_local' | 'no_cloud'> {
  const { setStatus } = useSyncStore.getState();
  setStatus('loading');
  try {
    const { data, error } = await supabase
      .from('game_saves')
      .select('save_data, total_earned, updated_at')
      .eq('user_id', userId)
      .single();

    if (error || !data) { setStatus('idle'); return 'no_cloud'; }

    const cloudEarned = (data.total_earned as number) ?? 0;
    const localEarned = useGameStore.getState().totalEarned;
    const localEarnedNum = typeof localEarned === 'number' ? localEarned : (localEarned as any).toNumber?.() ?? 0;

    if (cloudEarned > localEarnedNum) {
      // Cloud is ahead — migrate blob to current schema, then load it.
      try {
        const raw = data.save_data as Record<string, unknown>;
        const fromVersion = typeof raw?.saveVersion === 'number' ? raw.saveVersion : 0;
        const migrated = migrateSave(raw, fromVersion);
        // Same null-safety + Decimal round-trip fixup gameStore's own persist
        // `merge` applies for the AsyncStorage path — a cloud save can be
        // missing/null fields or an old schema just as easily as a local one.
        const current = useGameStore.getState() as unknown as Record<string, unknown>;
        const normalized = normalizeSaveFields(migrated, current);
        useGameStore.setState(normalized as any, true);
        useSyncStore.setState({ status: 'saved', lastSaved: new Date(data.updated_at) });
      } catch {
        // Migration failed — keep local state, show non-blocking toast.
        showToastImperative({
          variant: 'warning',
          title: 'Save reset — could not load previous progress',
        });
        setStatus('idle');
      }
      return 'loaded';
    }

    // Local is ahead — push it up immediately
    await pushSave(userId);
    return 'kept_local';
  } catch {
    setStatus('error');
    return 'no_cloud';
  }
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
export async function fetchLeaderboard() {
  const { data } = await supabase
    .from('leaderboard')
    .select('username, net_worth, total_earned, updated_at')
    .order('net_worth', { ascending: false })
    .limit(50);
  return data ?? [];
}

// ── Hook: wires up auto-sync ──────────────────────────────────────────────────
export function useCloudSync() {
  const user  = useAuthStore(s => s.user);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!user) return;

    // Pull on login / re-auth
    pullSave(user.id);

    // Push every 5 minutes
    timer.current = setInterval(() => pushSave(user.id), 5 * 60 * 1000);

    // Push when app goes to background
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') pushSave(user.id);
    });

    return () => {
      if (timer.current) clearInterval(timer.current);
      sub.remove();
    };
  }, [user?.id]);
}
