import {
  LOAN_TIERS,
  MAX_LOANS_PER_HOUR,
  LOAN_WINDOW_MS,
  getRecentLoanTimestamps,
  getLoansRemainingThisHour,
  getTimeUntilNextLoan,
  canTakeLoan,
} from './loans';

describe('loans rule: max 4 loans per hour', () => {
  it('defines max loans per hour as 4 and window as 1 hour', () => {
    expect(MAX_LOANS_PER_HOUR).toBe(4);
    expect(LOAN_WINDOW_MS).toBe(60 * 60 * 1000);
  });

  describe('getRecentLoanTimestamps', () => {
    it('returns empty array when no timestamps provided', () => {
      expect(getRecentLoanTimestamps()).toEqual([]);
      expect(getRecentLoanTimestamps([])).toEqual([]);
    });

    it('filters out timestamps older than 1 hour', () => {
      const now = 10_000_000;
      const recent1 = now - 10 * 60 * 1000; // 10 mins ago
      const recent2 = now - 59 * 60 * 1000; // 59 mins ago
      const old1 = now - 61 * 60 * 1000;    // 61 mins ago
      const old2 = now - 2 * 60 * 60 * 1000; // 2 hrs ago

      const result = getRecentLoanTimestamps([recent1, old1, recent2, old2], now);
      expect(result).toEqual([recent1, recent2]);
    });

    it('ignores timestamps in the future or non-numbers', () => {
      const now = 10_000_000;
      const future = now + 1000;
      const valid = now - 1000;
      const result = getRecentLoanTimestamps([valid, future, null as any, undefined as any], now);
      expect(result).toEqual([valid]);
    });
  });

  describe('getLoansRemainingThisHour', () => {
    it('returns 4 when no loans have been taken', () => {
      expect(getLoansRemainingThisHour([])).toBe(4);
    });

    it('decrements correctly as loans are taken within the hour', () => {
      const now = 10_000_000;
      expect(getLoansRemainingThisHour([now - 1000], now)).toBe(3);
      expect(getLoansRemainingThisHour([now - 1000, now - 2000], now)).toBe(2);
      expect(getLoansRemainingThisHour([now - 1000, now - 2000, now - 3000], now)).toBe(1);
      expect(getLoansRemainingThisHour([now - 1000, now - 2000, now - 3000, now - 4000], now)).toBe(0);
    });

    it('clamps at 0 and does not go negative if more than 4 recorded', () => {
      const now = 10_000_000;
      const fiveLoans = [now - 100, now - 200, now - 300, now - 400, now - 500];
      expect(getLoansRemainingThisHour(fiveLoans, now)).toBe(0);
    });
  });

  describe('getTimeUntilNextLoan', () => {
    it('returns 0 when fewer than 4 loans taken this hour', () => {
      const now = 10_000_000;
      expect(getTimeUntilNextLoan([], now)).toBe(0);
      expect(getTimeUntilNextLoan([now - 1000, now - 2000, now - 3000], now)).toBe(0);
    });

    it('calculates time until the oldest loan in the 4-loan window expires', () => {
      const now = 10_000_000;
      const t1 = now - 45 * 60 * 1000; // oldest: taken 45 mins ago -> expires in 15 mins
      const t2 = now - 30 * 60 * 1000;
      const t3 = now - 20 * 60 * 1000;
      const t4 = now - 5 * 60 * 1000;

      const remainingMs = getTimeUntilNextLoan([t4, t2, t1, t3], now); // order should not matter
      expect(remainingMs).toBe(15 * 60 * 1000);
    });
  });

  describe('canTakeLoan', () => {
    const now = 10_000_000;

    it('allows taking a loan when active < 4 and recent < 4', () => {
      expect(canTakeLoan(0, [], now)).toBe(true);
      expect(canTakeLoan(3, [now - 1000, now - 2000, now - 3000], now)).toBe(true);
    });

    it('blocks when active loans count reaches 4 (even with 0 recent loans)', () => {
      expect(canTakeLoan(4, [], now)).toBe(false);
      expect(canTakeLoan(5, [], now)).toBe(false);
    });

    it('blocks when 4 loans have been taken in the past hour even if all repaid (active == 0)', () => {
      const recent4 = [now - 1000, now - 2000, now - 3000, now - 4000];
      expect(canTakeLoan(0, recent4, now)).toBe(false);
    });

    it('unblocks when oldest loan falls outside the 1-hour window', () => {
      const oldLoan = now - (LOAN_WINDOW_MS + 1000); // expired
      const recent3 = [now - 1000, now - 2000, now - 3000];
      expect(canTakeLoan(0, [oldLoan, ...recent3], now)).toBe(true);
    });
  });
});

