export interface GoalDef {
  id: string;
  title: string;
  emoji: string;
  description: string;
  rewardCash: number;
  rewardXP: number;
  targetType: 'totalEarned' | 'ips' | 'propertyCount' | 'subCount' | 'upgradeCount' | 'netWorth' | 'stockProfit' | 'stockValue';
  targetValue: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'epic';
}

// 30 goals sorted by difficulty / target value
export const ALL_GOALS: GoalDef[] = [
  // ── Total Earned ────────────────────────────────────────────────────────────
  { id: 'earn_5k',    title: 'Getting Started',   emoji: '💵', description: 'Earn $5K total',        rewardCash: 400,           rewardXP: 50,   targetType: 'totalEarned',    targetValue: 5_000,          difficulty: 'easy'   },
  { id: 'earn_50k',   title: 'Rising Hustler',    emoji: '💰', description: 'Earn $50K total',       rewardCash: 2_000,         rewardXP: 100,  targetType: 'totalEarned',    targetValue: 50_000,         difficulty: 'easy'   },
  { id: 'earn_500k',  title: 'Half Millionaire',  emoji: '🤑', description: 'Earn $500K total',      rewardCash: 20_000,        rewardXP: 200,  targetType: 'totalEarned',    targetValue: 500_000,        difficulty: 'medium' },
  { id: 'earn_5m',    title: 'Millionaire',       emoji: '💎', description: 'Earn $5M total',        rewardCash: 200_000,       rewardXP: 400,  targetType: 'totalEarned',    targetValue: 5_000_000,      difficulty: 'medium' },
  { id: 'earn_50m',   title: 'Big Shot',          emoji: '🏆', description: 'Earn $50M total',       rewardCash: 2_000_000,     rewardXP: 700,  targetType: 'totalEarned',    targetValue: 50_000_000,     difficulty: 'hard'   },
  { id: 'earn_500m',  title: 'Tycoon',            emoji: '🌟', description: 'Earn $500M total',      rewardCash: 20_000_000,    rewardXP: 1000, targetType: 'totalEarned',    targetValue: 500_000_000,    difficulty: 'hard'   },
  { id: 'earn_5b',    title: 'Billionaire',       emoji: '👑', description: 'Earn $5B total',        rewardCash: 200_000_000,   rewardXP: 2000, targetType: 'totalEarned',    targetValue: 5_000_000_000,  difficulty: 'epic'   },
  { id: 'earn_50b',   title: 'Ultra Rich',        emoji: '🌌', description: 'Earn $50B total',       rewardCash: 2_000_000_000, rewardXP: 5000, targetType: 'totalEarned',    targetValue: 50_000_000_000, difficulty: 'epic'   },

  // ── Net Worth ───────────────────────────────────────────────────────────────
  { id: 'nw_10k',   title: 'First Fortune',   emoji: '🎯', description: 'Reach $10K net worth',    rewardCash: 800,         rewardXP: 75,  targetType: 'netWorth', targetValue: 10_000,        difficulty: 'easy'   },
  { id: 'nw_100k',  title: 'Small Empire',    emoji: '🏘️', description: 'Reach $100K net worth',   rewardCash: 6_000,       rewardXP: 150, targetType: 'netWorth', targetValue: 100_000,       difficulty: 'easy'   },
  { id: 'nw_1m',    title: 'Millionaire',     emoji: '💸', description: 'Reach $1M net worth',     rewardCash: 60_000,      rewardXP: 300, targetType: 'netWorth', targetValue: 1_000_000,     difficulty: 'medium' },
  { id: 'nw_100m',  title: 'Magnate',         emoji: '🏙️', description: 'Reach $100M net worth',   rewardCash: 4_000_000,   rewardXP: 600, targetType: 'netWorth', targetValue: 100_000_000,   difficulty: 'hard'   },
  { id: 'nw_10b',   title: 'Oligarch',        emoji: '🛸', description: 'Reach $10B net worth',    rewardCash: 400_000_000, rewardXP: 2000,targetType: 'netWorth', targetValue: 10_000_000_000,difficulty: 'epic'   },

  // ── Income Rate ─────────────────────────────────────────────────────────────
  { id: 'ips_100',   title: 'Steady Income',     emoji: '📈', description: 'Reach $100/s income',   rewardCash: 4_000,       rewardXP: 100, targetType: 'ips', targetValue: 100,        difficulty: 'easy'   },
  { id: 'ips_1k',    title: 'Cash Machine',      emoji: '⚙️', description: 'Reach $1K/s income',    rewardCash: 20_000,      rewardXP: 200, targetType: 'ips', targetValue: 1_000,      difficulty: 'medium' },
  { id: 'ips_100k',  title: 'Money River',       emoji: '🌊', description: 'Reach $100K/s income',  rewardCash: 2_000_000,   rewardXP: 500, targetType: 'ips', targetValue: 100_000,    difficulty: 'hard'   },
  { id: 'ips_10m',   title: 'Infinite Money',    emoji: '♾️', description: 'Reach $10M/s income',   rewardCash: 200_000_000, rewardXP: 1500,targetType: 'ips', targetValue: 10_000_000, difficulty: 'epic'   },

  // ── Property Count ──────────────────────────────────────────────────────────
  { id: 'props_5',   title: 'Landlord',        emoji: '🔑', description: 'Own 5 properties',     rewardCash: 400,      rewardXP: 50,  targetType: 'propertyCount', targetValue: 5,   difficulty: 'easy'   },
  { id: 'props_20',  title: 'Property Baron',  emoji: '🏗️', description: 'Own 20 properties',    rewardCash: 8_000,    rewardXP: 200, targetType: 'propertyCount', targetValue: 20,  difficulty: 'medium' },
  { id: 'props_50',  title: 'Real Estate King',emoji: '🏰', description: 'Own 50 properties',    rewardCash: 80_000,   rewardXP: 500, targetType: 'propertyCount', targetValue: 50,  difficulty: 'hard'   },
  { id: 'props_100', title: 'City Developer',  emoji: '🌆', description: 'Own 100 properties',   rewardCash: 800_000,  rewardXP: 1000,targetType: 'propertyCount', targetValue: 100, difficulty: 'epic'   },

  // ── Sub-businesses ──────────────────────────────────────────────────────────
  { id: 'subs_5',    title: 'Side Hustle',     emoji: '💼', description: 'Own 5 sub-businesses',   rewardCash: 800,      rewardXP: 75,  targetType: 'subCount', targetValue: 5,  difficulty: 'easy'   },
  { id: 'subs_15',   title: 'Entrepreneur',    emoji: '🚀', description: 'Own 15 sub-businesses',  rewardCash: 12_000,   rewardXP: 300, targetType: 'subCount', targetValue: 15, difficulty: 'medium' },
  { id: 'subs_30',   title: 'Business Mogul',  emoji: '🧠', description: 'Own 30 sub-businesses',  rewardCash: 120_000,  rewardXP: 700, targetType: 'subCount', targetValue: 30, difficulty: 'hard'   },
  { id: 'subs_40',   title: 'Conglomerate',    emoji: '🏛️', description: 'Own all 40 sub-businesses',rewardCash: 2_000_000,rewardXP: 2000,targetType: 'subCount', targetValue: 40, difficulty: 'epic'   },

  // ── Upgrades ────────────────────────────────────────────────────────────────
  { id: 'upg_5',   title: 'Upgrader',       emoji: '⬆️', description: 'Upgrade 5 times',    rewardCash: 2_000,    rewardXP: 100, targetType: 'upgradeCount', targetValue: 5,  difficulty: 'easy'   },
  { id: 'upg_25',  title: 'Enhancer',       emoji: '🔧', description: 'Upgrade 25 times',   rewardCash: 20_000,   rewardXP: 400, targetType: 'upgradeCount', targetValue: 25, difficulty: 'medium' },
  { id: 'upg_100', title: 'Perfectionist',  emoji: '💯', description: 'Upgrade 100 times',  rewardCash: 800_000,  rewardXP: 1500,targetType: 'upgradeCount', targetValue: 100,difficulty: 'epic'   },

  // ── Stock Trading ────────────────────────────────────────────────────────────
  { id: 'stock_profit_10k', title: 'Smart Trader',     emoji: '📊', description: 'Make $10K profit from stocks', rewardCash: 6_000,      rewardXP: 150, targetType: 'stockProfit', targetValue: 10_000,      difficulty: 'easy'   },
  { id: 'stock_profit_1m',  title: 'Wall Street Wolf', emoji: '🐺', description: 'Make $1M profit from stocks', rewardCash: 400_000,    rewardXP: 500, targetType: 'stockProfit', targetValue: 1_000_000,   difficulty: 'hard'   },
  { id: 'stock_port_100k',  title: 'Portfolio Pro',    emoji: '💼', description: 'Hold $100K in stocks',        rewardCash: 20_000,     rewardXP: 200, targetType: 'stockValue',  targetValue: 100_000,     difficulty: 'medium' },
  { id: 'stock_port_10m',   title: 'Market Titan',     emoji: '🦈', description: 'Hold $10M in stocks',         rewardCash: 4_000_000,  rewardXP: 1000,targetType: 'stockValue',  targetValue: 10_000_000,  difficulty: 'epic'   },
];

