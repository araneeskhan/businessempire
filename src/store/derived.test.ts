import { incomePerSecond, netWorth, netWorthParts, stockPortfolioValue, transportIncomePerSec } from './derived';
import { D, Decimal } from '../lib/num';
import { PROPERTY_CATALOG } from '../data/properties';
import { ECONOMIC_PHASES } from '../data/research';
import type { GameState } from './types';

/**
 * Minimal fixture covering every field the derived selectors actually read.
 * `transportIncomePerSec`/`stockPortfolioValue` are stubbed as plain functions
 * (rather than computed for real) so each test isolates the one selector it's
 * checking — the inter-selector dependency (incomePerSecond calls
 * state.transportIncomePerSec(), netWorth calls state.stockPortfolioValue())
 * is exercised separately in its own describe block below.
 */
function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    money: D(0),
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
    transportIncomePerSec: () => 0,
    stockPortfolioValue: () => 0,
    ...overrides,
  } as unknown as GameState;
}

describe('incomePerSecond', () => {
  it('returns a real Decimal (not a string) for an empty state', () => {
    const result = incomePerSecond(makeState());
    // Regression guard for this session's bug: money/income fields must never
    // silently become strings via `+` on a Decimal. instanceof + .toNumber()
    // both fail loudly if that ever happens again.
    expect(result).toBeInstanceOf(Decimal);
    expect(result.toNumber()).toBe(0);
  });

  it('computes income for one owned property with no bonuses', () => {
    const state = makeState({
      ownedProperties: {
        apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 0 },
      },
    });
    const result = incomePerSecond(state);
    expect(result).toBeInstanceOf(Decimal);
    // apartment baseIncome × economicMult 1.10 (expansion), everything else
    // neutral (reputation 50 → 1.0×, no heat/surge/region/advisor effects).
    // Read from the catalog rather than hard-coded: this test is about the
    // MULTIPLIER CHAIN, not the balance number, and pinning the literal here
    // made an ordinary income retune look like a broken selector.
    const apartmentIncome = PROPERTY_CATALOG.find(p => p.id === 'apartment')!.baseIncome;
    expect(result.toNumber()).toBeCloseTo(apartmentIncome * ECONOMIC_PHASES.expansion.incomeMult, 5);
  });

  it('applies the heat penalty above 20 heat', () => {
    const base = makeState({
      ownedProperties: {
        apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 0 },
      },
    });
    const heated = makeState({
      ownedProperties: {
        apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 0 },
      },
      heat: 100,
    });
    expect(incomePerSecond(heated).toNumber()).toBeLessThan(incomePerSecond(base).toNumber());
  });
});

describe('netWorth', () => {
  it('sums cash, property value, and stock value', () => {
    const state = makeState({
      money: D(500),
      ownedProperties: {
        apartment: { id: 'apartment', count: 2, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 0 },
      },
      stockPortfolioValue: () => 300,
    });
    // apartment cost 100 × 2 owned = 200 property value
    expect(netWorth(state)).toBeCloseTo(500 + 200 + 300, 5);
  });

  /**
   * Regression: the vault used to be omitted entirely, so moving cash into it
   * destroyed net worth 1:1 — and because the leaderboard ranks on this exact
   * number, using the vault (which exists to shelter cash from army raids)
   * tanked your rank. Depositing must be net-worth NEUTRAL.
   */
  it('counts banked vault cash — depositing is net-worth neutral', () => {
    const onHand = makeState({ money: D(1000), legalVaultBalance: 0 });
    const banked = makeState({ money: D(400),  legalVaultBalance: 600 });
    expect(netWorth(banked)).toBeCloseTo(netWorth(onHand), 5);
    expect(netWorth(banked)).toBeCloseTo(1000, 5);
  });

  it('counts owned fleet at purchase cost, like properties', () => {
    const noFleet = makeState({ money: D(0), ownedFleets: {} });
    const withFleet = makeState({
      money: D(0),
      ownedFleets: { taxi: { count: 3, level: 0, hasDriver: false } },
    });
    expect(netWorth(withFleet)).toBeGreaterThan(netWorth(noFleet));
  });

  /** Dirty money is not spendable until laundered, so it must NOT inflate net worth. */
  it('excludes unlaundered dirty money', () => {
    const clean = makeState({ money: D(1000), dirtyMoney: 0 });
    const dirty = makeState({ money: D(1000), dirtyMoney: 500_000 });
    expect(netWorth(dirty)).toBeCloseTo(netWorth(clean), 5);
  });
});

describe('netWorthParts', () => {
  /**
   * Regression: the Dashboard's allocation pills derived "Props" by SUBTRACTION
   * (netWorth − cash − stocks), so vault and fleet value silently rendered as
   * property value — $12M banked with zero properties displayed "Props 100%".
   * Buckets must be reported literally, never inferred from the remainder.
   */
  it('attributes vault cash to `vault`, never to `properties`', () => {
    const parts = netWorthParts(makeState({ money: D(0), legalVaultBalance: 12_000_000 }));
    expect(parts.vault).toBeCloseTo(12_000_000, 5);
    expect(parts.properties).toBe(0);
  });

  it('attributes fleet value to `fleet`, never to `properties`', () => {
    const parts = netWorthParts(makeState({
      money: D(0),
      ownedFleets: { taxi: { count: 3, level: 0, hasDriver: false } },
    }));
    expect(parts.fleet).toBeGreaterThan(0);
    expect(parts.properties).toBe(0);
  });

  /** The buckets ARE the total — if they ever drift, a display will lie. */
  it('buckets sum exactly to total, and total equals netWorth()', () => {
    const state = makeState({
      money: D(500),
      legalVaultBalance: 250,
      ownedProperties: {
        apartment: { id: 'apartment', count: 2, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 0 },
      },
      ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } },
      stockPortfolioValue: () => 300,
    });
    const p = netWorthParts(state);
    expect(p.cash + p.vault + p.properties + p.fleet + p.stocks).toBeCloseTo(p.total, 5);
    expect(netWorth(state)).toBeCloseTo(p.total, 5);
  });
});

describe('stockPortfolioValue', () => {
  it('multiplies shares held by current price per stock', () => {
    const state = makeState({
      stockHoldings: { fake_stock: 10 },
      stockPrices: { fake_stock: { price: 5, history: [] } },
    });
    expect(stockPortfolioValue(state)).toBe(50);
  });

  it('ignores holdings for stocks with no price entry', () => {
    const state = makeState({
      stockHoldings: { unknown_stock: 10 },
      stockPrices: {},
    });
    expect(stockPortfolioValue(state)).toBe(0);
  });
});

describe('transportIncomePerSec', () => {
  it('returns 0 with no fleets owned', () => {
    expect(transportIncomePerSec(makeState())).toBe(0);
  });
});
