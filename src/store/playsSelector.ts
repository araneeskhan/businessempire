/**
 * playsSelector — turns the live store into the plain snapshot
 * `data/analystPlays.ts` ranks.
 *
 * Same three-way split as `analyst.ts` / `analystSelector.ts` / `AnalystCard`:
 * the pure module knows what the numbers MEAN, this file is the only one that
 * knows WHERE they live, and the card only draws.
 *
 * ── ⚠️ EVERY LOSS IS COMPUTED BY THE SYSTEM THAT WOULD INFLICT IT ──────────
 * The defensive rows do not estimate. Vale's raid figure is `raidTake()` — the
 * exact function `nemesisSlice` calls when the timer fires, with the same
 * arguments — and the audit figure is `arrearsTriggerAudit()`, the exact
 * predicate `legalTaxSlice` tests. A second implementation of either would be a
 * number the player is told is certain while being wrong, which is worse than
 * showing nothing at all.
 *
 * ── ⚠️ THE FENCE'S SPREAD IS READ THROUGH `contrabandMarket`, NOT ASSUMED ───
 * Territories NARROW the spread rather than inflating the sale — the money
 * printer rule that module was written to kill — so quoting `HALF_SPREAD` raw
 * would understate the edge for a player who owns territories and misrank the
 * board against their own progress. `effectiveHalfSpread` is the same call
 * `undergroundSlice` makes on the trade itself.
 *
 * ── Cost ───────────────────────────────────────────────────────────────────
 * Unlike `analystCandidates`, nothing here clones state or re-runs income: it is
 * a walk over ten stocks, a handful of contraband lines and at most three
 * scheduled losses. It is cheap enough to run on the card's refresh tick.
 */
import { STOCK_CATALOG } from '../data/stocks';
import { CONTRABAND_CATALOG } from '../data/contraband';
import { effectiveHalfSpread, territorySpreadReduction } from '../data/contrabandMarket';
import { raidTake, nextRaidAt } from '../data/nemesis';
import { arrearsTriggerAudit, ARREARS_AUDIT_MULTIPLE } from '../data/tax';
import {
  rankPlays, featuredPlays,
  type Play, type PlaySnapshot, type PriceQuote, type ScheduledLoss,
} from '../data/analystPlays';
import type { GameState } from './types';

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** The audit `legalTaxSlice` imposes when arrears run away. Hours of frozen
 *  vault and no legal income, so the loss it represents is that much income. */
const AUDIT_SEC = 8 * 60 * 60;

/**
 * A stock line, priced from the live ticker.
 *
 * `basePrice` is the anchor `nextStockPrice` reverts toward, so it is the only
 * thing an edge can honestly be measured against — not the player's own average
 * cost, which says what they paid and nothing about where the price is going.
 */
function stockQuotes(s: GameState): PriceQuote[] {
  const prices = s.stockPrices ?? {};
  const held = s.stockHoldings ?? {};
  const out: PriceQuote[] = [];
  for (const def of STOCK_CATALOG) {
    const p = num(prices[def.id]?.price);
    if (!(p > 0)) continue;
    out.push({
      id: def.id, name: def.name, price: p, base: def.basePrice,
      volatility: def.volatility, held: num(held[def.id]),
    });
  }
  return out;
}

function contrabandQuotes(s: GameState): { quotes: PriceQuote[]; spreads: Record<string, number> } {
  const prices = s.contrabandPrices ?? {};
  const inv = s.contrabandInventory ?? {};
  const reduction = territorySpreadReduction(s.ownedTerritories ?? []);
  const quotes: PriceQuote[] = [];
  const spreads: Record<string, number> = {};
  for (const def of CONTRABAND_CATALOG) {
    const p = num(prices[def.id]?.price);
    if (!(p > 0)) continue;
    quotes.push({
      id: def.id, name: def.name, price: p, base: def.basePrice,
      volatility: def.volatility, held: num(inv[def.id]),
    });
    spreads[def.id] = effectiveHalfSpread(def.riskLevel, reduction);
  }
  return { quotes, spreads };
}

