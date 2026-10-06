import type { StockShortPosition, StockTradeWindow } from './stocks';

export const STOCK_FEE = 0.02;
export const STOCK_DIVIDEND_INTERVAL_MS = 60_000;
export type StockOrderSide = 'buy' | 'sell' | 'short' | 'cover';
export const validStockQuantity = (shares: number) => Number.isSafeInteger(shares) && shares > 0;
export const validStockPrice = (price: number) => Number.isFinite(price) && price > 0;

export function stockQuota(window: StockTradeWindow | undefined, level: number, now: number) {
  const limit = Math.max(50, Math.floor(level) * 50);
  const side = (start = 0, used = 0) => {
    const active = start > 0 && now - start < 60_000;
    return { remaining: Math.max(0, limit - (active ? used : 0)), seconds: active ? Math.max(0, Math.ceil((60_000 - (now - start)) / 1000)) : 0 };
  };
  return { limit, buy: side(window?.buyWindowStart, window?.boughtInWindow), sell: side(window?.sellWindowStart, window?.soldInWindow) };
}
export function shortOpeningQuote(price: number, shares: number) {
  const notional = validStockPrice(price) && validStockQuantity(shares) ? price * shares : 0;
  const collateral = Math.ceil(notional * 0.5), fee = Math.ceil(notional * STOCK_FEE);
  return { collateral, fee, total: collateral + fee };
}
export function shortClosingQuote(position: StockShortPosition, price: number, shares: number) {
  const count = Math.min(position.shares, validStockQuantity(shares) ? shares : 0);
  const collateral = position.shares > 0 ? position.collateral * count / position.shares : 0;
  const pnl = (position.entryPrice - price) * count;
  return { count, collateral, pnl, returnedCash: Math.max(0, collateral + pnl) };
}
export function maxAffordableStock(price: number, cash: number, limit: number, short = false) {
  const max = Math.max(0, Math.floor(limit));
  if (!validStockPrice(price) || !(cash > 0)) return 0;
  if (!short) return Math.min(max, Math.floor(cash / (price * (1 + STOCK_FEE))));
  // Separate ceiling rules for collateral and fees must match execution.
  let low = 0, high = max;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (shortOpeningQuote(price, mid).total <= cash) low = mid; else high = mid - 1;
  }
  return low;
}
