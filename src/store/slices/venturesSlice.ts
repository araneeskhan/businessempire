import type { StateCreator } from 'zustand';
import { VENTURE_CATALOG, type ActiveVenture } from '../../data/ventures';
import type { GameState } from '../types';

export interface VenturesSlice {
  activeVentures: ActiveVenture[];
  totalVentureProfit: number;
  completedVentureCount: number;
  investInVenture: (ventureId: string, amount: number) => boolean;
  rushVenture: (instanceId: string) => boolean;
  checkVentures: () => void;
}

export const createVenturesSlice: StateCreator<GameState, [], [], VenturesSlice> = (set, get) => ({
  activeVentures: [],
  totalVentureProfit: 0,
  completedVentureCount: 0,

  investInVenture: (ventureId, amount) => {
    const state = get();
    const def = VENTURE_CATALOG.find(v => v.id === ventureId);
    if (!def) return false;
    if (amount < def.minInvest || amount > def.maxInvest) return false;
    if (state.money.lt(amount)) return false;
    if (state.activeVentures.length >= 3) return false;
    if (state.activeVentures.some(v => v.ventureId === ventureId)) return false;

    const instance: ActiveVenture = {
      instanceId: `${ventureId}_${Date.now()}`,
      ventureId,
      investedAt: Date.now(),
      amount,
    };
    set(s => ({
      money: s.money.subtract(amount),
      activeVentures: [...s.activeVentures, instance],
    }));
    return true;
  },

  rushVenture: (instanceId) => {
    const state = get();
    const av = state.activeVentures.find(v => v.instanceId === instanceId);
    if (!av) return false;

    const def = VENTURE_CATALOG.find(v => v.id === av.ventureId);
    if (!def) return false;

    // Cost to rush is 300% of the invested amount
    const rushCost = av.amount * 3;
    if (state.money.lt(rushCost)) return false;

    const now = Date.now();
    const durationMs = def.durationHours * 3_600_000;
    const doneAt = av.investedAt + durationMs;
    const remaining = doneAt - now;
    if (remaining <= 0) return false;

    const newDoneAt = now + remaining / 2;
    const newInvestedAt = newDoneAt - durationMs;

    set(s => ({
      money: s.money.subtract(rushCost),
      activeVentures: s.activeVentures.map(v => 
        v.instanceId === instanceId ? { ...v, investedAt: newInvestedAt } : v
      ),
    }));
    return true;
  },

  checkVentures: () => {
    const state = get();
    const now = Date.now();
    const remaining: ActiveVenture[] = [];
    let moneyDelta = 0;
    let totalEarnedDelta = 0;
    let profitDelta = 0;
    let resolved = 0;

    for (const av of (state.activeVentures ?? [])) {
      const def = VENTURE_CATALOG.find(v => v.id === av.ventureId);
      if (!def) continue;
      const doneAt = av.investedAt + def.durationHours * 3_600_000;
      if (now < doneAt) { remaining.push(av); continue; }

      resolved++;
      const success = Math.random() < def.successPct;
      if (success) {
        const returnMult = def.minReturn + Math.random() * (def.maxReturn - def.minReturn);
        const payout = Math.floor(av.amount * returnMult);
        const profit = payout - av.amount;
        moneyDelta += payout;
        totalEarnedDelta += profit;
        profitDelta += profit;
      }
      // On failure: money was already deducted, nothing added
    }

    if (resolved > 0) {
      set(s => ({
        activeVentures: remaining,
        money: s.money.add(moneyDelta),
        totalEarned: s.totalEarned.add(Math.max(0, totalEarnedDelta)),
        totalVentureProfit: s.totalVentureProfit + profitDelta,
        completedVentureCount: s.completedVentureCount + resolved,
      }));
    }
  },
});
