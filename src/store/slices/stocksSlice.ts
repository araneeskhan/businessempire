import type { StateCreator } from 'zustand';
import {
  STOCK_CATALOG, nextStockPrice, WHISPER_CATALOG,
  type StockShortPosition, type StockWhisper, type StockTradeWindow,
} from '../../data/stocks';
import { getPlayerLevel } from '../../data/properties';
import { ADVISOR_CATALOG } from '../../data/advisors';
import { RESEARCH_CATALOG, ECONOMIC_PHASES } from '../../data/research';
import { researchMultiplier } from '../../data/researchProgress';
import { track } from '../../lib/analytics';
import { BOARDROOM_CATALOG, boardroomMarketEffect } from '../../data/boardrooms';
import type { GameState } from '../types';
import { shortOpeningQuote, STOCK_DIVIDEND_INTERVAL_MS, STOCK_FEE, validStockPrice, validStockQuantity } from '../../data/stockTrading';

function boardroomsAfterSale(state: GameState, holdings: Record<string, number>): GameState['boardrooms'] {
  let next = state.boardrooms;
  for (const [id, boardroom] of Object.entries(state.boardrooms ?? {})) {
    const threshold = boardroom.controlShares ?? BOARDROOM_CATALOG[id]?.takeoverReqShares ?? Infinity;
    if (boardroom.takenOver && (holdings[id] ?? 0) < threshold) {
      next = { ...next, [id]: { ...boardroom, takenOver: false } };
    }
  }
  return next;
}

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
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return acc * researchMultiplier(r?.stockMult, state.activeBoosts[id], now);
  }, 1);
  return advisorMult * researchMult;
}

const INITIAL_WHISPERS: StockWhisper[] = [
  { id: 'w_init_1', ticker: 'TECH', headline: 'Next-Gen AI architecture patent filed; institutional desks accumulating', sentiment: 'bullish', driftBias: 0.035, expiresAt: Date.now() + 240_000, source: 'Silicon Wire' },
  { id: 'w_init_2', ticker: 'FINX', headline: 'Offshore wealth fiduciary expansion clears international regulatory hurdles', sentiment: 'bullish', driftBias: 0.030, expiresAt: Date.now() + 300_000, source: 'Wall St Journal' },
  { id: 'w_init_3', ticker: 'MEGA', headline: 'Infrastructure mega-concession contract awarded for heavy structural steel', sentiment: 'bullish', driftBias: 0.030, expiresAt: Date.now() + 360_000, source: 'Industrial Insider' },
];

export interface StocksSlice {
  stockPrices: Record<string, { price: number; history: number[] }>;
  stockHoldings: Record<string, number>;
  stockAvgCost: Record<string, number>;   // average cost per share for each held stock
  shortHoldings: Record<string, StockShortPosition>;
  whispers: StockWhisper[];
  lastWhisperRefresh: number;
  totalStockProfit: number;
  lastStockTick: number;
  lastDividendTick: number;
  stockTradeWindows: Record<string, StockTradeWindow>;
  buyStock: (stockId: string, shares: number) => boolean;
  sellStock: (stockId: string, shares: number) => boolean;
  sellAllStocks: () => { revenue: number; profit: number };
  shortStock: (stockId: string, shares: number) => boolean;
  coverShort: (stockId: string, shares?: number) => { pnl: number; returnedCash: number } | null;
  tickStocks: () => void;
  tickShorts: () => void;
  claimDividends: () => number;
}

