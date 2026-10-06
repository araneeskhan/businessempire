import { useGameStore } from './gameStore';
import { D } from '../lib/num';
const store = () => useGameStore.getState();
const NOW = Date.UTC(2026, 9, 3, 12);
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  useGameStore.setState({ money: D(100_000), totalEarned: D(0), totalIndustryEarned: 0, warehouseTier: 1, warehouseStock: {},
    facilities: { foundry: { level: 1, active: true, route: 'export' } }, lastIndustryTick: NOW, megaProjects: {}, boardrooms: {}, transactions: [] });
});
it('restocks all active lines in one priced inventory update', () => {
  expect(store().restockIndustry(5)).toBe(true);
  expect(store().warehouseStock.iron_ore).toBe(10); expect(store().money.toNumber()).toBe(99_000);
  expect(store().restockIndustry(5)).toBe(false); expect(store().money.toNumber()).toBe(99_000);
});
it('never partially fills an unaffordable or over-capacity order', () => {
  useGameStore.setState({ money: D(100), facilities: { foundry: { level: 1, active: true, route: 'export' }, refinery: { level: 1, active: true, route: 'export' } } });
  expect(store().restockIndustry(5)).toBe(false); expect(store().warehouseStock).toEqual({});
  useGameStore.setState({ money: D(100_000), warehouseStock: { steel: 149 } });
  expect(store().restockIndustry(1)).toBe(false); expect(store().warehouseStock).toEqual({ steel: 149 });
});
it('sells actual stored goods, frees capacity and cannot sell them twice', () => {
  useGameStore.setState({ warehouseStock: { steel: 10 } });
  expect(store().sellIndustrialGoods('steel', 10)).toBe(3000);
  expect(store().warehouseStock.steel).toBe(0); expect(store().money.toNumber()).toBe(103_000);
  expect(store().totalIndustryEarned).toBe(3000); expect(store().totalEarned.toNumber()).toBe(3000);
  expect(store().sellIndustrialGoods('steel', 10)).toBe(0); expect(store().money.toNumber()).toBe(103_000);
});
it('removes a stock-gated domestic benefit when its goods are sold', () => {
  useGameStore.setState({ facilities: { foundry: { level: 1, active: false, route: 'domestic' } }, warehouseStock: { steel: 11 } });
  expect(store().getDomesticIndustryBuffs().officeBonus).toBe(0.06);
  expect(store().sellIndustrialGoods('steel', 1)).toBe(300);
  expect(store().getDomesticIndustryBuffs().officeBonus).toBe(0);
});
it.each([NaN, Infinity, -1, 0, 1.5])('rejects invalid industrial orders %s', qty => {
  expect(store().restockIndustry(qty)).toBe(false); expect(store().buyRawMaterial('iron_ore', qty)).toBe(false);
  expect(store().sellIndustrialGoods('steel', qty)).toBe(0);
});
