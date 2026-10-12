import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { makeRivalPlan, normalizeRivalStrategy } from '../data/rivalStrategies';
import { newDistrictState } from '../data/livingDistricts';
import { migrateSave, SAVE_VERSION } from './saveMigration';
const initial = useGameStore.getInitialState(), NOW = Date.UTC(2026, 9, 8, 12);
const state = () => useGameStore.getState();
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(NOW);
  useGameStore.setState({ ...initial, money: D(10000), incomePerSecond: () => D(10), tick: () => {},
    ownedProperties: { apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, condition: 90, carePolicy: 'preventive', nextCost: 100, upgradeCost: 100 } },
    livingDistricts: { civic_quarter: newDistrictState() } }, true);
});
afterEach(() => { jest.useRealTimers(); useGameStore.setState(initial, true); });
function plan(sequence = 1) {
  const p = makeRivalPlan(sequence, 'civic_quarter', 10, 0, NOW);
  useGameStore.setState({ rivalStrategy: { plan: p, sequence: p.id, nextAt: 0, pressure: {}, reports: [] } });
  return p;
}
it('announces a real response window without creating repeated ticks', () => {
  state().tickRivalStrategies(); const scheduled = state().rivalStrategy;
  state().tickRivalStrategies(); expect(state().rivalStrategy).toBe(scheduled);
  jest.setSystemTime(NOW + 120000); state().tickRivalStrategies();
  expect(state().rivalStrategy.plan?.deadlineAt).toBe(NOW + 600000);
  const pending = state().rivalStrategy; state().tickRivalStrategies(); expect(state().rivalStrategy).toBe(pending);
});
it('charges one response once and never pays a cash reward', () => {
  const p = plan();
  expect(state().respondRivalStrategy(p.id, 'service').ok).toBe(true);
  expect(state().money.eq(9850)).toBe(true);
  expect(state().respondRivalStrategy(p.id, 'service').ok).toBe(false);
  expect(state().rivalStrategy.reports).toHaveLength(1);
});
it('requires actual new supply performance for supplier bids', () => {
  const p = plan(0);
  expect(state().respondRivalStrategy(p.id, 'deliver').ok).toBe(false);
  useGameStore.setState({ engagementCareer: { ...state().engagementCareer, contracts: 1 } });
  expect(state().respondRivalStrategy(p.id, 'deliver').ok).toBe(true);
  expect(state().money.eq(10000)).toBe(true);
});
it('requires an active specialty and applies rent concessions only to district leases', () => {
  const p = plan();
  expect(state().respondRivalStrategy(p.id, 'specialize').ok).toBe(false);
  useGameStore.setState({ tenantLeases: { apartment: { segment: 'families', rent: 1, units: 1, occupancy: 0.9, service: 'preventive', signedAt: NOW, expiresAt: NOW + 1000000 } } });
  expect(state().respondRivalStrategy(p.id, 'price').ok).toBe(true);
  expect(state().tenantLeases.apartment.rent).toBeCloseTo(0.95);
});
it('settles one bounded pressure penalty and skips long unattended windows', () => {
  const p = plan(); jest.setSystemTime(p.deadlineAt); state().tickRivalStrategies();
  expect(state().livingDistricts.civic_quarter?.occupancy).toBe(69);
  state().tickRivalStrategies(); expect(state().livingDistricts.civic_quarter?.occupancy).toBe(69);
  const next = plan(4); jest.setSystemTime(next.deadlineAt + 180000); state().tickRivalStrategies();
  expect(state().livingDistricts.civic_quarter?.demand).toBe(65);
  expect(state().rivalStrategy.reports[0].detail).toContain('No unattended penalty');
});
it('validates plans and migrates the new state safely', () => {
  expect(normalizeRivalStrategy({ plan: { kind: 'bad' }, pressure: { civic_quarter: Infinity } }).plan).toBeNull();
  const p = plan(); expect(normalizeRivalStrategy(state().rivalStrategy).plan).toEqual(p);
  expect(migrateSave({ money: '123' }, 40)).toMatchObject({ money: '123', saveVersion: SAVE_VERSION, rivalStrategy: { plan: null } });
});
it('service improves condition and leased occupancy and prevents immediate recontesting', () => {
  const p = plan();
  useGameStore.setState({ tenantLeases: { apartment: { segment: 'families', rent: 1, units: 1, occupancy: 0.9, service: 'preventive', signedAt: NOW, expiresAt: NOW + 3600000 } } });
  expect(state().respondRivalStrategy(p.id, 'service').ok).toBe(true);
  expect(state().ownedProperties.apartment.condition).toBe(98);
  expect(state().tenantLeases.apartment.occupancy).toBeCloseTo(0.93);
  expect(state().rivalStrategy.agreements?.civic_quarter?.until).toBe(NOW + 30 * 60000);
  jest.setSystemTime(NOW + 16 * 60000); state().tickRivalStrategies(); expect(state().rivalStrategy.plan).toBeNull();
  jest.setSystemTime(NOW + 31 * 60000); state().tickRivalStrategies(); expect(state().rivalStrategy.plan?.kind).toBe('contracts');
});
it('supplier performance earns a different reputation benefit and longer protection', () => {
  const p = plan(0);
  useGameStore.setState({ engagementCareer: { ...state().engagementCareer, contracts: 1 } });
  const reputation = state().livingDistricts.civic_quarter!.reputation;
  expect(state().respondRivalStrategy(p.id, 'deliver').ok).toBe(true);
  expect(state().livingDistricts.civic_quarter?.reputation).toBe(reputation + 4);
  expect(state().rivalStrategy.agreements?.civic_quarter?.until).toBe(NOW + 40 * 60000);
  expect(normalizeRivalStrategy(state().rivalStrategy).agreements).toEqual(state().rivalStrategy.agreements);
});
it('rejects malformed or unbounded rival agreements on load', () => {
  expect(normalizeRivalStrategy({ agreements: { civic_quarter: { response: 'specialize', startedAt: NOW, until: Infinity } } }).agreements).toEqual({});
});
