import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { migrateSave, normalizeSaveFields, ensureStateShape, SAVE_VERSION } from '../store/saveMigration';
import { showToastImperative } from '../components/ui';
import { shieldUntil } from '../data/shield';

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
// This list mirrors gameStore.ts's `partialize` field-for-field — if a field
// is added to local persistence, it MUST be added here too, or it saves locally but
// silently never reaches the cloud (a real gap this list used to have: the
// entire Crime, Transportation, Underground, Legal/Tax, and Challenges
// systems, plus profile/settings and history logs, were missing).
export const SAVE_KEYS = [
  // Settings & profile
  'analyticsConsent', 'musicEnabled', 'sfxEnabled', 'hapticsEnabled',
  'reducedMotion', 'tutorialStep', 'notificationsEnabled',
  'empireNamee', 'avatarId', 'playerBio',
  // Core economy
  'money', 'totalEarned', 'ownedProperties', 'ownedSubBusinesses', 'activeAdCampaigns',
  'lastTickTime', 'purchasedUpgrades', 'unlockedAchievements',
  'totalUpgradesDone', 'prestigeMultiplier', 'prestigeCount', 'lastPrestigeAt', 'xp',
  'loans', 'recentLoanTimestamps', 'dailyStreak', 'lastDailyBonus', 'lastDailySpinAt', 'lastSpinPromptAt', 'notifSnoozes', 'claimedGoalIds',
  // Stock market
  'stockPrices', 'stockHoldings', 'stockAvgCost', 'shortHoldings', 'totalStockProfit',
  'lastStockTick', 'lastDividendTick',
  // Mergers & contracts
  'enterprises', 'activeContracts', 'contractBoard', 'contractBoardRefreshAt',
  'contractRerollAt', 'contractsCompleted', 'contractsFailed', 'contractStreak',
  'contractBestStreak', 'totalContractEarnings', 'contractResults',
  // Advisors & research
  'hiredAdvisors', 'lastSalaryTick',
  'completedResearch', 'activeResearch', 'activeBoosts', 'activeSynergies',
  // Economic cycle
  'economicPhase', 'economicPhaseEndsAt',
  // Reputation, regions, ops, prestige upgrades
  'reputation', 'lastDonationAt', 'lastPRCampaignAt',
  'unlockedRegions', 'activeOperations',
  'prestigeTokens', 'purchasedPrestigeUpgrades',
  // Ventures
  'activeVentures', 'totalVentureProfit', 'completedVentureCount',
  'gameStartTime', 'earlyBirdDiscountExpiry',
  // Black market / surges
  'blackMarketDeals', 'blackMarketRefreshAt', 'blackMarketSeed',
  'propertyDiscountPct', 'propertyDiscountExpiry',
  'activeSurges', 'incomeSurgeMult', 'incomeSurgeExpiry',
  // Power Cards
  'lastPowerCardTime', 'powerCardActiveSec',
  // CEO Events
  'lastCeoEventTime', 'completedCeoEventIds',
  // Auction
  'lastAuctionEnd', 'auctionWonCount', 'activeAuction',
  // Daily Challenges
  'dailyChallenges', 'activeChallenges', 'lastChallengeDay', 'completedChallengeIds',
  // Net worth history & transactions
  'netWorthHistory', 'lastNetWorthSnap', 'transactions',
  // Underground economy
  'heat', 'streetCred', 'influence',
  'contrabandInventory', 'contrabandAvgCost', 'contrabandPrices', 'ownedTerritories', 'totalContrabandProfit',
  // Crime system
  'crimeStats', 'crimeEnergy', 'crimeMaxEnergy', 'lastEnergyRegen',
  'dirtyMoney', 'totalDirtyEarned',
  'wantedLevel', 'lastWantedDecay', 'infamy', 'bustUntil', 'lastBustedCrimeId',
  'activeTraining', 'crimeInventory', 'hiredCrew', 'crimeProficiency', 'policeIntel',
  'crimeTimeline', 'witnessWindow', 'witnessCount', 'witnessPayout', 'lastFreeWitnessPay',
  'bribedOfficials', 'totalCrimeEarnings', 'statBoostExpiry', 'statBoostAmount',
  'lastCrimeTick', 'ownedStreetGear', 'unlockedInfamyPerks', 'assignedCrew', 'crewLastRun',
  // Transportation
  'ownedFleets', 'activeRoutes', 'hiredTransportDrivers',
  'transportUpgrades', 'fleetSubUpgrades', 'activeSmugRoutes', 'totalTransportEarned',
  // Legal & Tax System
  'govTrust', 'taxDueAt', 'taxBillAmount', 'taxStreak', 'totalTaxPaid',
  'auditActive', 'auditEndsAt', 'suspicionPoints',
  'legalVaultBalance', 'lastVaultInterestTick', 'ownedFronts',
  'legalNotifications', 'authorityInvestigationEndsAt', 'nextAuthorityInvestigationAt',
  'lastLifestyleCheck', 'lastSuspicionDecay', 'lastTrustPassiveTick',
  // Army & warfare
  'troops', 'trainingQueue', 'supplies', 'lastSupplyTick',
  'hospital', 'activeHealing', 'activeMarch', 'spyMissions',
  'intelDossiers', 'battleReports', 'targetCooldowns',
  'barracksLevel', 'hospitalLevel', 'activeBarracksUpgrade', 'activeHospitalUpgrade',
  'militaryResearchLevels', 'activeMilitaryResearch',
  'totalBattlesWon', 'totalBattlesLost', 'totalLooted', 'troopsLostTotal',
  'lastArmyRaidCheck', 'armyShieldBroken', 'armyIntroSeen', 'armyPresets',
  // Heroes
  'heroShards', 'ownedHeroes', 'activeHeroIds', 'nextFreeRecruitAt', 'heroXp',

  // ⚠️ GOLD COINS AND THE ACCESS THEY BOUGHT. These were persisted locally and
  // omitted from this list, which meant a reinstall or a second device pulled a
  // cloud save with no coins and no `unlockedSinks` in it — and `pullSave` calls
  // `setState(..., true)` in REPLACE mode. The player lost the balance and the
  // Personal AI Agent they had paid 50 coins for: ten watched videos, or
  // twenty-five days of free claims. Of every field in this file these are the
  // two that cost real attention to earn, so they are the two that must never be
  // device-local.
  //
  // The daily ad counters ride along on purpose. Leaving them out would let a
  // player refill `DAILY_AD_CAP` by signing in on a second device, which is the
  // same hole the local-persist omission opened by restarting the app.
  'goldCoins', 'goldCoinsEarnedTotal',
  'adsWatchedToday', 'adDayStamp', 'lastFreeClaimAt', 'unlockedSinks',

  // Ad boosts. `pendingLevelUp` is excluded for the same reason it is excluded
  // from `partialize` — it is a transient "open the modal" flag, not progress.
  'turboBoostUntil', 'boostUses', 'boostsWatchedTotal', 'lastSeenLevel',

  // ⚠️ The Analyst's learned weights. `analystAffinity` is built from the
  // player's own accept/ignore history and cannot be reconstructed from any
  // other field, so dropping it on a device change silently resets the
  // recommender to neutral with nothing on screen to say so.
  'analystAffinity',
  // Industry, Boardrooms, Politics, MegaProjects & Offshore
  'warehouseStock', 'warehouseTier', 'facilities', 'totalIndustryEarned',
  'boardrooms', 'activeElection', 'enactedBills', 'lastElectionResult',
  'politicalCapital', 'exposure', 'activeWaivers', 'ownedWaivers', 'scandalCooldownEnd', 'politicalFaction',
  'megaProjects', 'incorporatedHavens', 'globalSuspicion', 'interpolInvestigationEndsAt',
  'ownedCollectibles', 'activeVipAuction', 'lastVipAuctionEnd',
  // Reputation, Foreclosures, C-Suite, Chronicle, & Trading Windows
  'factionReputation', 'foreclosureDeals', 'hiredExecs', 'chronicle',
  'valePactEndsAt', 'activeDisagreement', 'stockTradeWindows',
] as const;

