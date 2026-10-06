import { maxAffordableStock, shortClosingQuote, shortOpeningQuote, stockQuota, validStockQuantity } from './stockTrading';
it('quotes separate rounded collateral and opening fees exactly', () => {
  expect(shortOpeningQuote(100, 10)).toEqual({ collateral: 500, fee: 20, total: 520 });
  expect(maxAffordableStock(100, 519, 50, true)).toBe(9);
  expect(maxAffordableStock(100, 1020, 50)).toBe(10);
  expect(maxAffordableStock(100, Infinity, 50)).toBe(50);
});
it('resets buy and sell windows independently at their boundaries', () => {
  const window = { buyWindowStart: 1000, boughtInWindow: 30, sellWindowStart: 2000, soldInWindow: 10 };
  expect(stockQuota(window, 1, 60_999).buy.remaining).toBe(20);
  expect(stockQuota(window, 1, 61_000).buy.remaining).toBe(50);
  expect(stockQuota(window, 1, 61_000).sell.remaining).toBe(40);
});
it('quotes partial short covers without releasing the whole escrow', () => {
  const position = { stockId: 'TECH', shares: 100, collateral: 5000, entryPrice: 100, borrowFeePaid: 200, openedAt: 0, marginCallWarning: false };
  expect(shortClosingQuote(position, 80, 25)).toEqual({ count: 25, collateral: 1250, pnl: 500, returnedCash: 1750 });
  expect(shortClosingQuote(position, 200, 25).returnedCash).toBe(0);
});
it.each([NaN, Infinity, -1, 0, 1.5])('rejects invalid order quantity %s', count => {
  expect(validStockQuantity(count)).toBe(false); expect(shortOpeningQuote(100, count).total).toBe(0);
});
