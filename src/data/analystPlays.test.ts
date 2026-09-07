/**
 * The plays board asserts its DESIGN, not its numbers.
 *
 * Every claim the module's header makes is a test here, so a retune passes and
 * a redesign fails: the edge is net of fees, it is quoted at the half-life and
 * never at full reversion, a losing trade is never offered, a stochastic row
 * always carries a risk sentence, and a certainty outranks a near-equal gamble.
 */
import {
  rankPlays, featuredPlays, sortKey,
  gapHalfLifeSec, halfLifePrice,
  stockBuyEdgePerShare, stockSellEdgePerShare,
  contrabandBuyEdgePerUnit, contrabandSellEdgePerUnit,
  fenceBuyPrice, fenceSellPrice, positionSize, priceRisk, anchorPrice,
  STOCK_BUY_FEE, STOCK_SELL_FEE, STOCK_REVERT, STOCK_TICK_SEC,
  CONTRABAND_REVERT, CONTRABAND_TICK_SEC,
  MAX_POSITION_FRACTION, MIN_EDGE_PCT, MAX_PER_KIND, CERTAINTY_PREMIUM,
  type PlaySnapshot, type PriceQuote, type ScheduledLoss,
} from './analystPlays';
import { STOCK_CATALOG, nextStockPrice } from './stocks';
import { CONTRABAND_CATALOG, nextContrabandPrice } from './contraband';

const quote = (o: Partial<PriceQuote> = {}): PriceQuote => ({
  id: 'AAA', name: 'Alpha', price: 100, base: 100, volatility: 0.1, held: 0, ...o,
});

const loss = (o: Partial<ScheduledLoss> = {}): ScheduledLoss => ({
  id: 'raid', label: 'Bank $1.00M', target: 'Cash on hand', where: 'Legal › Vault',
  cost: 0, qty: 1_000_000, avoided: 1_000_000, inSec: 600, reason: 'Vale takes 12% of cash on hand.', ...o,
});

const snap = (o: Partial<PlaySnapshot> = {}): PlaySnapshot => ({
  cash: 1_000_000, stocks: [], contraband: [], contrabandHalfSpread: {}, losses: [], ...o,
});

// ── the horizon ───────────────────────────────────────────────────────────────

describe('the edge is quoted at a stated horizon', () => {
  it('half-life matches the reversion coefficient the game actually runs', () => {
    // ln(0.5)/ln(0.94) ≈ 11.2 ticks × 1800s ≈ 20,160s.
    const h = gapHalfLifeSec(STOCK_REVERT, STOCK_TICK_SEC);
    expect(h).toBeGreaterThan(19_000);
    expect(h).toBeLessThan(22_000);
  });

  it('the slower 30-minute stock process gets the longer horizon than contraband', () => {
    expect(gapHalfLifeSec(STOCK_REVERT, STOCK_TICK_SEC))
      .toBeGreaterThan(gapHalfLifeSec(CONTRABAND_REVERT, CONTRABAND_TICK_SEC));
  });

  it('a process that never reverts has no horizon at all', () => {
    expect(gapHalfLifeSec(0, 15)).toBe(Infinity);
  });

  /**
   * The header's central claim. Pricing at full reversion is the most
   * flattering number available and has no time attached to it.
   */
  it('prices at HALF the gap, never at full reversion', () => {
    expect(halfLifePrice(50, 150)).toBe(100);
    const atHalf = stockBuyEdgePerShare(50, 150);
    const atFull = 150 * (1 - STOCK_SELL_FEE) - 50 * (1 + STOCK_BUY_FEE);
    expect(atHalf).toBeLessThan(atFull);
    expect(atHalf).toBeGreaterThan(0);
  });
});

// ── fees ──────────────────────────────────────────────────────────────────────

