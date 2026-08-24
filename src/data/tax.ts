/**
 * tax — automatic collection, the overdue penalty and income garnishment.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The hourly tax bill used to have exactly two outcomes when the deadline
 * passed, both decided inside `processLegalTick`:
 *
 *   · you had the cash  → it was seized with a **35%** penalty, silently
 *   · you did not       → an **instant 8-hour audit**, vault frozen
 *
 * The second branch is the problem. A single missed bill you happen to be
 * short on — which is exactly what happens after any large purchase — cost
 * eight hours of a frozen vault, −25 trust and +40 suspicion, with no smaller
 * intermediate consequence and nothing the player could do to work it off. It
 * is the harshest punishment in the legal system, triggered by the mildest
 * mistake.
 *
 * Collection is now genuinely automatic and always survivable: the state takes
 * what it can from cash, and whatever it could not take becomes **arrears**
 * that it garnishes out of your income until the debt is clear.
 *
 * ── Pure and store-free ────────────────────────────────────────────────────
 * Same discipline as `combat.ts` / `nemesis.ts` / `season.ts` / `ledger.ts`.
 * Numbers in, numbers out — no zustand, no clock, no React.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** One assessment per hour. */
export const TAX_PERIOD_MS = 60 * 60 * 1000;

/**
 * The late fee: 20% on top of the bill you failed to pay.
 *
 * ⚠️ It is charged ONCE, on the bill that went overdue — never re-applied to
 * arrears that are already carrying it. Compounding a percentage onto a debt
 * the player is, by definition, too poor to clear is a geometric series: the
 * balance outruns any fixed garnish rate and the run soft-locks. Same failure
 * mode `nemesis.ts` documents for the skim, and `settleOverdue` is where it is
 * prevented — it takes the *bill*, not the running balance.
 */
export const OVERDUE_PENALTY = 0.20;

/**
 * The share of income diverted to the debt while you are in arrears.
 *
 * ⚠️ A MULTIPLIER, never a subtraction. Income is scaled by `1 − rate`, so it
 * asymptotically approaches zero and never reaches it, which is what
 * guarantees the debt is always payable. A flat "$X/sec is taken" drain can
 * exceed income at low earnings and pin the player at zero forever, owing a
 * balance they now have no mechanism to clear. This is the identical rule
 * `MAX_SKIM` encodes in `data/nemesis.ts` — it must sting and never stall.
 */
export const GARNISH_RATE = 0.30;

/**
 * How many hourly bills' worth of arrears you may carry before it stops being
 * a debt and becomes an audit.
 *
 * The audit still exists — ignoring the tax office indefinitely has to have a
 * ceiling — but it is now the end of a slope you can see coming, not the
 * response to one short cycle. At `GARNISH_RATE` 0.30, an untouched debt of
 * one bill clears in well under a cycle, so reaching six means the player has
 * been actively outrunning collection.
 */
export const ARREARS_AUDIT_MULTIPLE = 6;

/**
 * Ceiling on how much elapsed time one garnish step may bill for.
 *
 * The paydown runs on the 60s legal tick, so a player returning after eight
 * hours would otherwise settle eight hours of garnishment in one step. Offline
 * earnings are only 6% efficient, so that would clear the debt far faster than
 * the income it was supposedly taken from actually accrued. Clamping errs
 * toward the player — the debt is forgiven down at the *online* rate for at
 * most an hour of absence — which is the right direction for a penalty.
 */
export const MAX_GARNISH_CATCHUP_MS = 60 * 60 * 1000;

// ─────────────────────────────────────────────────────────────────────────────
// The overdue settlement
// ─────────────────────────────────────────────────────────────────────────────

export interface OverdueSettlement {
  /** The late fee charged on this bill. */
  penalty: number;
  /** bill + penalty. */
  total: number;
  /** Taken from on-hand cash right now. */
  fromCash: number;
  /** What cash could not cover — becomes (or adds to) arrears. */
  toArrears: number;
  /** True when the whole thing came out of cash. */
  settledInFull: boolean;
}

/** The 20% late fee on a bill. Never applied to arrears — see OVERDUE_PENALTY. */
export function overduePenalty(bill: number): number {
  if (!Number.isFinite(bill) || bill <= 0) return 0;
  return Math.floor(bill * OVERDUE_PENALTY);
}