/**
 * The losses the game has already scheduled against this save.
 *
 * ⚠️ Only ever things with a KNOWN size and a KNOWN clock. "Heat is high, a raid
 * might come" is not on this list, because "might" has no number and a row on
 * this board that cannot be checked poisons the ones that can.
 */
function scheduledLosses(s: GameState, now: number): ScheduledLoss[] {
  const out: ScheduledLoss[] = [];
  const cash = num(s.money?.toNumber?.());
  const dirty = num(s.dirtyMoney);

  // ── Vale ─────────────────────────────────────────────────────────────────
  // The vault is the counterplay and it is the reason this row can exist:
  // `raidTake` has no vault parameter by design, so banked cash is untouchable.
  const chapter = num(s.nemesisChapter);
  const at = s.nemesisIntroduced
    ? nextRaidAt(chapter, num(s.nemesisLastRaidAt), !!s.nemesisDefeated)
    : null;
  if (at !== null) {
    const take = raidTake(chapter, num(s.nemesisGrudge), cash, dirty, !!s.nemesisDefeated);
    // Only the CASH half. Dirty money cannot be banked, so there is no move to
    // recommend against it — printing it here would be a number with no button.
    if (take.cash > 0) {
      out.push({
        id: 'bank-before-raid',
        label: 'Bank cash before the raid',
        target: 'Cash on hand',
        where: 'Legal › Vault',
        cost: 0,
        // Banking ALL of it is what reduces the take to zero — the vault is a
        // hold, not a spend, and it can be withdrawn again.
        qty: Math.floor(cash),
        avoided: take.cash,
        inSec: Math.max(0, (at - now) / 1000),
        reason: 'Vale takes a slice of cash on hand when he raids. The vault is never lootable.',
      });
    }
  }

  // ── the tax office ───────────────────────────────────────────────────────
  // Arrears alone are NOT a loss: the debt is the same size whether it is paid
  // from cash now or garnished from income later. The audit is the loss, and it
  // only exists once arrears approach the ceiling — so the row appears exactly
  // when clearing the debt starts buying something.
  const arrears = num(s.taxArrears);
  const bill = num(s.taxBillAmount);
  if (arrears > 0 && bill > 0 && !s.auditActive) {
    const ceiling = bill * ARREARS_AUDIT_MULTIPLE;
    const closeToAudit = arrears >= ceiling * 0.5 || arrearsTriggerAudit(arrears, bill);
    if (closeToAudit) {
      const ips = num(s.incomePerSecond?.()?.toNumber?.());
      out.push({
        id: 'clear-arrears',
        label: 'Clear tax arrears',
        target: 'Tax debt',
        where: 'Legal › Tax',
        cost: arrears,
        qty: arrears,
        // The audit freezes the vault and stops legal income for eight hours.
        avoided: ips * AUDIT_SEC,
        inSec: 0,
        reason: `Arrears are ${Math.round((arrears / ceiling) * 100)}% of the way to an 8-hour audit.`,
      });
    }
  }

  return out;
}

export function playsSnapshot(s: GameState, now: number): PlaySnapshot {
  const { quotes, spreads } = contrabandQuotes(s);
  return {
    cash: num(s.money?.toNumber?.()),
    stocks: stockQuotes(s),
    contraband: quotes,
    contrabandHalfSpread: spreads,
    losses: scheduledLosses(s, now),
  };
}

export interface PlayBoard {
  all: Play[];
  featured: Play[];
}

/**
 * ⚠️ Builds a fresh object per call, so `useGameStore(selectPlayBoard)` is an
 * infinite render loop — the rule NemesisCard, LedgerTab and CommandTab all
 * document. Read it with `getState()` on a timer.
 */
export function selectPlayBoard(s: GameState, now: number, limit = 3): PlayBoard {
  const all = rankPlays(playsSnapshot(s, now));
  return { all, featured: featuredPlays(all, limit) };
}