export const createStocksSlice: StateCreator<GameState, [], [], StocksSlice> = (set, get) => ({
  stockPrices: Object.fromEntries(STOCK_CATALOG.map(s => [s.id, { price: s.basePrice, history: Array(20).fill(s.basePrice) }])),
  stockHoldings: {},
  stockAvgCost: {},
  shortHoldings: {},
  whispers: INITIAL_WHISPERS,
  lastWhisperRefresh: Date.now(),
  totalStockProfit: 0,
  lastStockTick: Date.now(),
  lastDividendTick: Date.now(),
  stockTradeWindows: {},

  buyStock: (stockId, shares) => {
    const state = get();
    const sp = state.stockPrices[stockId];
    if (!sp || !validStockPrice(sp.price) || !validStockQuantity(shares)) return false;
    const cost = sp.price * shares * (1 + STOCK_FEE);
    if (state.money.lt(cost)) return false;

    const now = Date.now();
    const level = getPlayerLevel(state.xp);
    const maxPerMinute = Math.max(50, level * 50);

    const tradeWindows = state.stockTradeWindows ?? {};
    const curWindow = tradeWindows[stockId] ?? {
      buyWindowStart: 0,
      boughtInWindow: 0,
      sellWindowStart: 0,
      soldInWindow: 0,
    };

    // Check if 60-second buy window is active or expired
    const isBuyActive = curWindow.buyWindowStart > 0 && (now - curWindow.buyWindowStart < 60_000);
    const boughtSoFar = isBuyActive ? curWindow.boughtInWindow : 0;
    const remainingBuy = Math.max(0, maxPerMinute - boughtSoFar);

    if (shares > remainingBuy) return false;

    // Update weighted average cost basis
    const prevHeld = state.stockHoldings[stockId] || 0;
    const prevAvg  = state.stockAvgCost[stockId]  || sp.price;
    const newHeld  = prevHeld + shares;
    const newAvg   = (prevAvg * prevHeld + cost) / newHeld;

    const updatedWindow: StockTradeWindow = {
      ...curWindow,
      buyWindowStart: isBuyActive ? curWindow.buyWindowStart : now,
      boughtInWindow: boughtSoFar + shares,
    };

    const stockDef = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money: s.money.subtract(cost),
      stockHoldings: { ...s.stockHoldings, [stockId]: newHeld },
      stockAvgCost:  { ...s.stockAvgCost,  [stockId]: newAvg  },
      stockTradeWindows: { ...s.stockTradeWindows, [stockId]: updatedWindow },
    }));
    get()._logTx('stock_buy', `Bought ${shares}× ${stockDef?.name ?? stockId}`, -cost);
    return true;
  },

  sellStock: (stockId, shares) => {
    const state = get();
    const sp   = state.stockPrices[stockId];
    const held = state.stockHoldings[stockId] || 0;
    if (!sp || !validStockPrice(sp.price) || !validStockQuantity(shares) || held < shares) return false;

    const now = Date.now();
    const level = getPlayerLevel(state.xp);
    const maxPerMinute = Math.max(50, level * 50);

    const tradeWindows = state.stockTradeWindows ?? {};
    const curWindow = tradeWindows[stockId] ?? {
      buyWindowStart: 0,
      boughtInWindow: 0,
      sellWindowStart: 0,
      soldInWindow: 0,
    };

    // Check if 60-second sell window is active or expired
    const isSellActive = curWindow.sellWindowStart > 0 && (now - curWindow.sellWindowStart < 60_000);
    const soldSoFar = isSellActive ? curWindow.soldInWindow : 0;
    const remainingSell = Math.max(0, maxPerMinute - soldSoFar);

    if (shares > remainingSell) return false;

    const revenue   = sp.price * shares * (1 - STOCK_FEE);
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
    }

    const updatedWindow: StockTradeWindow = {
      ...curWindow,
      sellWindowStart: isSellActive ? curWindow.sellWindowStart : now,
      soldInWindow: soldSoFar + shares,
    };

    const stockDef2 = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money:            s.money.add(totalRevenue),
      totalEarned:      s.totalEarned.add(Math.max(0, profit)),
      totalStockProfit: s.totalStockProfit + profit,
      stockHoldings:    newHoldings,
      boardrooms:       boardroomsAfterSale(s, newHoldings),
      stockAvgCost:     newAvgCost,
      stockTradeWindows: { ...s.stockTradeWindows, [stockId]: updatedWindow },
    }));
    get()._logTx('stock_sell', `Sold ${shares}× ${stockDef2?.name ?? stockId}`, totalRevenue);
    return true;
  },

  sellAllStocks: () => {
    const state = get();
    const mult = stockReturnMult(state);
    const level = getPlayerLevel(state.xp);
    const maxPerMinute = Math.max(50, level * 50);
    const now = Date.now();

    let revenue = 0;
    let profit  = 0;
    const newHoldings = { ...state.stockHoldings };
    const newAvgCost  = { ...state.stockAvgCost };
    const newTradeWindows = { ...(state.stockTradeWindows ?? {}) };
    
    for (const [id, shares] of Object.entries(state.stockHoldings) as [string, number][]) {
      const sp = state.stockPrices[id];
      if (!sp || !validStockPrice(sp.price) || !validStockQuantity(shares)) continue;
      
      const curWindow = newTradeWindows[id] ?? {
        buyWindowStart: 0,
        boughtInWindow: 0,
        sellWindowStart: 0,
        soldInWindow: 0,
      };
      const isSellActive = curWindow.sellWindowStart > 0 && (now - curWindow.sellWindowStart < 60_000);
      const soldSoFar = isSellActive ? curWindow.soldInWindow : 0;
      const remainingSell = Math.max(0, maxPerMinute - soldSoFar);
      if (remainingSell <= 0) continue;

      const sharesToSell = Math.min(shares, remainingSell);
      if (sharesToSell <= 0) continue;
      
      const saleRevenue = sp.price * sharesToSell * (1 - STOCK_FEE);
      const avgCost     = state.stockAvgCost[id] ?? sp.price;
      const rawProfit   = saleRevenue - avgCost * sharesToSell;
      const bonus       = rawProfit > 0 ? rawProfit * (mult - 1) : 0; // boost only applies to gains
      revenue += saleRevenue + bonus;
      profit  += rawProfit + bonus;
      
      if (sharesToSell >= shares) {
        delete newHoldings[id];
        delete newAvgCost[id];
      } else {
        newHoldings[id] -= sharesToSell;
      }

      newTradeWindows[id] = {
        ...curWindow,
        sellWindowStart: isSellActive ? curWindow.sellWindowStart : now,
        soldInWindow: soldSoFar + sharesToSell,
      };
    }
    if (revenue <= 0) return { revenue: 0, profit: 0 };

    set((s: GameState) => ({
      money:            s.money.add(revenue),
      totalEarned:      s.totalEarned.add(Math.max(0, profit)),
      totalStockProfit: s.totalStockProfit + profit,
      stockHoldings:    newHoldings,
      boardrooms:       boardroomsAfterSale(s, newHoldings),
      stockAvgCost:     newAvgCost,
      stockTradeWindows: newTradeWindows,
    }));
    get()._logTx('stock_sell', 'Liquidated allowed portfolio shares', revenue);
    return { revenue, profit };
  },

  shortStock: (stockId, shares) => {
    const state = get();
    const sp = state.stockPrices[stockId];
    const maxTransactionSize = getPlayerLevel(state.xp) * 50;
    if (!sp || !validStockPrice(sp.price) || !validStockQuantity(shares) || shares > maxTransactionSize) return false;

    const { collateral, fee: borrowFee, total: totalCashRequired } = shortOpeningQuote(sp.price, shares);

    if (state.money.lt(totalCashRequired)) return false;

    const prevShort = state.shortHoldings[stockId];
    const newShares = (prevShort?.shares ?? 0) + shares;
    const newCollateral = (prevShort?.collateral ?? 0) + collateral;
    const newEntryPrice = prevShort
      ? (prevShort.entryPrice * prevShort.shares + sp.price * shares) / newShares
      : sp.price;

    const updatedPosition: StockShortPosition = {
      stockId,
      shares: newShares,
      entryPrice: newEntryPrice,
      collateral: newCollateral,
      borrowFeePaid: (prevShort?.borrowFeePaid ?? 0) + borrowFee,
      openedAt: Date.now(),
      marginCallWarning: false,
    };

    const stockDef = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money: s.money.subtract(totalCashRequired),
      shortHoldings: { ...s.shortHoldings, [stockId]: updatedPosition },
    }));

    get()._logTx('stock_short', `Short Sold ${shares}× ${stockDef?.name ?? stockId}`, -totalCashRequired);
    track('stock_short_opened', { stockId, shares, entryPrice: sp.price, collateral });
    return true;
  },

  coverShort: (stockId, shares) => {
    const state = get();
    const pos = state.shortHoldings[stockId];
    const sp = state.stockPrices[stockId];
    if (!pos || !sp || !validStockPrice(sp.price) || pos.shares <= 0 || (shares !== undefined && !validStockQuantity(shares))) return null;

    const sharesToCover = Math.min(pos.shares, shares && shares > 0 ? shares : pos.shares);
    const maxTransactionSize = getPlayerLevel(state.xp) * 50;
    if (sharesToCover <= 0 || sharesToCover > maxTransactionSize) return null;
    const shareRatio = sharesToCover / pos.shares;
    const collateralReleased = pos.collateral * shareRatio;

    // Profit/Loss when covering: (entryPrice - currentPrice) * shares
    const pnl = (pos.entryPrice - sp.price) * sharesToCover;
    const returnedCash = Math.max(0, collateralReleased + pnl);

    const remainingShares = pos.shares - sharesToCover;
    const newShortHoldings = { ...state.shortHoldings };

    if (remainingShares <= 0) {
      delete newShortHoldings[stockId];
    } else {
      newShortHoldings[stockId] = {
        ...pos,
        shares: remainingShares,
        collateral: pos.collateral - collateralReleased,
      };
    }

    const stockDef = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money: s.money.add(returnedCash),
      totalEarned: pnl > 0 ? s.totalEarned.add(pnl) : s.totalEarned,
      totalStockProfit: s.totalStockProfit + pnl,
      shortHoldings: newShortHoldings,
    }));

    get()._logTx('stock_cover', `Covered ${sharesToCover}× ${stockDef?.name ?? stockId}`, returnedCash);
    track('stock_short_covered', { stockId, shares: sharesToCover, pnl, returnedCash });
    return { pnl, returnedCash };
  },

  tickShorts: () => {
    const state = get();
    let updatedShorts = { ...state.shortHoldings };
    let anyChange = false;

    for (const [stockId, pos] of Object.entries(state.shortHoldings)) {
      const sp = state.stockPrices[stockId];
      if (!sp) continue;

      const ratio = sp.price / pos.entryPrice;

      // Margin Warning: price surged 40% above entry
      if (ratio >= 1.40 && !pos.marginCallWarning) {
        updatedShorts[stockId] = { ...pos, marginCallWarning: true };
        anyChange = true;
      } else if (ratio < 1.35 && pos.marginCallWarning) {
        updatedShorts[stockId] = { ...pos, marginCallWarning: false };
        anyChange = true;
      }

      // Forced Margin Liquidation: price surged 65% above entry!
      if (ratio >= 1.65) {
        const loss = (sp.price - pos.entryPrice) * pos.shares;
        const salvage = Math.max(0, pos.collateral - loss);

        delete updatedShorts[stockId];
        anyChange = true;

        const stockDef = STOCK_CATALOG.find(s => s.id === stockId);
        if (salvage > 0) {
          set(s => ({ money: s.money.add(salvage) }));
        }
        set(s => ({
          totalStockProfit: s.totalStockProfit - loss,
        }));
        get()._logTx('stock_liquidation', `MARGIN LIQUIDATION: ${pos.shares}× ${stockDef?.name ?? stockId}`, salvage);
        track('stock_margin_liquidation', { stockId, loss, salvage });
      }
    }

    if (anyChange) {
      set({ shortHoldings: updatedShorts });
    }
  },

  tickStocks: () => {
    const now = Date.now();
    const state = get();
    // Use 29000 instead of 30000 to account for JS timer drift against the 30s game loop
    if (now - state.lastStockTick < 29 * 1000) return; 

    // 1. Refresh expired whispers every 3 minutes
    let currentWhispers = state.whispers.filter(w => w.expiresAt > now);
    if (currentWhispers.length < 2 && now - state.lastWhisperRefresh >= 120_000) {
      const shuffled = [...WHISPER_CATALOG].sort(() => Math.random() - 0.5);
      const chosen = shuffled.slice(0, 3).map((w, idx) => ({
        ...w,
        id: `w_${now}_${idx}`,
        expiresAt: now + (180 + idx * 60) * 1000,
      }));
      currentWhispers = chosen;
    }

    // 2. Macroeconomic drift & safe haven bonuses
    const phaseDef = ECONOMIC_PHASES[state.economicPhase];
    const macroBias = phaseDef?.stockDriftBias ?? 0;
    const safeHavenBonus = phaseDef?.safeHavenBonus ?? 1.0;

    // 3. Heavy Industry domestic route linkages
    const foundryDomestic = state.facilities?.['foundry']?.active && state.facilities?.['foundry']?.route === 'domestic';
    const fabDomestic     = state.facilities?.semiconductor?.active && state.facilities?.semiconductor?.route === 'domestic';

    const newPrices: typeof state.stockPrices = {};
    for (const stock of STOCK_CATALOG) {
      const cur = state.stockPrices[stock.id] || { price: stock.basePrice, history: Array(20).fill(stock.basePrice) };

      // Sum whisper drift biases for this stock's ticker
      const stockWhispers = currentWhispers.filter(w => w.ticker === stock.ticker);
      const whisperBias = stockWhispers.reduce((acc, w) => acc + w.driftBias, 0);

      // Industry synergy bias
      let industryBias = 0;
      if (stock.ticker === 'MEGA' && foundryDomestic) industryBias += 0.020;
      if (stock.ticker === 'TECH' && fabDomestic)     industryBias += 0.020;

      const boardroom = state.boardrooms?.[stock.id];
      const controlsBoardroom = !!boardroom?.takenOver &&
        (state.stockHoldings?.[stock.id] ?? 0) >=
        (boardroom.controlShares ?? BOARDROOM_CATALOG[stock.id]?.takeoverReqShares ?? Infinity);
      const policyEffect = controlsBoardroom ? boardroomMarketEffect(boardroom.dividendPolicy)
        : { drift: 0, volatilityMult: 1 };
      const totalDriftBias = macroBias + whisperBias + industryBias + policyEffect.drift;

      const newPrice = nextStockPrice(
        cur.price,
        stock.basePrice,
        stock.volatility * policyEffect.volatilityMult,
        totalDriftBias,
        safeHavenBonus,
        stock.id === 'GOLD'
      );
      const newHistory = [...cur.history.slice(1), newPrice];
      newPrices[stock.id] = { price: newPrice, history: newHistory };
    }

    set({
      stockPrices: newPrices,
      whispers: currentWhispers,
      lastWhisperRefresh: now,
      lastStockTick: now,
    });
  },

  claimDividends: () => {
    const state = get();
    const now = Date.now();
    if (now - state.lastDividendTick < STOCK_DIVIDEND_INTERVAL_MS - 1000) return 0;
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
