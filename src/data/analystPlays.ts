/**
 * analystPlays — the Analyst's second board: trades and defensive moves.
 *
 * ── Why this is a SEPARATE rank, not more rows on the first one ─────────────
 * `analyst.ts` ranks purchases by `paybackSec` — cost divided by the income per
 * second they add — because an income asset pays forever and its payback is a
 * real, terminating number. A stock position is not that. It pays ONCE, the
 * amount is a random variable, and holding it forever returns nothing extra.
 * Folding a trade into a payback rank means inventing a per-second figure for
 * it, which would put a one-off $2M edge on the same axis as $2M/s of income
 * and hand every trade the top slot on the board, permanently.
 *
 * So there are two boards. "Best purchase" answers *where does my money go*;
 * "best play" answers *what should I do right now*. They are ranked on
 * different quantities and never merged.
 *
 * ── Pure and store-free ────────────────────────────────────────────────────
 * Same discipline as `analyst.ts` / `ledger.ts` / `combat.ts`. Numbers in, rows
 * out — no zustand, no React, no `Date.now()`. `store/analystSelector.ts` is
 * the only file that knows where each number lives.
 *
 * ── ⚠️ `edge` IS AN EXPECTED VALUE, NET OF EVERY FEE, AND NEVER A BEST CASE ──
 * Every number this module prints is derived from the generative process the
 * game actually runs, and every one of them is quotable before the player acts:
 *
 *   stocks      `nextStockPrice`     — zero-mean drift + 6% of the gap to base
 *                                      per 15s tick. The drift contributes
 *                                      NOTHING to expectation; the reversion is
 *                                      the entire expected return. Fees are 2%
 *                                      in and 2% out, so a position needs a
 *                                      ~4.1% favourable move just to break even.
 *   contraband  `nextContrabandPrice` — the same shape at 4% per 45s tick, with
 *                                      the fence's half-spread in place of a
 *                                      fee, and heat charged on the sale.
 *   defensive                        — a loss that is already SCHEDULED, whose
 *                                      size the game itself computes.
 *
 * A play whose edge cannot be computed from one of those three is not offered.
 * That is the `warRoom.ts` rule — "`unknown` is a real verdict, never a guess" —
 * applied to money the player is about to put at risk.
 *
 * ── ⚠️ THE ANCHOR IS THE STATIONARY MEAN, NEVER `basePrice` ────────────────
 * The first version of this module measured every discount against the catalog
 * `basePrice`, on the reasonable-looking grounds that it is the price the
 * reversion term pulls toward. That is wrong, and it was wrong in the direction
 * that costs the player money.
 *
 * The drift is applied MULTIPLICATIVELY, so being zero-mean in *return* makes it
 * negative in *log*, and each line settles at `base × exp(−v²/6r)` — see
 * `anchorPrice`. Measured against the game's own generators, that is 99% of
 * `base` for the placid lines and **53% for CryptoBit**. So the board was
 * offering to buy a line sitting exactly where it belongs, captioned "77% below
 * its anchor", with an edge inflated by the entire size of the error. Every
 * anchor on this board now comes from `anchorPrice`; `basePrice` alone appears
 * nowhere in a quoted number.
 *
 * ── ⚠️ THE EDGE IS QUOTED AT A STATED HORIZON, NOT AT FULL REVERSION ────────
 * Both processes approach that anchor asymptotically and never quite arrive, so
 * "expected profit once it reverts" is a number with no time attached — the most
 * flattering figure available and the least useful one. Everything here is
 * priced at the gap's HALF-LIFE instead: the expected price when half the
 * distance to the anchor has closed, which is a horizon the player can be told
 * in minutes. It roughly halves every quoted edge. That is the point.
 *
 * ── ⚠️ THERE IS NO LEARNED WEIGHT ON THIS BOARD ────────────────────────────
 * `analyst.ts` runs a bandit over its categories because it ranks forty-odd
 * near-identical purchases and needs a tie-breaker that reflects taste. This
 * board has at most a handful of rows, they are not interchangeable, and their
 * ranking quantity is *expected cash*. Nudging that by a preference weight would
 * mean showing a player the second-best trade because they like trading, which
 * is the one thing a board about money must never do.
 */