describe('the edge is net of every fee', () => {
  it('a stock at exactly its anchor is a losing buy, because of the round trip', () => {
    expect(stockBuyEdgePerShare(100, 100)).toBeLessThan(0);
  });

  /**
   * 2% in and 2% out means a position needs 1.02/0.98 − 1 ≈ 4.1% just to break
   * even. Since the edge is priced at the HALF-life, the gap has to be twice
   * that before a buy is offered at all.
   */
  it('needs roughly twice the round-trip fee of discount before it turns positive', () => {
    const breakEven = (1 + STOCK_BUY_FEE) / (1 - STOCK_SELL_FEE) - 1;
    expect(stockBuyEdgePerShare(100 * (1 - breakEven * 1.5), 100)).toBeLessThan(0);
    expect(stockBuyEdgePerShare(100 * (1 - breakEven * 2.5), 100)).toBeGreaterThan(0);
  });

  /**
   * ⚠️ The sunk-cost rule. The buy fee was paid when the share was bought and
   * is gone whichever choice is made now.
   */
  it('a sell edge does not re-charge the buy fee', () => {
    const price = 150, base = 100;
    const expected = (price - halfLifePrice(price, base)) * (1 - STOCK_SELL_FEE);
    expect(stockSellEdgePerShare(price, base)).toBeCloseTo(expected, 9);
    // and it is strictly better than the same figure with the buy fee applied
    expect(stockSellEdgePerShare(price, base))
      .toBeGreaterThan(expected * (1 - STOCK_BUY_FEE));
  });

  it('the fence quotes buy above and sell below the mid', () => {
    expect(fenceBuyPrice(100, 0.05)).toBe(105);
    expect(fenceSellPrice(100, 0.05)).toBe(95);
  });

  it('contraband at its anchor is a losing buy at every spread', () => {
    for (const hs of [0.03, 0.045, 0.06, 0.08]) {
      expect(contrabandBuyEdgePerUnit(100, 100, hs)).toBeLessThan(0);
    }
  });

  it('a wider spread needs a deeper discount to break even', () => {
    const shallow = contrabandBuyEdgePerUnit(80, 100, 0.03);
    const wide = contrabandBuyEdgePerUnit(80, 100, 0.08);
    expect(shallow).toBeGreaterThan(wide);
  });

  it('the contraband sell edge does not re-charge the buy spread', () => {
    const edge = contrabandSellEdgePerUnit(150, 100, 0.05);
    expect(edge).toBeCloseTo(fenceSellPrice(150, 0.05) - fenceSellPrice(125, 0.05), 9);
  });
});

// ── what is never offered ─────────────────────────────────────────────────────

describe('a losing trade is never offered', () => {
  it('offers no buy for a stock trading above its anchor', () => {
    const plays = rankPlays(snap({ stocks: [quote({ price: 140, base: 100 })] }));
    expect(plays.some(p => p.id.startsWith('stock:buy'))).toBe(false);
  });

  it('offers no sell for a stock trading below its anchor', () => {
    const plays = rankPlays(snap({ stocks: [quote({ price: 60, base: 100, held: 500 })] }));
    expect(plays.some(p => p.id.startsWith('stock:sell'))).toBe(false);
  });

  it('offers nothing at all when every line sits on its anchor', () => {
    expect(rankPlays(snap({
      stocks: [quote(), quote({ id: 'BBB', held: 100 })],
      contraband: [quote({ id: 'CCC' })],
      contrabandHalfSpread: { CCC: 0.045 },
    }))).toHaveLength(0);
  });

  /** The noise floor. A marginal edge is a coin flip with a rounding error. */
  it('drops an edge below the noise floor', () => {
    // just inside break-even, so the edge is positive but tiny
    const plays = rankPlays(snap({ cash: 1e9, stocks: [quote({ price: 91, base: 100 })] }));
    const buy = plays.find(p => p.id.startsWith('stock:buy'));
    if (buy) expect(buy.edgePct).toBeGreaterThanOrEqual(MIN_EDGE_PCT);
  });

  it('offers nothing to a player with no cash and nothing held', () => {
    expect(rankPlays(snap({ cash: 0, stocks: [quote({ price: 40, base: 100 })] }))).toHaveLength(0);
  });

  it('survives garbage input without inventing a play', () => {
    expect(rankPlays({} as PlaySnapshot)).toEqual([]);
    expect(rankPlays(snap({ stocks: [quote({ price: NaN })] }))).toEqual([]);
    expect(rankPlays(snap({ stocks: [quote({ price: 0, base: 0 })] }))).toEqual([]);
  });
});

// ── position sizing ───────────────────────────────────────────────────────────

