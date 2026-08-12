import {
  mergeCost, mergeIncomeGain, mergePaybackSec, mergeState,
  MERGE_THRESHOLD, MERGE_BASE_MULT, MERGE_COUNT_EXPONENT, ENTERPRISE_MULT,
} from './mergers';

const BASE = 10_000;

describe('mergeCost', () => {
  it('is exactly the base multiple at the merge threshold', () => {
    expect(mergeCost(BASE, MERGE_THRESHOLD)).toBe(BASE * MERGE_BASE_MULT);
  });

  /**
   * The balance rule, as arithmetic rather than a comment.
   *
   * A merge at the threshold doubles a line worth `baseIncome × 10`, so its
   * payback is `propertyPayback × MERGE_BASE_MULT / 10`. The old value of 5
   * made that HALF a property's payback — and with a manager and a couple of
   * upgrades on the line, five to twelve seconds in practice. It has to cost
   * more than expanding, or "consolidate" is never a real alternative to
   * "buy another one".
   */
  it('takes longer to repay than buying one more unit of the same property', () => {
    const baseCost = 1_000;
    const baseIncome = 10;               // property payback = 100s
    const propertyPayback = baseCost / baseIncome;
    const atThreshold = mergeCost(baseCost, MERGE_THRESHOLD);
    const payback = mergePaybackSec(atThreshold, baseIncome * MERGE_THRESHOLD);
    expect(payback).toBeGreaterThan(propertyPayback);
    expect(payback).toBeCloseTo(propertyPayback * MERGE_BASE_MULT / MERGE_THRESHOLD, 6);
  });

  it('never charges less than the threshold price, even below the threshold', () => {
    // You cannot merge under 10, but the UI previews the price while you build
    // toward it — and previewing something CHEAPER than what you will actually
    // pay would be a lie the player only discovers on the tenth purchase.
    for (const n of [0, 1, 5, 9]) {
      expect(mergeCost(BASE, n)).toBe(BASE * MERGE_BASE_MULT);
    }
  });

  /**
   * The defect, stated as a test: the old cost was `base * 5` at every count,
   * so doubling a 10 000-unit line cost the same as doubling a 10-unit one.
   */
  it('grows with the size of the line being doubled', () => {
    expect(mergeCost(BASE, 100)).toBeGreaterThan(mergeCost(BASE, 10));
    expect(mergeCost(BASE, 1000)).toBeGreaterThan(mergeCost(BASE, 100));
    expect(mergeCost(BASE, 10_000)).toBeGreaterThan(mergeCost(BASE, 1000));
  });

  it('grows SUB-linearly, so merging late is still worth doing', () => {
    // A linear cost would make the merge exactly neutral at every size, which
    // removes the decision entirely. Ten times the units must cost less than
    // ten times the price.
    const at10   = mergeCost(BASE, 10);
    const at100  = mergeCost(BASE, 100);
    expect(at100).toBeLessThan(at10 * 10);
    expect(MERGE_COUNT_EXPONENT).toBeLessThan(1);
    expect(MERGE_COUNT_EXPONENT).toBeGreaterThan(0);
  });

  it('is monotonic in count — a bigger line is never cheaper to merge', () => {
    let prev = 0;
    for (let n = 10; n <= 5000; n = Math.ceil(n * 1.7)) {
      const c = mergeCost(BASE, n);
      expect(c).toBeGreaterThanOrEqual(prev);
      prev = c;
    }
  });

  it('scales linearly with the property base price', () => {
    const a = mergeCost(1_000, 250);
    const b = mergeCost(2_000, 250);
    expect(Math.abs(b - a * 2)).toBeLessThanOrEqual(1); // ±1 from the ceil
  });

  it('always returns a whole number of dollars', () => {
    for (const n of [10, 13, 77, 999, 12_345]) {
      expect(Number.isInteger(mergeCost(BASE, n))).toBe(true);
    }
  });
});

describe('what a merge buys', () => {
  it('adds exactly one extra copy of the line income', () => {
    expect(mergeIncomeGain(500)).toBe(500 * (ENTERPRISE_MULT - 1));
  });

  it('reports payback in seconds against the ADDED income, not the total', () => {
    // 100/s line, merge adds 100/s. A $10 000 merge repays in 100s.
    expect(mergePaybackSec(10_000, 100)).toBe(100);
  });

  it('refuses to claim a payback for a line that earns nothing', () => {
    expect(mergePaybackSec(10_000, 0)).toBe(Infinity);
  });

  /**
   * The point of the exponent, measured: payback must get WORSE the longer you
   * wait, or "merge at 10" and "merge at 1000" are the same decision.
   */
  it('makes merging early cheaper in absolute terms', () => {
    const perUnitIncome = 1;
    const early = mergeCost(BASE, 10);
    const late  = mergeCost(BASE, 1000);
    expect(early).toBeLessThan(late);
    // …while merging late still buys far more income per second.
    expect(mergeIncomeGain(1000 * perUnitIncome))
      .toBeGreaterThan(mergeIncomeGain(10 * perUnitIncome));
  });
});

describe('mergeState', () => {
  it('separates "can afford" from "qualifies", which the old counter did not', () => {
    const cost = mergeCost(BASE, 10);
    expect(mergeState(10, false, cost, cost)).toBe('ready');
    expect(mergeState(10, false, cost, cost - 1)).toBe('short');
  });

  it('reports building below the threshold regardless of cash', () => {
    expect(mergeState(9, false, 1, Number.MAX_SAFE_INTEGER)).toBe('building');
  });

  it('reports merged first, whatever else is true', () => {
    expect(mergeState(0, true, 1e9, 0)).toBe('merged');
    expect(mergeState(9_999, true, 1e9, 1e12)).toBe('merged');
  });
});
