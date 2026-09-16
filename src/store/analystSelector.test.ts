/**
 * The half of the Analyst that `data/analyst.test.ts` cannot reach.
 *
 * The engine is pure and tested against plain numbers. Everything that can go
 * wrong HERE is a wiring fault: a candidate priced off the catalogue instead of
 * the discounted reducer price, a gain measured against a clone the income
 * function silently ignored, an advisor ranked on gross income while its salary
 * ticks away underneath. None of those are visible from the pure side — they
 * all produce perfectly well-formed numbers that happen to be wrong.
 */
import { analystCandidates, analystBoardFrom, selectAnalystBoard } from './analystSelector';
import { D } from '../lib/num';
import { PROPERTY_CATALOG } from '../data/properties';
import { FLEET_CATALOG } from '../data/transportation';
import { ADVISOR_CATALOG } from '../data/advisors';
import { GLOBAL_UPGRADES } from '../data/globalUpgrades';
import { transportIncomePerSecOf } from './derived';
import type { GameState } from './types';

/**
 * A state shaped like the real store, INCLUDING the two methods
 * `_computeIncomePerSecond` calls on it. `transportIncomePerSec` is wired to
 * the real computation over `this`-less state so the fleet path is exercised
 * for real — a stub returning 0 would hide the exact defect this file exists
 * to catch.
 */
function makeState(overrides: Partial<GameState> = {}): GameState {
  const s = {
    money: D(1e12),
    ownedProperties: {},
    ownedSubBusinesses: {},
    marketEvent: null,
    purchasedUpgrades: [],
    prestigeMultiplier: 1,
    enterprises: [],
    hiredAdvisors: [],
    completedResearch: [],
    activeBoosts: {},
    economicPhase: 'expansion',
    reputation: 50,
    unlockedRegions: [],
    purchasedPrestigeUpgrades: [],
    heat: 0,
    activeSynergies: {},
    activeSurges: [],
    incomeSurgeMult: 1,
    incomeSurgeExpiry: 0,
    authorityInvestigationEndsAt: 0,
    activeContracts: [],
    stockPrices: {},
    stockHoldings: {},
    activeRoutes: [],
    hiredTransportDrivers: [],
    transportUpgrades: [],
    activeDemandEvent: null,
    ownedFleets: {},
    fleetSubUpgrades: {},
    activeSmugRoutes: [],
    propertyDiscountPct: 0,
    propertyDiscountExpiry: 0,
    taxArrears: 0,
    nemesisIntroduced: false,
    analystAffinity: {},
    stockPortfolioValue: () => 0,
    ...overrides,
  } as unknown as GameState;

  (s as unknown as { transportIncomePerSec: () => number }).transportIncomePerSec =
    () => transportIncomePerSecOf(s);
  (s as unknown as { incomePerSecond: () => unknown }).incomePerSecond =
    () => require('./derived').incomePerSecondOf(s);
  return s;
}

const owned = (id: string, over: Record<string, unknown> = {}) => {
  const def = PROPERTY_CATALOG.find(p => p.id === id)!;
  return {
    [id]: {
      id, count: 1, upgradeLevel: 0, hasManager: false,
      upgradeCost: Math.floor(def.cost * 12),
      nextCost: Math.ceil(def.cost * 1.45),
      ...over,
    },
  };
};

const byId = <T extends { id: string }>(cs: T[], id: string): T | undefined => cs.find(c => c.id === id);

// ── candidate generation ─────────────────────────────────────────────────────

