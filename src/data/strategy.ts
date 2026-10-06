export interface StrategyInput {
  cash: number;
  operatingIncomePerSec: number;
  recurringCostsPerSec: number;
  purchaseCost: number;
  incomeGainPerSec: number;
  fixedIncomeDeltaPerSec?: number;
  activationDelaySeconds?: number;
  horizonSeconds: number;
  demandFactor: number;
}

export interface StrategyForecast {
  baselineCash: number;
  projectedCash: number;
  difference: number;
  waitSeconds: number;
  paybackSeconds: number;
  rateBefore: number;
  rateAfter: number;
  purchaseWithinHorizon: boolean;
}

export function forecastPurchase(input: StrategyInput): StrategyForecast {
  const { cash, operatingIncomePerSec, recurringCostsPerSec, purchaseCost,
    incomeGainPerSec, fixedIncomeDeltaPerSec = 0, activationDelaySeconds = 0, horizonSeconds, demandFactor } = input;
  const rateBefore = operatingIncomePerSec * demandFactor - recurringCostsPerSec;
  const scaledGain = (incomeGainPerSec - fixedIncomeDeltaPerSec) * demandFactor + fixedIncomeDeltaPerSec;
  const rateAfter = rateBefore + scaledGain;
  const waitSeconds = cash >= purchaseCost ? 0
    : rateBefore > 0 ? (purchaseCost - cash) / rateBefore : Infinity;
  const paybackSeconds = scaledGain > 0 ? purchaseCost / scaledGain : Infinity;
  const baselineCash = cash + rateBefore * horizonSeconds;
  const purchaseWithinHorizon = waitSeconds <= horizonSeconds;
  const earningSeconds = Math.max(0, horizonSeconds - waitSeconds - Math.max(0, activationDelaySeconds));
  const projectedCash = purchaseWithinHorizon
    ? baselineCash - purchaseCost + scaledGain * earningSeconds
    : baselineCash;

  return {
    baselineCash, projectedCash, difference: projectedCash - baselineCash,
    waitSeconds, paybackSeconds, rateBefore, rateAfter, purchaseWithinHorizon,
  };
}