describe('a position is a fraction of cash, never all of it', () => {
  it('never spends more than the cap on one line', () => {
    const cash = 1_000_000;
    const plays = rankPlays(snap({ cash, stocks: [quote({ price: 10, base: 100 })] }));
    const buy = plays.find(p => p.id.startsWith('stock:buy'))!;
    expect(buy).toBeDefined();
    expect(buy.cost).toBeLessThanOrEqual(cash * MAX_POSITION_FRACTION);
  });

  it('sizes two lines independently, so the board can exceed the cap in total', () => {
    // Each row is advice on its own; the player picks one. Capping the BOARD
    // would silently shrink the second-best row for a reason nothing states.
    const plays = rankPlays(snap({
      cash: 1_000_000,
      stocks: [quote({ price: 10, base: 100 }), quote({ id: 'BBB', name: 'Beta', price: 20, base: 200 })],
    }));
    expect(plays).toHaveLength(2);
    for (const p of plays) expect(p.cost).toBeLessThanOrEqual(1_000_000 * MAX_POSITION_FRACTION);
  });

  it('rounds a position down, never up', () => {
    expect(positionSize(99, 10)).toBe(9);
    expect(positionSize(9, 10)).toBe(0);
    expect(positionSize(100, 0)).toBe(0);
  });

  it('a sale costs nothing and is always affordable', () => {
    const plays = rankPlays(snap({ cash: 0, stocks: [quote({ price: 200, base: 100, held: 50 })] }));
    const sell = plays.find(p => p.id.startsWith('stock:sell'))!;
    expect(sell).toBeDefined();
    expect(sell.cost).toBe(0);
    expect(sell.affordable).toBe(true);
  });
});

// ── risk ──────────────────────────────────────────────────────────────────────

describe('a stochastic row always states its risk', () => {
  it('every price play carries a non-empty risk sentence', () => {
    const plays = rankPlays(snap({
      cash: 1e7,
      stocks: [quote({ price: 40, base: 100, volatility: 0.48 }), quote({ id: 'B', price: 300, base: 100, held: 20 })],
      contraband: [quote({ id: 'C', name: 'Smokes', price: 40, base: 100 })],
      contrabandHalfSpread: { C: 0.03 },
    }));
    const priced = plays.filter(p => p.kind !== 'defensive');
    expect(priced.length).toBeGreaterThan(0);
    for (const p of priced) expect(p.risk.length).toBeGreaterThan(0);
  });

  it('the risk names the swing AND the pull, because the ratio is the point', () => {
    const s = priceRisk(0.48, STOCK_REVERT);
    expect(s).toContain('48%');
    expect(s).toContain('6%');
  });

  /**
   * ⚠️ A defensive play has no variance — the loss is already scheduled. An
   * invented risk sentence would make a certainty look like a bet.
   */
  it('a defensive play carries NO risk sentence', () => {
    const [p] = rankPlays(snap({ losses: [loss()] }));
    expect(p.kind).toBe('defensive');
    expect(p.risk).toBe('');
  });

  it('contraband names heat, which is the cost the board cannot price', () => {
    const plays = rankPlays(snap({
      cash: 1e7,
      contraband: [quote({ id: 'C', name: 'Smokes', price: 40, base: 100, held: 0 })],
      contrabandHalfSpread: { C: 0.03 },
    }));
    expect(plays[0].risk.toLowerCase()).toContain('heat');
  });
});

// ── ranking ───────────────────────────────────────────────────────────────────

