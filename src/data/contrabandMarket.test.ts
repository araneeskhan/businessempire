import {
  buyPrice, sellPrice, buyCost, sellRevenue, isRoundTripProfitable,
  sellHeat, territorySpreadReduction, realisedProfit, nextAvgCost,
  HALF_SPREAD, SELL_HEAT_FRACTION, TERRITORY_SPREAD_REDUCTION,
} from './contrabandMarket';
import { CONTRABAND_CATALOG, type RiskLevel } from './contraband';

const RISKS: RiskLevel[] = ['low', 'medium', 'high', 'extreme'];

describe('the spread', () => {
  it('always quotes a buy above mid and a sell below it', () => {
    for (const r of RISKS) {
      expect(buyPrice(100, r)).toBeGreaterThan(100);
      expect(sellPrice(100, r)).toBeLessThan(100);
    }
  });

  it('widens with risk, so low-risk goods are the grinder\'s market', () => {
    expect(HALF_SPREAD.low).toBeLessThan(HALF_SPREAD.medium);
    expect(HALF_SPREAD.medium).toBeLessThan(HALF_SPREAD.high);
    expect(HALF_SPREAD.high).toBeLessThan(HALF_SPREAD.extreme);
  });

  it('rounds in the house\'s favour on both sides', () => {
    // Buy rounds up, sell rounds down — never the reverse, or the rounding
    // itself becomes a (tiny) money printer at high volume.
    expect(buyCost(100.4, 'low', 1)).toBe(Math.ceil(100.4 * 1.03));
    expect(sellRevenue(100.4, 'low', 1)).toBe(Math.floor(100.4 * 0.97));
  });
});

describe('THE money-printer rule', () => {
  /**
   * The defect, stated as a test. Buy-then-instantly-sell returned a
   * guaranteed 12–40% the moment the player owned any territory, because both
   * sides quoted the same price and the sell side then got a bonus on top.
   *
   * This must hold for every good, at every price, at every territory tier.
   */
  it('never lets an instant round trip make money — any good, any territory', () => {
    const bonuses = [0, ...Object.values(TERRITORY_SPREAD_REDUCTION), 1];
    for (const def of CONTRABAND_CATALOG) {
      for (const mid of [def.basePrice * 0.5, def.basePrice, def.basePrice * 3]) {
        for (const bonus of bonuses) {
          expect(isRoundTripProfitable(mid, def.riskLevel, bonus)).toBe(false);
        }
      }
    }
  });

  it('still loses money on a round trip at large quantities', () => {
    for (const def of CONTRABAND_CATALOG) {
      const bonus = Math.max(...Object.values(TERRITORY_SPREAD_REDUCTION));
      const cost = buyCost(def.basePrice, def.riskLevel, 500, bonus);
      const back = sellRevenue(def.basePrice, def.riskLevel, 500, bonus);
      expect(back).toBeLessThan(cost);
    }
  });

  /**
   * …but the market still has to be PLAYABLE. If the spread were wider than
   * anything the price can do, no trade could ever profit and the whole tab
   * would be decoration.
   */
  it('leaves a favourable price move genuinely profitable', () => {
    for (const def of CONTRABAND_CATALOG) {
      const bought = buyCost(def.basePrice, def.riskLevel, 10);
      // A 25% rise — well within reach for every good in the catalogue.
      const sold = sellRevenue(def.basePrice * 1.25, def.riskLevel, 10, 0);
      expect(sold).toBeGreaterThan(bought);
    }
  });
});

describe('territory bonuses', () => {
  it('takes the best holding, never the sum', () => {
    const all = Object.keys(TERRITORY_SPREAD_REDUCTION);
    expect(territorySpreadReduction(all)).toBe(Math.max(...Object.values(TERRITORY_SPREAD_REDUCTION)));
  });

  it('is 0 for a player with no bonus-granting turf', () => {
    expect(territorySpreadReduction([])).toBe(0);
    expect(territorySpreadReduction(['street_corner', 'back_alley'])).toBe(0);
  });

  it('improves the sale without ever flipping the round trip', () => {
    const plain = sellRevenue(100, 'low', 10, 0);
    const rich  = sellRevenue(100, 'low', 10, TERRITORY_SPREAD_REDUCTION.downtown_district);
    expect(rich).toBeGreaterThan(plain);
    expect(isRoundTripProfitable(100, 'low', TERRITORY_SPREAD_REDUCTION.downtown_district)).toBe(false);
  });
});

describe('heat', () => {
  it('charges for moving goods, not just acquiring them', () => {
    const def = CONTRABAND_CATALOG[0];
    expect(sellHeat(def, 10)).toBeGreaterThan(0);
    expect(sellHeat(def, 10)).toBe(def.heatPerUnit * 10 * SELL_HEAT_FRACTION);
  });

  it('keeps the round-trip heat close to the old buy-only figure', () => {
    // Pacing must not change: the raid timer was tuned against buy-side heat.
    const def = CONTRABAND_CATALOG[0];
    const roundTrip = def.heatPerUnit * 10 + sellHeat(def, 10);
    expect(roundTrip).toBeLessThanOrEqual(def.heatPerUnit * 10 * 1.5);
  });
});

describe('cost basis', () => {
  it('averages correctly across two buys at different prices', () => {
    // 10 @ 100 then 10 @ 200 → avg 150.
    expect(nextAvgCost(10, 100, 10, 2000)).toBe(150);
  });

  it('starts from the first purchase when nothing is held', () => {
    expect(nextAvgCost(0, 0, 5, 500)).toBe(100);
  });

  it('reports a loss when the price fell', () => {
    expect(realisedProfit(800, 100, 10)).toBe(-200);
  });

  it('reports a gain when the price rose', () => {
    expect(realisedProfit(1500, 100, 10)).toBe(500);
  });
});
