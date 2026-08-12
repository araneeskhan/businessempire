import type { StateCreator } from 'zustand';
import { Decimal, D } from '../../lib/num';
import { REGION_CATALOG } from '../../data/regions';
import { OPERATION_CATALOG } from '../../data/operations';
import { PRESTIGE_UPGRADES } from '../../data/prestigeUpgrades';
import type { GameState } from '../types';

export interface RegionsOperationsSlice {
  unlockedRegions: string[];
  activeOperations: { id: string; completesAt: number; payout: number }[];
  unlockRegion: (id: string) => boolean;
  startOperation: (id: string) => boolean;
  checkOperations: () => void;
}

export const createRegionsOperationsSlice: StateCreator<GameState, [], [], RegionsOperationsSlice> = (set, get) => ({
  unlockedRegions: [],
  activeOperations: [],

  unlockRegion: (regionId) => {
    const state = get();
    if (state.unlockedRegions.includes(regionId)) return false;
    const def = REGION_CATALOG.find(r => r.id === regionId);
    if (!def) return false;

    // Apply prestige region discount
    const prestigeDiscount = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc + (u?.regionDiscount ?? 0);
    }, 0);
    const cost = Math.ceil(def.unlockCost * (1 - Math.min(prestigeDiscount, 0.60)));
    if (state.money.lt(cost)) return false;

    set(s => ({
      money: s.money.subtract(cost),
      unlockedRegions: [...s.unlockedRegions, regionId],
    }));
    return true;
  },

  startOperation: (opId) => {
    const state = get();
    const def = OPERATION_CATALOG.find(o => o.id === opId);
    if (!def) return false;
    if (state.money.lt(def.cost)) return false;
    // Only 3 concurrent ops
    if (state.activeOperations.length >= 3) return false;
    if (state.activeOperations.some(o => o.id === opId)) return false;

    const payout = Math.floor(def.cost * def.payoutMult);
    set(s => ({
      money: s.money.subtract(def.cost),
      activeOperations: [
        ...s.activeOperations,
        { id: opId, completesAt: Date.now() + def.durationSec * 1000, payout },
      ],
    }));
    return true;
  },

  checkOperations: () => {
    const state = get();
    const now = Date.now();
    const remaining: typeof state.activeOperations = [];
    let moneyDelta = 0;
    let totalEarnedDelta = 0;
    let repDelta = 0;

    for (const op of (state.activeOperations ?? [])) {
      if (now < op.completesAt) { remaining.push(op); continue; }
      const def = OPERATION_CATALOG.find(o => o.id === op.id)!;
      const busted = Math.random() < def.riskPct;
      if (busted) {
        const penalty = Math.floor(op.payout / def.payoutMult * def.bustPenaltyMult);
        moneyDelta -= penalty;
        repDelta -= def.bustRepHit;
      } else {
        moneyDelta += op.payout;
        totalEarnedDelta += op.payout;
        repDelta -= def.reputationHit;
      }
    }

    if (remaining.length !== state.activeOperations.length || moneyDelta !== 0 || repDelta !== 0) {
      set(s => ({
        activeOperations: remaining,
        money: Decimal.max(D(0), s.money.add(moneyDelta)),
        totalEarned: s.totalEarned.add(Math.max(0, totalEarnedDelta)),
        reputation: Math.max(0, Math.min(100, s.reputation + repDelta)),
      }));
    }
  },
});
