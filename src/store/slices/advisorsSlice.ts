import type { StateCreator } from 'zustand';
import { Decimal, D } from '../../lib/num';
import { ADVISOR_CATALOG } from '../../data/advisors';
import type { GameState } from '../types';

export interface AdvisorsSlice {
  hiredAdvisors: string[];
  lastSalaryTick: number;
  hireAdvisor: (advisorId: string) => boolean;
  paySalaries: () => void;
}

export const createAdvisorsSlice: StateCreator<GameState, [], [], AdvisorsSlice> = (set, get) => ({
  hiredAdvisors: [],
  lastSalaryTick: Date.now(),

  hireAdvisor: (advisorId) => {
    const state = get();
    if (state.hiredAdvisors.includes(advisorId)) return false;
    const def = ADVISOR_CATALOG.find(a => a.id === advisorId);
    if (!def || state.money.lt(def.cost)) return false;
    set(s => ({
      money: s.money.subtract(def.cost),
      hiredAdvisors: [...s.hiredAdvisors, advisorId],
    }));
    return true;
  },

  paySalaries: () => {
    const { hiredAdvisors, lastSalaryTick } = get();
    const now = Date.now();
    const ticksPassed = Math.floor((now - lastSalaryTick) / 60_000); // every 60s = "1 month"
    if (ticksPassed < 1) return;
    const totalSalary = hiredAdvisors.reduce((sum, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return sum + (a?.monthlySalary ?? 0) * ticksPassed;
    }, 0);
    set(s => ({
      money: Decimal.max(D(0), s.money.subtract(totalSalary)),
      lastSalaryTick: now,
    }));
  },
});