import {
  LOAN_TIERS as TIERS, LOAN_TERM_MS, LOAN_LATE_FEE, LOAN_GARNISH_RATE,
  loanPrincipal, loanTotalDue, loanDueAt, outstandingDebt, canTakeTier, settleDueLoans, collectOverdue,
  type ActiveLoan,
} from './loans';

describe('loans are priced on income and collected when due', () => {
  const loan = (over: Partial<ActiveLoan> = {}): ActiveLoan =>
    ({ id: 'q', tierId: 'quick', principal: 1000, totalDue: 1100, takenAt: 0, dueAt: LOAN_TERM_MS, ...over });

  it('principal is hours of income, never net worth, and zero with no income', () => {
    for (const t of TIERS) expect(loanPrincipal(t, 100)).toBe(Math.floor(100 * 3600 * t.incomeHours));
    expect(loanPrincipal(TIERS[0], 0)).toBe(0);
    expect(loanPrincipal(TIERS[0], NaN)).toBe(0);
    expect(loanTotalDue(TIERS[2], 1000)).toBe(1200);
  });

  it('one loan of each kind at a time caps what can be owed', () => {
    expect(canTakeTier([loan()], 'quick')).toBe(false);
    expect(canTakeTier([loan()], 'standard')).toBe(true);
    const maxHours = TIERS.reduce((h, t) => h + t.incomeHours, 0);
    expect(maxHours).toBeLessThanOrEqual(10);
  });

  it('an old save without dueAt is due one term after it was taken', () => {
    expect(loanDueAt({ takenAt: 5, dueAt: undefined })).toBe(5 + LOAN_TERM_MS);
  });

  it('nothing happens before the due date', () => {
    const out = settleDueLoans([loan()], 1e9, LOAN_TERM_MS - 1);
    expect(out.paid).toBe(0);
    expect(out.loans).toHaveLength(1);
  });

  it('cash pays a due loan in full', () => {
    const out = settleDueLoans([loan()], 5000, LOAN_TERM_MS);
    expect(out.paid).toBe(1100);
    expect(out.loans).toHaveLength(0);
    expect(out.cleared).toHaveLength(1);
  });

  it('a shortfall takes the cash, adds ONE late fee and turns overdue', () => {
    const out = settleDueLoans([loan()], 100, LOAN_TERM_MS);
    expect(out.paid).toBe(100);
    expect(out.loans[0].overdue).toBe(true);
    expect(out.loans[0].totalDue).toBe(Math.ceil(1000 * (1 + LOAN_LATE_FEE)));
    // Already overdue: never charged again.
    const again = settleDueLoans(out.loans, 0, LOAN_TERM_MS * 5);
    expect(again.loans[0].totalDue).toBe(out.loans[0].totalDue);
  });

  it('a loan already doubled by the old penalty gets no second fee', () => {
    const out = settleDueLoans([loan({ totalDue: 2000, dueAt: undefined })], 0, LOAN_TERM_MS);
    expect(out.loans[0].totalDue).toBe(2000);
  });

  it('overdue loans take a capped share of income, oldest first, and clear', () => {
    const a = loan({ id: 'a', takenAt: 1, totalDue: 50, overdue: true });
    const b = loan({ id: 'b', takenAt: 2, totalDue: 1000, overdue: true });
    const out = collectOverdue([b, a], 1000);
    expect(out.withheld).toBe(1000 * LOAN_GARNISH_RATE);
    expect(out.cleared.map(l => l.id)).toEqual(['a']);
    expect(out.loans).toEqual([{ ...b, totalDue: 1000 - (300 - 50) }]);
    expect(collectOverdue([loan()], 1000).withheld).toBe(0); // not overdue
    expect(outstandingDebt(out.loans)).toBe(750);
  });
});
