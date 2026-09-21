export interface LoanTierDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  netWorthRatio: number;   // fraction of net worth you can borrow
  interestRate: number;    // e.g. 0.25 = 25% interest
  color: string;
}

export interface ActiveLoan {
  id: string;
  tierId: string;
  principal: number;
  totalDue: number;        // principal * (1 + interestRate) — fixed at borrow time
  takenAt: number;
}

export const LOAN_TIERS: LoanTierDef[] = [
  {
    id: 'quick',
    name: 'Quick Cash',
    description: 'Fast injection, high interest',
    emoji: '💸',
    netWorthRatio: 0.10,
    interestRate: 0.20,
    color: '#4CAF50',
  },
  {
    id: 'standard',
    name: 'Business Loan',
    description: 'Balanced terms for growth',
    emoji: '💼',
    netWorthRatio: 0.25,
    interestRate: 0.20,
    color: '#2196F3',
  },
  {
    id: 'premium',
    name: 'Investment Capital',
    description: 'Maximum funds, best rate',
    emoji: '🏢',
    netWorthRatio: 0.50,
    interestRate: 0.20,
    color: '#9C27B0',
  },
];

export const MAX_LOANS_PER_HOUR = 4;
export const LOAN_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export function getRecentLoanTimestamps(timestamps: number[] = [], now = Date.now()): number[] {
  return timestamps.filter(t => typeof t === 'number' && now - t >= 0 && now - t < LOAN_WINDOW_MS);
}

export function getLoansRemainingThisHour(timestamps: number[] = [], now = Date.now()): number {
  return Math.max(0, MAX_LOANS_PER_HOUR - getRecentLoanTimestamps(timestamps, now).length);
}

export function getTimeUntilNextLoan(timestamps: number[] = [], now = Date.now()): number {
  const recent = getRecentLoanTimestamps(timestamps, now).sort((a, b) => a - b);
  if (recent.length < MAX_LOANS_PER_HOUR) return 0;
  // The oldest loan in the active 4-loan window determines when the next slot frees up
  const oldest = recent[0];
  return Math.max(0, (oldest + LOAN_WINDOW_MS) - now);
}

export function canTakeLoan(
  activeLoansCount: number,
  recentTimestamps: number[] = [],
  now = Date.now(),
): boolean {
  if (activeLoansCount >= MAX_LOANS_PER_HOUR) return false;
  if (getRecentLoanTimestamps(recentTimestamps, now).length >= MAX_LOANS_PER_HOUR) return false;
  return true;
}
