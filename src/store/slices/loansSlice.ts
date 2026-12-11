import type { StateCreator } from 'zustand';
import {
  LOAN_TIERS,
  MAX_LOANS_PER_HOUR,
  LOAN_WINDOW_MS,
  getRecentLoanTimestamps,
  canTakeLoan,
  canTakeTier,
  loanPrincipal,
  loanTotalDue,
  LOAN_TERM_MS,
  type ActiveLoan,
} from '../../data/loans';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';

export interface LoansSlice {
  loans: ActiveLoan[];
  recentLoanTimestamps: number[];
  takeLoan: (tierId: string) => boolean;
  repayLoan: (loanId: string) => boolean;
}

export const createLoansSlice: StateCreator<GameState, [], [], LoansSlice> = (set, get) => ({
  loans: [],
  recentLoanTimestamps: [],

  takeLoan: (tierId) => {
    const state = get();
    const tier = LOAN_TIERS.find(t => t.id === tierId);
    if (!tier) return false;

    const now = Date.now();
    const activeCount = state.loans.length;
    const recent = getRecentLoanTimestamps(state.recentLoanTimestamps ?? [], now);

    // Rule: You cannot take more than 4 loans in 1 hour, and maximum 4 active loans
    if (!canTakeLoan(activeCount, recent, now)) return false;

    if (!canTakeTier(state.loans, tierId)) return false;

    // Priced on INCOME, never net worth: borrowed cash raises net worth, so a
    // net-worth loan fed the next loan (see data/loans.ts).
    const principal = loanPrincipal(tier, toNumberSafe(state.incomePerSecond()));
    if (principal <= 0) return false;

    const loan: ActiveLoan = {
      id: `${tierId}_${now}`,
      tierId,
      principal,
      totalDue: loanTotalDue(tier, principal),
      takenAt: now,
      dueAt: now + LOAN_TERM_MS,
    };

    set(s => ({
      money: s.money.add(principal),
      loans: [...s.loans, loan],
      recentLoanTimestamps: [...recent, now],
    }));
    return true;
  },

  repayLoan: (loanId) => {
    const state = get();
    const loan = state.loans.find(l => l.id === loanId);
    if (!loan || state.money.lt(loan.totalDue)) return false;
    set(s => ({
      money: s.money.subtract(loan.totalDue),
      loans: s.loans.filter(l => l.id !== loanId),
    }));
    return true;
  },
});
