import type { StateCreator } from 'zustand';
import { ALL_GOALS, getGoalProgress, getDailyReward } from '../../data/goals';
import { goalProgressState } from '../goalSelector';
import { pickWeightedReward, type SpinRewardDef } from '../../data/dailySpin';
import { toNumberSafe } from '../../lib/num';
import type { GameState } from '../types';

/** Both dailies run on the same 23h clock — one constant, not two literals. */
export const DAILY_COOLDOWN_MS = 23 * 3600 * 1000;

export interface DailyGoalsSlice {
  dailyStreak: number;
  lastDailyBonus: number;
  lastDailySpinAt: number;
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
  lastSpinPromptAt: 0,
  claimedGoalIds: [],

  isDailyBonusReady: () => {
    const { lastDailyBonus } = get();
    return Date.now() - lastDailyBonus >= DAILY_COOLDOWN_MS;
  },

  claimDailyBonus: () => {
    const state = get();
    if (!state.isDailyBonusReady()) return 0;
    const isStreakBroken = Date.now() - state.lastDailyBonus >= 49 * 3600 * 1000;
    const newStreak = isStreakBroken ? 1 : state.dailyStreak + 1;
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
    if (!state.isDailySpinReady()) return null;
    const reward = pickWeightedReward(state.dailyStreak);

    switch (reward.type) {
      case 'cash':
        set(s => ({
          money: s.money.add(reward.value),
          totalEarned: s.totalEarned.add(reward.value),
          lastDailySpinAt: Date.now(),
        }));
        get()._logTx('daily_spin', `Daily Spin: ${reward.label}`, reward.value);
        break;
      case 'xp':
        set(s => ({ xp: s.xp + reward.value, lastDailySpinAt: Date.now() }));
        break;
      case 'tokens':
        set(s => ({ prestigeTokens: s.prestigeTokens + reward.value, lastDailySpinAt: Date.now() }));
        break;
      case 'surge':
        get().addSurge(reward.value, reward.surgeDurationMs ?? 30 * 60_000);
        set({ lastDailySpinAt: Date.now() });
        break;
    }
    return reward;
  },
});
