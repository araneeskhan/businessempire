import {
  BOARD_SIZE, CONTRACT_TEMPLATES, CONTRACT_TIERS, EMPTY_METRICS, STREAK_MAX, TIER_ORDER,
  buildOffer, computeReward, computeTarget, contractPayout, contractProgress,
  formatContractAmount, generateContractBoard, readMetric, requirementLabel, streakMultiplier,
  type ActiveContract, type ContractMetrics, type ContractTier,
} from './contracts';

/** A mid-game player: $1,000/s, some property, a small fleet, a few routes. */
const player = (over: Partial<ContractMetrics> = {}): ContractMetrics => ({
  ...EMPTY_METRICS,
  totalEarned: 5_000_000,
  transportEarned: 400_000,
  incomePerSec: 1_000,
  transportIncomePerSec: 250,
  propertyUnits: 120,
  fleetUnits: 20,
  routeCount: 3,
  stockProfit: 10_000,
  stockValue: 50_000,
  ...over,
});

describe('targets scale to the player', () => {
  it('prices an earn target off the player’s own rate and term length', () => {
    const tier = CONTRACT_TIERS.silver;
    const target = computeTarget('earn', tier, player());
    // 1,000/s × 1,800s × 0.85
    expect(target).toBeCloseTo(1_000 * 1_800 * 0.85, 5);
  });

  it('asks a richer player for proportionally more', () => {
    const poor = computeTarget('earn', CONTRACT_TIERS.gold, player({ incomePerSec: 10 }));
    const rich = computeTarget('earn', CONTRACT_TIERS.gold, player({ incomePerSec: 10_000 }));
    expect(rich).toBeGreaterThan(poor * 100);
  });

  /**
   * This is the whole point of the rewrite. The old system asked for absolute
   * stats ("own 25 fleet units"), so a player who already had 30 completed the
   * contract by pressing Accept. Targets must be deltas the player has to
   * actually produce, never a bar they have already cleared.
   */
  it('never hands out a target a standing player has already satisfied', () => {
    const m = player({ fleetUnits: 5_000, propertyUnits: 50_000, totalEarned: 1e12 });
    for (const tier of TIER_ORDER) {
      for (const metric of ['earn', 'buyFleet', 'buyProperties', 'incomeGrowth'] as const) {
        const offer = buildOffer(
          { ...CONTRACT_TEMPLATES[0], metric, tiers: [tier] }, tier, m, 'x',
        );
        const active: ActiveContract = { ...offer, acceptedAt: 0, startValue: readMetric(metric, m) };
        // Zero elapsed play → zero progress, whatever the player already owns.
        expect(contractProgress(active, m)).toBe(0);
        expect(offer.target).toBeGreaterThan(0);
      }
    }
  });

  it('crosses from idle-completable to growth-required between silver and gold', () => {
    expect(CONTRACT_TIERS.bronze.demand).toBeLessThan(1);
    expect(CONTRACT_TIERS.silver.demand).toBeLessThan(1);
    expect(CONTRACT_TIERS.gold.demand).toBeGreaterThan(1);
    expect(CONTRACT_TIERS.platinum.demand).toBeGreaterThan(CONTRACT_TIERS.gold.demand);
  });

  it('keeps a brand-new player’s targets finite and positive at zero income', () => {
    for (const tier of TIER_ORDER) {
      for (const metric of ['earn', 'transportEarn', 'stockProfit', 'incomeGrowth',
                            'buyProperties', 'buyFleet', 'openRoutes'] as const) {
        const t = computeTarget(metric, CONTRACT_TIERS[tier], EMPTY_METRICS);
        expect(t).toBeGreaterThan(0);
        expect(Number.isFinite(t)).toBe(true);
      }
    }
  });

  it('caps route targets at what the route catalogue can plausibly supply', () => {
    for (const tier of TIER_ORDER) {
      const t = computeTarget('openRoutes', CONTRACT_TIERS[tier], player({ routeCount: 900 }));
      expect(t).toBeLessThanOrEqual(4);
      expect(t).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('progress is always a delta', () => {
  const base = player();

  it('measures only what happened after acceptance', () => {
    const offer = buildOffer(CONTRACT_TEMPLATES[0], 'silver', base, 'c1');
    const active: ActiveContract = { ...offer, acceptedAt: 0, startValue: readMetric('earn', base) };
    const later = player({ totalEarned: base.totalEarned + 250_000 });
    expect(contractProgress(active, later)).toBe(250_000);
  });

  it('reads each metric from its own field', () => {
    const m = player();
    expect(readMetric('earn', m)).toBe(m.totalEarned);
    expect(readMetric('transportEarn', m)).toBe(m.transportEarned);
    expect(readMetric('incomeGrowth', m)).toBe(m.incomePerSec);
    expect(readMetric('buyProperties', m)).toBe(m.propertyUnits);
    expect(readMetric('buyFleet', m)).toBe(m.fleetUnits);
    expect(readMetric('openRoutes', m)).toBe(m.routeCount);
    expect(readMetric('stockProfit', m)).toBe(m.stockProfit);
  });
});

describe('rewards', () => {
  it('pays in minutes of the player’s income', () => {
    const reward = computeReward(CONTRACT_TIERS.gold, player());
    expect(reward).toBe(1_000 * 60 * CONTRACT_TIERS.gold.payMinutes);
  });

  it('falls back to the tier floor when the player earns nothing yet', () => {
    for (const tier of TIER_ORDER) {
      expect(computeReward(CONTRACT_TIERS[tier], EMPTY_METRICS)).toBe(CONTRACT_TIERS[tier].minPay);
    }
  });

  it('pays more for longer, harder tiers', () => {
    const m = player();
    let prev = 0;
    for (const tier of TIER_ORDER) {
      const r = computeReward(CONTRACT_TIERS[tier], m);
      expect(r).toBeGreaterThan(prev);
      prev = r;
    }
  });

  it('scales payout with the standing streak and caps it at +50%', () => {
    expect(streakMultiplier(0)).toBe(1);
    expect(streakMultiplier(4)).toBeCloseTo(1.2, 5);
    expect(streakMultiplier(STREAK_MAX)).toBeCloseTo(1.5, 5);
    expect(streakMultiplier(STREAK_MAX + 50)).toBeCloseTo(1.5, 5);
    expect(streakMultiplier(-3)).toBe(1);
    expect(contractPayout(1_000, STREAK_MAX)).toBe(1_500);
  });
});

describe('presentation', () => {
  /**
   * Regression: the old screen ran every progress value through the money
   * formatter, so "activate 6 routes" rendered as "$3 / $6".
   */
  it('formats counts as plain integers and money as money', () => {
    expect(formatContractAmount('openRoutes', 3)).toBe('3');
    expect(formatContractAmount('buyFleet', 12)).toBe('12');
    expect(formatContractAmount('earn', 1_500_000)).toBe('$1.50M');
    expect(formatContractAmount('incomeGrowth', 250)).toBe('$250.00/s');
  });

  it('writes a requirement line that names the unit for count metrics', () => {
    expect(requirementLabel({ metric: 'openRoutes', target: 3 })).toBe('Open 3 routes');
    expect(requirementLabel({ metric: 'openRoutes', target: 1 })).toBe('Open 1 route');
    expect(requirementLabel({ metric: 'buyFleet', target: 1 })).toBe('Commission 1 unit');
    expect(requirementLabel({ metric: 'buyProperties', target: 1 })).toBe('Acquire 1 property');
    expect(requirementLabel({ metric: 'earn', target: 1_000 })).toBe('Earn $1.00K');
  });
});

describe('board generation', () => {
  it('is deterministic for a given seed, so it cannot be re-rolled by reloading', () => {
    const m = player();
    const a = generateContractBoard(m, 12345);
    const b = generateContractBoard(m, 12345);
    expect(a).toEqual(b);
    expect(generateContractBoard(m, 999)).not.toEqual(a);
  });

  it('fills every slot and spans easy-to-hard', () => {
    const board = generateContractBoard(player(), 42);
    expect(board).toHaveLength(BOARD_SIZE);
    const tiers = new Set<ContractTier>(board.map(o => o.tier));
    expect(tiers.size).toBeGreaterThanOrEqual(3);
    expect(tiers.has('bronze')).toBe(true);
  });

  it('never offers a haulage or trading job to a player who cannot take it', () => {
    const board = generateContractBoard(EMPTY_METRICS, 7);
    const gatedIds = new Set(CONTRACT_TEMPLATES.filter(t => t.requires).map(t => t.id));
    for (const offer of board) expect(gatedIds.has(offer.templateId)).toBe(false);
  });

  it('still fills a full board for a brand-new player with a thin template pool', () => {
    for (let seed = 0; seed < 25; seed++) {
      expect(generateContractBoard(EMPTY_METRICS, seed)).toHaveLength(BOARD_SIZE);
    }
  });

  it('gives every offer a unique id so accept/abandon cannot hit the wrong row', () => {
    const board = generateContractBoard(player(), 2024);
    expect(new Set(board.map(o => o.id)).size).toBe(board.length);
  });

  it('produces offers whose terms are all present and sane', () => {
    for (const offer of generateContractBoard(player(), 88)) {
      expect(offer.target).toBeGreaterThan(0);
      expect(offer.rewardCash).toBeGreaterThan(0);
      expect(offer.rewardXP).toBeGreaterThan(0);
      expect(offer.durationMs).toBeGreaterThan(0);
      expect(offer.incomeBoost).toBeGreaterThanOrEqual(1);
      expect(offer.upfrontCost).toBeGreaterThanOrEqual(0);
      expect(offer.title.length).toBeGreaterThan(0);
      expect(offer.clientName.length).toBeGreaterThan(0);
    }
  });

  /** An advance you can never recoup would be a trap, not a risk. */
  it('never asks for an advance larger than the reward', () => {
    for (const m of [EMPTY_METRICS, player(), player({ incomePerSec: 1e9 })]) {
      for (let seed = 0; seed < 20; seed++) {
        for (const offer of generateContractBoard(m, seed)) {
          expect(offer.upfrontCost).toBeLessThan(offer.rewardCash);
        }
      }
    }
  });
});

describe('catalogue integrity', () => {
  it('has unique template ids', () => {
    const ids = CONTRACT_TEMPLATES.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every template at least one tier it deals at', () => {
    for (const t of CONTRACT_TEMPLATES) expect(t.tiers.length).toBeGreaterThan(0);
  });

  it('covers every tier with at least one ungated template', () => {
    for (const tier of TIER_ORDER) {
      const open = CONTRACT_TEMPLATES.filter(t => !t.requires && t.tiers.includes(tier));
      expect(open.length).toBeGreaterThan(0);
    }
  });
});