import { formatNumber } from '../utils/formatMoney';

// ─── Kinds ────────────────────────────────────────────────────────────────────

export type PlayKind = 'stock' | 'contraband' | 'defensive';

export const PLAY_KINDS: readonly PlayKind[] = ['stock', 'contraband', 'defensive'] as const;

export const PLAY_KIND_LABEL: Record<PlayKind, string> = {
  stock:      'Market',
  contraband: 'Black market',
  defensive:  'Protect',
};

/** What the player does. Decides the verb on the row and its accent. */
export type PlaySide = 'buy' | 'sell' | 'protect';

// ─── The row ──────────────────────────────────────────────────────────────────

export interface Play {
  /** Stable across ticks — `${kind}:${side}:${targetId}`. */
  id: string;
  kind: PlayKind;
  side: PlaySide;
  /** What the player is being told to do, in their words. */
  label: string;
  /** The thing it acts on. "CryptoBit", "Cash on hand". */
  target: string;
  /** Where they go to do it — printed on the row. */
  where: string;
  /** Cash required to act. 0 for a sale or a free protective move. */
  cost: number;
  /**
   * The size of the action — shares, units, or an amount of cash for a
   * defensive move.
   *
   * ⚠️ It is a FIELD, not something the card re-derives from `label`. The row's
   * button calls the same reducer the destination screen calls, with this
   * number, so the quantity the player was quoted and the quantity they get are
   * the same by construction — the rule `AnalystCard`'s `execute()` already
   * carries for purchases.
   */
  qty: number;
  /**
   * ⚠️ EXPECTED cash gained (or loss avoided), net of every fee, at `horizonSec`.
   * Never a best case, never a gross figure. See the header.
   */
  edge: number;
  /** `edge / max(cost, 1)` — the return on what is put at risk. */
  edgePct: number;
  /** When the edge is expected to have arrived. */
  horizonSec: number;
  /** The mechanism, in one checkable sentence. */
  reason: string;
  /**
   * ⚠️ What can go wrong. Never empty for a `stock` or `contraband` play.
   *
   * The edge is an expectation over a random walk whose per-tick swing is far
   * larger than the per-tick reversion — for CryptoBit, 48% against 6% — so a
   * player who reads only the edge will conclude these are safe. They are not,
   * and the row has to say so beside the number rather than in a help screen.
   */
  risk: string;
  affordable: boolean;
}

// ─── Inputs ───────────────────────────────────────────────────────────────────

/** One tradeable line, already priced by the caller. */
export interface PriceQuote {
  id: string;
  name: string;
  /** The live mid/market price per unit. */
  price: number;
  /** The catalog `basePrice`. ⚠️ NOT where the line settles — see `anchorPrice`. */
  base: number;
  /** Per-tick volatility, for the risk sentence. */
  volatility: number;
  /** Units already held, so a sale can be offered. */
  held: number;
}

/** A loss the game has already scheduled, and what avoiding it costs. */
export interface ScheduledLoss {
  id: string;
  label: string;
  target: string;
  where: string;
  /** Cash needed to avoid it. 0 when the move is free. */
  cost: number;
  /** The size the protective reducer is called with — see `Play.qty`. */
  qty: number;
  /** The loss avoided, computed by the system that would inflict it. */
  avoided: number;
  /** Seconds until it lands. */
  inSec: number;
  reason: string;
}

export interface PlaySnapshot {
  cash: number;
  /** Live stock prices. Empty when the player has not unlocked the market. */
  stocks: PriceQuote[];
  /** Live contraband mids. Empty when the underground is locked. */
  contraband: PriceQuote[];
  /** The fence's half-spread per good id, already net of territory reduction. */
  contrabandHalfSpread: Record<string, number>;
  losses: ScheduledLoss[];
}

// ─── Tuning ───────────────────────────────────────────────────────────────────

/**
 * The two round-trip costs, imported into the maths rather than assumed.
 *
 * `stocksSlice` charges `price × shares × 1.02` on the way in and returns
 * `price × shares × 0.98` on the way out. Both live here as named constants so
 * that a fee change is a one-line edit in one place and the advice moves with
 * it — the same discipline `warRoom.ts` uses against `DEFENDER_HOME_DEFENSE`.
 */
