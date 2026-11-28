import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { ensureStateShape } from './saveMigration';
const store = () => useGameStore.getState();
const NOW = Date.UTC(2026, 9, 3, 12);
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  useGameStore.setState({ money: D(100_000), totalEarned: D(0), totalIndustryEarned: 0, warehouseTier: 1, warehouseStock: {},
    facilities: { foundry: { level: 1, active: true, route: 'export' } }, industryUpgradeJobs: {}, lastIndustryTick: NOW, megaProjects: {}, boardrooms: {}, transactions: [] });
});
it('charges once and applies a factory upgrade only after its deadline, even after returning offline', () => {
  useGameStore.setState({ money: D(1e12) });
  expect(store().upgradeFacility('foundry')).toBe(true);
  const job = store().industryUpgradeJobs.foundry, balance = store().money;
  expect(job.completesAt).toBeGreaterThan(NOW);
  expect(store().facilities.foundry.level).toBe(1);
  expect(store().upgradeFacility('foundry')).toBe(false);
  expect(store().money.eq(balance)).toBe(true);
  jest.setSystemTime(job.completesAt - 1); store().tickIndustry();
  expect(store().facilities.foundry.level).toBe(1);
  jest.setSystemTime(job.completesAt + 10_000); store().tickIndustry();
  expect(store().facilities.foundry.level).toBe(2);
  expect(store().industryUpgradeJobs.foundry).toBeUndefined();
});
it('keeps warehouse capacity unchanged until expansion finishes', () => {
  useGameStore.setState({ money: D(1e12) });
  expect(store().upgradeWarehouse()).toBe(true);
  const job = store().industryUpgradeJobs.warehouse;
  expect(store().upgradeWarehouse()).toBe(false);
  expect(store().warehouseTier).toBe(1);
  jest.setSystemTime(job.completesAt); store().tickIndustry();
  expect(store().warehouseTier).toBe(2);
});
it('settles offline production at the old level up to the upgrade deadline', () => {
  useGameStore.setState({ money: D(1e12), warehouseStock: { iron_ore: 100 } });
  expect(store().upgradeFacility('foundry')).toBe(true);
  const deadline = store().industryUpgradeJobs.foundry.completesAt;
  jest.setSystemTime(deadline + 20_000); store().tickIndustry();
  expect(store().facilities.foundry.level).toBe(2);
  expect(store().warehouseStock.iron_ore).toBe(68); // 12 old-level batches, then 2 upgraded batches
});
it('preserves valid scheduled upgrades when loading a save and drops malformed jobs', () => {
  const job = { fromLevel: 1, startedAt: NOW, completesAt: NOW + 120_000 };
  const restored = ensureStateShape({ facilities: { foundry: { level: 1 } }, industryUpgradeJobs: {
    foundry: job, warehouse: { ...job, completesAt: NaN }, missing: job,
  } });
  expect(restored.industryUpgradeJobs).toEqual({ foundry: job });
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