/**
 * Work out what the state actually collects when a bill goes overdue.
 *
 * Cash first, remainder to arrears — the collection always succeeds in the
 * sense that the bill is closed out; what varies is whether you paid it or now
 * owe it.
 */
export function settleOverdue(bill: number, cash: number): OverdueSettlement {
  const b = Number.isFinite(bill) && bill > 0 ? Math.floor(bill) : 0;
  const c = Number.isFinite(cash) && cash > 0 ? cash : 0;
  const penalty = overduePenalty(b);
  const total = b + penalty;
  const fromCash = Math.min(total, c);
  const toArrears = Math.max(0, total - fromCash);
  return { penalty, total, fromCash, toArrears, settledInFull: toArrears <= 0 };
}

// ─────────────────────────────────────────────────────────────────────────────
// Garnishment
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The multiplier applied to income while in arrears — `1` when clear.
 *
 * Goes into `_computeIncomePerSecond` alongside Vale's skim, so what the
 * player sees on the Dashboard is what actually lands in their balance. A
 * garnish applied only at credit time would be a downside the game never
 * shows, which is the exact defect the Ledger exists to fix.
 */
export function garnishMultiplier(arrears: number): number {
  return arrears > 0 ? 1 - GARNISH_RATE : 1;
}

/**
 * Recover the garnished amount from the POST-garnish income figure.
 *
 * Everything downstream (the ledger, the legal tick) only ever holds the net
 * number, because that is what `incomePerSecond()` returns. Since
 * `net = gross × (1 − rate)`, the amount taken is `net × rate / (1 − rate)`.
 * Same inversion `ledgerSelector` already does for the skim.
 */
export function garnishFromNet(netPerSec: number): number {
  if (!Number.isFinite(netPerSec) || netPerSec <= 0) return 0;
  return (netPerSec * GARNISH_RATE) / (1 - GARNISH_RATE);
}

/**
 * How much of the debt a stretch of time pays off.
 *
 * `elapsedMs` is clamped to `MAX_GARNISH_CATCHUP_MS`, and the result never
 * exceeds the outstanding balance — over-collecting would hand the player a
 * negative debt, which is a refund.
 */
export function garnishStep(arrears: number, netIncomePerSec: number, elapsedMs: number): number {
  if (!(arrears > 0)) return 0;
  const ms = Math.max(0, Math.min(Number.isFinite(elapsedMs) ? elapsedMs : 0, MAX_GARNISH_CATCHUP_MS));
  const taken = garnishFromNet(netIncomePerSec) * (ms / 1000);
  return Math.min(arrears, taken);
}

/**
 * Milliseconds until the arrears clear at the current income, or `Infinity`
 * when nothing is coming in.
 *
 * Finite for any positive income — that is the property `GARNISH_RATE` being a
 * multiplier buys, and it is asserted in the tests.
 */
export function arrearsEtaMs(arrears: number, netIncomePerSec: number): number {
  if (!(arrears > 0)) return 0;
  const perSec = garnishFromNet(netIncomePerSec);
  if (perSec <= 0) return Infinity;
  return (arrears / perSec) * 1000;
}

/**
 * Has the debt gone past being a debt?
 *
 * Measured against the hourly bill, not an absolute figure, so the threshold
 * scales with the empire — six cycles ignored is six cycles ignored whether
 * the bill is $200 or $200B. A player with no bill at all can never trip it.
 */
export function arrearsTriggerAudit(arrears: number, hourlyBill: number): boolean {
  if (!(arrears > 0) || !(hourlyBill > 0)) return false;
  return arrears >= hourlyBill * ARREARS_AUDIT_MULTIPLE;
}

// ─────────────────────────────────────────────────────────────────────────────
// Display
// ─────────────────────────────────────────────────────────────────────────────

export type TaxStatus = 'clear' | 'due' | 'overdue' | 'arrears' | 'audit';

/**
 * One word for the whole tax situation, for the card header and the badge.
 *
 * Ordered by what the player most needs to know: an audit outranks arrears,
 * arrears outrank a bill that is merely late.
 */
export function taxStatus(o: {
  auditActive: boolean; arrears: number; bill: number; msUntilDue: number;
}): TaxStatus {
  if (o.auditActive) return 'audit';
  if (o.arrears > 0) return 'arrears';
  if (o.bill > 0 && o.msUntilDue <= 0) return 'overdue';
  if (o.bill > 0) return 'due';
  return 'clear';
}
