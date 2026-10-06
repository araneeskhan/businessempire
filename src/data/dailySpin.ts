export interface SpinRewardDef {
  id: string;
  label: string;
  emoji: string;
  weight: number;          // relative probability weight (not required to sum to 100)
  type: 'cash' | 'tokens' | 'surge' | 'xp';
  value: number;           // cash amount / token count / surge multiplier / xp amount (pre-scaling)
  surgeDurationMs?: number; // only for type: 'surge'
}

// Weighted so small cash prizes are common, the jackpot and prestige token
// are rare — same shape as a casino wheel: mostly modest wins, a couple of
// slices that make spinning feel worth doing every single day.
export const SPIN_REWARDS: SpinRewardDef[] = [
  { id: 'small_cash',  label: 'Small Payout', emoji: '💵', weight: 30, type: 'cash',  value: 500 },
  { id: 'medium_cash', label: 'Nice Payout',   emoji: '💰', weight: 25, type: 'cash',  value: 2_000 },
  { id: 'big_cash',    label: 'Big Payout',    emoji: '🤑', weight: 15, type: 'cash',  value: 8_000 },
  { id: 'xp_boost',    label: 'XP Boost',      emoji: '⭐', weight: 15, type: 'xp',    value: 250 },
  { id: 'income_surge',label: 'Income Surge',  emoji: '🚀', weight: 7,  type: 'surge', value: 2.0, surgeDurationMs: 30 * 60_000 },
  { id: 'jackpot_cash',label: 'Jackpot',       emoji: '💎', weight: 5,  type: 'cash',  value: 40_000 },
  { id: 'prestige_token', label: 'Prestige Token', emoji: '♾️', weight: 2, type: 'tokens', value: 1 },
  { id: 'mega_jackpot',label: 'Mega Jackpot',  emoji: '👑', weight: 1,  type: 'cash',  value: 150_000 },
];

/**
 * Weighted-random pick. Cash/XP values scale with `streak` using the exact
 * same capped-linear curve as getDailyReward() in goals.ts (min(5, 1 + cycle
 * * 0.5)) — reusing that curve rather than inventing a new one, and capped
 * for the same reason: uncapped growth on a daily-repeatable reward turns
 * into a meaningless number within a few months.
 */
export function scaledSpinReward(reward: SpinRewardDef, streak: number): SpinRewardDef {
  if (reward.type !== 'cash' && reward.type !== 'xp') return reward;
  const cycle = Math.floor(Math.max(0, streak - 1) / 7);
  const multiplier = Math.min(5, 1 + cycle * 0.5);
  return { ...reward, value: Math.floor(reward.value * multiplier) };
}

export function pickWeightedReward(streak: number): SpinRewardDef {
  const totalWeight = SPIN_REWARDS.reduce((sum, r) => sum + r.weight, 0);
  let roll = Math.random() * totalWeight;
  let picked = SPIN_REWARDS[SPIN_REWARDS.length - 1];
  for (const reward of SPIN_REWARDS) {
    if (roll < reward.weight) { picked = reward; break; }
    roll -= reward.weight;
  }

  return scaledSpinReward(picked, streak);
}