export const STOCK_BUY_FEE = 0.02;
export const STOCK_SELL_FEE = 0.02;

/** Seconds between price ticks. `useGameLoop`'s INTERVALS.stocks, and the 45s
 *  timer in `undergroundSlice`. Used only to turn a half-life in ticks into
 *  a horizon in minutes. */
export const STOCK_TICK_SEC = 1800; // 30 minutes
export const CONTRABAND_TICK_SEC = 45;

/** The reversion coefficients in `nextStockPrice` / `nextContrabandPrice`. */
export const STOCK_REVERT = 0.06;
export const CONTRABAND_REVERT = 0.04;

/**
 * The largest share of cash the Analyst will ever tell a player to commit to one
 * position.
 *
 * ⚠️ This is not a balance lever, it is the difference between advice and a
 * gambling prompt. The edge on these trades is an expectation over a walk that
 * can and does halve a position before it reverts; sizing at "everything you
 * have" makes a positive-expectation trade into a run-ending one whenever the
 * walk goes the wrong way first. A quarter is small enough that four
 * simultaneous bad ticks are survivable and large enough that the number on the
 * row is worth reading.
 */
export const MAX_POSITION_FRACTION = 0.25;

/**
 * The smallest edge worth a row, as a fraction of what is put at risk.
 *
 * A noise floor, not a balance lever — the same role `MIN_LIFT` plays on the
 * purchase board. Below this the expected profit is smaller than a single tick's
 * movement in either direction, so the row would be recommending a coin flip
 * with a rounding error attached to it.
 */
export const MIN_EDGE_PCT = 0.05;

/** At most this many rows from one kind, so the board is a choice of KINDS. */
export const MAX_PER_KIND = 2;

/**
 * How much a CERTAIN edge outranks an EXPECTED one of the same size.
 *
 * ⚠️ A scheduled loss and a trade edge are not the same dollar. The first is a
 * number the game has already committed to taking; the second is the mean of a
 * distribution whose spread is several times its own size (see `priceRisk`).
 * Sorting both by raw magnitude puts a coin flip above a fact whenever the coin
 * flip is a percent larger. A flat 1.5× premium is enough that a protective move
 * wins every near-tie and small enough that a trade worth twice as much still
 * takes the top row — which is correct, because at that size it is worth the
 * variance.
 *
 * Deliberately NOT a risk model. Pricing variance properly would need a utility
 * curve nobody can check, and this board's whole discipline is that every number
 * on it is derivable from something the player can look up.
 */
export const CERTAINTY_PREMIUM = 1.5;

/** The rank key. Exported so a test can assert the premium rather than infer it. */
export function sortKey(p: Pick<Play, 'kind' | 'edge'>): number {
  return finite(p?.edge) * (p?.kind === 'defensive' ? CERTAINTY_PREMIUM : 1);
}

// ─── Maths ────────────────────────────────────────────────────────────────────

const finite = (x: unknown): number =>
  typeof x === 'number' && Number.isFinite(x) ? x : 0;

/**
 * Ticks for half the gap between `price` and `base` to close, given a per-tick
 * reversion coefficient.
 *
 * The processes multiply the gap by `(1 − r)` each tick — approximately, since
 * the pull is `r × price × (base − price) / base` and therefore weakens as the
 * price falls — so the half-life is `ln(0.5) / ln(1 − r)`. Using the linearised
 * form makes the quoted horizon slightly OPTIMISTIC for a deeply discounted
 * line, which is why `gapHalfLifeSec` is a horizon and not a promise, and why
 * nothing in this module derives an edge from a longer one.
 */
export function gapHalfLifeSec(revert: number, tickSec: number): number {
  if (!(revert > 0) || revert >= 1) return Infinity;
  return (Math.log(0.5) / Math.log(1 - revert)) * tickSec;
}

