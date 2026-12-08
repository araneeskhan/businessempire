import {
  ALL_GOALS, GOAL_SYSTEMS, formatGoalAmount, getActiveGoals, getClaimableGoals,
  getGoalProgress, getGuidedGoals, getSystemGoals, isMoneyGoal,
  type GoalDef, type GoalProgressState,
} from './goals';

/** Every target type the union permits. Kept literal so a new type must be
 *  added here deliberately — which is what forces a goal to be written for it. */
const ALL_TARGET_TYPES: GoalDef['targetType'][] = [
  'totalEarned', 'ips', 'propertyCount', 'subCount', 'upgradeCount', 'netWorth',
  'stockProfit', 'stockValue', 'contractsCompleted',
  'fleetCount', 'routeCount',
  'troopCount', 'battlesWon',
  'crimeEarnings', 'infamy', 'territoryCount',
  'vaultBalance', 'researchCount', 'prestigeCount',
];

describe('guided objectives', () => {
  it('chooses nearby goals across different metrics instead of distant income tiers', () => {
    const goals = getGuidedGoals(['earn_5k', 'nw_10k'], { propertyCount: 4, incomePerSecond: 82, totalEarned: 60000, netWorth: 65000, upgradeCount: 1 });
    expect(goals.map(g => g.id)).toEqual(['ips_100', 'props_5', 'nw_100k']);
    expect(new Set(goals.map(g => g.targetType)).size).toBe(goals.length);
  });
  it('leaves completed rewards to the claimable list without changing either input', () => {
    const claimed = ['earn_5k'];
    const progress = { totalEarned: 60000, propertyCount: 5 };
    const before = JSON.stringify({ claimed, progress });
    const goals = getGuidedGoals(claimed, progress);
    expect(goals.some(g => g.id === 'props_5' || g.id === 'earn_50k' || g.id === 'earn_5k')).toBe(false);
    expect(getClaimableGoals(claimed, progress).map(g => g.id)).toEqual(expect.arrayContaining(['props_5', 'earn_50k']));
    expect(JSON.stringify({ claimed, progress })).toBe(before);
  });
  it('continues into other systems when the core objectives are exhausted', () => {
    const basic = ['propertyCount', 'upgradeCount', 'ips', 'totalEarned', 'netWorth'];
    const claimed = ALL_GOALS.filter(g => basic.includes(g.targetType)).map(g => g.id);
    expect(getGuidedGoals(claimed, {})).toHaveLength(3);
    expect(getGuidedGoals(ALL_GOALS.map(g => g.id), {})).toEqual([]);
  });
});

