import { DAILY_COOLDOWN_MS, STREAK_GRACE_MS, nextDailyStreak, rewardCountdown } from './rewardTiming';
import { scaledSpinReward, SPIN_REWARDS } from './dailySpin';

describe('reward presentation rules', () => {
  it('resets a broken streak but preserves an eligible streak inside the grace window', () => {
    expect(nextDailyStreak(6, 1000, 1000 + DAILY_COOLDOWN_MS)).toBe(7);
    expect(nextDailyStreak(6, 1000, 1000 + STREAK_GRACE_MS)).toBe(1);
  });
  it('formats countdowns without negative values', () => {
    expect(rewardCountdown(-1)).toBe('0s');
    expect(rewardCountdown(61_000)).toBe('1m 1s');
    expect(rewardCountdown(3_600_000)).toBe('1h 0m');
  });
  it('quotes the same streak-scaled prizes awarded by the spin engine', () => {
    const cash = SPIN_REWARDS.find(reward => reward.id === 'small_cash')!;
    expect(scaledSpinReward(cash, 8).value).toBe(750);
    expect(scaledSpinReward(cash, 1000).value).toBe(2500);
    const surge = SPIN_REWARDS.find(reward => reward.type === 'surge')!;
    expect(scaledSpinReward(surge, 1000)).toBe(surge);
  });
});
