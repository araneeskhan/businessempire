import { useGameStore } from '../gameStore';
import { D } from '../../lib/num';

const store = () => useGameStore.getState();

const T0 = new Date('2026-01-01T00:00:00Z').getTime();

beforeAll(() => { jest.useFakeTimers(); });
afterAll(() => { jest.useRealTimers(); });
beforeEach(() => {
  jest.setSystemTime(T0);
  useGameStore.setState({
    money: D(100_000_000),
    xp: 0, // Level 1 -> 50 shares per minute
    stockHoldings: {},
    stockAvgCost: {},
    stockTradeWindows: {},
    stockPrices: {
      TECH: { price: 100, history: [100] },
      GOLD: { price: 200, history: [200] },
    },
  });
});

const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);

describe('stocksSlice per-minute trading limits and timers', () => {
  it('enforces level-based buy quota and starts a 60-second timer', () => {
    // Level 1: 50 shares/min limit
    expect(store().buyStock('TECH', 30)).toBe(true);
    expect(store().stockHoldings['TECH']).toBe(30);

    const win1 = store().stockTradeWindows['TECH'];
    expect(win1).toBeDefined();
    expect(win1.buyWindowStart).toBe(T0);
    expect(win1.boughtInWindow).toBe(30);

    // Buy another 20 shares within the same 60 seconds
    advance(15_000);
    expect(store().buyStock('TECH', 20)).toBe(true);
    expect(store().stockHoldings['TECH']).toBe(50);
    expect(store().stockTradeWindows['TECH'].boughtInWindow).toBe(50);
    expect(store().stockTradeWindows['TECH'].buyWindowStart).toBe(T0);

    // Attempting to buy even 1 more share should fail
    advance(10_000);
    expect(store().buyStock('TECH', 1)).toBe(false);
    expect(store().stockHoldings['TECH']).toBe(50);

    // After 60 seconds have elapsed from T0, buy window resets
    advance(36_000); // 15s + 10s + 36s = 61s from T0
    expect(store().buyStock('TECH', 50)).toBe(true);
    expect(store().stockHoldings['TECH']).toBe(100);
    expect(store().stockTradeWindows['TECH'].boughtInWindow).toBe(50);
    expect(store().stockTradeWindows['TECH'].buyWindowStart).toBe(T0 + 61_000);
  });

  it('enforces level-based sell quota and starts a 60-second timer', () => {
    // Seed with 100 shares
    useGameStore.setState({
      stockHoldings: { TECH: 100 },
      stockAvgCost: { TECH: 100 },
    });

    // Level 1: 50 shares/min limit
    expect(store().sellStock('TECH', 35)).toBe(true);
    expect(store().stockHoldings['TECH']).toBe(65);

    const win1 = store().stockTradeWindows['TECH'];
    expect(win1.sellWindowStart).toBe(T0);
    expect(win1.soldInWindow).toBe(35);

    // Sell another 15 shares
    advance(20_000);
    expect(store().sellStock('TECH', 15)).toBe(true);
    expect(store().stockHoldings['TECH']).toBe(50);
    expect(store().stockTradeWindows['TECH'].soldInWindow).toBe(50);

    // Attempting to sell more should fail
    advance(10_000);
    expect(store().sellStock('TECH', 1)).toBe(false);
    expect(store().stockHoldings['TECH']).toBe(50);

    // After 60 seconds from window start, sell window resets
    advance(31_000); // 61s from T0
    expect(store().sellStock('TECH', 50)).toBe(true);
    expect(store().stockHoldings['TECH']).toBeUndefined();
    expect(store().stockTradeWindows['TECH'].soldInWindow).toBe(50);
    expect(store().stockTradeWindows['TECH'].sellWindowStart).toBe(T0 + 61_000);
  });

  it('restricts sellAllStocks to the remaining per-minute quota for each stock', () => {
    useGameStore.setState({
      stockHoldings: { TECH: 100, GOLD: 100 },
      stockAvgCost: { TECH: 100, GOLD: 200 },
    });

    // First sell all: sells 50 of TECH, 50 of GOLD (Level 1 cap)
    const res1 = store().sellAllStocks();
    expect(res1.revenue).toBeGreaterThan(0);
    expect(store().stockHoldings['TECH']).toBe(50);
    expect(store().stockHoldings['GOLD']).toBe(50);

    // Immediate second sell all should sell 0 because quota is exhausted
    const res2 = store().sellAllStocks();
    expect(res2.revenue).toBe(0);
    expect(store().stockHoldings['TECH']).toBe(50);
    expect(store().stockHoldings['GOLD']).toBe(50);

    // After 60 seconds, selling all sells the remaining 50 of each
    advance(60_001);
    const res3 = store().sellAllStocks();
    expect(res3.revenue).toBeGreaterThan(0);
    expect(store().stockHoldings['TECH']).toBeUndefined();
    expect(store().stockHoldings['GOLD']).toBeUndefined();
  });

  it('scales trading quota with higher player levels', () => {
    // Level 3 (XP = 1500) -> 3 * 50 = 150 shares per minute
    useGameStore.setState({ xp: 1500 });

    expect(store().buyStock('TECH', 150)).toBe(true);
    expect(store().stockHoldings['TECH']).toBe(150);

    // 151st share exceeds the 150 quota
    expect(store().buyStock('TECH', 1)).toBe(false);
  });
});