describe('goal coverage', () => {
  // The defect this suite exists for: goals covered only Loop 1 and stocks,
  // so Transport, Army, Crime, Underground, Contracts, Legal and Prestige —
  // most of the game — had nothing to work toward.
  it('has at least one goal for every target type', () => {
    const used = new Set(ALL_GOALS.map(g => g.targetType));
    const missing = ALL_TARGET_TYPES.filter(t => !used.has(t));
    expect(missing).toEqual([]);
  });

  it('covers every major game system', () => {
    const used = new Set(ALL_GOALS.map(g => g.targetType));
    const systems: Record<string, GoalDef['targetType'][]> = {
      'real estate': ['propertyCount', 'subCount', 'upgradeCount'],
      'markets':     ['stockProfit', 'stockValue', 'contractsCompleted'],
      'transport':   ['fleetCount', 'routeCount'],
      'army':        ['troopCount', 'battlesWon'],
      'crime':       ['crimeEarnings', 'infamy'],
      'underground': ['territoryCount'],
      'legal':       ['vaultBalance'],
      'meta':        ['researchCount', 'prestigeCount'],
    };
    for (const [system, types] of Object.entries(systems)) {
      expect(types.some(t => used.has(t))).toBe(true);
      // Named in the assertion so a failure says WHICH system lost its goals.
      if (!types.some(t => used.has(t))) throw new Error(`no goals for ${system}`);
    }
  });

  it('uses unique ids', () => {
    const ids = ALL_GOALS.map(g => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has a positive target and reward for every goal', () => {
    for (const g of ALL_GOALS) {
      expect(g.targetValue).toBeGreaterThan(0);
      expect(g.rewardCash + g.rewardXP).toBeGreaterThan(0);
    }
  });

  it('orders targets sensibly within each target type', () => {
    const byType = new Map<string, GoalDef[]>();
    for (const g of ALL_GOALS) {
      byType.set(g.targetType, [...(byType.get(g.targetType) ?? []), g]);
    }
    const RANK = { easy: 0, medium: 1, hard: 2, epic: 3 };
    for (const [, goals] of byType) {
      const sorted = [...goals].sort((a, b) => a.targetValue - b.targetValue);
      for (let i = 1; i < sorted.length; i++) {
        // A harder target must never be an easier difficulty than a lower one.
        expect(RANK[sorted[i].difficulty]).toBeGreaterThanOrEqual(RANK[sorted[i - 1].difficulty]);
      }
    }
  });
});

describe('getSystemGoals', () => {
  it('offers one goal for every system on a fresh save', () => {
    const rows = getSystemGoals([]);
    expect(rows.map(r => r.system.id)).toEqual(GOAL_SYSTEMS.map(s => s.id));
  });

  // The bug this replaced: ordering by raw targetValue compares "3 routes"
  // against "10 vehicles" and picks whichever metric uses smaller integers.
  it('picks the goal nearest completion, not the smallest number', () => {
    const transport = getSystemGoals([], { fleetCount: 12, routeCount: 0 })
      .find(r => r.system.id === 'transport')!;
    expect(transport.goal.targetType).toBe('fleetCount');
    expect(transport.goal.id).toBe('fleet_10');
  });

  it('surfaces an already-completed goal so it can be claimed', () => {
    const army = getSystemGoals([], { troopCount: 690, battlesWon: 0 })
      .find(r => r.system.id === 'army')!;
    expect(army.goal.targetType).toBe('troopCount');
  });

  it('falls back to the lowest target when nothing has progress', () => {
    const army = getSystemGoals([], { troopCount: 0, battlesWon: 0, wildTiles: 0 })
      .find(r => r.system.id === 'army')!;
    expect(army.goal.targetValue).toBe(1);
  });

  it('drops a system once every one of its goals is claimed', () => {
    const banking = GOAL_SYSTEMS.find(s => s.id === 'legal')!;
    const allBanking = ALL_GOALS.filter(g => banking.types.includes(g.targetType)).map(g => g.id);
    expect(getSystemGoals(allBanking).some(r => r.system.id === 'legal')).toBe(false);
  });

  it('never returns a claimed goal', () => {
    const claimed = ['fleet_10', 'troops_100'];
    for (const r of getSystemGoals(claimed, { fleetCount: 1e6, troopCount: 1e6 })) {
      expect(claimed).not.toContain(r.goal.id);
    }
  });
});

describe('getGoalProgress', () => {
  const full: GoalProgressState = {
    totalEarned: 1, incomePerSecond: 2, propertyCount: 3, subCount: 4,
    upgradeCount: 5, netWorth: 6, stockProfit: 7, stockValue: 8,
    contractsCompleted: 9, fleetCount: 10, routeCount: 11, troopCount: 12,
    battlesWon: 13, crimeEarnings: 14, infamy: 15, territoryCount: 16,
    vaultBalance: 17, researchCount: 18, prestigeCount: 19,
  };

  it('reads a distinct field for every target type', () => {
    const seen = new Set<number>();
    for (const t of ALL_TARGET_TYPES) {
      const v = getGoalProgress({ targetType: t } as GoalDef, full);
      expect(typeof v).toBe('number');
      seen.add(v);
    }
    // 19 types, 19 distinct sentinel values — proves no type reads the wrong field.
    expect(seen.size).toBe(ALL_TARGET_TYPES.length);
  });

  // A caller that has not been updated yet must degrade to "no progress",
  // never to `undefined >= target` (false, but it also breaks the progress bar).
  it('treats a missing or garbage stat as zero', () => {
    for (const t of ALL_TARGET_TYPES) {
      expect(getGoalProgress({ targetType: t } as GoalDef, {})).toBe(0);
      expect(getGoalProgress({ targetType: t } as GoalDef, { [t]: NaN } as GoalProgressState)).toBe(0);
    }
  });

  it('every real goal can be evaluated without throwing', () => {
    for (const g of ALL_GOALS) {
      expect(Number.isFinite(getGoalProgress(g, full))).toBe(true);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// CLAIMABLE — the badge and the list
// ─────────────────────────────────────────────────────────────────────────────
describe('getClaimableGoals', () => {
  /**
   * ⚠️ THE DEFECT THIS EXISTS FOR.
   *
   * Reported from a live save: "there were 3 goals i claimed them but the top
   * bar still has 3". The badge counted finished-and-unclaimed goals across all
   * of ALL_GOALS; the tab drew only the three `getActiveGoals` features, chosen
   * by CATEGORY ROTATION with no reference to progress. So the badge routinely
   * pointed at goals that were nowhere on the screen it sent you to.
   *
   * This asserts the gap directly: with a big save and nothing claimed, the
   * claimable set is strictly larger than what the rotation would show.
   */
  const rich: GoalProgressState = {
    totalEarned: 1e11, netWorth: 1e11, incomePerSecond: 1e8,
    propertyCount: 200, subCount: 40, upgradeCount: 500,
    stockProfit: 1e7, stockValue: 1e8, contractsCompleted: 100,
    fleetCount: 200, routeCount: 10, troopCount: 10_000, battlesWon: 100, wildTiles: 6,
    crimeEarnings: 1e8, infamy: 100, territoryCount: 10,
    vaultBalance: 1e9, researchCount: 20, prestigeCount: 10,
  };

  it('returns every finished, unclaimed goal — not just the featured three', () => {
    const claimable = getClaimableGoals([], rich);
    expect(claimable.length).toBe(ALL_GOALS.length);
    expect(claimable.length).toBeGreaterThan(getActiveGoals([]).length);
  });

  it('drops a goal the moment it is claimed', () => {
    const before = getClaimableGoals([], rich);
    const after  = getClaimableGoals([before[0].id], rich);
    expect(after.length).toBe(before.length - 1);
    expect(after.some(g => g.id === before[0].id)).toBe(false);
  });

  it('is empty on a fresh save', () => {
    expect(getClaimableGoals([], {})).toEqual([]);
  });

  /** Biggest payout first, so the top of the list is the one worth reading. */
  it('sorts by reward, descending', () => {
    const rewards = getClaimableGoals([], rich).map(g => g.rewardCash);
    expect([...rewards].sort((a, b) => b - a)).toEqual(rewards);
  });
});

describe('formatGoalAmount', () => {
  /** Exhaustive by construction — a new targetType makes isMoneyGoal a
   *  compile error, and this proves the two halves stay disjoint. */
  it('classifies every target type as money or count', () => {
    for (const t of ALL_TARGET_TYPES) {
      expect(typeof isMoneyGoal(t)).toBe('boolean');
    }
  });

  /** ⚠️ "Own 5 sub-businesses" rendered as `$0.00 / $5`. */
  it('never prints a currency symbol on a count', () => {
    for (const t of ALL_TARGET_TYPES) {
      if (isMoneyGoal(t)) continue;
      expect(formatGoalAmount({ targetType: t }, 5)).toBe('5');
    }
  });

  it('prints money as money and income per second with its unit', () => {
    expect(formatGoalAmount({ targetType: 'netWorth' }, 1_000_000)).toBe('$1.00M');
    expect(formatGoalAmount({ targetType: 'ips' }, 100)).toBe('$100.00/s');
  });
});