export function getGoalProgress(
  goal: GoalDef,
  state: {
    totalEarned: number;
    incomePerSecond: number;
    propertyCount: number;
    subCount: number;
    upgradeCount: number;
    netWorth: number;
    stockProfit: number;
    stockValue: number;
  }
): number {
  switch (goal.targetType) {
    case 'totalEarned':    return state.totalEarned;
    case 'ips':            return state.incomePerSecond;
    case 'propertyCount':  return state.propertyCount;
    case 'subCount':       return state.subCount;
    case 'upgradeCount':   return state.upgradeCount;
    case 'netWorth':       return state.netWorth;
    case 'stockProfit':    return state.stockProfit;
    case 'stockValue':     return state.stockValue;
  }
}

export function getActiveGoals(claimedGoalIds: string[]): GoalDef[] {
  const unclaimed = ALL_GOALS.filter(g => !claimedGoalIds.includes(g.id));
  // Pick first from each difficulty bracket for variety
  const easy   = unclaimed.find(g => g.difficulty === 'easy');
  const medium = unclaimed.find(g => g.difficulty === 'medium');
  const hard   = unclaimed.find(g => g.difficulty === 'hard' || g.difficulty === 'epic');
  return [easy, medium, hard].filter(Boolean) as GoalDef[];
}

// Daily reward by streak day (day 1-7, then cycles with 5x multiplier)
export function getDailyReward(streak: number): { cash: number; emoji: string; label: string } {
  const base = [
    { cash: 300,         emoji: '🎁', label: 'Day 1' },
    { cash: 1_500,       emoji: '💵', label: 'Day 2' },
    { cash: 5_000,       emoji: '💰', label: 'Day 3' },
    { cash: 15_000,      emoji: '🤑', label: 'Day 4' },
    { cash: 50_000,      emoji: '💎', label: 'Day 5' },
    { cash: 150_000,     emoji: '🏆', label: 'Day 6' },
    { cash: 500_000,     emoji: '👑', label: 'Day 7' },
  ];
  const cycle = Math.floor((streak - 1) / 7);
  const day   = (streak - 1) % 7;
  const multiplier = Math.pow(5, cycle);
  const item = base[day];
  return { ...item, cash: Math.floor(item.cash * multiplier), label: `Day ${streak}` };
}
