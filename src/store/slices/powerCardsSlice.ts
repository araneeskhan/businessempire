import type { StateCreator } from 'zustand';
import { drawRandomCard, CARD_DRAW_INTERVAL_SEC, type PowerCardDef } from '../../data/powerCards';
import { RESEARCH_CATALOG } from '../../data/research';
import { VENTURE_CATALOG } from '../../data/ventures';
import { STOCK_CATALOG } from '../../data/stocks';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';

export interface PowerCardsSlice {
  lastPowerCardTime: number;
  powerCardActiveSec: number; // active-play seconds accumulated toward next card
  drawnCard: PowerCardDef | null;
  checkPowerCardReady: () => void;
  claimPowerCard: () => void;
  dismissPowerCard: () => void;
}

export const createPowerCardsSlice: StateCreator<GameState, [], [], PowerCardsSlice> = (set, get) => ({
  lastPowerCardTime: 0,
  powerCardActiveSec: 0,
  drawnCard: null,

  checkPowerCardReady: () => {
    // No-op — readiness is purely derived from powerCardActiveSec >= CARD_DRAW_INTERVAL_SEC.
    // The tick() function accumulates active seconds; this check is a no-op kept for the
    // game-loop call site.
  },

  // Deliberately reaches across systems (stocks, research, ventures, loans,
  // reputation, prestige) — a power card is meant to be able to award almost
  // anything, by design.
  claimPowerCard: () => {
    const state = get();
    if (state.powerCardActiveSec < CARD_DRAW_INTERVAL_SEC) return;

    const card = drawRandomCard();
    const now  = Date.now();
    const ips  = toNumberSafe(state.incomePerSecond());

    // Apply effect immediately; reset the active-seconds counter for the next card
    let updates: Partial<GameState> = { drawnCard: card, lastPowerCardTime: now, powerCardActiveSec: 0 };

    const ef = card.effect;
    switch (ef.type) {
      case 'income_boost':
        // Use addSurge so multiple boost sources stack correctly
        get().addSurge(ef.mult, ef.durationMin * 60_000);
        break;
      case 'cash_bonus': {
        const cash = ips * 60 * ef.ipsMinutes;
        updates.money       = state.money.add(cash);
        updates.totalEarned = state.totalEarned.add(cash);
        break;
      }
      case 'rep_boost':
        updates.reputation = Math.min(100, state.reputation + ef.amount);
        break;
      case 'stock_pump': {
        const newPrices = { ...state.stockPrices };
        for (const [id, sp] of Object.entries(newPrices)) {
          const newPrice = Math.round(sp.price * (1 + ef.pct) * 100) / 100;
          newPrices[id] = { ...sp, price: newPrice, history: [...sp.history, newPrice].slice(-20) };
        }
        updates.stockPrices = newPrices;
        break;
      }
      case 'prestige_token':
        updates.prestigeTokens = state.prestigeTokens + ef.count;
        break;
      case 'research_skip':
        if (state.activeResearch) {
          const _skipDef2 = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
          const _skipMs2: Record<number, number> = { 1: 2*3_600_000, 2: 4*3_600_000, 3: 8*3_600_000 };
          updates.activeResearch    = null;
          updates.completedResearch = state.completedResearch.includes(state.activeResearch.id) ? state.completedResearch : [...state.completedResearch, state.activeResearch.id];
          updates.activeBoosts      = { ...state.activeBoosts, [state.activeResearch.id]: Date.now() + (_skipMs2[_skipDef2?.tier ?? 1] ?? 2*3_600_000) };
        }
        break;
      case 'clear_debt':
        updates.loans = [];
        break;
      case 'venture_jackpot': {
        // Resolve all active ventures as max-return success
        let moneyDelta = 0;
        let earnedDelta = 0;
        let profitDelta = 0;
        for (const av of (state.activeVentures ?? [])) {
          const def = VENTURE_CATALOG.find(v => v.id === av.ventureId);
          if (!def) continue;
          const payout = Math.floor(av.amount * def.maxReturn);
          moneyDelta += payout;
          earnedDelta += payout - av.amount;
          profitDelta += payout - av.amount;
        }
        updates.activeVentures      = [];
        updates.money               = state.money.add(moneyDelta);
        updates.totalEarned         = state.totalEarned.add(Math.max(0, earnedDelta));
        updates.totalVentureProfit  = state.totalVentureProfit + profitDelta;
        updates.completedVentureCount = state.completedVentureCount + state.activeVentures.length;
        break;
      }
      case 'dividend_flood': {
        // Pay 10× the normal dividend payout
        let dividend = 0;
        for (const stock of STOCK_CATALOG) {
          const held  = state.stockHoldings[stock.id] || 0;
          const price = state.stockPrices[stock.id]?.price ?? stock.basePrice;
          dividend += held * price * stock.dividendPct * 10;
        }
        updates.money       = state.money.add(dividend);
        updates.totalEarned = state.totalEarned.add(dividend);
        break;
      }
      case 'xp_boost':
        updates.xp = state.xp + ef.amount;
        break;
    }

    set(updates as any);
  },

  dismissPowerCard: () => set({ drawnCard: null }),
});
