import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { canUse, recordUse, boostCooldownRemaining, WORKSHOP_RUSH_MS, fuelDeliveryQuote } from '../data/adBoosts';
import { INDUSTRY_FACILITIES } from '../data/industry';
import { DAILY_COOLDOWN_MS } from '../data/rewardTiming';
import { ensureStateShape, normalizeSaveFields } from './saveMigration';
import { extractGameSave } from './saveSchema';
import { normalizeFleetUpgradeJobs } from '../data/fleetWork';

const NOW = Date.UTC(2026, 9, 16, 12);
const state = () => useGameStore.getState();
const initial = useGameStore.getState();
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  useGameStore.setState({ ...initial, money: D(1e12), totalEarned: D(0),
    boostUses: { used: {}, dayStamp: 0 }, boostsWatchedTotal: 0,
    fuelReserve: 0, fuelCapacity: 100_000, lastTransportTick: NOW,
    ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } },
    facilities: { foundry: { level: 1, active: true, route: 'domestic' } },
    warehouseStock: { iron_ore: 20 }, warehouseTier: 1, lastIndustryTick: NOW,
    lastDailySpinAt: NOW, rewardedSpinTickets: 0, workshopRushCreditMs: 0,
    fleetUpgradeJobs: {}, fleetUpgradeReports: [], megaProjects: {}, boardrooms: {} });
});

