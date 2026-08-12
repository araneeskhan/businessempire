/**
 * The contraband market — pricing, spread and risk.
 *
 * ── The defect this module was written to fix ──────────────────────────────
 * Buying and selling happened at the SAME quoted price:
 *
 *     buy:   cost    = ceil(price * qty)
 *     sell:  revenue = ceil(price * qty * sellBonus)
 *
 * …and `sellBonus` is 1.12 to 1.40 the moment you own any territory. So buying
 * a stack and immediately selling it back returned a guaranteed 12–40% with no
 * time elapsed, no price movement and no risk — a money printer whose only
 * limit was how fast you could tap. Without a territory the round trip was
 * exactly break-even, which is barely better: it means the market had no spread
 * at all, so "trading" was just waiting.
 *
 * A market needs a SPREAD. You buy above the mid price and sell below it, so
 * profit has to come from the price moving in your favour — which is what
 * `volatility` was always for. The spread is the house's cut, and it is wider
 * on the goods that are harder to move.
 *
 * Pure and store-free, like every other `data/` module: prices in, prices out,
 * no clock and no RNG.
 */
import type { ContrabandDef, RiskLevel } from './contraband';

/**
 * Half-spread by risk, as a fraction of the mid price.
 *
 * Riskier goods are wider — a fence who moves weapons takes a bigger cut than
 * one who moves cigarettes, and it gives the low-risk goods a genuine reason to
 * exist for a player who wants to grind rather than gamble.
 *
 * A round trip costs twice these numbers. At `low` that is 6%, so a cigarette
 * position needs a ~6% favourable move to break even; `volatility` for smokes
 * is 0.06 per tick, so that is roughly one good tick — tight, but real.
 */
export const HALF_SPREAD: Record<RiskLevel, number> = {
  low: 0.03,
  medium: 0.045,
  high: 0.06,
  extreme: 0.08,
};

/**
 * Heat charged for MOVING goods, as a fraction of the buy-side heat.
 *
 * All heat used to be charged on the buy, which made the genuinely dangerous
 * half of smuggling — handing the goods to a stranger — completely free. Half
 * the buy rate keeps the total round-trip heat close to what it was, so nothing
 * about the raid pacing shifts; it just stops selling being a no-op.
 */
export const SELL_HEAT_FRACTION = 0.5;

/**
 * The half-spread actually charged, after the player's territories.
 *
 * ── Why territories NARROW the spread instead of boosting the sale ─────────
 * The original bonus was a multiplier on the sale price, up to 1.40. Adding a
 * spread did not fix that: buying at mid×1.03 and selling at mid×0.97×1.40 =
 * mid×1.358 still returns 32% instantly. The spread is single-digit and the
 * bonus is 40%, so no spread the market could plausibly charge would ever
 * cover it — the tests below caught exactly this.
 *
 * Owning turf means you have your own fence, so the right model is that you
 * keep more of the cut, not that you sell above what the goods are worth.
 * `reduction` waives a fraction of the half-spread and is capped at 1, so the
 * best possible outcome is trading AT the mid price — never above it. That
 * makes an instant round trip mathematically incapable of profit at every
 * tier, while still being a large, tangible reward: at downtown the effective
 * cut drops by 85%, which roughly doubles the margin on a favourable move.
 */
export function effectiveHalfSpread(risk: RiskLevel, reduction = 0): number {
  return HALF_SPREAD[risk] * (1 - Math.max(0, Math.min(1, reduction)));
}

/** What the player PAYS per unit. Never below the mid price. */
export function buyPrice(mid: number, risk: RiskLevel, reduction = 0): number {
  return mid * (1 + effectiveHalfSpread(risk, reduction));
}

/** What the player RECEIVES per unit. Never above the mid price. */
export function sellPrice(mid: number, risk: RiskLevel, reduction = 0): number {
  return mid * (1 - effectiveHalfSpread(risk, reduction));
}

/** Total cost of a buy order, rounded up — the house never loses the cent. */
export function buyCost(mid: number, risk: RiskLevel, qty: number, reduction = 0): number {
  return Math.ceil(buyPrice(mid, risk, reduction) * qty);
}

/** Total proceeds of a sell order, rounded down for the same reason. */
export function sellRevenue(mid: number, risk: RiskLevel, qty: number, reduction = 0): number {
  return Math.floor(sellPrice(mid, risk, reduction) * qty);
}

/**
 * Does buying and instantly selling make money?
 *
 * The answer must be NO for every good, at every price, at every territory
 * tier. Exported as a predicate rather than left as a comment so the test can
 * assert it across the whole catalogue instead of trusting the numbers by eye.
 */
export function isRoundTripProfitable(mid: number, risk: RiskLevel, reduction: number): boolean {
  return sellRevenue(mid, risk, 1, reduction) > buyCost(mid, risk, 1, reduction);
}

/** Heat added by moving `qty` units — half the buy-side rate. */
export function sellHeat(def: ContrabandDef, qty: number): number {
  return def.heatPerUnit * qty * SELL_HEAT_FRACTION;
}

/**
 * How much of the fence's cut each territory waives, as a fraction.
 *
 * Was a chain of `else if`s against hard-coded ids inside the store slice, so
 * the ladder was invisible to the screen showing it and adding a territory
 * meant editing a reducer. Data now, and the strongest single holding wins
 * rather than the bonuses stacking — which is what the original chain did by
 * accident, and what keeps the numbers bounded.
 */
export const TERRITORY_SPREAD_REDUCTION: Record<string, number> = {
  dockyard: 0.30,
  warehouse_district: 0.50,
  financial_quarter: 0.70,
  downtown_district: 0.85,
};

/** Best spread reduction among owned territories; 0 when none grant one. */
export function territorySpreadReduction(ownedTerritories: string[]): number {
  let best = 0;
  for (const id of ownedTerritories) {
    const r = TERRITORY_SPREAD_REDUCTION[id];
    if (r && r > best) best = r;
  }
  return best;
}

/** Realised profit on a sale, given the average price paid for the stock. */
export function realisedProfit(revenue: number, avgCost: number, qty: number): number {
  return revenue - avgCost * qty;
}

/**
 * New weighted-average cost after buying more of something already held.
 * Mirrors `stockAvgCost` so the two markets report P&L the same way.
 */
export function nextAvgCost(prevQty: number, prevAvg: number, addQty: number, addCost: number): number {
  const total = prevQty + addQty;
  if (total <= 0) return 0;
  return (prevQty * prevAvg + addCost) / total;
}
