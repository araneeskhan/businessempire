import type { StateCreator } from 'zustand';
import { generateBlackMarketDeals, DEAL_REFRESH_SEC, type BlackMarketDeal } from '../../data/blackMarket';
import { RESEARCH_CATALOG } from '../../data/research';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';

export interface BlackMarketSlice {
  blackMarketDeals: BlackMarketDeal[];
  blackMarketRefreshAt: number;
  blackMarketSeed: number;
  bmRerollCount: number;   // paid re-rolls this cycle — cost doubles each time, resets on natural refresh
  propertyDiscountPct: number;
  propertyDiscountExpiry: number;
  // Income surges — stored as an array so multiple sources stack by taking the MAX active mult.
  activeSurges: { mult: number; expiresAt: number }[];
  // Legacy fields kept for backwards-compat with persisted saves; derived from activeSurges at runtime.
  incomeSurgeMult: number;
  incomeSurgeExpiry: number;

  // Income surge helper — always use this instead of writing incomeSurgeMult directly.
  // Shared by black market deals, power cards, CEO events, and auctions alike.
  addSurge: (mult: number, durationMs: number) => void;

  refreshBlackMarket: () => void;
  rerollBlackMarket: () => boolean;
  buyBlackMarketDeal: (dealId: string) => boolean;
  checkBlackMarketRefresh: () => void;
}

export const createBlackMarketSlice: StateCreator<GameState, [], [], BlackMarketSlice> = (set, get) => ({
  blackMarketDeals: [],
  blackMarketRefreshAt: 0,
  blackMarketSeed: Math.floor(Math.random() * 100_000),
  bmRerollCount: 0,
  propertyDiscountPct: 0,
  propertyDiscountExpiry: 0,
  activeSurges: [],
  incomeSurgeMult: 1,   // legacy — kept for old save compat
  incomeSurgeExpiry: 0, // legacy

  addSurge: (mult, durationMs) => {
    const expiresAt = Date.now() + durationMs;
    set(s => ({
      // Prune expired surges and append the new one
      activeSurges: [
        ...s.activeSurges.filter(surge => surge.expiresAt > Date.now()),
        { mult, expiresAt },
      ],
    }));
  },

  refreshBlackMarket: () => {
    const state = get();
    const seed = Math.floor(Math.random() * 100_000);
    // Running hot earns underworld trust: a 4th deal slot at heat >= 60
    const dealCount = (state.heat ?? 0) >= 60 ? 4 : 3;
    const deals = generateBlackMarketDeals(
      toNumberSafe(state.incomePerSecond()),
      toNumberSafe(state.money),
      state.stockPrices,
      seed,
      dealCount,
    );
    set({
      blackMarketDeals: deals,
      blackMarketRefreshAt: Date.now() + DEAL_REFRESH_SEC * 1000,
      blackMarketSeed: seed,
      bmRerollCount: 0,
    });
  },

  rerollBlackMarket: () => {
    const state = get();
    // Pay the fixer for a fresh slate — cost doubles per re-roll this cycle
    const cost = Math.max(5_000, toNumberSafe(state.incomePerSecond()) * 60) * Math.pow(2, state.bmRerollCount ?? 0);
    if (state.money.lt(cost)) return false;

    const seed = Math.floor(Math.random() * 100_000);
    const dealCount = (state.heat ?? 0) >= 60 ? 4 : 3;
    const deals = generateBlackMarketDeals(
      toNumberSafe(state.incomePerSecond()),
      toNumberSafe(state.money),
      state.stockPrices,
      seed,
      dealCount,
    );
    set((s: GameState) => ({
      money: s.money.subtract(cost),
      blackMarketDeals: deals,
      blackMarketSeed: seed,
      bmRerollCount: (s.bmRerollCount ?? 0) + 1,
      // Natural refresh timer keeps running — re-rolls don't extend it
    }));
    get()._logTx('blackmarket', 'Paid off the fixer for new deals', -cost);
    return true;
  },

  checkBlackMarketRefresh: () => {
    const state = get();
    if (Date.now() >= state.blackMarketRefreshAt) {
      get().refreshBlackMarket();
    }
  },

  // Deliberately reaches across systems (reputation, stocks, research, property
  // discounts) — a black market deal is meant to be able to award almost
  // anything, by design. Not a candidate for narrowing to one domain.
  buyBlackMarketDeal: (dealId) => {
    const state = get();
    const deal = state.blackMarketDeals.find(d => d.id === dealId);
    if (!deal) return false;
    if (state.money.lt(deal.cost)) return false;

    let extra: Partial<GameState> = {};

    switch (deal.type) {
      case 'cash_drop': {
        extra = {
          money: state.money.subtract(deal.cost).add(deal.payload),
          totalEarned: state.totalEarned.add(deal.payload),
        };
        break;
      }
      case 'stock_dump': {
        if (!deal.stockId) return false;
        const sp = state.stockPrices[deal.stockId];
        if (!sp) return false;
        const shares = deal.payload;
        const prevHeld = state.stockHoldings[deal.stockId] || 0;
        const prevAvg  = state.stockAvgCost[deal.stockId] || 0;
        const paidPerShare = deal.cost / shares;
        const newAvg = prevHeld > 0
          ? (prevAvg * prevHeld + paidPerShare * shares) / (prevHeld + shares)
          : paidPerShare;
        extra = {
          money: state.money.subtract(deal.cost),
          stockHoldings: { ...state.stockHoldings, [deal.stockId]: prevHeld + shares },
          stockAvgCost:  { ...state.stockAvgCost,  [deal.stockId]: newAvg },
        };
        break;
      }
      case 'rep_boost': {
        extra = {
          money: state.money.subtract(deal.cost),
          reputation: Math.min(100, state.reputation + deal.payload),
        };
        break;
      }
      case 'research_skip': {
        if (!state.activeResearch) return false;
        const _skipDef1 = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
        const _skipMs1: Record<number, number> = { 1: 2*3_600_000, 2: 4*3_600_000, 3: 8*3_600_000 };
        extra = {
          money: state.money.subtract(deal.cost),
          activeResearch: null,
          completedResearch: state.completedResearch.includes(state.activeResearch.id) ? state.completedResearch : [...state.completedResearch, state.activeResearch.id],
          activeBoosts: { ...state.activeBoosts, [state.activeResearch.id]: Date.now() + (_skipMs1[_skipDef1?.tier ?? 1] ?? 2*3_600_000) },
        };
        break;
      }
      case 'property_discount': {
        extra = {
          money: state.money.subtract(deal.cost),
          propertyDiscountPct: deal.payload,
          propertyDiscountExpiry: Date.now() + 120_000, // 2 min to use it
        };
        break;
      }
      case 'income_surge': {
        const mult    = deal.payload >> 16;
        const minutes = deal.payload & 0xFFFF;
        extra = { money: state.money.subtract(deal.cost) };
        // Apply surge after set() via addSurge
        setTimeout(() => get().addSurge(mult, minutes * 60_000), 0);
        break;
      }
      default: return false;
    }

    // Remove purchased deal, apply rep cost
    const repCost = deal.repCost ?? 0;
    set(s => ({
      ...extra,
      reputation: Math.max(0, (extra.reputation !== undefined ? extra.reputation as number : s.reputation) - repCost),
      blackMarketDeals: s.blackMarketDeals.filter(d => d.id !== dealId),
    }));
    return true;
  },
});