it('caps emergency fuel, enforces low reserves, daily limits and cooldown', () => {
  expect(state().grantBoost('fuelDelivery')).toBe(true);
  expect(state().fuelReserve).toBe(5_000);
  expect(state().grantBoost('fuelDelivery')).toBe(false);
  expect(state().boostUsesLeft('fuelDelivery')).toBe(2);
  jest.setSystemTime(NOW + 300_000);
  useGameStore.setState({ lastTransportTick: Date.now(), fuelReserve: 21_000 });
  expect(state().grantBoost('fuelDelivery')).toBe(false);
  useGameStore.setState({ fuelReserve: 0 });
  expect(state().grantBoost('fuelDelivery')).toBe(true);
  jest.setSystemTime(NOW + 600_000);
  useGameStore.setState({ lastTransportTick: Date.now(), fuelReserve: 0 });
  expect(state().grantBoost('fuelDelivery')).toBe(true);
  jest.setSystemTime(NOW + 900_000);
  expect(state().grantBoost('fuelDelivery')).toBe(false);
});
it('never overfills a small tank or grants fuel without an operating fleet', () => {
  useGameStore.setState({ fuelCapacity: 1_000 });
  expect(state().grantBoost('fuelDelivery')).toBe(true);
  expect(state().fuelReserve).toBe(1_000);
  useGameStore.setState({ fuelReserve: 0, boostUses: { used: {}, dayStamp: 0 }, seizedFleets: ['taxi'] });
  expect(state().grantBoost('fuelDelivery')).toBe(false);
  expect(state().boostsWatchedTotal).toBe(1);
});
it('scales fuel to larger fleets with a hard limit and locks the pre-video quote', () => {
  expect(fuelDeliveryQuote(1, 100_000)).toBe(5_000);
  expect(fuelDeliveryQuote(100, 100_000)).toBe(12_000);
  expect(fuelDeliveryQuote(1_000, 1_000_000)).toBe(50_000);
  expect(fuelDeliveryQuote(100, 1_000)).toBe(1_000);
  useGameStore.setState({ ownedFleets: { taxi: { count: 1_000, level: 0, hasDriver: false } } });
  expect(state().grantBoost('fuelDelivery', { fuelGallons: 5_000 })).toBe(true);
  expect(state().fuelReserve).toBe(5_000);
});
it.each([NaN, Infinity, -1, 0, 1.5])('refuses an invalid quoted fuel reward %s without spending the allowance', fuelGallons => {
  expect(state().grantBoost('fuelDelivery', { fuelGallons })).toBe(false);
  expect(state().fuelReserve).toBe(0);
  expect(state().boostUsesLeft('fuelDelivery')).toBe(3);
});
it('produces exactly one accelerated batch using real inputs, without resetting ordinary progress', () => {
  const def = INDUSTRY_FACILITIES.find(f => f.id === 'foundry')!;
  expect(state().grantBoost('factoryRush', { facilityId: 'foundry' })).toBe(true);
  expect(state().warehouseStock.iron_ore).toBe(20);
  jest.setSystemTime(NOW + 1_000);
  state().tickIndustry();
  expect(state().warehouseStock.iron_ore).toBe(20 - def.inputQtyPerTick);
  expect(state().warehouseStock.steel).toBe(def.outputQtyPerTick);
  expect(state().facilities.foundry.rushBatchReady).toBe(false);
  expect(state().facilities.foundry.progressMs).toBe(1_000);
  state().tickIndustry();
  expect(state().warehouseStock.steel).toBe(def.outputQtyPerTick);
});
it('holds an accelerated batch while inputs are missing or production is paused', () => {
  useGameStore.setState({ warehouseStock: {} });
  expect(state().grantBoost('factoryRush', { facilityId: 'foundry' })).toBe(true);
  jest.setSystemTime(NOW + 1_000); state().tickIndustry();
  expect(state().facilities.foundry.rushBatchReady).toBe(true);
  expect(state().warehouseStock.steel).toBeUndefined();
  state().toggleFacility('foundry');
  useGameStore.setState({ warehouseStock: { iron_ore: 20 } });
  jest.setSystemTime(NOW + 2_000); state().tickIndustry();
  expect(state().facilities.foundry.rushBatchReady).toBe(true);
  state().toggleFacility('foundry');
  jest.setSystemTime(NOW + 3_000); state().tickIndustry();
  expect(state().facilities.foundry.rushBatchReady).toBe(false);
});
it('keeps accelerated exports on the normal output and accounting path', () => {
  useGameStore.setState({ facilities: { foundry: { level: 1, active: true, route: 'export' } }, totalIndustryEarned: 0 });
  expect(state().grantBoost('factoryRush', { facilityId: 'foundry' })).toBe(true);
  const money = state().money;
  jest.setSystemTime(NOW + 1_000); state().tickIndustry();
  expect(state().money.subtract(money).toNumber()).toBe(600);
  expect(state().totalIndustryEarned).toBe(600);
  expect(state().totalEarned.toNumber()).toBe(600);
  expect(state().warehouseStock.iron_ore).toBe(18);
  expect(state().warehouseStock.steel).toBeUndefined();
});
it('does not bypass warehouse capacity with a production reward', () => {
  const def = INDUSTRY_FACILITIES.find(f => f.id === 'foundry')!;
  useGameStore.setState({ warehouseStock: { iron_ore: def.inputQtyPerTick, steel: 151 - def.inputQtyPerTick } });
  expect(state().grantBoost('factoryRush', { facilityId: 'foundry' })).toBe(true);
  jest.setSystemTime(NOW + 1_000); state().tickIndustry();
  expect(state().facilities.foundry.rushBatchReady).toBe(true);
  expect(state().warehouseStock.iron_ore).toBe(def.inputQtyPerTick);
});
it('rejects unknown, paused or already queued factory targets without spending an allowance', () => {
  expect(state().grantBoost('factoryRush')).toBe(false);
  expect(state().grantBoost('factoryRush', { facilityId: 'fake' })).toBe(false);
  state().toggleFacility('foundry');
  expect(state().grantBoost('factoryRush', { facilityId: 'foundry' })).toBe(false);
  expect(state().boostsWatchedTotal).toBe(0);
});
it('adds one extra spin with unchanged free cooldown, odds and a one-per-day allowance', () => {
  expect(state().grantBoost('extraSpin')).toBe(true);
  expect(state().rewardedSpinTickets).toBe(1);
  expect(state().grantBoost('extraSpin')).toBe(false);
  expect(state().spinDailyWheel()).not.toBeNull();
  expect(state().lastDailySpinAt).toBe(NOW);
  expect(state().rewardedSpinTickets).toBe(0);
  expect(state().spinDailyWheel()).toBeNull();
  expect(state().grantBoost('extraSpin')).toBe(false);
  jest.setSystemTime(NOW + DAILY_COOLDOWN_MS);
  expect(state().spinDailyWheel()).not.toBeNull();
});
it('prioritizes the free spin and preserves a saved extra ticket', () => {
  expect(state().grantBoost('extraSpin')).toBe(true);
  jest.setSystemTime(NOW + DAILY_COOLDOWN_MS);
  expect(state().spinDailyWheel()).not.toBeNull();
  expect(state().rewardedSpinTickets).toBe(1);
  expect(state().spinDailyWheel()).not.toBeNull();
  expect(state().rewardedSpinTickets).toBe(0);
  expect(state().lastDailySpinAt).toBe(NOW + DAILY_COOLDOWN_MS);
});
it('does not offer an extra ticket before the free spin has been used', () => {
  useGameStore.setState({ lastDailySpinAt: 0 });
  expect(state().grantBoost('extraSpin')).toBe(false);
  expect(state().boostUsesLeft('extraSpin')).toBe(1);
});
function refit() {
  useGameStore.setState({ fleetUpgradeJobs: { taxi: { id: 'job-1', fleetId: 'taxi', kind: 'level',
    fromLevel: 0, toLevel: 1, cost: 1_000, startedAt: NOW, completesAt: NOW + 120_000 } } });
}
it('accelerates only the chosen refit, once, and survives save normalization', () => {
  refit();
  expect(state().grantBoost('workshopRush', { fleetId: 'taxi', jobId: 'job-1' })).toBe(true);
  const job = state().fleetUpgradeJobs.taxi;
  expect(job.completesAt).toBe(NOW + 90_000);
  expect(job.adRushed).toBe(true);
  expect(normalizeFleetUpgradeJobs({ taxi: job }).taxi).toEqual(job);
  jest.setSystemTime(NOW + 300_000);
  expect(state().grantBoost('workshopRush', { fleetId: 'taxi', jobId: 'job-1' })).toBe(false);
});
it('banks a refit reward when its original job finishes during the video', () => {
  expect(state().grantBoost('workshopRush', { fleetId: 'taxi', jobId: 'completed-job' })).toBe(true);
  expect(state().workshopRushCreditMs).toBe(WORKSHOP_RUSH_MS);
  expect(state().upgradeFleet('taxi')).toBe(true);
  expect(state().fleetUpgradeJobs.taxi.completesAt - NOW).toBe(15_000);
  expect(state().workshopRushCreditMs).toBe(15_000);
  expect(state().fleetUpgradeJobs.taxi.adRushed).toBe(true);
});
it('carries unused refit seconds forward without creating invalid short jobs', () => {
  refit();
  jest.setSystemTime(NOW + 110_000);
  expect(state().grantBoost('workshopRush', { fleetId: 'taxi', jobId: 'job-1' })).toBe(true);
  expect(state().fleetUpgradeJobs.taxi.completesAt).toBe(NOW + 111_000);
  expect(state().workshopRushCreditMs).toBe(21_000);
  expect(normalizeFleetUpgradeJobs(state().fleetUpgradeJobs).taxi).toBeDefined();
});
it('preserves rewards and cooldowns in saved data, not runtime callbacks', () => {
  state().grantBoost('extraSpin');
  state().grantBoost('factoryRush', { facilityId: 'foundry' });
  state().grantBoost('workshopRush', { fleetId: 'taxi', jobId: 'completed-job' });
  const saved = extractGameSave(state());
  const loaded = normalizeSaveFields(saved, initial as unknown as Record<string, unknown>);
  expect(loaded.rewardedSpinTickets).toBe(1);
  expect(loaded.workshopRushCreditMs).toBe(WORKSHOP_RUSH_MS);
  expect((loaded.facilities as typeof initial.facilities).foundry.rushBatchReady).toBe(true);
  expect(canUse(loaded.boostUses as typeof initial.boostUses, 'factoryRush', NOW + 1_000)).toBe(false);
});
it('defaults old saves and bounds corrupt ticket/credit values', () => {
  expect(normalizeSaveFields({}, { ...initial, rewardedSpinTickets: 1, workshopRushCreditMs: 30_000 } as unknown as Record<string, unknown>))
    .toMatchObject({ rewardedSpinTickets: 0, workshopRushCreditMs: 0 });
  expect(ensureStateShape({ rewardedSpinTickets: 999, workshopRushCreditMs: Infinity }))
    .toMatchObject({ rewardedSpinTickets: 0, workshopRushCreditMs: 0 });
});
it('keeps cooldown pacing across midnight while resetting daily allowances', () => {
  const beforeMidnight = new Date(2026, 9, 16, 23, 59).getTime();
  const uses = recordUse({ used: {}, dayStamp: 0 }, 'fuelDelivery', beforeMidnight);
  expect(canUse(uses, 'fuelDelivery', beforeMidnight + 120_000)).toBe(false);
  expect(boostCooldownRemaining(uses, 'fuelDelivery', beforeMidnight + 120_000)).toBe(180_000);
  expect(canUse(uses, 'fuelDelivery', beforeMidnight + 300_000)).toBe(true);
});