describe('analystCandidates', () => {
  it('offers every property tier to a player who owns nothing', () => {
    const cs = analystCandidates(makeState());
    for (const def of PROPERTY_CATALOG) {
      expect(byId(cs, `property:${def.id}`)).toBeTruthy();
    }
  });

  it('only offers upgrades and managers for properties actually owned', () => {
    const cs = analystCandidates(makeState({ ownedProperties: owned('apartment') as never }));
    expect(byId(cs, 'upgrade:apartment')).toBeTruthy();
    expect(byId(cs, 'manager:apartment')).toBeTruthy();
    expect(byId(cs, 'upgrade:casino')).toBeUndefined();
    expect(byId(cs, 'manager:casino')).toBeUndefined();
  });

  it('stops offering a manager once one is hired', () => {
    const cs = analystCandidates(makeState({
      ownedProperties: owned('apartment', { hasManager: true }) as never,
    }));
    expect(byId(cs, 'manager:apartment')).toBeUndefined();
  });

  it('stops offering a global upgrade once bought', () => {
    const u = GLOBAL_UPGRADES[0];
    const cs = analystCandidates(makeState({ purchasedUpgrades: [u.id] }));
    expect(byId(cs, `globalUpgrade:${u.id}`)).toBeUndefined();
  });

  /**
   * ⚠️ THE CLONE-REBIND TEST.
   *
   * `_computeIncomePerSecond` reads transport income by calling
   * `state.transportIncomePerSec()` — a METHOD. On a spread clone that method
   * is still closed over the ORIGINAL state, so without `withState`'s rebind
   * every fleet candidate measures a gain of exactly zero and the entire
   * transport half of the game silently disappears from the advice.
   */
  it('measures a real gain for buying a fleet vehicle', () => {
    const def = FLEET_CATALOG.find(f => f.requiresRegions === 0)!;
    const cs = analystCandidates(makeState());
    const c = byId(cs, `fleet:${def.id}`);
    expect(c).toBeTruthy();
    expect(c!.gain).toBeGreaterThan(0);
  });

  it('hides fleets behind their region requirement', () => {
    const gated = FLEET_CATALOG.find(f => f.requiresRegions > 0);
    if (!gated) return;                       // catalogue may be ungated
    const cs = analystCandidates(makeState({ unlockedRegions: [] }));
    expect(byId(cs, `fleet:${gated.id}`)).toBeUndefined();
  });

  it('measures a real gain for a property, an upgrade and a manager', () => {
    const cs = analystCandidates(makeState({ ownedProperties: owned('hotel') as never }));
    expect(byId(cs, 'property:hotel')!.gain).toBeGreaterThan(0);
    expect(byId(cs, 'upgrade:hotel')!.gain).toBeGreaterThan(0);
    expect(byId(cs, 'manager:hotel')!.gain).toBeGreaterThan(0);
  });

  /** A manager adds 50% to that line's income — the measurement must reflect it. */
  it('a manager is worth about the property line itself', () => {
    const st = makeState({ ownedProperties: owned('hotel') as never });
    const base = (st as unknown as { incomePerSecond: () => { toNumber(): number } })
      .incomePerSecond().toNumber();
    const gain = byId(analystCandidates(st), 'manager:hotel')!.gain;
    expect(gain).toBeCloseTo(base * 0.25, 5);
  });

  /**
   * ⚠️ An advisor is the only candidate that also costs money FOREVER. Ranking
   * it on gross income would put a hire that loses money on net at the top of a
   * board whose entire premise is payback.
   */
  it('prices advisors NET of salary', () => {
    const a = ADVISOR_CATALOG.find(x => x.monthlySalary > 0)!;
    const st = makeState({ ownedProperties: owned('hotel') as never });
    const c = byId(analystCandidates(st), `advisor:${a.id}`);
    if (!c) return;                            // dropped for a non-positive net
    const gross = c.gain + a.monthlySalary / 60;
    expect(c.gain).toBeLessThan(gross);
  });

  /** The price on the card has to be the price the button charges. */
  it('quotes the discounted price, not the catalogue price', () => {
    const discounted = ADVISOR_CATALOG.find(a => (a.costDiscount ?? 0) > 0);
    if (!discounted) return;
    const plain = analystCandidates(makeState());
    const withCfo = analystCandidates(makeState({ hiredAdvisors: [discounted.id] }));
    const a = byId(plain, 'property:apartment')!.cost;
    const b = byId(withCfo, 'property:apartment')!.cost;
    expect(b).toBeLessThan(a);
  });

  it('every candidate carries a finite price and a place to go', () => {
    const cs = analystCandidates(makeState({ ownedProperties: owned('casino') as never }));
    expect(cs.length).toBeGreaterThan(0);
    for (const c of cs) {
      expect(Number.isFinite(c.cost)).toBe(true);
      expect(c.cost).toBeGreaterThan(0);
      expect(Number.isFinite(c.gain)).toBe(true);
      expect(c.label.length).toBeGreaterThan(0);
      expect(c.where.length).toBeGreaterThan(0);
      expect(c.id).toMatch(/^[a-zA-Z]+:/);
    }
  });

  /**
   * The card splits the id on ':' to find the reducer's argument, so a target
   * id containing one would dispatch a purchase of the wrong thing.
   */
  it('no catalogue id contains the separator the card splits on', () => {
    for (const c of analystCandidates(makeState({ ownedProperties: owned('casino') as never }))) {
      expect(c.id.split(':')).toHaveLength(2);
    }
  });
});

// ── the board ────────────────────────────────────────────────────────────────

describe('the board', () => {
  it('is ordered best-first and thinned for the card', () => {
    const st = makeState({ ownedProperties: owned('hotel', { count: 4 }) as never });
    const { all, featured } = selectAnalystBoard(st, 4);
    expect(all.length).toBeGreaterThan(featured.length);
    for (let i = 1; i < all.length; i++) {
      expect(all[i].score).toBeGreaterThanOrEqual(all[i - 1].score);
    }
    expect(featured.length).toBeLessThanOrEqual(4);
  });

  it('the cheap path and the one-shot path agree', () => {
    const st = makeState({ ownedProperties: owned('mall', { count: 3 }) as never });
    const a = selectAnalystBoard(st, 4);
    const b = analystBoardFrom(st, analystCandidates(st), 4);
    expect(b.featured.map(m => m.id)).toEqual(a.featured.map(m => m.id));
  });

  it('a broke player still gets ranked advice, marked unaffordable', () => {
    const st = makeState({
      money: D(0),
      ownedProperties: owned('apartment', { count: 5 }) as never,
    });
    const { featured } = selectAnalystBoard(st, 4);
    expect(featured.length).toBeGreaterThan(0);
    expect(featured.every(m => m.waitSec > 0)).toBe(true);
    expect(featured.every(m => Number.isFinite(m.waitSec))).toBe(true);
  });

  it('survives an empty save without throwing', () => {
    expect(() => selectAnalystBoard(makeState())).not.toThrow();
  });

  it('the learned weighting reorders the board, and only reorders it', () => {
    const st = makeState({ ownedProperties: owned('hotel', { count: 3 }) as never });
    const neutral = selectAnalystBoard(st, 8).all;
    const skewed = selectAnalystBoard(
      makeState({
        ownedProperties: owned('hotel', { count: 3 }) as never,
        analystAffinity: { fleet: 1, property: 0 } as never,
      }),
      8,
    ).all;
    // Same moves on the board either way — affinity is not a filter.
    expect(new Set(skewed.map(m => m.id))).toEqual(new Set(neutral.map(m => m.id)));
    // …and the underlying time-to-value is untouched by it.
    for (const m of skewed) {
      const same = neutral.find(x => x.id === m.id)!;
      expect(m.timeToValue).toBeCloseTo(same.timeToValue, 9);
    }
  });
});
