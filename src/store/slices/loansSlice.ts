import type { StateCreator } from 'zustand';
import { LOAN_TIERS, type ActiveLoan } from '../../data/loans';
import type { GameState } from '../types';

export interface LoansSlice {
  loans: ActiveLoan[];
  takeLoan: (tierId: string) => boolean;
  repayLoan: (loanId: string) => boolean;
}

export const createLoansSlice: StateCreator<GameState, [], [], LoansSlice> = (set, get) => ({
  loans: [],

  takeLoan: (tierId) => {
    const state = get();
    const tier = LOAN_TIERS.find(t => t.id === tierId);
    if (!tier) return false;
    if (state.loans.length >= 5) return false; // max 5 active loans
    const nw = state.netWorth();
    if (nw <= 0) return false;
    const principal = Math.floor(nw * tier.netWorthRatio);
    if (principal <= 0) return false;
    const loan: ActiveLoan = {
      id: `${tierId}_${Date.now()}`,
      tierId,
      principal,
      totalDue: Math.floor(principal * (1 + tier.interestRate)),
      takenAt: Date.now(),
    };
    set(s => ({ money: s.money.add(principal), loans: [...s.loans, loan] }));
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