describe('ranking', () => {
  it('ranks by expected cash, not by percentage return', () => {
    const plays = rankPlays(snap({
      cash: 10_000_000,
      stocks: [
        quote({ id: 'BIG', name: 'Big', price: 90, base: 130 }),
        quote({ id: 'PCT', name: 'Pct', price: 1, base: 4 }),
      ],
    }));
    expect(plays.length).toBeGreaterThan(1);
    expect(plays[0].edge).toBeGreaterThanOrEqual(plays[1].edge);
  });

  /** The certainty premium, asserted rather than inferred. */
  it('a certain edge outranks a near-equal expected one', () => {
    const plays = rankPlays(snap({
      cash: 10_000_000,
      stocks: [quote({ id: 'S', name: 'Alpha', price: 50, base: 100 })],
      losses: [loss({ avoided: 0 })],
    }));
    const traded = plays.find(p => p.kind === 'stock')!;
    const certain = loss({ avoided: traded.edge * 1.01 });
    const ranked = rankPlays(snap({
      cash: 10_000_000,
      stocks: [quote({ id: 'S', name: 'Alpha', price: 50, base: 100 })],
      losses: [certain],
    }));
    expect(ranked[0].kind).toBe('defensive');
  });

  it('but a trade worth far more still takes the top row', () => {
    const plays = rankPlays(snap({
      cash: 100_000_000,
      stocks: [quote({ id: 'S', name: 'Alpha', price: 20, base: 100 })],
      losses: [loss({ avoided: 1 })],
    }));
    expect(plays[0].kind).toBe('stock');
  });

  it('the premium is exactly what the constant says', () => {
    expect(sortKey({ kind: 'defensive', edge: 100 })).toBe(100 * CERTAINTY_PREMIUM);
    expect(sortKey({ kind: 'stock', edge: 100 })).toBe(100);
  });

  it('features at most two rows of one kind, so the board is a choice of kinds', () => {
    const stocks = [10, 12, 14, 16].map((p, i) =>
      quote({ id: `S${i}`, name: `S${i}`, price: p, base: 100 }));
    const feat = featuredPlays(rankPlays(snap({ cash: 1e8, stocks })), 6);
    expect(feat.filter(p => p.kind === 'stock')).toHaveLength(MAX_PER_KIND);
  });

  it('a defensive play with a cost reports a finite return, a free one infinite', () => {
    const paid = rankPlays(snap({ losses: [loss({ cost: 500_000, avoided: 1_000_000 })] }))[0];
    expect(paid.edgePct).toBe(2);
    const free = rankPlays(snap({ losses: [loss({ cost: 0 })] }))[0];
    expect(free.edgePct).toBe(Infinity);
  });

  it('marks an unaffordable defensive move rather than hiding it', () => {
    const [p] = rankPlays(snap({ cash: 100, losses: [loss({ cost: 5_000_000 })] }));
    expect(p).toBeDefined();
    expect(p.affordable).toBe(false);
  });
});

// ── the rows themselves ───────────────────────────────────────────────────────

describe('every row is checkable', () => {
  it('ids are stable across identical snapshots', () => {
    const s = snap({ cash: 1e7, stocks: [quote({ price: 40, base: 100 })] });
    expect(rankPlays(s).map(p => p.id)).toEqual(rankPlays(s).map(p => p.id));
  });

  it('names where the player goes to do it', () => {
    const plays = rankPlays(snap({
      cash: 1e7,
      stocks: [quote({ price: 40, base: 100 })],
      contraband: [quote({ id: 'C', name: 'Smokes', price: 40, base: 100 })],
      contrabandHalfSpread: { C: 0.03 },
    }));
    for (const p of plays) expect(p.where.length).toBeGreaterThan(0);
  });

  it('the reason quotes the discount that produced the edge', () => {
    // ⚠️ Measured against the ANCHOR, never `base` — a 0.1-volatility line
    // settles at ~97.3, so a price of 50 is 49% off, not 50%. Recomputed here
    // rather than hard-coded, so the assertion follows a volatility retune
    // instead of quietly locking in whatever today's number happens to be.
    const q = quote({ price: 50, base: 100 });
    const [p] = rankPlays(snap({ cash: 1e7, stocks: [q] }));
    const anchor = anchorPrice(q.base, q.volatility, STOCK_REVERT);
    expect(p.reason).toContain(`${Math.round((1 - q.price / anchor) * 100)}%`);
    expect(p.reason).not.toContain('50%');
  });

  it('every row has a finite, positive edge and a horizon', () => {
    const plays = rankPlays(snap({
      cash: 1e7,
      stocks: [quote({ price: 40, base: 100 }), quote({ id: 'B', price: 300, base: 100, held: 10 })],
      contraband: [quote({ id: 'C', name: 'Smokes', price: 40, base: 100, held: 5 })],
      contrabandHalfSpread: { C: 0.03 },
      losses: [loss()],
    }));
    expect(plays.length).toBeGreaterThan(2);
    for (const p of plays) {
      expect(Number.isFinite(p.edge)).toBe(true);
      expect(p.edge).toBeGreaterThan(0);
      expect(p.horizonSec).toBeGreaterThanOrEqual(0);
    }
  });
});

