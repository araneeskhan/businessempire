/**
 * Enterprise mergers — consolidate a property line for a permanent income
 * multiplier.
 *
 * ── The defect this module was written to fix ──────────────────────────────
 * The merge cost was `def.cost * 5`: five times the price of ONE unit, flat,
 * forever. The benefit is `income *= 2` on the whole line — and that line's
 * income scales with count, upgrade level, manager and milestone bonuses.
 *
 * So the cost was pinned to the smallest thing in the calculation while the
 * payoff tracked the largest. A player merging at exactly 10 apartments paid
 * the same price as one merging at 10,000, for a reward roughly a thousand
 * times bigger. This is the identical failure `fleetUpgradeCost` documents for
 * transport: a flat price against a benefit that scales per unit owned.
 *
 * `mergeCost` fixes it by scaling with how much line you are doubling —
 * anchored so that merging at exactly the threshold costs what it always has,
 * because that is the case the existing balance was tuned around.
 *
 * Pure and store-free, like every other `data/` module.
 */

/** Properties of one type needed before a merge is possible. */
export const MERGE_THRESHOLD = 10;

/**
 * Base price multiple, applied at exactly `MERGE_THRESHOLD` units.
 *
 * ── Why this went from 5 to 20 ─────────────────────────────────────────────
 * At 5, a merge repaid itself in FIVE TO TWELVE SECONDS (measured in-app: an
 * Apartment line at 12 units cost $574 and added $47/s; an Office line at 400
 * cost $79.5K and added $17.6K/s). The property catalogue this sits on top of
 * is balanced to paybacks of 100s at the bottom and 37,500s at the top — so
 * the merge was between ten and three thousand times more capital-efficient
 * than the thing it multiplies. A permanent doubling that repays before you
 * can close the modal is not a decision; it is a button you press.
 *
 * The arithmetic, at the threshold with no upgrades or manager:
 *   line income = baseIncome × 10,   cost = baseCost × M
 *   merge payback = (baseCost × M) / (baseIncome × 10) = propertyPayback × M/10
 *
 * So M = 20 makes a merge take about twice as long to repay as buying one more
 * unit of the same property — which is the trade the screen is supposed to be
 * offering: keep expanding, or consolidate what you already hold.
 */
export const MERGE_BASE_MULT = 20;

/**
 * How the price grows past the threshold.
 *
 * Sub-linear, deliberately. At 1.0 the cost would track the benefit exactly and
 * merging late would be strictly neutral — which makes the decision pointless.
 * At 0.75, merging early is cheaper in absolute terms while merging late still
 * buys more income, so the two are genuinely different plays rather than one
 * being obviously right.
 */
export const MERGE_COUNT_EXPONENT = 0.75;

/** The permanent income multiplier a merged line earns. Mirrors derived.ts. */
export const ENTERPRISE_MULT = 2;

/**
 * What merging this line costs right now.
 *
 * Anchored at the threshold: `mergeCost(base, 10)` is exactly
 * `base * MERGE_BASE_MULT`, and the growth is measured from there.
 */
export function mergeCost(baseCost: number, count: number): number {
  const n = Math.max(MERGE_THRESHOLD, count);
  return Math.ceil(baseCost * MERGE_BASE_MULT * Math.pow(n / MERGE_THRESHOLD, MERGE_COUNT_EXPONENT));
}

/** Extra income per second a merge would add, given the line's current income. */
export function mergeIncomeGain(currentLineIncomePerSec: number): number {
  return currentLineIncomePerSec * (ENTERPRISE_MULT - 1);
}

/**
 * Seconds for the merge to pay for itself.
 *
 * `Infinity` when the line earns nothing — a property with zero income can
 * still be merged, and reporting "0s payback" for it would be a lie.
 */
export function mergePaybackSec(cost: number, currentLineIncomePerSec: number): number {
  const gain = mergeIncomeGain(currentLineIncomePerSec);
  return gain > 0 ? cost / gain : Infinity;
}

export type MergeState = 'merged' | 'ready' | 'affordable' | 'short' | 'building';

/**
 * What the player can do with this line, as one word.
 *
 * `ready` vs `short` is the distinction the old screen collapsed: its "Ready"
 * counter tallied every line at 10+ units regardless of price, so it could
 * read "6 ready" to a player who could not afford a single one.
 */
export function mergeState(
  count: number, isEnterprise: boolean, cost: number, money: number,
): MergeState {
  if (isEnterprise) return 'merged';
  if (count < MERGE_THRESHOLD) return 'building';
  return money >= cost ? 'ready' : 'short';
}