/**
 * The price a line actually settles around — NOT its `basePrice`.
 *
 * ⚠️ THIS IS THE CORRECTION THAT MAKES THE WHOLE BOARD HONEST. See the header.
 *
 * Both generators apply their drift MULTIPLICATIVELY and their reversion to the
 * gap, so the drift is zero-mean in *return* but negative in *log*: for a tick
 * `p × (1 + d)` with `d` uniform on `[−v, v]`, `E[d] = 0` but
 * `E[ln(1 + d)] ≈ −E[d²]/2 = −v²/6`. The price therefore sinks until the
 * reversion pull balances that drag, which happens at a log-offset of
 * `(v²/6) / r` below the anchor:
 *
 *     stationary mean = base × exp(−v² / (6r))
 *
 * Nothing here is fitted — it is the standard geometric-drag result, and
 * `analystPlays.test.ts` re-derives it by running the game's OWN generators.
 * Checked against 6,000 × 4,000 ticks at every volatility in both live
 * catalogs: worst error 3.2%, on the single 0.30-volatility contraband line
 * where the price floor starts truncating the left tail and lifting the mean.
 *
 * The gap this closes is not academic. At CryptoBit's 0.48 volatility the
 * stationary mean is **53% of `basePrice`**, so quoting the anchor as `base`
 * told the player a line resting exactly where it belongs was "77% below its
 * anchor" and promised a five-figure-percentage edge for buying it. Using
 * `base` is only defensible for the placid lines — it is within 1% up to
 * volatility 0.09 and diverges from there.
 */
export function anchorPrice(base: number, volatility: number, revert: number): number {
  const b = finite(base);
  const v = finite(volatility);
  if (!(b > 0) || !(revert > 0)) return b;
  return b * Math.exp(-(v * v) / (6 * revert));
}

/** The expected price once half the gap to the ANCHOR has closed. */
export function halfLifePrice(price: number, anchor: number): number {
  return (finite(price) + finite(anchor)) / 2;
}

/**
 * Expected profit per share of buying now and selling at the half-life price,
 * net of both fees. Negative means the trade loses money in expectation.
 */
export function stockBuyEdgePerShare(price: number, anchor: number): number {
  const p = finite(price);
  if (!(p > 0)) return 0;
  return halfLifePrice(p, anchor) * (1 - STOCK_SELL_FEE) - p * (1 + STOCK_BUY_FEE);
}

/**
 * Expected profit per share of selling a HELD share now rather than at the
 * half-life price.
 *
 * ⚠️ The buy fee is not in this figure, and must not be: it was paid when the
 * share was bought and is gone whichever choice is made now. Charging it again
 * here would make every sell recommendation look 2% worse than it is, which is
 * the sunk-cost error written into arithmetic.
 */
export function stockSellEdgePerShare(price: number, anchor: number): number {
  const p = finite(price);
  if (!(p > 0)) return 0;
  return (p - halfLifePrice(p, anchor)) * (1 - STOCK_SELL_FEE);
}

/** Contraband buy price per unit at a given half-spread. */
export function fenceBuyPrice(mid: number, halfSpread: number): number {
  return finite(mid) * (1 + finite(halfSpread));
}

/** Contraband sale price per unit at a given half-spread. */
export function fenceSellPrice(mid: number, halfSpread: number): number {
  return finite(mid) * (1 - finite(halfSpread));
}

/** Expected profit per unit of buying contraband now and fencing it at the
 *  half-life price. */
export function contrabandBuyEdgePerUnit(mid: number, anchor: number, halfSpread: number): number {
  const m = finite(mid);
  if (!(m > 0)) return 0;
  return fenceSellPrice(halfLifePrice(m, anchor), halfSpread) - fenceBuyPrice(m, halfSpread);
}

/** Expected profit per unit of fencing a HELD unit now rather than later.
 *  The buy-side spread is sunk — see `stockSellEdgePerShare`. */
export function contrabandSellEdgePerUnit(mid: number, anchor: number, halfSpread: number): number {
  const m = finite(mid);
  if (!(m > 0)) return 0;
  return fenceSellPrice(m, halfSpread) - fenceSellPrice(halfLifePrice(m, anchor), halfSpread);
}

/** How many units `budget` buys at `unitCost`, floored at zero. */
export function positionSize(budget: number, unitCost: number): number {
  if (!(unitCost > 0)) return 0;
  return Math.max(0, Math.floor(finite(budget) / unitCost));
}