/**
 * ⚠️ THE ANCHOR IS CHECKED AGAINST THE GAME'S OWN GENERATORS.
 *
 * `anchorPrice` claims each line settles at `base × exp(−v²/6r)` rather than at
 * `base`. That claim is the difference between telling a player CryptoBit is
 * "77% below its anchor" and telling them it is sitting where it belongs, so it
 * is verified by RUNNING `nextStockPrice` and `nextContrabandPrice` — never
 * against a reimplementation of them, the same discipline `warRoom.ts` uses when
 * it imports `DEFENDER_HOME_DEFENSE` instead of copying the number.
 *
 * If someone retunes a volatility, a reversion coefficient or a price floor, this
 * fails and the advice gets looked at. It is deterministic (`Math.random` is
 * stubbed with a seeded PRNG) and runs in about a fifth of a second.
 */
describe('the anchor is the stationary mean of the real generator', () => {
  /** A seeded PRNG so the simulation is reproducible across CI runs. A cheap
   *  LCG is NOT good enough here — `seed × 1103515245` exceeds 2^53, and the
   *  precision it loses biases the mean by up to 12%, which is the same order as
   *  the effect being measured. */
  function mulberry32(a: number) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const RUNS = 200;
  const TICKS = 3000;
  /** Ticks discarded per run so the measurement is of the STATIONARY
   *  distribution and not of the walk down from `base`. */
  const BURN_IN = 1000;
  /** Covers the 3–5% the closed form loses to the price floor on the most
   *  volatile lines, plus Monte-Carlo noise. Assuming `base` instead would miss
   *  by 47% on CryptoBit, so this is nowhere near loose enough to pass a
   *  regression to the old anchor. */
  const TOLERANCE = 0.08;

  function stationaryMean(
    next: (cur: number, base: number, vol: number) => number,
    vol: number,
  ): number {
    const real = Math.random;
    Math.random = mulberry32(0xc0ffee);
    try {
      let sum = 0, n = 0;
      for (let run = 0; run < RUNS; run++) {
        let p = 100;
        for (let i = 0; i < TICKS; i++) {
          p = next(p, 100, vol);
          if (i >= BURN_IN) { sum += p; n++; }
        }
      }
      return sum / n / 100;
    } finally {
      Math.random = real;
    }
  }

  const stockVols = [...new Set(STOCK_CATALOG.map(d => d.volatility))].sort((a, b) => a - b);
  const cbVols = [...new Set(CONTRABAND_CATALOG.map(d => d.volatility))].sort((a, b) => a - b);

  it.each(stockVols)('stock volatility %p settles where anchorPrice says', vol => {
    const measured = stationaryMean(nextStockPrice, vol);
    const predicted = anchorPrice(100, vol, STOCK_REVERT) / 100;
    expect(Math.abs(measured - predicted) / measured).toBeLessThan(TOLERANCE);
  });

  it.each(cbVols)('contraband volatility %p settles where anchorPrice says', vol => {
    const measured = stationaryMean(nextContrabandPrice, vol);
    const predicted = anchorPrice(100, vol, CONTRABAND_REVERT) / 100;
    expect(Math.abs(measured - predicted) / measured).toBeLessThan(TOLERANCE);
  });

  it('`basePrice` alone would be badly wrong for the volatile lines', () => {
    // The bug this whole helper exists to fix: the most volatile stock in the
    // catalog rests at roughly HALF its `basePrice`, so measuring a discount
    // against `base` invents one out of nothing.
    const worst = Math.max(...stockVols);
    const measured = stationaryMean(nextStockPrice, worst);
    expect(measured).toBeLessThan(0.6);
    expect(Math.abs(measured - 1)).toBeGreaterThan(TOLERANCE * 4);
  });

  it('a line resting at its anchor is never offered as a buy', () => {
    // The live defect, stated as a test. CryptoBit at 53% of base was being
    // recommended as a 77%-off bargain; at its anchor it must produce no row.
    const vol = Math.max(...stockVols);
    const at = anchorPrice(80, vol, STOCK_REVERT);
    const plays = rankPlays(snap({
      cash: 1e9,
      stocks: [quote({ id: 'XBIT', name: 'CryptoBit', price: at, base: 80, volatility: vol })],
    }));
    expect(plays.filter(p => p.kind === 'stock')).toHaveLength(0);
  });

  it('the anchor falls as volatility rises, and never above base', () => {
    let prev = Infinity;
    for (const vol of stockVols) {
      const a = anchorPrice(100, vol, STOCK_REVERT);
      expect(a).toBeLessThanOrEqual(100);
      expect(a).toBeLessThan(prev);
      prev = a;
    }
  });
});
