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
