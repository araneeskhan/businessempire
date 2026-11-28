/**
 * Loans — borrow against your INCOME, repay on a deadline, or be collected.
 *
 * ⚠️ The old desk lent a share of NET WORTH, while net worth counted the
 * borrowed cash and never subtracted the debt, and nothing ever collected it.
 * Each loan made the next one bigger (about 5x net worth after four), the debt
 * could be ignored forever, and HQ net-worth requirements could be bought with
 * it. Three rules close that, each asserted in loans.test.ts:
 *  1. Principal is hours of CURRENT INCOME (`loanPrincipal`), never net worth,
 *     so borrowing cannot feed on itself.
 *  2. Net worth subtracts outstanding debt (`derived.ts` → `debt` bucket).
 *  3. At `dueAt` the loan is collected from cash automatically; what cash
 *     cannot cover gets ONE late fee (never compounding) and is then withheld
 *     from income at `LOAN_GARNISH_RATE` until paid — a capped share, never all
 *     of it, the same shape the tax garnish uses, so a debt can never stall a run.
 */
export interface LoanTierDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  incomeHours: number;     // principal = this many hours of current income
  interestRate: number;    // e.g. 0.20 = 20% interest, fixed at borrow time
  color: string;
}

export interface ActiveLoan {
  id: string;
  tierId: string;
  principal: number;
  totalDue: number;        // principal * (1 + interestRate); later the unpaid balance
  takenAt: number;
  /** When collection starts. Missing on pre-2026-11 saves: `loanDueAt` derives it. */
  dueAt?: number;
  /** Past due and not covered by cash: withheld from income until paid. */
  overdue?: boolean;
}

export const LOAN_TERM_MS = 4 * 60 * 60 * 1000;
export const LOAN_LATE_FEE = 0.20;
export const LOAN_GARNISH_RATE = 0.30;

export const LOAN_TIERS: LoanTierDef[] = [
  {
    id: 'quick',
    name: 'Quick Cash',
    description: 'One hour of income, lowest rate',
    emoji: '💸',
    incomeHours: 1,
    interestRate: 0.10,
    color: '#4CAF50',
  },
  {
    id: 'standard',
    name: 'Business Loan',
    description: 'Three hours of income',
    emoji: '💼',
    incomeHours: 3,
    interestRate: 0.15,
    color: '#2196F3',
  },
  {
    id: 'premium',
    name: 'Investment Capital',
    description: 'Six hours of income, highest rate',
    emoji: '🏢',
    incomeHours: 6,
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

/** Hours of current income, floored. No income, no loan. */
export function loanPrincipal(tier: Pick<LoanTierDef, 'incomeHours'>, incomePerSec: number): number {
  if (!Number.isFinite(incomePerSec) || incomePerSec <= 0) return 0;
  return Math.floor(incomePerSec * 3600 * tier.incomeHours);
}

export function loanTotalDue(tier: Pick<LoanTierDef, 'interestRate'>, principal: number): number {
  return Math.floor(principal * (1 + tier.interestRate));
}

export function loanDueAt(loan: Pick<ActiveLoan, 'takenAt' | 'dueAt'>): number {
  return typeof loan.dueAt === 'number' && Number.isFinite(loan.dueAt) ? loan.dueAt : loan.takenAt + LOAN_TERM_MS;
}

export function outstandingDebt(loans: readonly ActiveLoan[] | undefined): number {
  return (loans ?? []).reduce((sum, l) => sum + (Number.isFinite(l?.totalDue) && l.totalDue > 0 ? l.totalDue : 0), 0);
}

export function overdueBalance(loans: readonly ActiveLoan[] | undefined): number {
  return outstandingDebt((loans ?? []).filter(l => l.overdue));
}

/** One loan of each kind at a time — at most 1 + 3 + 6 = 10 hours of income owed. */
export function canTakeTier(loans: readonly ActiveLoan[] | undefined, tierId: string): boolean {
  return !(loans ?? []).some(l => l.tierId === tierId);
}

/**
 * Collect every loan whose deadline has passed and is not yet overdue.
 * Cash pays first; any remainder gets one late fee and turns overdue.
 * A pre-2026-11 loan whose balance already doubled under the old penalty is
 * marked overdue without a second fee.
 */
export function settleDueLoans(loans: readonly ActiveLoan[], cash: number, now: number) {
  let available = Number.isFinite(cash) && cash > 0 ? cash : 0;
  let paid = 0;
  const cleared: ActiveLoan[] = [], defaulted: ActiveLoan[] = [];
  const next: ActiveLoan[] = [];
  for (const loan of loans) {
    if (loan.overdue || now < loanDueAt(loan)) { next.push(loan); continue; }
    const pay = Math.min(available, loan.totalDue);
    available -= pay; paid += pay;
    const remainder = loan.totalDue - pay;
    if (remainder <= 0) { cleared.push(loan); continue; }
    const alreadyPenalised = loan.totalDue >= loan.principal * 2;
    const balance = alreadyPenalised ? remainder : Math.ceil(remainder * (1 + LOAN_LATE_FEE));
    const overdue = { ...loan, totalDue: balance, overdue: true };
    defaulted.push(overdue); next.push(overdue);
  }
  return { loans: next, paid, cleared, defaulted };
}

/**
 * Withhold up to `LOAN_GARNISH_RATE` of income just earned for overdue loans,
 * oldest first. Never more than the share, never more than what is owed.
 */
export function collectOverdue(loans: readonly ActiveLoan[], earned: number) {
  let pool = Number.isFinite(earned) && earned > 0 ? earned * LOAN_GARNISH_RATE : 0;
  let withheld = 0;
  const next: ActiveLoan[] = [];
  const ordered = [...loans].sort((a, b) => a.takenAt - b.takenAt);
  const cleared: ActiveLoan[] = [];
  for (const loan of ordered) {
    if (!loan.overdue || pool <= 0) { next.push(loan); continue; }
    const take = Math.min(pool, loan.totalDue);
    pool -= take; withheld += take;
    if (loan.totalDue - take <= 0) cleared.push(loan);
    else next.push({ ...loan, totalDue: loan.totalDue - take });
  }
  const order = new Map(loans.map((l, i) => [l.id, i]));
  next.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { loans: next, withheld, cleared };
}
