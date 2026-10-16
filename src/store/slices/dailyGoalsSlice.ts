import type { StateCreator } from 'zustand';
import { ALL_GOALS, getGoalProgress, getDailyReward } from '../../data/goals';
import { goalProgressState } from '../goalSelector';
import { pickWeightedReward, type SpinRewardDef } from '../../data/dailySpin';
import { toNumberSafe } from '../../lib/num';
import type { GameState } from '../types';
import { DAILY_COOLDOWN_MS, nextDailyStreak } from '../../data/rewardTiming';

/** Both dailies run on the same 23h clock — one constant, not two literals. */
export { DAILY_COOLDOWN_MS } from '../../data/rewardTiming';

export interface DailyGoalsSlice {
  dailyStreak: number;
  lastDailyBonus: number;
  lastDailySpinAt: number;
  rewardedSpinTickets: number;
  /**
   * When the spin wheel last PRESENTED itself, as opposed to when it was last
   * spun.
   *
   * Two separate clocks because dismissing is not spinning. Gating the auto-open
   * on `lastDailySpinAt` alone means a player who closes the wheel without
   * spinning gets it thrown at them again on every single return to the
   * Dashboard — `isDailySpinReady()` is still true, so nothing has changed. And
   * gating it on "have we ever prompted" instead would show it once and never
   * again. This field makes "shown today, dropped it" a state the game can
   * hold: no more prompts until tomorrow, and the wheel is still one tap away
   * on the Dashboard card in the meantime.
   */
  lastSpinPromptAt: number;
  claimedGoalIds: string[];
  isDailyBonusReady: () => boolean;
  claimDailyBonus: () => number;
  claimGoal: (goalId: string) => void;
  claimAllGoals: () => { claimedCount: number; totalCash: number; totalXP: number };
  isDailySpinReady: () => boolean;
  /** Ready to spin AND not already offered this cycle. */
  shouldPromptDailySpin: () => boolean;
  markDailySpinPrompted: () => void;
  spinDailyWheel: () => SpinRewardDef | null;
}

export const createDailyGoalsSlice: StateCreator<GameState, [], [], DailyGoalsSlice> = (set, get) => ({
  dailyStreak: 0,
  lastDailyBonus: 0,
  lastDailySpinAt: 0,
  rewardedSpinTickets: 0,
  lastSpinPromptAt: 0,
  claimedGoalIds: [],

  isDailyBonusReady: () => {
    const { lastDailyBonus } = get();
    return Date.now() - lastDailyBonus >= DAILY_COOLDOWN_MS;
  },

  claimDailyBonus: () => {
    const state = get();
    if (!state.isDailyBonusReady()) return 0;
    const newStreak = nextDailyStreak(state.dailyStreak, state.lastDailyBonus, Date.now());
    const reward = getDailyReward(newStreak);
    set(s => ({
      money: s.money.add(reward.cash),
      totalEarned: s.totalEarned.add(reward.cash),
      xp: s.xp + 100 * newStreak,
      dailyStreak: newStreak,
      lastDailyBonus: Date.now(),
    }));
    get()._logTx('daily_bonus', `Daily Bonus (Day ${newStreak})`, reward.cash);
    return reward.cash;
  },

  // Deliberately cross-system — goals are meta-progression that watch
  // properties/stocks/contracts/upgrades by design, not a single domain.
  claimGoal: (goalId) => {
    const state = get();
    if (state.claimedGoalIds.includes(goalId)) return;
    const goal = ALL_GOALS.find(g => g.id === goalId);
    if (!goal) return;
    const progress = getGoalProgress(goal, goalProgressState(state));
    if (progress < goal.targetValue) return;
    set(s => ({
      money: s.money.add(goal.rewardCash),
      totalEarned: s.totalEarned.add(goal.rewardCash),
      xp: s.xp + goal.rewardXP,
      claimedGoalIds: [...s.claimedGoalIds, goalId],
    }));
    get()._logTx('goal', `Goal: ${goal.title}`, goal.rewardCash);
  },

  claimAllGoals: () => {
    const state = get();
    const prog = goalProgressState(state);
    const unclaimed = ALL_GOALS.filter(g => !state.claimedGoalIds.includes(g.id));
    const ready = unclaimed.filter(g => getGoalProgress(g, prog) >= g.targetValue);
    if (ready.length === 0) return { claimedCount: 0, totalCash: 0, totalXP: 0 };

    let totalCash = 0;
    let totalXP = 0;
    const newClaimedIds: string[] = [];
    for (const g of ready) {
      totalCash += g.rewardCash;
      totalXP += g.rewardXP;
      newClaimedIds.push(g.id);
    }

    set(s => ({
      money: s.money.add(totalCash),
      totalEarned: s.totalEarned.add(totalCash),
      xp: s.xp + totalXP,
      claimedGoalIds: [...s.claimedGoalIds, ...newClaimedIds],
    }));

    get()._logTx('goal', `Claimed ${ready.length} goals`, totalCash);
    return { claimedCount: ready.length, totalCash, totalXP };
  },

  isDailySpinReady: () => {
    const { lastDailySpinAt } = get();
    return Date.now() - lastDailySpinAt >= DAILY_COOLDOWN_MS;
  },

  shouldPromptDailySpin: () => {
    const state = get();
    if (!state.isDailySpinReady()) return false;
    return Date.now() - state.lastSpinPromptAt >= DAILY_COOLDOWN_MS;
  },

  markDailySpinPrompted: () => set({ lastSpinPromptAt: Date.now() }),

  spinDailyWheel: () => {
    const state = get();
    const free = state.isDailySpinReady();
    if (!free && state.rewardedSpinTickets !== 1) return null;
    const reward = pickWeightedReward(state.dailyStreak);
    const spinState = { lastDailySpinAt: free ? Date.now() : state.lastDailySpinAt,
      rewardedSpinTickets: free ? state.rewardedSpinTickets : 0 };

    switch (reward.type) {
      case 'cash':
        set(s => ({
          money: s.money.add(reward.value),
          totalEarned: s.totalEarned.add(reward.value),
          ...spinState,
        }));
        get()._logTx('daily_spin', `Daily Spin: ${reward.label}`, reward.value);
        break;
      case 'xp':
        set(s => ({ xp: s.xp + reward.value, ...spinState }));
        break;
      case 'tokens':
        set(s => ({ prestigeTokens: s.prestigeTokens + reward.value, ...spinState }));
        break;
      case 'surge':
        get().addSurge(reward.value, reward.surgeDurationMs ?? 30 * 60_000);
        set(spinState);
        break;
    }
    return reward;
  },
});
