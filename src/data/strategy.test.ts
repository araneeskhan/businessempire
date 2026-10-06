import { forecastPurchase } from './strategy';

describe('forecastPurchase', () => {
  const base = {
    cash: 1_000, operatingIncomePerSec: 10, recurringCostsPerSec: 2,
    purchaseCost: 500, incomeGainPerSec: 5, horizonSeconds: 100, demandFactor: 1,
  };

  it('includes the purchase cost and future income in the forecast', () => {
    const result = forecastPurchase(base);
    expect(result.baselineCash).toBe(1_800);
    expect(result.projectedCash).toBe(1_800);
    expect(result.paybackSeconds).toBe(100);
  });

  it('waits until the player can afford the purchase', () => {
    const result = forecastPurchase({ ...base, cash: 100 });
    expect(result.waitSeconds).toBe(50);
    expect(result.projectedCash).toBe(650);
  });
  it('charges at purchase but withholds extra yield until work finishes', () => {
    const result = forecastPurchase({ ...base, activationDelaySeconds: 40 });
    expect(result.projectedCash).toBe(1_600);
  });
  it('does not invent extra yield when completion lies beyond the forecast', () => {
    const result = forecastPurchase({ ...base, activationDelaySeconds: 200 });
    expect(result.projectedCash).toBe(result.baselineCash - base.purchaseCost);
  });

  it('does not invent a purchase when income cannot fund it', () => {
    const result = forecastPurchase({ ...base, cash: 100, recurringCostsPerSec: 15 });
    expect(result.waitSeconds).toBe(Infinity);
    expect(result.purchaseWithinHorizon).toBe(false);
    expect(result.projectedCash).toBe(result.baselineCash);
  });

  it('keeps fixed advisor salary fixed when demand changes', () => {
    const result = forecastPurchase({
      ...base, incomeGainPerSec: 5, fixedIncomeDeltaPerSec: -2, demandFactor: 0.5,
    });
    expect(result.rateAfter - result.rateBefore).toBe(1.5);
    expect(result.paybackSeconds).toBeCloseTo(500 / 1.5);
  });
});
