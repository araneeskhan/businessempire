import type { StateCreator } from 'zustand';
import { STOCK_CATALOG, nextStockPrice } from '../../data/stocks';
import { ADVISOR_CATALOG } from '../../data/advisors';
import { RESEARCH_CATALOG } from '../../data/research';
import type { GameState } from '../types';

/** CDO's stockReturnBoost (permanent, additive) and market_algorithms/dark_pool
 * research's stockMult (multiplicative, gated on activeBoosts like every other
 * research effect) — both were declared on their catalogs and described in the
 * UI but never read anywhere. Only applied to GAINS (positive profit / all
 * dividends), never to cushion losses — a "returns boost" shouldn't reduce risk. */
function stockReturnMult(state: GameState): number {
  const advisorMult = state.hiredAdvisors.reduce((acc, id) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return acc * (1 + (a?.stockReturnBoost ?? 0));
  }, 1);
  const now = Date.now();
  const researchMult = state.completedResearch.reduce((acc, id) => {
    if ((state.activeBoosts[id] ?? 0) <= now) return acc;
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return acc * (r?.stockMult ?? 1);
  }, 1);
  return advisorMult * researchMult;
}

export interface StocksSlice {
  stockPrices: Record<string, { price: number; history: number[] }>;
  stockHoldings: Record<string, number>;
  stockAvgCost: Record<string, number>;   // average cost per share for each held stock
  totalStockProfit: number;
  lastStockTick: number;
  lastDividendTick: number;
  buyStock: (stockId: string, shares: number) => boolean;
  sellStock: (stockId: string, shares: number) => boolean;
  sellAllStocks: () => { revenue: number; profit: number };
  tickStocks: () => void;
  claimDividends: () => number;
}

export const createStocksSlice: StateCreator<GameState, [], [], StocksSlice> = (set, get) => ({
  stockPrices: Object.fromEntries(STOCK_CATALOG.map(s => [s.id, { price: s.basePrice, history: Array(20).fill(s.basePrice) }])),
  stockHoldings: {},
  stockAvgCost: {},
  totalStockProfit: 0,
  lastStockTick: Date.now(),
  lastDividendTick: Date.now(),

  buyStock: (stockId, shares) => {
    const state = get();
    const sp = state.stockPrices[stockId];
    if (!sp || shares <= 0) return false;
    const cost = sp.price * shares * 1.02; // 2% transaction fee
    if (state.money.lt(cost)) return false;

    // Update weighted average cost basis
    const prevHeld = state.stockHoldings[stockId] || 0;
    const prevAvg  = state.stockAvgCost[stockId]  || sp.price;
    const newHeld  = prevHeld + shares;
    const newAvg   = (prevAvg * prevHeld + sp.price * shares) / newHeld;

    const stockDef = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money: s.money.subtract(cost),
      stockHoldings: { ...s.stockHoldings, [stockId]: newHeld },
      stockAvgCost:  { ...s.stockAvgCost,  [stockId]: newAvg  },
    }));
    get()._logTx('stock_buy', `Bought ${shares}× ${stockDef?.name ?? stockId}`, -cost);
    return true;
  },

  sellStock: (stockId, shares) => {
    const state = get();
    const sp   = state.stockPrices[stockId];
    const held = state.stockHoldings[stockId] || 0;
    if (!sp || shares <= 0 || held < shares) return false;

    const revenue   = sp.price * shares * 0.98;                       // 2% fee
    const avgCost   = state.stockAvgCost[stockId] ?? sp.price;        // actual purchase price/share
    const costBasis = avgCost * shares;
    const rawProfit = revenue - costBasis;
    const mult      = stockReturnMult(state);
    const bonus     = rawProfit > 0 ? rawProfit * (mult - 1) : 0;     // boost only applies to gains
    const profit    = rawProfit + bonus;
    const totalRevenue = revenue + bonus;

    const newHeld    = held - shares;
    const newHoldings = { ...state.stockHoldings };
    const newAvgCost  = { ...state.stockAvgCost };
    if (newHeld <= 0) {
      delete newHoldings[stockId];
      delete newAvgCost[stockId];
    } else {
      newHoldings[stockId] = newHeld;
      // avg cost per share doesn't change on a partial sell
    }

    const stockDef2 = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money:            s.money.add(totalRevenue),
      totalEarned:      s.totalEarned.add(Math.max(0, profit)),
      totalStockProfit: s.totalStockProfit + profit,
      stockHoldings:    newHoldings,
      stockAvgCost:     newAvgCost,
    }));
    get()._logTx('stock_sell', `Sold ${shares}× ${stockDef2?.name ?? stockId}`, totalRevenue);
    return true;
  },

  sellAllStocks: () => {
    const state = get();
    const mult = stockReturnMult(state);
    let revenue = 0;
    let profit  = 0;
    for (const [id, shares] of Object.entries(state.stockHoldings) as [string, number][]) {
      const sp = state.stockPrices[id];
      if (!sp || shares <= 0) continue;
      const saleRevenue = sp.price * shares * 0.98; // 2% fee, same as sellStock
      const avgCost     = state.stockAvgCost[id] ?? sp.price;
      const rawProfit   = saleRevenue - avgCost * shares;
      const bonus       = rawProfit > 0 ? rawProfit * (mult - 1) : 0; // boost only applies to gains
      revenue += saleRevenue + bonus;
      profit  += rawProfit + bonus;
    }
    if (revenue <= 0) return { revenue: 0, profit: 0 };

    set((s: GameState) => ({
      money:            s.money.add(revenue),
      totalEarned:      s.totalEarned.add(Math.max(0, profit)),
      totalStockProfit: s.totalStockProfit + profit,
      stockHoldings:    {},
      stockAvgCost:     {},
    }));
    get()._logTx('stock_sell', 'Liquidated entire portfolio', revenue);
    return { revenue, profit };
  },

  tickStocks: () => {
    const now = Date.now();
    const state = get();
    if (now - state.lastStockTick < 30 * 60 * 1000) return; // every 30 min
    const newPrices: typeof state.stockPrices = {};
    for (const stock of STOCK_CATALOG) {
      const cur = state.stockPrices[stock.id] || { price: stock.basePrice, history: Array(20).fill(stock.basePrice) };
      const newPrice = nextStockPrice(cur.price, stock.basePrice, stock.volatility);
      const newHistory = [...cur.history.slice(1), newPrice];
      newPrices[stock.id] = { price: newPrice, history: newHistory };
    }
    set({ stockPrices: newPrices, lastStockTick: now });
  },

  claimDividends: () => {
    const state = get();
    const now = Date.now();
    if (now - state.lastDividendTick < 30 * 60 * 1000) return 0; // every 30 min
    const mult = stockReturnMult(state);
    let total = 0;
    for (const [id, shares] of Object.entries(state.stockHoldings)) {
      const def = STOCK_CATALOG.find(s => s.id === id);
      const sp = state.stockPrices[id];
      if (!def || !sp) continue;
      total += sp.price * shares * def.dividendPct * mult;
    }
    if (total <= 0) return 0;
    set(s => ({
      money: s.money.add(total),
      totalEarned: s.totalEarned.add(total),
      totalStockProfit: s.totalStockProfit + total,
      lastDividendTick: now,
    }));
    return total;
  },
});