// ─── Wording ──────────────────────────────────────────────────────────────────

/**
 * The risk sentence for a price play.
 *
 * ⚠️ It compares the per-tick SWING to the per-tick PULL, because that ratio is
 * the whole reason these trades are not free money and it is the fact a player
 * reading only the edge will miss. CryptoBit swings up to 48% a tick against a
 * 6% pull: the expectation is genuinely positive and the variance is genuinely
 * enormous, and both halves have to be on the row.
 */
export function priceRisk(volatility: number, revert: number): string {
  const swing = Math.round(finite(volatility) * 100);
  const pull = Math.round(finite(revert) * 100);
  if (swing <= 0) return 'Price can move against you before it recovers.';
  return `Swings up to ${swing}% a tick against a ${pull}% pull back — it can fall much further first.`;
}

// ─── Building the board ───────────────────────────────────────────────────────

/**
 * Every play worth offering, ranked by expected cash.
 *
 * Ranking on `edge` rather than `edgePct` is deliberate: a 300% return on $40
 * is not advice, and the board's question is "what should I do with the money I
 * have", so the answer is measured in money. `edgePct` still rides along on the
 * row, because a player deciding between two similar edges should be able to see
 * which one risks less to get it.
 */
export function rankPlays(snap: PlaySnapshot): Play[] {
  const cash = finite(snap?.cash);
  const budget = cash * MAX_POSITION_FRACTION;
  const out: Play[] = [];

  const stockHorizon = gapHalfLifeSec(STOCK_REVERT, STOCK_TICK_SEC);
  const cbHorizon = gapHalfLifeSec(CONTRABAND_REVERT, CONTRABAND_TICK_SEC);

  // ── the market ─────────────────────────────────────────────────────────────
  for (const q of snap?.stocks ?? []) {
    const price = finite(q?.price);
    const base = finite(q?.base);
    if (!(price > 0) || !(base > 0)) continue;
    // ⚠️ Not `base`. Where the line actually settles — see `anchorPrice`.
    const anchor = anchorPrice(base, finite(q?.volatility), STOCK_REVERT);

    // BUY — only offered below the anchor, where reversion runs in our favour.
    const perShare = stockBuyEdgePerShare(price, anchor);
    const unitCost = price * (1 + STOCK_BUY_FEE);
    const shares = positionSize(budget, unitCost);
    if (perShare > 0 && shares > 0) {
      const spend = shares * unitCost;
      const edge = shares * perShare;
      if (edge / spend >= MIN_EDGE_PCT) {
        out.push({
          id: `stock:buy:${q.id}`,
          kind: 'stock', side: 'buy',
          label: `Buy ${formatNumber(shares)}× ${q.name}`,
          target: q.name,
          where: 'Empire › Finance › Stocks',
          cost: spend,
          qty: shares,
          edge,
          edgePct: edge / spend,
          horizonSec: stockHorizon,
          reason: `Trading ${Math.round((1 - price / anchor) * 100)}% below the $${formatNumber(anchor)} it usually settles at, which it drifts back toward every 30m.`,
          risk: priceRisk(q.volatility, STOCK_REVERT),
          affordable: spend <= cash,
        });
      }
    }

    // SELL — the mirror case, and the only one that needs no cash at all.
    const held = Math.max(0, Math.floor(finite(q?.held)));
    const sellPer = stockSellEdgePerShare(price, anchor);
    if (held > 0 && sellPer > 0) {
      const edge = held * sellPer;
      const atRisk = held * price;
      if (edge / atRisk >= MIN_EDGE_PCT) {
        out.push({
          id: `stock:sell:${q.id}`,
          kind: 'stock', side: 'sell',
          label: `Sell ${formatNumber(held)}× ${q.name}`,
          target: q.name,
          where: 'Empire › Finance › Stocks',
          cost: 0,
          qty: held,
          edge,
          edgePct: edge / atRisk,
          horizonSec: stockHorizon,
          reason: `Trading ${Math.round((price / anchor - 1) * 100)}% above the $${formatNumber(anchor)} it usually settles at, which it drifts back toward every 30m.`,
          risk: priceRisk(q.volatility, STOCK_REVERT),
          affordable: true,
        });
      }
    }
  }

  // ── the fence ──────────────────────────────────────────────────────────────
  for (const q of snap?.contraband ?? []) {
    const mid = finite(q?.price);
    const base = finite(q?.base);
    const hs = finite(snap?.contrabandHalfSpread?.[q.id]);
    if (!(mid > 0) || !(base > 0)) continue;
    const anchor = anchorPrice(base, finite(q?.volatility), CONTRABAND_REVERT);

    const perUnit = contrabandBuyEdgePerUnit(mid, anchor, hs);
    const unitCost = fenceBuyPrice(mid, hs);
    const qty = positionSize(budget, unitCost);
    if (perUnit > 0 && qty > 0) {
      const spend = qty * unitCost;
      const edge = qty * perUnit;
      if (edge / spend >= MIN_EDGE_PCT) {
        out.push({
          id: `contraband:buy:${q.id}`,
          kind: 'contraband', side: 'buy',
          label: `Buy ${formatNumber(qty)}× ${q.name}`,
          target: q.name,
          where: 'Empire › Underground › Contraband',
          cost: spend,
          qty,
          edge,
          edgePct: edge / spend,
          horizonSec: cbHorizon,
          reason: `${Math.round((1 - mid / anchor) * 100)}% under the $${formatNumber(anchor)} it usually settles at, and the fence's cut is ${Math.round(hs * 200)}% round trip.`,
          // ⚠️ Heat is the cost this board cannot express in cash, so it is
          // stated instead of silently omitted. Selling is what draws a raid.
          risk: `${priceRisk(q.volatility, CONTRABAND_REVERT)} Fencing it also adds heat.`,
          affordable: spend <= cash,
        });
      }
    }

    const held = Math.max(0, Math.floor(finite(q?.held)));
    const sellPer = contrabandSellEdgePerUnit(mid, anchor, hs);
    if (held > 0 && sellPer > 0) {
      const edge = held * sellPer;
      const atRisk = held * mid;
      if (edge / atRisk >= MIN_EDGE_PCT) {
        out.push({
          id: `contraband:sell:${q.id}`,
          kind: 'contraband', side: 'sell',
          label: `Fence ${formatNumber(held)}× ${q.name}`,
          target: q.name,
          where: 'Empire › Underground › Contraband',
          cost: 0,
          qty: held,
          edge,
          edgePct: edge / atRisk,
          horizonSec: cbHorizon,
          reason: `${Math.round((mid / anchor - 1) * 100)}% over the $${formatNumber(anchor)} it usually settles at — it drifts back down every 45s.`,
          risk: 'Fencing adds heat, and heat is what brings a raid.',
          affordable: true,
        });
      }
    }
  }

  // ── what is already scheduled to be taken ──────────────────────────────────
  for (const l of snap?.losses ?? []) {
    const avoided = finite(l?.avoided);
    if (!(avoided > 0)) continue;
    const cost = Math.max(0, finite(l?.cost));
    out.push({
      id: `defensive:${l.id}`,
      kind: 'defensive', side: 'protect',
      label: l.label,
      target: l.target,
      where: l.where,
      cost,
      qty: Math.max(0, finite(l?.qty)),
      edge: avoided,
      edgePct: cost > 0 ? avoided / cost : Infinity,
      horizonSec: Math.max(0, finite(l?.inSec)),
      reason: l.reason,
      // ⚠️ A defensive play has no variance: the loss is already scheduled and
      // the game itself computes its size. Inventing a risk sentence to fill the
      // column would make a certainty look like a bet.
      risk: '',
      affordable: cost <= cash,
    });
  }

  out.sort((a, b) => sortKey(b) - sortKey(a) || a.cost - b.cost);
  return out;
}

/** The ranked list thinned to `MAX_PER_KIND` per kind, then cut to `limit`. */
export function featuredPlays(plays: readonly Play[], limit: number): Play[] {
  const seen = new Map<PlayKind, number>();
  const out: Play[] = [];
  for (const p of plays) {
    const n = seen.get(p.kind) ?? 0;
    if (n >= MAX_PER_KIND) continue;
    seen.set(p.kind, n + 1);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