function extractSave(): Record<string, unknown> {
  const state = useGameStore.getState() as unknown as Record<string, unknown>;
  const save: Record<string, unknown> = { saveVersion: SAVE_VERSION };
  for (const k of SAVE_KEYS) {
    if (k in state) save[k] = state[k];
  }
  return save;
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
  if (autoSyncErrorShown) return;
  autoSyncErrorShown = true;
  showToastImperative({
    variant: 'error',
    title: 'Cloud save failed',
    subtitle: 'Your progress is safe on this device — check your connection.',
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
export async function pushSave(userId: string): Promise<boolean> {
  const { setStatus, setLastSaved } = useSyncStore.getState();
  setStatus('saving');
  try {
    const save = extractSave();
    const gs   = useGameStore.getState() as any;
    const { error } = await supabase.from('game_saves').upsert({
      user_id:           userId,
      save_data:         save,
      net_worth:         gs.netWorth?.() ?? 0,
      total_earned:      gs.totalEarned ?? 0,
      prestige_count:    gs.prestigeCount ?? 0,
      // Pushed as its own column, not just inside save_data — OTHER players'
      // ghost-target derivation reads this straight off the leaderboard view
      // without ever touching this account's save_data blob.
      army_shield_until: shieldUntil(gs.gameStartTime, gs.armyShieldBroken),
      updated_at:        new Date().toISOString(),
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
        const normalized = ensureStateShape(normalizeSaveFields(migrated, current));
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
    notifyAutoPushResult(await pushSave(userId));
    return 'kept_local';
  } catch {
    setStatus('error');
    return 'no_cloud';
  }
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
 * True global rank by net worth, independent of the top-100 window
 * `fetchLeaderboard()` returns. Uses an exact head-count query rather than
 * fetching every row, so it stays cheap regardless of player count.
 * Returns null on failure so callers can fall back to not showing a rank.
 */
export async function fetchMyRank(netWorth: number): Promise<number | null> {
  const { count, error } = await supabase
    .from('leaderboard')
    .select('*', { count: 'exact', head: true })
    .gt('net_worth', netWorth);
  if (error || count === null) return null;
  return count + 1;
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
    timer.current = setInterval(() => { pushSave(user.id).then(notifyAutoPushResult); }, 5 * 60 * 1000);

    // Push when app goes to background
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') pushSave(user.id).then(notifyAutoPushResult);
    });

    return () => {
      if (timer.current) clearInterval(timer.current);
      sub.remove();
    };
  }, [user?.id]);
}
